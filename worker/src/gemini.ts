import { fetchGeminiWithRetry } from './geminiTransport'

export type GeminiNextAction = 'continue' | 'revise' | 'basic_checkpoint'

export type GeminiEvaluation = {
  stage: 'recall' | 'teach_back' | 'application' | 'delayed_retention'
  status: 'pending' | 'successful' | 'failed'
  score: number | null
  feedback: string
  misconceptions: string[]
  evidence: string[]
  confidence: number | null
  nextAction: GeminiNextAction
  revisionConcepts: string[]
}

export type GeminiLearningResult = {
  text: string
  strategy: string
  evaluation: GeminiEvaluation
  modelVersion: string
}

export type GeminiOperation =
  | 'tutor_response'
  | 'generate_prompt'
  | 'progressive_hint'
  | 'support_explanation'
  | 'checkpoint'

export type GeminiRequest = {
  operation: GeminiOperation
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
    adaptiveState?: unknown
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
    strategy: { type: 'string' },
    evaluation: {
      type: 'object',
      properties: {
        stage: { type: 'string', enum: ['recall', 'teach_back', 'application', 'delayed_retention'] },
        status: { type: 'string', enum: ['pending', 'successful', 'failed'] },
        score: { type: ['integer', 'null'], minimum: 0, maximum: 100 },
        feedback: { type: 'string' },
        misconceptions: { type: 'array', items: { type: 'string' } },
        evidence: { type: 'array', items: { type: 'string' } },
        confidence: { type: ['number', 'null'], minimum: 0, maximum: 1 },
        nextAction: { type: 'string', enum: ['continue', 'revise', 'basic_checkpoint'] },
        revisionConcepts: { type: 'array', items: { type: 'string' } },
      },
      required: ['stage', 'status', 'score', 'feedback', 'misconceptions', 'evidence', 'confidence', 'nextAction', 'revisionConcepts'],
    },
  },
  required: ['text', 'strategy', 'evaluation'],
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const validStages = ['recall', 'teach_back', 'application', 'delayed_retention']
const validStatuses = ['pending', 'successful', 'failed']
const validNextActions = ['continue', 'revise', 'basic_checkpoint']

function parseResult(payload: unknown, model: string): GeminiLearningResult {
  if (!isRecord(payload) || typeof payload.text !== 'string' || !isRecord(payload.evaluation)) {
    throw new GeminiError('MALFORMED_RESPONSE', 'Gemini returned an invalid structured response')
  }
  const evaluation = payload.evaluation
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
  const nextAction = validNextActions.includes(String(evaluation.nextAction)) ? evaluation.nextAction as GeminiNextAction : 'continue'
  const revisionConcepts = Array.isArray(evaluation.revisionConcepts) ? evaluation.revisionConcepts.filter((item): item is string => typeof item === 'string') : []
  return {
    text: payload.text,
    strategy: typeof payload.strategy === 'string' ? payload.strategy : '',
    evaluation: {
      stage: evaluation.stage as GeminiEvaluation['stage'],
      status: evaluation.status as GeminiEvaluation['status'],
      score: score as number | null,
      feedback: evaluation.feedback,
      misconceptions: evaluation.misconceptions.filter((item): item is string => typeof item === 'string'),
      evidence: evaluation.evidence.filter((item): item is string => typeof item === 'string'),
      confidence: confidence as number | null,
      nextAction,
      revisionConcepts,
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
      : input.operation === 'support_explanation'
        ? 'The learner is stuck on this concept after earlier attempts. Explain it a DIFFERENT way from the previous explanations: use a simple concrete numerical example, an everyday analogy, or small numbered steps. Then ask ONE short basic checkpoint question that tests the smallest foundational idea. Do not give the full answer to the original task. Set evaluation.status to "pending", score to null, and nextAction to "basic_checkpoint". Put the short name of the teaching approach in strategy.'
        : input.operation === 'checkpoint'
          ? 'Evaluate ONLY the learner\'s answer to the basic checkpoint question. Score it from 0 to 100. Set evaluation.status to "successful" only when the answer shows minimum foundational understanding and the score is 60 or higher; otherwise set "failed". Give an encouraging, specific next step. Never claim mastery. Set nextAction to "continue" when successful, otherwise "revise".'
          : 'Respond as an adaptive tutor. Address the learner\'s attempt, identify the next useful step, and preserve productive difficulty.'
  return [
    'You are Semester Quest, an evidence-first learning tutor.',
    task,
    'Adapt to the requested stage. Require retrieval before explanation, use teach-back for conceptual understanding, and use transfer/application for novel cases.',
    'Scoring: evaluation.score must be an integer from 0 to 100. A score of 60 or higher means the learner met the stage goal; below 60 means they did not. Never use a 0-to-1 scale.',
    'For tutor_response, always evaluate the learner message present in the request. Set evaluation.status to "successful" or "failed" and give a score; never return "pending" for tutor_response.',
    'For generate_prompt, progressive_hint and support_explanation, set evaluation.status to "pending" and score to null.',
    'Evaluate only the learner evidence actually present. Never claim mastery from an unanswered prompt.',
    'Use the learner profile signals in context (previousAttempts, learningHistory, adaptiveState) to choose the next step. If previousAttempts show repeated difficulty or a misconception repeats, set evaluation.nextAction to "basic_checkpoint". Use "revise" for partial understanding and "continue" for solid understanding. List concepts that need future revision in evaluation.revisionConcepts.',
    'Return JSON matching the supplied schema. Keep text concise but useful.',
    `Request: ${JSON.stringify({ operation: input.operation, stage: input.stage, message: input.message ?? '', attempt: input.attempt ?? '', context: input.context })}`,
    grounding,
  ].join('\n\n')
}

export async function callGemini(input: GeminiRequest, apiKey: string | undefined, fetchImpl: typeof fetch = fetch, timeoutMs = 30_000): Promise<GeminiLearningResult> {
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
    const result = parseResult(structured, model)
    // A checkpoint is only a basic foundation check. Never accept a pass
    // without a passing score, even if the model labels it successful.
    if (input.operation === 'checkpoint' && result.evaluation.status === 'successful' && (result.evaluation.score ?? 0) < 60) {
      result.evaluation.status = 'failed'
      result.evaluation.nextAction = 'revise'
    }
    return result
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
