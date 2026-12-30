import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertOwnedRecord,
  clearSessionCookie,
  getBearerToken,
  getCookie,
  isActiveSession,
  normalizeDisplayName,
  sessionCookie,
  type SessionPrincipal,
  type SessionRow,
} from '../src/security'

const principal: SessionPrincipal = {
  userId: 'user_a',
  sessionId: 'session_a',
  displayName: 'Learner',
  expiresAt: '2099-01-01T00:00:00.000Z',
}

const activeRow: SessionRow = {
  session_id: 'session_a',
  user_id: 'user_a',
  display_name: 'Learner',
  expires_at: '2099-01-01T00:00:00.000Z',
  revoked_at: null,
}

test('normalizes a safe display name and defaults blank guest names', () => {
  assert.equal(normalizeDisplayName(undefined), 'Guest Learner')
  assert.equal(normalizeDisplayName('  Ada   Learner '), 'Ada Learner')
})

test('rejects malformed or oversized display names', () => {
  assert.throws(() => normalizeDisplayName(42), /must be a string/)
  assert.throws(() => normalizeDisplayName('x'.repeat(81)), /between 1 and 80/)
})

test('enforces server-side ownership', () => {
  assert.doesNotThrow(() => assertOwnedRecord(principal, 'user_a'))
  assert.throws(() => assertOwnedRecord(principal, 'user_b'), /not owned/)
  assert.throws(() => assertOwnedRecord(principal, null), /not owned/)
})

test('rejects expired and revoked sessions', () => {
  assert.equal(isActiveSession(activeRow, new Date('2028-01-01T00:00:00.000Z')), true)
  assert.equal(isActiveSession(activeRow, new Date('2100-01-01T00:00:00.000Z')), false)
  assert.equal(isActiveSession({ ...activeRow, revoked_at: '2027-01-01T00:00:00.000Z' }), false)
  assert.equal(isActiveSession(null), false)
})

test('reads and serializes the HttpOnly session cookie', () => {
  const request = new Request('https://example.test', {
    headers: { Cookie: 'theme=light; sq_demo_session=abc%20123' },
  })
  assert.equal(getCookie(request, 'sq_demo_session'), 'abc 123')
  assert.match(sessionCookie('abc 123'), /^sq_demo_session=abc%20123;/)
  assert.match(sessionCookie('abc 123'), /HttpOnly/)
  assert.match(sessionCookie('abc 123'), /Secure/)
  assert.match(sessionCookie('abc 123'), /SameSite=Lax/)
  assert.match(sessionCookie('abc 123', undefined, true), /SameSite=None/)
  assert.match(clearSessionCookie(true), /SameSite=None/)
})

test('reads only a strict bearer authorization token', () => {
  assert.equal(getBearerToken(new Request('https://example.test', { headers: { Authorization: 'Bearer abc123' } })), 'abc123')
  assert.equal(getBearerToken(new Request('https://example.test', { headers: { Authorization: 'Basic abc123' } })), null)
  assert.equal(getBearerToken(new Request('https://example.test', { headers: { Authorization: 'Bearer abc 123' } })), null)
})
