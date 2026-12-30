import { authenticatedFetch, ensureAuthenticated } from './auth'

export type UploadedChapter = { id: string; title: string; summary: string; order: number }
export type UploadResult = { documentId: string; courseId: string; status: string; chapters: UploadedChapter[]; processingError?: string | null }

const origin = (import.meta.env.VITE_GEMINI_BACKEND_URL ?? '').replace(/\/$/, '')

async function readResponse(response: Response): Promise<UploadResult> {
  const text = await response.text()
  let body: unknown
  try { body = JSON.parse(text) } catch {
    throw new Error(`Upload service returned HTTP ${response.status} with an unreadable response. Request ${response.headers.get('X-Request-Id') ?? 'unknown'}.`)
  }
  if (!response.ok) {
    const error = (body as { error?: { message?: string; requestId?: string } })?.error
    const id = error?.requestId ?? response.headers.get('X-Request-Id')
    throw new Error(`PDF upload service · HTTP ${response.status}: ${error?.message ?? 'Request failed'}${id ? ` [Request ${id}]` : ''}`)
  }
  const result = body as UploadResult
  if (!result.documentId || !result.courseId || !Array.isArray(result.chapters) || !['ready', 'processing', 'failed'].includes(result.status)) {
    throw new Error('Upload service returned an invalid document response.')
  }
  if (result.status === 'ready' && (!result.chapters.length || result.chapters.some((chapter) => !chapter.id || !chapter.title))) {
    throw new Error('The saved document has no valid chapter records.')
  }
  return result
}

async function uploadStatus(key: string): Promise<UploadResult | null> {
  const response = await authenticatedFetch(`${origin}/api/documents/upload-status?key=${encodeURIComponent(key)}`)
  if (response.status === 404) return null
  return readResponse(response)
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export async function uploadDocument(file: File, semester: string, key: string): Promise<UploadResult> {
  try { await ensureAuthenticated(origin) } catch (error) {
    throw new Error(`Upload session could not be established: ${error instanceof Error ? error.message : 'authentication unavailable'}`)
  }
  const form = new FormData()
  form.append('file', file)
  form.append('semester', semester)
  form.append('courseName', file.name.replace(/\.pdf$/i, ''))
  let result: UploadResult | null = null
  try {
    const response = await authenticatedFetch(`${origin}/api/documents/upload`, {
      method: 'POST', headers: { 'Idempotency-Key': key }, body: form,
    })
    result = await readResponse(response)
  } catch (error) {
    // A lost response can occur after D1 committed. Recover by the same key.
    if (!(error instanceof TypeError)) throw error
    for (let attempt = 0; attempt < 5; attempt++) {
      await pause(1000)
      try { result = await uploadStatus(key) } catch { continue }
      if (result) break
    }
    if (!result) throw new Error('The upload response was lost and no saved result was found. Retry to resume the same upload.')
  }
  for (let attempt = 0; result?.status === 'processing' && attempt < 45; attempt++) {
    await pause(2000)
    result = await uploadStatus(key)
  }
  if (!result || result.status !== 'ready') {
    throw new Error(result?.status === 'failed' ? `${result.processingError ?? 'Document processing failed'}. Retry this upload.` : 'Generation is still processing. Retry to check the same upload.')
  }
  return result
}
