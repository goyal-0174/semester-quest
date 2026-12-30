const ACCESS_TOKEN_KEY = 'semester-quest.access-token'

export function getAccessToken(): string | null {
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY)
  } catch {
    return null
  }
}

export function saveAccessToken(token: string): void {
  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, token)
  } catch {
    // The HttpOnly cookie remains available where browser storage is blocked.
  }
}

export function clearAccessToken(): void {
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY)
  } catch {
    // Ignore storage restrictions; the server-side session remains unaffected.
  }
}

export function authenticatedHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init)
  const token = getAccessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return headers
}

export function authenticatedFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  return fetch(input, { ...init, headers: authenticatedHeaders(init.headers), credentials: 'include' })
}

export async function ensureAuthenticated(backendOrigin = ''): Promise<void> {
  const base = backendOrigin.replace(/\/$/, '')
  const session = await authenticatedFetch(`${base}/api/auth/session`)
  if (!session.ok) throw new Error(`Authentication check failed (${session.status})`)
  const data = await session.json() as { authenticated?: boolean }
  if (data.authenticated) return
  const guest = await authenticatedFetch(`${base}/api/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'Guest Learner' }),
  })
  if (!guest.ok) throw new Error(`Guest session could not be created (${guest.status})`)
  const guestBody = await guest.json() as { accessToken?: unknown }
  if (typeof guestBody.accessToken !== 'string' || !guestBody.accessToken) throw new Error('Guest session did not return a valid access token')
  saveAccessToken(guestBody.accessToken)
}
