import type { SessionPrincipal } from './security'
import { callGemini, GeminiError, type GeminiEvaluation, type GeminiLearningResult, type GeminiNextAction, type GeminiRequest } from './gemini'

export type LearningEnv = {
  DB: D1Database
  GEMINI_API_KEY?: string
}

type LearningBody = Partial<GeminiRequest> & {
  chapterId?: unknown
  sessionId?: unknown
  mode?: unknown
}

type ChapterGroundingRow = {
  id: string
  title: string
  summary: string
  learning_objective: string
  chunk_page_start: number | null
  chunk_page_end: number | null
  chunk_text: string | null
}

type SessionRow = { id: string; mode: 'practice' | 'prove_it'; state: string; current_activity: string }
type SavedTurnRow = { id: string; activity: string; student_text: string | null; assistant_text: string | null; created_at: string; stage: GeminiEvaluation['stage'] | null; status: GeminiEvaluation['status'] | null; score: number | null; feedback: string | null; misconceptions_json: string; evidence_json: string; confidence: number | null; next_action?: string | null; revision_concepts_json?: string | null }
type AdaptiveRow = { completion_status: string; foundational_understanding: number; mastery_status: string; support_attempts: number; checkpoint_attempts: number; checkpoint_passed: number; last_misconception: string; last_next_action: GeminiNextAction }

const operations = new Set<GeminiRequest['operation']>(['tutor_response', 'generate_prompt', 'progressive_hint', 'support_explanation', 'checkpoint'])
const stages = new Set<GeminiEvaluation['stage']>(['recall', 'teach_back', 'application', 'delayed_retention'])
const modes = new Set(['practice', 'prove_it'])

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

function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return []
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [] } catch { return [] }
}

function validateBody(body: LearningBody): GeminiRequest & { chapterId: string; sessionId?: string; mode: 'practice' | 'prove_it' } {
  if (!body || typeof body !== 'object') throw new Error('Request body must be an object')
  if (!operations.has(body.operation as GeminiRequest['operation'])) throw new Error('operation is invalid')
  const operation = body.operation as GeminiRequest['operation']
  const stage = text(body.stage, 'stage', 30, true) as GeminiEvaluation['stage']
  if (!stages.has(stage)) throw new Error('stage is invalid')
  const context = body.context
  if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error('context is required')
  const chapterId = text(body.chapterId, 'chapterId', 160, true)!
  const sessionId = body.sessionId === undefined ? undefined : text(body.sessionId, 'sessionId', 160, true)
  const mode = text(body.mode ?? 'practice', 'mode', 20, true) as 'practice' | 'prove_it'
  if (!modes.has(mode)) throw new Error('mode is invalid')
  const message = text(body.message, 'message', 8_000)
  const attempt = text(body.attempt, 'attempt', 8_000)
  if (operation === 'tutor_response' && !message) throw new Error('message is required for tutor_response')
  if ((operation === 'progressive_hint' || operation === 'checkpoint') && !attempt) throw new Error('attempt is required for this operation')
  const rawContext = context as Record<string, unknown>
  return {
    operation,
    stage,
    message,
    attempt,
    chapterId,
    sessionId,
    mode,
    context: {
      subject: rawContext.subject,
      chapter: rawContext.chapter,
      selectedSources: boundedStringArray(rawContext.selectedSources, 'selectedSources'),
      previousAttempts: boundedStringArray(rawContext.previousAttempts, 'previousAttempts'),
      learningHistory: boundedStringArray(rawContext.learningHistory, 'learningHistory'),
      knowledgeState: rawContext.knowledgeState,
      adaptiveState: rawContext.adaptiveState,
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

async function adaptiveProfile(env: LearningEnv, principal: SessionPrincipal, chapterId: string) {
  const [state, support] = await Promise.all([
    env.DB.prepare('SELECT completion_status, foundational_understanding, mastery_status, support_attempts, checkpoint_attempts, checkpoint_passed, last_misconception, last_next_action FROM chapter_learning_state WHERE user_id = ?1 AND chapter_id = ?2')
      .bind(principal.userId, chapterId).first<AdaptiveRow>(),
    env.DB.prepare("SELECT misconception FROM adaptive_support WHERE user_id = ?1 AND chapter_id = ?2 AND misconception <> '' ORDER BY created_at DESC LIMIT 5")
      .bind(principal.userId, chapterId).all<{ misconception: string }>(),
  ])
  const misconceptions = [...new Set([state?.last_misconception ?? '', ...support.results.map((row) => row.misconception)].filter(Boolean))].slice(0, 5)
  return {
    completionStatus: state?.completion_status ?? 'not_started',
    foundational: state?.foundational_understanding === 1,
    masteryStatus: state?.mastery_status ?? 'not_mastered',
    supportAttempts: state?.support_attempts ?? 0,
    checkpointAttempts: state?.checkpoint_attempts ?? 0,
    checkpointPassed: state?.checkpoint_passed === 1,
    lastNextAction: (state?.last_next_action ?? 'continue') as GeminiNextAction,
    misconceptions,
  }
}

async function getOrCreateSession(env: LearningEnv, principal: SessionPrincipal, chapterId: string, requestedSessionId: string | undefined, mode: 'practice' | 'prove_it') {
  const existing = requestedSessionId
    ? await env.DB.prepare(`SELECT learning_sessions.id, learning_sessions.mode, learning_sessions.state, learning_sessions.current_activity FROM learning_sessions JOIN chapters ON chapters.id = learning_sessions.chapter_id JOIN courses ON courses.id = chapters.course_id JOIN semesters ON semesters.id = courses.semester_id WHERE learning_sessions.id = ?1 AND learning_sessions.user_id = ?2 AND learning_sessions.chapter_id = ?3`).bind(requestedSessionId, principal.userId, chapterId).first<SessionRow>()
    : await env.DB.prepare(`SELECT id, mode, state, current_activity FROM learning_sessions WHERE user_id = ?1 AND chapter_id = ?2 AND mode = ?3 AND state IN ('active', 'needs_revision') ORDER BY last_activity_at DESC LIMIT 1`).bind(principal.userId, chapterId, mode).first<SessionRow>()
  if (existing) return existing
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await env.DB.prepare('INSERT INTO learning_sessions (id, user_id, chapter_id, mode, state, current_activity, started_at, last_activity_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)').bind(id, principal.userId, chapterId, mode, 'active', 'recall', now).run()
  return { id, mode, state: 'active', current_activity: 'recall' } satisfies SessionRow
}

function nextActivityAfter(stage: GeminiEvaluation['stage'], mode: 'practice' | 'prove_it'): string {
  if (mode === 'prove_it') return 'completed'
  if (stage === 'recall') return 'teach_back'
  if (stage === 'teach_back') return 'application'
  return 'completed'
}

export type AdaptiveSummary = Awaited<ReturnType<typeof adaptiveProfile>>

export async function persistResult(env: LearningEnv, principal: SessionPrincipal, request: ReturnType<typeof validateBody>, session: SessionRow, result: GeminiLearningResult, idempotencyKey?: string, adaptive?: AdaptiveSummary) {
  const now = new Date().toISOString()
  const turnId = crypto.randomUUID()
  const evaluationId = crypto.randomUUID()
  const studentText = request.message ?? request.attempt ?? null
  const sourceReferences = result.evaluation.evidence.map((evidence) => ({ evidence }))
  const isSupport = request.operation === 'support_explanation'
  const isCheckpoint = request.operation === 'checkpoint'
  const evaluation = result.evaluation
  const score = evaluation.score
  const passed = evaluation.status === 'successful' && (score ?? 0) >= 60
  const misconception = evaluation.misconceptions[0] ?? ''
  const nextAction: GeminiNextAction = isSupport ? 'basic_checkpoint' : (evaluation.nextAction ?? (evaluation.status === 'failed' ? 'revise' : 'continue'))

  const milestoneNext = nextActivityAfter(request.stage, request.mode)
  const nextActivity = isSupport
    ? session.current_activity
    : isCheckpoint
      ? (passed ? milestoneNext : request.stage)
      : evaluation.status !== 'successful' ? request.stage : milestoneNext
  const nextState = isSupport
    ? session.state
    : isCheckpoint
      ? (passed ? (nextActivity === 'completed' ? 'completed' : 'active') : 'needs_revision')
      : evaluation.status === 'failed' && (score ?? 0) < 60 ? 'needs_revision' : nextActivity === 'completed' ? 'completed' : 'active'

  const completionStatus = request.mode === 'prove_it' && passed
    ? 'completed'
    : evaluation.status === 'successful' && (request.stage === 'application' || request.mode === 'prove_it')
      ? 'completed'
      : 'in_progress'
  const foundational = passed ? 1 : 0
  const masteryStatus = request.mode === 'prove_it' && passed
    ? 'mastered'
    : evaluation.status === 'pending'
      ? (adaptive?.masteryStatus === 'mastered' ? 'mastered' : 'not_mastered')
      : evaluation.status === 'failed' || (score !== null && score < 60)
        ? 'needs_revision'
        : (adaptive?.masteryStatus === 'mastered' ? 'mastered' : 'not_mastered')

  const statements: D1PreparedStatement[] = [
    env.DB.prepare('INSERT INTO learning_turns (id, session_id, sequence_number, activity, student_text, assistant_text, source_references_json, created_at) SELECT ?1, ?2, COALESCE(MAX(sequence_number), -1) + 1, ?3, ?4, ?5, ?6, ?7 FROM learning_turns WHERE session_id = ?2')
      .bind(turnId, session.id, isSupport ? 'support_explanation' : isCheckpoint ? 'checkpoint' : request.stage, studentText, result.text, JSON.stringify(sourceReferences), now),
    env.DB.prepare('INSERT INTO evaluations (id, session_id, turn_id, stage, status, score, feedback, misconceptions_json, evidence_json, confidence, model_version, prompt_version, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)')
      .bind(evaluationId, session.id, turnId, evaluation.stage, isSupport ? 'pending' : evaluation.status, score, evaluation.feedback, JSON.stringify(evaluation.misconceptions), JSON.stringify(evaluation.evidence), evaluation.confidence, result.modelVersion, 'learning-v2', now),
    env.DB.prepare('UPDATE learning_sessions SET state = ?1, current_activity = ?2, last_activity_at = ?3, completed_at = CASE WHEN ?1 = \'completed\' THEN ?3 ELSE completed_at END WHERE id = ?4 AND user_id = ?5')
      .bind(nextState, nextActivity, now, session.id, principal.userId),
  ]

  if (isSupport) {
    statements.push(
      env.DB.prepare("INSERT INTO adaptive_support (id, user_id, chapter_id, session_id, kind, strategy, gemini_text, student_text, passed, score, misconception, created_at) VALUES (?1, ?2, ?3, ?4, 'explanation', ?5, ?6, ?7, NULL, NULL, ?8, ?9)")
        .bind(crypto.randomUUID(), principal.userId, request.chapterId, session.id, result.strategy ?? '', result.text, studentText, misconception, now),
      env.DB.prepare(`INSERT INTO chapter_learning_state (user_id, chapter_id, completion_status, foundational_understanding, mastery_status, support_attempts, checkpoint_attempts, checkpoint_passed, last_misconception, last_next_action, updated_at)
        VALUES (?1, ?2, 'in_progress', 0, 'not_mastered', 1, 0, 0, ?3, 'basic_checkpoint', ?4)
        ON CONFLICT(user_id, chapter_id) DO UPDATE SET
          support_attempts = support_attempts + 1,
          completion_status = CASE WHEN completion_status = 'not_started' THEN 'in_progress' ELSE completion_status END,
          last_misconception = CASE WHEN excluded.last_misconception <> '' THEN excluded.last_misconception ELSE last_misconception END,
          last_next_action = 'basic_checkpoint',
          updated_at = excluded.updated_at`)
        .bind(principal.userId, request.chapterId, misconception, now),
      env.DB.prepare("UPDATE buildings SET stage = MAX(stage, 1), state = CASE WHEN state = 'dashed_ghost' THEN 'under_construction' ELSE state END, updated_at = ?1 WHERE chapter_id = ?2")
        .bind(now, request.chapterId),
    )
  } else if (isCheckpoint) {
    const checkpointPriority = passed ? 45 : Math.max(40, 100 - (score ?? 0))
    statements.push(
      env.DB.prepare("INSERT INTO adaptive_support (id, user_id, chapter_id, session_id, kind, strategy, gemini_text, student_text, passed, score, misconception, created_at) VALUES (?1, ?2, ?3, ?4, 'checkpoint', '', ?5, ?6, ?7, ?8, ?9, ?10)")
        .bind(crypto.randomUUID(), principal.userId, request.chapterId, session.id, result.text, studentText, passed ? 1 : 0, score, misconception, now),
      env.DB.prepare(`INSERT INTO chapter_learning_state (user_id, chapter_id, completion_status, foundational_understanding, mastery_status, support_attempts, checkpoint_attempts, checkpoint_passed, last_misconception, last_next_action, updated_at)
        VALUES (?1, ?2, ?3, ?4, 'needs_revision', 0, 1, ?4, ?5, ?6, ?7)
        ON CONFLICT(user_id, chapter_id) DO UPDATE SET
          completion_status = CASE WHEN ?3 = 'completed' THEN 'completed' WHEN completion_status = 'completed' THEN 'completed' ELSE excluded.completion_status END,
          foundational_understanding = MAX(foundational_understanding, excluded.foundational_understanding),
          mastery_status = CASE WHEN mastery_status = 'mastered' THEN 'mastered' ELSE 'needs_revision' END,
          checkpoint_attempts = checkpoint_attempts + 1,
          checkpoint_passed = MAX(checkpoint_passed, excluded.checkpoint_passed),
          last_misconception = CASE WHEN excluded.last_misconception <> '' THEN excluded.last_misconception ELSE last_misconception END,
          last_next_action = excluded.last_next_action,
          updated_at = excluded.updated_at`)
        .bind(principal.userId, request.chapterId, completionStatus, foundational, misconception, passed ? 'continue' : 'revise', now),
      env.DB.prepare("INSERT INTO revision_flags (id, user_id, chapter_id, reason, priority, status, created_at) SELECT ?1, ?2, ?3, ?4, ?5, 'open', ?6 WHERE NOT EXISTS (SELECT 1 FROM revision_flags WHERE user_id = ?2 AND chapter_id = ?3 AND status = 'open')")
        .bind(crypto.randomUUID(), principal.userId, request.chapterId, passed ? 'Basic checkpoint passed. Continue, but review this concept again later.' : (evaluation.feedback || 'Basic checkpoint needs another attempt.'), checkpointPriority, now),
      env.DB.prepare(`UPDATE buildings SET
          stage = CASE WHEN ?1 = 1 THEN MAX(stage, 1) ELSE stage END,
          state = CASE WHEN state = 'dashed_ghost' THEN 'under_construction' ELSE state END,
          needs_revision = 1, revision_priority = ?2, recommended_activity = ?3, updated_at = ?4
        WHERE chapter_id = ?5`)
        .bind(passed ? 1 : 0, checkpointPriority, passed ? 'Continue, then revisit this concept later.' : 'Review the alternative explanation and retry the basic checkpoint.', now, request.chapterId),
    )
  }

  if (!isSupport && !isCheckpoint && score !== null) {
    statements.push(env.DB.prepare('INSERT INTO learning_evidence (id, user_id, chapter_id, session_id, evidence_type, score, confidence, demonstrated, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)').bind(crypto.randomUUID(), principal.userId, request.chapterId, session.id, evaluation.stage, score, evaluation.confidence, evaluation.status === 'successful' ? 1 : 0, now))
    if (evaluation.status === 'failed' || score < 60) {
      statements.push(env.DB.prepare('INSERT INTO revision_flags (id, user_id, chapter_id, reason, priority, status, created_at) SELECT ?1, ?2, ?3, ?4, ?5, \'open\', ?6 WHERE NOT EXISTS (SELECT 1 FROM revision_flags WHERE user_id = ?2 AND chapter_id = ?3 AND status = \'open\')').bind(crypto.randomUUID(), principal.userId, request.chapterId, evaluation.feedback || 'Additional retrieval practice is recommended.', Math.max(40, 100 - score), now))
    } else if (evaluation.status === 'successful') {
      statements.push(env.DB.prepare('UPDATE revision_flags SET status = \'cleared\', cleared_at = ?1 WHERE user_id = ?2 AND chapter_id = ?3 AND status = \'open\'').bind(now, principal.userId, request.chapterId))
    }
    statements.push(env.DB.prepare(`INSERT INTO chapter_learning_state (user_id, chapter_id, completion_status, foundational_understanding, mastery_status, support_attempts, checkpoint_attempts, checkpoint_passed, last_misconception, last_next_action, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, 0, ?6, ?7, ?8)
      ON CONFLICT(user_id, chapter_id) DO UPDATE SET
        completion_status = CASE WHEN ?3 = 'completed' THEN 'completed' WHEN completion_status = 'completed' THEN 'completed' ELSE excluded.completion_status END,
        foundational_understanding = MAX(foundational_understanding, excluded.foundational_understanding),
        mastery_status = CASE WHEN excluded.mastery_status = 'mastered' THEN 'mastered' WHEN excluded.mastery_status = 'needs_revision' THEN 'needs_revision' ELSE mastery_status END,
        last_misconception = CASE WHEN excluded.last_misconception <> '' THEN excluded.last_misconception ELSE last_misconception END,
        last_next_action = excluded.last_next_action,
        updated_at = excluded.updated_at`)
      .bind(principal.userId, request.chapterId, completionStatus, foundational, masteryStatus, misconception, nextAction, now))
    if (request.operation === 'tutor_response' && evaluation.status !== 'pending') {
      const failed = evaluation.status === 'failed'
      const stage = request.mode === 'prove_it' ? 5 : request.stage === 'recall' ? 2 : request.stage === 'teach_back' ? 3 : 4
      statements.push(env.DB.prepare(`UPDATE buildings SET stage = MAX(stage, ?1),
        state = CASE WHEN ?2 = 1 THEN 'fading' WHEN ?3 = 1 THEN 'solid'
          WHEN state = 'solid' THEN state ELSE 'under_construction' END,
        needs_revision = ?2, revision_priority = ?4, recommended_activity = ?5, updated_at = ?6
        WHERE chapter_id = ?7`)
        .bind(failed ? 0 : stage, failed ? 1 : 0, !failed && request.mode === 'prove_it' ? 1 : 0,
          failed ? Math.max(40, 100 - score) : 15,
          failed ? 'Review the feedback and try again.' : 'Continue with the next learning activity.', now, request.chapterId))
    }
  }

  const response = { sessionId: session.id, turnId, text: result.text, strategy: result.strategy ?? '', evaluation, modelVersion: result.modelVersion }
  if (idempotencyKey) statements.push(env.DB.prepare('INSERT INTO idempotency_keys (user_id, operation, key, response_status, response_body, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(principal.userId, 'learning', idempotencyKey, 200, JSON.stringify(response), now))
  await env.DB.batch(statements)
  return response
}

export async function handleLearning(body: unknown, env: LearningEnv, principal: SessionPrincipal, idempotencyKey?: string, fetchImpl: typeof fetch = fetch) {
  if (idempotencyKey) {
    const saved = await env.DB.prepare('SELECT response_body FROM idempotency_keys WHERE user_id = ?1 AND operation = ?2 AND key = ?3').bind(principal.userId, 'learning', idempotencyKey).first<{ response_body: string | null }>()
    if (saved?.response_body) return JSON.parse(saved.response_body) as { sessionId: string; turnId: string; text: string; strategy?: string; evaluation: GeminiEvaluation; modelVersion: string }
  }
  const request = validateBody(body as LearningBody)
  const groundedChapter = await chapterGrounding(env, principal, request.chapterId)
  const adaptive = await adaptiveProfile(env, principal, request.chapterId)
  const session = await getOrCreateSession(env, principal, request.chapterId, request.sessionId, request.mode)
  const result = await callGemini({ ...request, context: { ...request.context, adaptiveState: adaptive }, groundedChapter }, env.GEMINI_API_KEY, fetchImpl)
  return persistResult(env, principal, request, session, result, idempotencyKey, adaptive)
}

export async function getLearningSession(env: LearningEnv, principal: SessionPrincipal, chapterId: string, mode: 'practice' | 'prove_it') {
  const session = await env.DB.prepare(`SELECT id, mode, state, current_activity FROM learning_sessions WHERE user_id = ?1 AND chapter_id = ?2 AND mode = ?3 ORDER BY last_activity_at DESC LIMIT 1`).bind(principal.userId, chapterId, mode).first<SessionRow>()
  const adaptive = await adaptiveProfile(env, principal, chapterId)
  if (!session) return { sessionId: null, state: 'new', currentActivity: 'recall', turns: [], adaptive }
  const rows = await env.DB.prepare(`SELECT learning_turns.id, learning_turns.activity, learning_turns.student_text, learning_turns.assistant_text, learning_turns.created_at, evaluations.stage, evaluations.status, evaluations.score, evaluations.feedback, evaluations.misconceptions_json, evaluations.evidence_json, evaluations.confidence FROM learning_turns LEFT JOIN evaluations ON evaluations.turn_id = learning_turns.id WHERE learning_turns.session_id = ?1 ORDER BY learning_turns.sequence_number ASC`).bind(session.id).all<SavedTurnRow>()
  return {
    sessionId: session.id,
    state: session.state,
    currentActivity: session.current_activity,
    adaptive,
    turns: rows.results.map((row) => ({ id: row.id, activity: row.activity, studentText: row.student_text, assistantText: row.assistant_text, createdAt: row.created_at, evaluation: row.stage ? { stage: row.stage, status: row.status, score: row.score, feedback: row.feedback ?? '', misconceptions: parseJsonArray(row.misconceptions_json), evidence: parseJsonArray(row.evidence_json), confidence: row.confidence, nextAction: 'continue', revisionConcepts: [] } : null })),
  }
}

export function learningError(error: unknown): { code: 'BAD_REQUEST' | 'NOT_FOUND' | 'INTERNAL_ERROR'; message: string; status: number } {
  if (error instanceof GeminiError) {
    if (error.code === 'MISSING_SECRET') return { code: 'INTERNAL_ERROR', message: 'Learning service is not configured', status: 500 }
    if (error.code === 'TIMEOUT') return { code: 'INTERNAL_ERROR', message: 'Learning service timed out', status: 504 }
    return { code: 'INTERNAL_ERROR', message: 'Learning service returned an invalid response', status: 502 }
  }
  const message = error instanceof Error ? error.message : 'Request could not be completed'
  if (/Chapter not found|Learning session not found/.test(message)) return { code: 'NOT_FOUND', message, status: 404 }
  return { code: 'BAD_REQUEST', message, status: 400 }
}
