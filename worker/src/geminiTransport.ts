const RETRYABLE_STATUSES = new Set([429, 500, 503])
const MAX_RETRIES = 2

function retryAfterMs(value: string | null): number {
  if (!value) return 0
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1_000, 5_000)
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? Math.min(Math.max(0, timestamp - Date.now()), 5_000) : 0
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('aborted', 'AbortError'))
    }, { once: true })
  })
}

export async function fetchGeminiWithRetry(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const response = await fetchImpl(url, init)
    if (response.ok || !RETRYABLE_STATUSES.has(response.status) || attempt === MAX_RETRIES) return response
    const backoff = 250 * (2 ** attempt) + Math.floor(Math.random() * 250)
    await wait(Math.max(backoff, retryAfterMs(response.headers.get('Retry-After'))), init.signal ?? undefined)
  }
  throw new Error('Gemini retry loop ended unexpectedly')
}

export const GEMINI_MAX_RETRIES = MAX_RETRIES
