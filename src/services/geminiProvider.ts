import type { LearningContext, LearningProvider, LearningStage, LearningNextAction } from './learningProvider'
import { authenticatedFetch, ensureAuthenticated } from './auth'

export type LearningEvaluation = {
  stage: LearningStage | 'delayed_retention'
  status: 'pending' | 'successful' | 'failed'
  score: number | null
  feedback: string
  misconceptions: string[]
  evidence: string[]
  confidence: number | null
  nextAction?: LearningNextAction
  revisionConcepts?: string[]
}

export type LearningResponse = {
  sessionId: string
  turnId: string
  text: string
  strategy?: string
  evaluation: LearningEvaluation
  modelVersion: string
}

export type AdaptiveState = {
  completionStatus: 'not_started' | 'in_progress' | 'completed'
  foundational: boolean
  masteryStatus: 'not_mastered' | 'needs_revision' | 'mastered'
  supportAttempts: number
  checkpointAttempts: number
  checkpointPassed: boolean
  lastNextAction: LearningNextAction
  misconceptions: string[]
}

export const EMPTY_ADAPTIVE_STATE: AdaptiveState = {
  completionStatus: 'not_started', foundational: false, masteryStatus: 'not_mastered',
  supportAttempts: 0, checkpointAttempts: 0, checkpointPassed: false, lastNextAction: 'continue', misconceptions: [],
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
  adaptive?: AdaptiveState
}

function backendUrl(endpoint: string): string {
  const configured = import.meta.env.VITE_GEMINI_BACKEND_URL
  if (!configured) return endpoint
  return `${configured.replace(/\/$/, '')}${endpoint}`
}

async function safeFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await authenticatedFetch(input, init)
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Could not reach the learning service at ${import.meta.env.VITE_GEMINI_BACKEND_URL ?? 'the configured backend'} (browser network error: ${error.message}). Check your connection and try again.`)
    }
    throw error
  }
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

export type AdaptiveLearningProvider = LearningProvider & {
  getSupportExplanation(context: LearningContext, idempotencyKey?: string): Promise<LearningResponse>
  submitCheckpoint(context: LearningContext, answer: string, idempotencyKey?: string): Promise<LearningResponse>
}

export function createGeminiProvider(endpoint = '/api/learning', options: { mode?: 'practice' | 'prove_it'; sessionId?: string | null } = {}): AdaptiveLearningProvider {
  const request = async (operation: string, payload: Record<string, unknown>): Promise<LearningResponse> => {
    await ensureAuthenticated(import.meta.env.VITE_GEMINI_BACKEND_URL ?? '')
    const idempotencyKey = typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey : crypto.randomUUID()
    const requestPayload = { ...payload }
    delete requestPayload.idempotencyKey
    const response = await safeFetch(backendUrl(endpoint), {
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
    getSupportExplanation: (context, idempotencyKey) => request('support_explanation', {
      message: 'I am still stuck on this concept. Please explain it in a different way and give me one small basic checkpoint question.',
      chapterId: context.chapter.id,
      stage: context.stage,
      context,
      idempotencyKey,
    }),
    submitCheckpoint: (context, answer, idempotencyKey) => request('checkpoint', {
      attempt: answer,
      chapterId: context.chapter.id,
      stage: context.stage,
      context,
      idempotencyKey,
    }),
  }
}

export async function getSavedLearningSession(chapterId: string, mode: 'practice' | 'prove_it' = 'practice', endpoint = '/api/learning/session'): Promise<SavedLearningSession> {
  await ensureAuthenticated(import.meta.env.VITE_GEMINI_BACKEND_URL ?? '')
  const response = await safeFetch(`${backendUrl(endpoint)}?chapterId=${encodeURIComponent(chapterId)}&mode=${mode}`)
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
  await ensureAuthenticated(import.meta.env.VITE_GEMINI_BACKEND_URL ?? '')
  const form = new FormData()
  form.append('file', file)
  const response = await authenticatedFetch(backendUrl(endpoint), { method: 'POST', body: form })
  if (!response.ok) throw new Error(`Material analysis failed (${response.status})`)
  return response.json() as Promise<GeminiDocumentAnalysis>
}

export function isGeminiProviderConfigured(): boolean {
  return Boolean(import.meta.env.VITE_GEMINI_BACKEND_URL)
}

export type GeminiProviderStatus = {
  provider: 'gemini'
  configured: boolean
  model: string
  reachable: boolean
  message?: string
}

/**
 * Asks the Worker whether its server-side Gemini key is configured.
 * A provider is never shown as ready from a frontend flag alone.
 */
export async function getGeminiProviderStatus(): Promise<GeminiProviderStatus> {
  try {
    const response = await fetch(backendUrl('/api/provider/status'))
    if (!response.ok) {
      return { provider: 'gemini', configured: false, model: '', reachable: false, message: `The provider status check failed (HTTP ${response.status}).` }
    }
    const data = await response.json() as { provider?: unknown; configured?: unknown; model?: unknown }
    return {
      provider: 'gemini',
      configured: data.configured === true,
      model: typeof data.model === 'string' ? data.model : '',
      reachable: true,
    }
  } catch {
    return { provider: 'gemini', configured: false, model: '', reachable: false, message: 'The learning service could not be reached.' }
  }
}

export type { LearningContext }
