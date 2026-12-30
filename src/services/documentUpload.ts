import { authenticatedFetch, ensureAuthenticated } from './auth'

export type UploadedChapter = { id: string; title: string; summary: string; order: number }
export type UploadResult = { documentId: string; courseId: string; status: string; chapters: UploadedChapter[]; processingError?: string | null }
export type UploadStage = 'authenticating' | 'uploading' | 'checking' | 'generating'

const origin = (import.meta.env.VITE_GEMINI_BACKEND_URL ?? '').replace(/\/$/, '')
const STATUS_POLL_MS = 2_000
const MAX_STATUS_POLLS = 60
const MAX_TRANSIENT_FAILURES = 6

class UploadRequestError extends Error {
  constructor(message: string, readonly status?: number, readonly requestId?: string) {
    super(message)
    this.name = 'UploadRequestError'
  }
}

function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError || (error instanceof Error && /failed to fetch|networkerror|load failed/i.test(error.message))
}

function networkMessage(action: string, error: unknown): string {
  const detail = error instanceof Error && error.message ? error.message : 'network error'
  return `Could not reach the upload service at ${origin || 'the configured backend'} while ${action}. Browser network error: ${detail}. The PDF may already be saved. Use Retry upload to check the same upload safely.`
}

async function readResponse(response: Response, action: string): Promise<UploadResult> {
  let text: string
  try {
    text = await response.text()
  } catch (error) {
    const id = response.headers.get('X-Request-Id')
    throw new UploadRequestError(
      `The upload service connection closed while reading the HTTP ${response.status} response during ${action}${id ? ` [Request ${id}]` : ''}.`,
      response.status,
      id ?? undefined,
    )
  }
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    const id = response.headers.get('X-Request-Id') ?? 'unknown'
    throw new UploadRequestError(`The upload service returned HTTP ${response.status} with an unreadable response during ${action}. Request ${id}.`, response.status, id)
  }
  if (!response.ok) {
    const error = (body as { error?: { message?: string; requestId?: string } })?.error
    const id = error?.requestId ?? response.headers.get('X-Request-Id') ?? undefined
    throw new UploadRequestError(`PDF upload service · HTTP ${response.status}: ${error?.message ?? 'Request failed'}${id ? ` [Request ${id}]` : ''}`, response.status, id)
  }
  const result = body as UploadResult
  if (!result.documentId || !result.courseId || !Array.isArray(result.chapters) || !['ready', 'processing', 'failed'].includes(result.status)) {
    throw new UploadRequestError('Upload service returned an invalid document response.')
  }
  if (result.status === 'ready' && (!result.chapters.length || result.chapters.some((chapter) => !chapter.id || !chapter.title))) {
    throw new UploadRequestError('The saved document has no valid chapter records.')
  }
  return result
}

async function uploadStatus(key: string): Promise<UploadResult | null> {
  let response: Response
  try {
    response = await authenticatedFetch(`${origin}/api/documents/upload-status?key=${encodeURIComponent(key)}`)
  } catch (error) {
    if (isNetworkError(error)) throw new UploadRequestError(networkMessage('checking the saved upload status', error))
    throw error
  }
  if (response.status === 404) return null
  return readResponse(response, 'checking the saved upload status')
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function failedMessage(result: UploadResult): string {
  const detail = result.processingError?.trim() || 'Document processing failed'
  return `${detail.replace(/\.?$/, '.')} Use Retry upload to run Gemini again on the same saved upload without creating duplicates.`
}

export async function uploadDocument(
  file: File,
  semester: string,
  key: string,
  options: { onStage?: (stage: UploadStage, detail?: string) => void } = {},
): Promise<UploadResult> {
  const stage = options.onStage ?? (() => {})
  stage('authenticating')
  try {
    await ensureAuthenticated(origin)
  } catch (error) {
    throw new UploadRequestError(`Upload session could not be established: ${error instanceof Error ? error.message : 'authentication unavailable'}`)
  }
  const form = new FormData()
  form.append('file', file)
  form.append('semester', semester)
  form.append('courseName', file.name.replace(/\.pdf$/i, ''))
  let result: UploadResult | null = null
  stage('uploading')
  try {
    const response = await authenticatedFetch(`${origin}/api/documents/upload`, {
      method: 'POST', headers: { 'Idempotency-Key': key }, body: form,
    })
    result = await readResponse(response, 'uploading the PDF')
  } catch (error) {
    // A lost response can occur after D1 committed. Only network-level losses
    // are recovered here; explicit HTTP errors are reported with their request id.
    const lost = isNetworkError(error) || (error instanceof UploadRequestError && !error.status)
    if (!lost) throw error
    stage('checking')
    let lastFailure = error instanceof Error ? error.message : 'network error'
    for (let attempt = 0; attempt < 6 && !result; attempt++) {
      await pause(1000)
      try {
        const saved = await uploadStatus(key)
        if (saved) { result = saved; break }
        lastFailure = 'The upload service has no saved record for this upload yet.'
      } catch (statusError) {
        if (statusError instanceof UploadRequestError && statusError.status && statusError.status >= 400 && statusError.status < 500 && statusError.status !== 401) throw statusError
        if (statusError instanceof UploadRequestError && statusError.status === 401) {
          try { await ensureAuthenticated(origin) } catch { /* reported below if polling fails */ }
        }
        lastFailure = statusError instanceof Error ? statusError.message : 'network error'
      }
    }
    if (!result) {
      throw new UploadRequestError(`The upload response was lost (${lastFailure}) and the saved upload status could not be confirmed. Use Retry upload to resume the same upload without creating duplicates.`)
    }
  }

  if (result.status === 'processing') stage('generating', 'The PDF is saved. Gemini is generating chapters from the extracted pages. This can take up to a minute…')
  let transientFailures = 0
  for (let attempt = 0; result.status === 'processing' && attempt < MAX_STATUS_POLLS; attempt++) {
    await pause(STATUS_POLL_MS)
    stage('generating', `Gemini chapter generation is still running. Saved upload check ${attempt + 1} of ${MAX_STATUS_POLLS}…`)
    try {
      const next = await uploadStatus(key)
      if (!next) throw new UploadRequestError('The saved upload record was not found yet.')
      result = next
      transientFailures = 0
    } catch (error) {
      if (error instanceof UploadRequestError && error.status === 401) {
        try { await ensureAuthenticated(origin) } catch { /* retry on next poll */ }
      } else if (error instanceof UploadRequestError && error.status && error.status >= 400 && error.status < 500) {
        throw error
      }
      transientFailures += 1
      if (transientFailures >= MAX_TRANSIENT_FAILURES) {
        const detail = error instanceof Error ? error.message : 'network error'
        throw new UploadRequestError(`Saved upload check failed ${transientFailures} times in a row: ${detail} The chapters may already be saved in D1. Use Retry upload with the same upload to check again.`)
      }
    }
  }
  if (result.status === 'failed') throw new UploadRequestError(failedMessage(result))
  if (result.status !== 'ready') {
    throw new UploadRequestError('Gemini chapter generation is still running after two minutes. The upload is saved. Use Retry upload to check the same upload without creating duplicates.')
  }
  return result
}
