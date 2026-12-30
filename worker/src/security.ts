export const MAX_DISPLAY_NAME_LENGTH = 80
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

export interface SessionPrincipal {
  userId: string
  sessionId: string
  displayName: string
  expiresAt: string
}

export interface SessionRow {
  session_id: string
  user_id: string
  display_name: string
  expires_at: string
  revoked_at: string | null
}

export function normalizeDisplayName(value: unknown): string {
  if (value === undefined || value === null || value === '') return 'Guest Learner'
  if (typeof value !== 'string') throw new Error('displayName must be a string')
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (!normalized || normalized.length > MAX_DISPLAY_NAME_LENGTH) {
    throw new Error(`displayName must be between 1 and ${MAX_DISPLAY_NAME_LENGTH} characters`)
  }
  return normalized
}

export function assertOwnedRecord(principal: SessionPrincipal, ownerId: string | null | undefined): void {
  if (!ownerId || ownerId !== principal.userId) throw new Error('Record is not owned by the current session')
}

export function isActiveSession(row: SessionRow | null, now = new Date()): boolean {
  if (!row || row.revoked_at) return false
  return new Date(row.expires_at).getTime() > now.getTime()
}

export function getCookie(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get('Cookie')
  if (!cookieHeader) return null
  for (const cookie of cookieHeader.split(';')) {
    const [key, ...parts] = cookie.trim().split('=')
    if (key === name) return decodeURIComponent(parts.join('='))
  }
  return null
}

export function getBearerToken(request: Request): string | null {
  const value = request.headers.get('Authorization')
  if (!value) return null
  const match = value.match(/^Bearer\s+([^\s]+)$/i)
  return match?.[1] ?? null
}

export async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`
}

export function createSessionToken(): string {
  return `${crypto.randomUUID()}_${crypto.randomUUID()}`
}

export function sessionCookie(token: string, maxAge = SESSION_TTL_SECONDS, crossOrigin = false): string {
  return `sq_demo_session=${encodeURIComponent(token)}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=${crossOrigin ? 'None' : 'Lax'}`
}

export function clearSessionCookie(crossOrigin = false): string {
  return `sq_demo_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=${crossOrigin ? 'None' : 'Lax'}`
}
