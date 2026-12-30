import type { LearningContext, LearningProvider, LearningStage } from './learningProvider'

export type LearningEvaluation = {
  stage: LearningStage | 'delayed_retention'
  status: 'pending' | 'successful' | 'failed'
  score: number | null
  feedback: string
  misconceptions: string[]
  evidence: string[]
  confidence: number | null
}

export type LearningResponse = {
  sessionId: string
  turnId: string
  text: string
  evaluation: LearningEvaluation
  modelVersion: string
}

type SavedLearningTurn = {
  id: string
  activity: string
  studentText: string | null
  assistantText: string | null
  createdAt: string
  evaluation: LearningEvaluation | null
}

export type SavedLearningSession = {
  sessionId: string | null
  state: string
  currentActivity: string
  turns: SavedLearningTurn[]
}

function backendUrl(endpoint: string): string {
  const configured = import.meta.env.VITE_GEMINI_BACKEND_URL
  if (!configured) return endpoint
  return `${configured.replace(/\/$/, '')}${endpoint}`
}

async function ensureAuthenticated(endpoint: string): Promise<void> {
  const sessionEndpoint = backendUrl('/api/auth/session')
  const session = await fetch(sessionEndpoint, { credentials: 'include' })
  if (!session.ok) throw new Error(`Authentication check failed (${session.status})`)
  const data = await session.json() as { authenticated?: boolean }
  if (data.authenticated) return
  const guest = await fetch(backendUrl('/api/auth/guest'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'Guest Learner' }),
  })
  if (!guest.ok) throw new Error(`Guest session could not be created (${guest.status})`)
  void endpoint
}

function errorMessage(status: number, body: unknown): string {
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const message = (body as { error?: { message?: unknown } }).error?.message
    if (typeof message === 'string') return message
  }
  if (status === 401) return 'Your learning session has expired. Please try again.'
  if (status === 502 || status === 504) return 'Gemini is temporarily unavailable. Your response was not saved.'
  return `Learning request failed (${status})`
}

export function createGeminiProvider(endpoint = '/api/learning', options: { mode?: 'practice' | 'prove_it'; sessionId?: string | null } = {}): LearningProvider {
  const request = async (operation: string, payload: Record<string, unknown>): Promise<LearningResponse> => {
    await ensureAuthenticated(endpoint)
    const idempotencyKey = typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey : crypto.randomUUID()
    const requestPayload = { ...payload }
    delete requestPayload.idempotencyKey
    const response = await fetch(backendUrl(endpoint), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ operation, ...requestPayload, mode: options.mode ?? 'practice', sessionId: options.sessionId ?? undefined }),
    })
    let data: unknown = null
    try { data = await response.json() } catch { /* handled below */ }
    if (!response.ok) throw new Error(errorMessage(response.status, data))
    if (!data || typeof data !== 'object' || typeof (data as { text?: unknown }).text !== 'string' || !(data as { evaluation?: unknown }).evaluation) throw new Error('Learning service returned a malformed response')
    return data as LearningResponse
  }

  return {
    respondToStudent: (message, context, idempotencyKey) => request('tutor_response', { message, chapterId: context.chapter.id, stage: context.stage, context, idempotencyKey }),
    getPrompt: (context) => request('generate_prompt', { chapterId: context.chapter.id, stage: context.stage, context }),
    getProgressiveHint: (context, attempt, idempotencyKey) => request('progressive_hint', { attempt, chapterId: context.chapter.id, stage: context.stage, context, idempotencyKey }),
  }
}

export async function getSavedLearningSession(chapterId: string, mode: 'practice' | 'prove_it' = 'practice', endpoint = '/api/learning/session'): Promise<SavedLearningSession> {
  await ensureAuthenticated(endpoint)
  const response = await fetch(`${backendUrl(endpoint)}?chapterId=${encodeURIComponent(chapterId)}&mode=${mode}`, { credentials: 'include' })
  let data: unknown = null
  try { data = await response.json() } catch { /* handled below */ }
  if (!response.ok) throw new Error(errorMessage(response.status, data))
  return data as SavedLearningSession
}

export type GeminiDocumentAnalysis = {
  title: string
  chapters: Array<{ id: string; title: string; summary: string; order: number }>
  sourceName: string
}

/** The backend endpoint for PDF/book analysis. The UI must show this list for confirmation. */
export async function analyzeMaterial(file: File, endpoint = '/api/analyze-material'): Promise<GeminiDocumentAnalysis> {
  await ensureAuthenticated(endpoint)
  const form = new FormData()
  form.append('file', file)
  const response = await fetch(backendUrl(endpoint), { method: 'POST', credentials: 'include', body: form })
  if (!response.ok) throw new Error(`Material analysis failed (${response.status})`)
  return response.json() as Promise<GeminiDocumentAnalysis>
}

export function isGeminiProviderConfigured(): boolean {
  return Boolean(import.meta.env.VITE_GEMINI_BACKEND_URL)
}

export type { LearningContext }
