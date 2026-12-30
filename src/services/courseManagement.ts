import { authenticatedFetch, ensureAuthenticated } from './auth'

const origin = (import.meta.env.VITE_GEMINI_BACKEND_URL ?? '').replace(/\/$/, '')

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: { message?: string } }
    if (body?.error?.message) return body.error.message
  } catch { /* fall through */ }
  if (response.status === 404) return 'This course was not found. Refresh and try again.'
  if (response.status === 401) return 'Your session has expired. Please try again.'
  return `Course request failed (HTTP ${response.status}).`
}

export async function renameCourse(courseId: string, name: string): Promise<{ ok: boolean; courseId: string; name: string }> {
  await ensureAuthenticated(origin)
  let response: Response
  try {
    response = await authenticatedFetch(`${origin}/api/courses/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
  } catch (error) {
    throw new Error(`Could not reach the course service at ${origin || 'the configured backend'} (${error instanceof Error ? error.message : 'network error'}).`)
  }
  if (!response.ok) throw new Error(await readError(response))
  return response.json() as Promise<{ ok: boolean; courseId: string; name: string }>
}

export async function deleteCourse(courseId: string): Promise<{ ok: boolean; courseId: string }> {
  await ensureAuthenticated(origin)
  let response: Response
  try {
    response = await authenticatedFetch(`${origin}/api/courses/${encodeURIComponent(courseId)}`, { method: 'DELETE' })
  } catch (error) {
    throw new Error(`Could not reach the course service at ${origin || 'the configured backend'} (${error instanceof Error ? error.message : 'network error'}).`)
  }
  if (!response.ok) throw new Error(await readError(response))
  return response.json() as Promise<{ ok: boolean; courseId: string }>
}
