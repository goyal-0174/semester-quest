import type {
  GuestSessionRequest,
  GuestSessionResponse,
  HealthResponse,
  SessionResponse,
} from '../../shared/contracts'
import {
  assertOwnedRecord,
  clearSessionCookie,
  createId,
  createSessionToken,
  getBearerToken,
  getCookie,
  hashToken,
  isActiveSession,
  normalizeDisplayName,
  SESSION_TTL_SECONDS,
  sessionCookie,
  type SessionPrincipal,
  type SessionRow,
} from './security'
import { getLearningSession, handleLearning, learningError } from './learning'
import { analyzeMaterial, deleteDocument, documentError, DocumentProcessingError, getDocumentFile, getUploadStatus, handleDocumentUpload } from './documents'
import { PdfExtractionError } from './pdf/extractor'
import { getCatalog } from './catalog'
import { CourseManagementError, courseError, deleteCourse, renameCourse } from './courseManagement'
import { GEMINI_MODEL } from './gemini'

export interface Env {
  DB: D1Database
  DOCUMENTS_BUCKET?: R2Bucket
  GEMINI_API_KEY?: string
  FRONTEND_ORIGIN?: string
  ENVIRONMENT?: string
}

const SESSION_COOKIE = 'sq_demo_session'

function requestId(): string {
  return crypto.randomUUID()
}

function json<T>(body: T, init: ResponseInit = {}, id = requestId()): Response {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('X-Request-Id', id)
  return new Response(JSON.stringify(body), { ...init, headers })
}

function errorResponse(
  code: string,
  message: string,
  status: number,
  id: string,
): Response {
  return json({ error: { code, message, requestId: id } }, { status }, id)
}

function corsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers()
  const origin = request.headers.get('Origin')
  if (origin && env.FRONTEND_ORIGIN && origin === env.FRONTEND_ORIGIN) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Credentials', 'true')
    headers.set('Vary', 'Origin')
  }
  headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key')
  headers.set('Access-Control-Allow-Methods', 'DELETE, GET, PATCH, POST, OPTIONS')
  headers.set('Access-Control-Expose-Headers', 'X-Request-Id')
  return headers
}

function isConfiguredCrossOrigin(request: Request, env: Env): boolean {
  return Boolean(env.FRONTEND_ORIGIN && request.headers.get('Origin') === env.FRONTEND_ORIGIN)
}

function withCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers)
  corsHeaders(request, env).forEach((value, key) => headers.set(key, value))
  return new Response(response.body, { status: response.status, headers })
}

async function parseJson<T>(request: Request): Promise<T> {
  const contentType = request.headers.get('Content-Type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) throw new Error('Content-Type must be application/json')
  return await request.json() as T
}

async function currentPrincipal(request: Request, env: Env): Promise<SessionPrincipal | null> {
  const token = getCookie(request, SESSION_COOKIE) ?? getBearerToken(request)
  if (!token) return null
  const tokenHash = await hashToken(token)
  const row = await env.DB.prepare(
    `SELECT demo_sessions.id AS session_id, demo_sessions.user_id, users.display_name,
            demo_sessions.expires_at, demo_sessions.revoked_at
       FROM demo_sessions JOIN users ON users.id = demo_sessions.user_id
      WHERE demo_sessions.token_hash = ?1 LIMIT 1`,
  ).bind(tokenHash).first<SessionRow>()
  if (!isActiveSession(row)) return null
  return {
    userId: row!.user_id,
    sessionId: row!.session_id,
    displayName: row!.display_name,
    expiresAt: row!.expires_at,
  }
}

async function createGuestSession(body: GuestSessionRequest, request: Request, env: Env, id: string): Promise<Response> {
  const displayName = normalizeDisplayName(body?.displayName)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString()
  const userId = createId('user')
  const sessionId = createId('session')
  const token = createSessionToken()
  const tokenHash = await hashToken(token)

  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, display_name, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)')
      .bind(userId, displayName, now.toISOString()),
    env.DB.prepare('INSERT INTO demo_sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(sessionId, userId, tokenHash, expiresAt, now.toISOString()),
  ])

  const response: GuestSessionResponse = {
    accessToken: token,
    user: { id: userId, displayName },
    session: { id: sessionId, expiresAt },
  }
  return json(response, { status: 201, headers: { 'Set-Cookie': sessionCookie(token, SESSION_TTL_SECONDS, isConfiguredCrossOrigin(request, env)) } }, id)
}

async function sessionResponse(request: Request, env: Env, id: string): Promise<Response> {
  const principal = await currentPrincipal(request, env)
  const body: SessionResponse = principal
    ? { authenticated: true, user: { id: principal.userId, displayName: principal.displayName }, session: { id: principal.sessionId, expiresAt: principal.expiresAt } }
    : { authenticated: false }
  return json(body, { status: 200 }, id)
}

async function logout(request: Request, env: Env, id: string): Promise<Response> {
  const token = getCookie(request, SESSION_COOKIE) ?? getBearerToken(request)
  if (token) {
    const tokenHash = await hashToken(token)
    await env.DB.prepare('UPDATE demo_sessions SET revoked_at = ?1 WHERE token_hash = ?2 AND revoked_at IS NULL')
      .bind(new Date().toISOString(), tokenHash).run()
  }
  return json({ ok: true }, { status: 200, headers: { 'Set-Cookie': clearSessionCookie(isConfiguredCrossOrigin(request, env)) } }, id)
}

export function requireOwner(principal: SessionPrincipal | null, ownerId: string | null | undefined): SessionPrincipal {
  if (!principal) throw new Error('Authentication required')
  assertOwnedRecord(principal, ownerId)
  return principal
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const id = requestId()
    try {
      if (request.method === 'OPTIONS') return withCors(new Response(null, { status: 204 }), request, env)
      const url = new URL(request.url)

      if (request.method === 'GET' && url.pathname === '/health') {
        const body: HealthResponse = { ok: true, service: 'semester-quest-api', phase: 'foundation', requestId: id }
        return withCors(json(body, { status: 200 }, id), request, env)
      }

      if (request.method === 'GET' && url.pathname === '/api/provider/status') {
        return withCors(json({ provider: 'gemini', configured: Boolean(env.GEMINI_API_KEY), model: GEMINI_MODEL }, { status: 200 }, id), request, env)
      }

      if (request.method === 'POST' && url.pathname === '/api/auth/guest') {
        const body = await parseJson<GuestSessionRequest>(request)
        return withCors(await createGuestSession(body ?? {}, request, env, id), request, env)
      }

      if (request.method === 'GET' && url.pathname === '/api/auth/session') {
        return withCors(await sessionResponse(request, env, id), request, env)
      }

      if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
        return withCors(await logout(request, env, id), request, env)
      }

      if (request.method === 'POST' && url.pathname === '/api/learning') {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        const body = await parseJson<unknown>(request)
        return withCors(json(await handleLearning(body, env, principal, request.headers.get('Idempotency-Key') ?? undefined), { status: 200 }, id), request, env)
      }

      if (request.method === 'POST' && url.pathname === '/api/documents/upload') {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        const result = await handleDocumentUpload(request, env, principal, request.headers.get('Idempotency-Key') ?? undefined)
        return withCors(json(result, { status: result.status === 'processing' ? 202 : 201 }, id), request, env)
      }

      if (request.method === 'GET' && url.pathname === '/api/documents/upload-status') {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        const key = url.searchParams.get('key')
        if (!key || key.length > 200) return withCors(errorResponse('BAD_REQUEST', 'A valid upload key is required', 400, id), request, env)
        const result = await getUploadStatus(env, principal, key)
        if (!result) return withCors(errorResponse('NOT_FOUND', 'Upload not found', 404, id), request, env)
        return withCors(json(result, { status: 200 }, id), request, env)
      }

      if (request.method === 'POST' && url.pathname === '/api/analyze-material') {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        return withCors(json(await analyzeMaterial(request, env), { status: 200 }, id), request, env)
      }

      if (request.method === 'GET' && url.pathname === '/api/catalog') {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        return withCors(json(await getCatalog(env, principal), { status: 200 }, id), request, env)
      }

      if (request.method === 'GET' && ['/api/semesters', '/api/courses', '/api/documents', '/api/chapters'].includes(url.pathname)) {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        const catalog = await getCatalog(env, principal)
        if (url.pathname === '/api/semesters') return withCors(json({ semesters: catalog.semesters }, { status: 200 }, id), request, env)
        if (url.pathname === '/api/courses') return withCors(json({ courses: catalog.semesters.flatMap((semester) => semester.courses) }, { status: 200 }, id), request, env)
        if (url.pathname === '/api/documents') return withCors(json({ documents: catalog.semesters.flatMap((semester) => semester.courses.flatMap((course) => course.documents)) }, { status: 200 }, id), request, env)
        return withCors(json({ chapters: catalog.semesters.flatMap((semester) => semester.courses.flatMap((course) => course.chapters)) }, { status: 200 }, id), request, env)
      }

      const documentFileMatch = url.pathname.match(/^\/api\/documents\/([^/]+)\/file$/)
      if (request.method === 'GET' && documentFileMatch) {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        const file = await getDocumentFile(env, principal, documentFileMatch[1])
        return withCors(new Response(file.body, { status: 200, headers: { 'Content-Type': file.contentType, 'Content-Disposition': `attachment; filename="${file.filename.replace(/["\\\r\n]/g, '_')}"`, ETag: file.etag } }), request, env)
      }

      const documentMatch = url.pathname.match(/^\/api\/documents\/([^/]+)$/)
      if (request.method === 'DELETE' && documentMatch) {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        return withCors(json(await deleteDocument(env, principal, documentMatch[1]), { status: 200 }, id), request, env)
      }

      const courseMatch = url.pathname.match(/^\/api\/courses\/([^/]+)$/)
      if ((request.method === 'PATCH' || request.method === 'DELETE') && courseMatch) {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        if (request.method === 'PATCH') {
          const body = await parseJson<unknown>(request)
          return withCors(json(await renameCourse(env, principal, decodeURIComponent(courseMatch[1]), body), { status: 200 }, id), request, env)
        }
        return withCors(json(await deleteCourse(env, principal, decodeURIComponent(courseMatch[1])), { status: 200 }, id), request, env)
      }

      if (request.method === 'GET' && url.pathname === '/api/learning/session') {
        const principal = await currentPrincipal(request, env)
        if (!principal) return withCors(errorResponse('UNAUTHORIZED', 'Authentication required', 401, id), request, env)
        const chapterId = url.searchParams.get('chapterId')
        const mode = url.searchParams.get('mode') === 'prove_it' ? 'prove_it' : 'practice'
        if (!chapterId) return withCors(errorResponse('BAD_REQUEST', 'chapterId is required', 400, id), request, env)
        return withCors(json(await getLearningSession(env, principal, chapterId, mode), { status: 200 }, id), request, env)
      }

      return withCors(errorResponse('NOT_FOUND', 'Route not found', 404, id), request, env)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected server error'
      const isCourseError = error instanceof CourseManagementError
      const courseFailure = courseError(error)
      const learningFailure = learningError(error)
      const documentFailure = documentError(error)
      const isDocumentError = error instanceof DocumentProcessingError || error instanceof PdfExtractionError || (error instanceof Error && error.name === 'PdfExtractionError')
      // Validate learning errors before the generic document pattern. Learning
      // errors such as "Chapter not found" contain the word "chapter" and used
      // to be misreported as document processing failures (HTTP 500).
      const isLearningError = !isDocumentError && (/operation is invalid|stage is invalid|context is required|message is required|attempt is required|chapterId|sessionId|mode is invalid|selectedSources|previousAttempts|learningHistory|Chapter not found|Learning session not found|Learning service/i.test(message) || (error instanceof Error && error.name === 'GeminiError'))
      const code = isCourseError ? courseFailure.code : isDocumentError ? documentFailure.code : isLearningError ? learningFailure.code : (/Content-Type|displayName|JSON/i.test(message) ? 'BAD_REQUEST' : 'INTERNAL_ERROR')
      const status = isCourseError ? courseFailure.status : isDocumentError ? documentFailure.status : isLearningError ? learningFailure.status : (code === 'BAD_REQUEST' ? 400 : 500)
      const publicMessage = isCourseError ? courseFailure.message : isDocumentError ? documentFailure.message : isLearningError ? learningFailure.message : (code === 'BAD_REQUEST' ? message : 'Request could not be completed')
      console.error(JSON.stringify({ requestId: id, method: request.method, path: new URL(request.url).pathname, status, code }))
      return withCors(errorResponse(code, publicMessage, status, id), request, env)
    }
  },
}
