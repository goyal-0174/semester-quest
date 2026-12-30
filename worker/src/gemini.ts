import { fetchGeminiWithRetry } from './geminiTransport'

export type GeminiEvaluation = {
  stage: 'recall' | 'teach_back' | 'application' | 'delayed_retention'
  status: 'pending' | 'successful' | 'failed'
  score: number | null
  feedback: string
  misconceptions: string[]
  evidence: string[]
  confidence: number | null
}

export type GeminiLearningResult = {
  text: string
  evaluation: GeminiEvaluation
  modelVersion: string
}

export type GeminiRequest = {
  operation: 'tutor_response' | 'generate_prompt' | 'progressive_hint'
  message?: string
  attempt?: string
  stage: GeminiEvaluation['stage']
  context: {
    subject?: unknown
    chapter?: unknown
    selectedSources?: unknown
    previousAttempts?: unknown
    learningHistory?: unknown
    knowledgeState?: unknown
  }
  groundedChapter?: {
    id: string
    title: string
    summary: string
    learningObjective: string
    chunks: Array<{ pageStart: number | null; pageEnd: number | null; text: string }>
  }
}

export class GeminiError extends Error {
  constructor(public readonly code: 'MISSING_SECRET' | 'UPSTREAM_ERROR' | 'TIMEOUT' | 'MALFORMED_RESPONSE', message: string) {
    super(message)
    this.name = 'GeminiError'
  }
}

export const GEMINI_MODEL = 'gemini-3.5-flash-lite'

const responseSchema = {
  type: 'object',
  properties: {
    text: { type: 'string' },
    evaluation: {
      type: 'object',
      properties: {
        stage: { type: 'string', enum: ['recall', 'teach_back', 'application', 'delayed_retention'] },
        status: { type: 'string', enum: ['pending', 'successful', 'failed'] },
        score: { type: ['integer', 'null'] },
        feedback: { type: 'string' },
        misconceptions: { type: 'array', items: { type: 'string' } },
        evidence: { type: 'array', items: { type: 'string' } },
        confidence: { type: ['number', 'null'] },
      },
      required: ['stage', 'status', 'score', 'feedback', 'misconceptions', 'evidence', 'confidence'],
    },
  },
  required: ['text', 'evaluation'],
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseResult(payload: unknown, model: string): GeminiLearningResult {
  if (!isRecord(payload) || typeof payload.text !== 'string' || !isRecord(payload.evaluation)) {
    throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned an invalid structured response')
  }
  const evaluation = payload.evaluation
  const validStages = ['recall', 'teach_back', 'application', 'delayed_retention']
  const validStatuses = ['pending', 'successful', 'failed']
  if (!validStages.includes(String(evaluation.stage)) || !validStatuses.includes(String(evaluation.status))) {
    throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned an invalid evaluation')
  }
  if (typeof evaluation.feedback !== 'string' || !Array.isArray(evaluation.misconceptions) || !Array.isArray(evaluation.evidence)) {
    throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned an incomplete evaluation')
  }
  const score = evaluation.score === undefined ? null : evaluation.score
  const confidence = evaluation.confidence === undefined ? null : evaluation.confidence
  if (score !== null && (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 100)) throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned an invalid score')
  if (confidence !== null && (typeof confidence !== 'number' || confidence < 0 || confidence > 1)) throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned invalid confidence')
  return {
    text: payload.text,
    evaluation: {
      stage: evaluation.stage as GeminiEvaluation['stage'],
      status: evaluation.status as GeminiEvaluation['status'],
      score: score as number | null,
      feedback: evaluation.feedback,
      misconceptions: evaluation.misconceptions.filter((item): item is string => typeof item === 'string'),
      evidence: evaluation.evidence.filter((item): item is string => typeof item === 'string'),
      confidence: confidence as number | null,
    },
    modelVersion: model,
  }
}

function buildPrompt(input: GeminiRequest): string {
  const grounding = input.groundedChapter
    ? `Authoritative chapter material (use only this material for factual claims):\n${JSON.stringify(input.groundedChapter)}`
    : 'No chapter material was found. Do not invent source-specific facts; ask the learner to provide or select a chapter.'
  const task = input.operation === 'generate_prompt'
    ? 'Generate one source-grounded prompt for the requested learning stage.'
    : input.operation === 'progressive_hint'
      ? 'Give a progressive hint. Do not reveal the final answer and do not skip the learner\'s reasoning step.'
      : 'Respond as an adaptive tutor. Address the learner\'s attempt, identify the next useful step, and preserve productive difficulty.'
  return [
    'You are Semester Quest, an evidence-first learning tutor.',
    task,
    'Adapt to the requested stage. Require retrieval before explanation, use teach-back for conceptual understanding, and use transfer/application for novel cases.',
    'Evaluate only the learner evidence actually present. Never claim mastery from an unanswered prompt.',
    'Return JSON matching the supplied schema. Keep text concise but useful.',
    `Request: ${JSON.stringify({ operation: input.operation, stage: input.stage, message: input.message ?? '', attempt: input.attempt ?? '', context: input.context })}`,
    grounding,
  ].join('\n\n')
}

export async function callGemini(input: GeminiRequest, apiKey: string | undefined, fetchImpl: typeof fetch = fetch, timeoutMs = 15_000): Promise<GeminiLearningResult> {
  if (!apiKey) throw new GeminiError('MISSING_SECRET', 'Gemini service is not configured')
  const model = GEMINI_MODEL
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchGeminiWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Follow the tutoring policy and output schema exactly.' }] },
        contents: [{ role: 'user', parts: [{ text: buildPrompt(input) }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 900, responseMimeType: 'application/json', responseJsonSchema: responseSchema },
      }),
      signal: controller.signal,
    }, fetchImpl)
    if (!response.ok) throw new GeminiError('UPSTREAM_ERROR', `Gemini upstream request failed (${response.status})`)
    let body: unknown
    try { body = await response.json() } catch { throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned invalid JSON') }
    const candidate = isRecord(body) && Array.isArray(body.candidates) ? body.candidates[0] : undefined
    const parts = isRecord(candidate) && isRecord(candidate.content) && Array.isArray(candidate.content.parts) ? candidate.content.parts : []
    const text = isRecord(parts[0]) && typeof parts[0].text === 'string' ? parts[0].text : null
    if (!text) throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned no text candidate')
    let structured: unknown
    try { structured = JSON.parse(text) } catch { throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned non-JSON tutoring output') }
    return parseResult(structured, model)
  } catch (error) {
    if (error instanceof GeminiError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') throw new GeminiError('TIMEOUT', 'Gemini request timed out')
    if (error instanceof Error && error.name === 'AbortError') throw new GeminiError('TIMEOUT', 'Gemini request timed out')
    throw new GeminiError('UPSTREAM_ERROR', 'Gemini request could not be completed')
  } finally {
    clearTimeout(timeout)
  }
}

export { buildPrompt }
