import type { SessionPrincipal } from './security'
import { callGemini, GeminiError, type GeminiEvaluation, type GeminiRequest } from './gemini'

export type LearningEnv = {
  DB: D1Database
  GEMINI_API_KEY?: string
}

type LearningBody = Partial<GeminiRequest> & { chapterId?: unknown }

type ChapterGroundingRow = {
  id: string
  title: string
  summary: string
  learning_objective: string
  chunk_page_start: number | null
  chunk_page_end: number | null
  chunk_text: string | null
}

const operations = new Set<GeminiRequest['operation']>(['tutor_response', 'generate_prompt', 'progressive_hint'])
const stages = new Set<GeminiEvaluation['stage']>(['recall', 'teach_back', 'application', 'delayed_retention'])

function text(value: unknown, field: string, max: number, required = false): string | undefined {
  if (value === undefined || value === null) {
    if (required) throw new Error(`${field} is required`)
    return undefined
  }
  if (typeof value !== 'string') throw new Error(`${field} must be a string`)
  const result = value.trim()
  if (required && !result) throw new Error(`${field} is required`)
  if (result.length > max) throw new Error(`${field} exceeds ${max} characters`)
  return result
}

function boundedStringArray(value: unknown, field: string): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 20) throw new Error(`${field} must be an array of at most 20 strings`)
  return value.map((item) => text(item, field, 2_000, true)!).filter(Boolean)
}

function validateBody(body: LearningBody): GeminiRequest & { chapterId?: string } {
  if (!body || typeof body !== 'object') throw new Error('Request body must be an object')
  if (!operations.has(body.operation as GeminiRequest['operation'])) throw new Error('operation is invalid')
  const operation = body.operation as GeminiRequest['operation']
  const stage = text(body.stage, 'stage', 30, true) as GeminiEvaluation['stage']
  if (!stages.has(stage)) throw new Error('stage is invalid')
  const context = body.context
  if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error('context is required')
  const chapterId = body.chapterId === undefined ? undefined : text(body.chapterId, 'chapterId', 160, true)
  const message = text(body.message, 'message', 8_000)
  const attempt = text(body.attempt, 'attempt', 8_000)
  if (operation === 'tutor_response' && !message) throw new Error('message is required for tutor_response')
  if (operation === 'progressive_hint' && !attempt) throw new Error('attempt is required for progressive_hint')
  const rawContext = context as Record<string, unknown>
  return {
    operation,
    stage,
    message,
    attempt,
    chapterId,
    context: {
      subject: rawContext.subject,
      chapter: rawContext.chapter,
      selectedSources: boundedStringArray(rawContext.selectedSources, 'selectedSources'),
      previousAttempts: boundedStringArray(rawContext.previousAttempts, 'previousAttempts'),
      learningHistory: boundedStringArray(rawContext.learningHistory, 'learningHistory'),
      knowledgeState: rawContext.knowledgeState,
    },
  }
}

async function chapterGrounding(env: LearningEnv, principal: SessionPrincipal, chapterId: string) {
  const rows = await env.DB.prepare(
    `SELECT chapters.id, chapters.title, chapters.summary, chapters.learning_objective,
            document_chunks.page_start AS chunk_page_start,
            document_chunks.page_end AS chunk_page_end,
            document_chunks.text AS chunk_text
       FROM chapters
       JOIN courses ON courses.id = chapters.course_id
       JOIN semesters ON semesters.id = courses.semester_id
       LEFT JOIN document_chunks ON document_chunks.chapter_id = chapters.id
      WHERE chapters.id = ?1 AND semesters.user_id = ?2
      ORDER BY document_chunks.sequence_number ASC
      LIMIT 20`,
  ).bind(chapterId, principal.userId).all<ChapterGroundingRow>()
  if (!rows.results.length) throw new Error('Chapter not found')
  const first = rows.results[0]
  return {
    id: first.id,
    title: first.title,
    summary: first.summary,
    learningObjective: first.learning_objective,
    chunks: rows.results.filter((row) => row.chunk_text).map((row) => ({ pageStart: row.chunk_page_start, pageEnd: row.chunk_page_end, text: row.chunk_text! })),
  }
}

export async function handleLearning(body: unknown, env: LearningEnv, principal: SessionPrincipal, fetchImpl: typeof fetch = fetch): Promise<{ text: string; evaluation: GeminiEvaluation; modelVersion: string }> {
  const request = validateBody(body as LearningBody)
  const groundedChapter = request.chapterId ? await chapterGrounding(env, principal, request.chapterId) : undefined
  return callGemini({ ...request, groundedChapter }, env.GEMINI_API_KEY, fetchImpl)
}

export function learningError(error: unknown): { code: 'BAD_REQUEST' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'INTERNAL_ERROR'; message: string; status: number } {
  if (error instanceof GeminiError) {
    if (error.code === 'MISSING_SECRET') return { code: 'INTERNAL_ERROR', message: 'Learning service is not configured', status: 500 }
    if (error.code === 'TIMEOUT') return { code: 'INTERNAL_ERROR', message: 'Learning service timed out', status: 504 }
    return { code: 'INTERNAL_ERROR', message: 'Learning service returned an invalid response', status: 502 }
  }
  const message = error instanceof Error ? error.message : 'Request could not be completed'
  if (/Chapter not found/.test(message)) return { code: 'NOT_FOUND', message, status: 404 }
  return { code: 'BAD_REQUEST', message, status: 400 }
}
