import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { handleLearning, getLearningSession } from '../src/learning'

class Statement {
  constructor(readonly db: DatabaseSync, readonly sql: string, readonly values: unknown[] = []) {}
  bind(...values: unknown[]) { return new Statement(this.db, this.sql, values) }
  private args() { return Object.fromEntries(this.values.map((value, index) => [String(index + 1), value])) as Record<string, string | number | null> }
  async first<T>() { return (this.db.prepare(this.sql).get(this.args()) ?? null) as T | null }
  async all<T>() { return { results: this.db.prepare(this.sql).all(this.args()) as T[] } }
  async run() {
    const result = this.db.prepare(this.sql).run(this.args())
    return { meta: { changes: Number(result.changes) } }
  }
}

function binding(db: DatabaseSync) {
  return {
    prepare(sql: string) { return new Statement(db, sql) },
    async batch(statements: Statement[]) {
      db.exec('BEGIN')
      try {
        for (const statement of statements) await statement.run()
        db.exec('COMMIT')
      } catch (error) { db.exec('ROLLBACK'); throw error }
    },
  }
}

async function seededDb() {
  const db = new DatabaseSync(':memory:')
  for (const migration of (await readdir('worker/migrations')).filter((name) => name.endsWith('.sql')).sort()) {
    db.exec(await readFile(`worker/migrations/${migration}`, 'utf8'))
  }
  db.exec("INSERT INTO users VALUES ('u', 'Learner', 'now', 'now')")
  db.exec("INSERT INTO semesters (id, user_id, label, created_at, updated_at) VALUES ('sem', 'u', 'Fall 2026', 'now', 'now')")
  db.exec("INSERT INTO courses (id, semester_id, name, description, created_at, updated_at) VALUES ('course-1', 'sem', 'Statistics', '', 'now', 'now')")
  db.exec("INSERT INTO documents (id, course_id, original_filename, mime_type, processing_status, created_at) VALUES ('doc-1', 'course-1', 'notes.pdf', 'application/pdf', 'ready', 'now')")
  db.exec("INSERT INTO chapters (id, course_id, document_id, title, summary, learning_objective, order_index, created_at) VALUES ('chapter-1', 'course-1', 'doc-1', 'Elasticity', 'Demand response', 'Explain elasticity', 0, 'now')")
  db.exec("INSERT INTO buildings (id, course_id, chapter_id, name, architecture_type, local_position_json, state, stage, revision_priority, needs_revision, recommended_activity, created_at, updated_at) VALUES ('building-1', 'course-1', 'chapter-1', 'Elasticity', 'library', '[0,0,0]', 'dashed_ghost', 0, 0, 0, '', 'now', 'now')")
  db.exec("INSERT INTO document_chunks (id, document_id, chapter_id, section_title, page_start, page_end, text, sequence_number) VALUES ('chunk-1', 'doc-1', 'chapter-1', 'Elasticity', 1, 1, 'Elasticity measures responsiveness of quantity to price.', 0)")
  return db
}

const principal = { userId: 'u', sessionId: 'demo-1', displayName: 'Learner', expiresAt: '2099-01-01T00:00:00.000Z' }
const context = { selectedSources: [], previousAttempts: [], learningHistory: [] }

function geminiReturns(payload: { text: string; strategy?: string; evaluation: Record<string, unknown> }) {
  const calls: string[] = []
  const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    calls.push(String(init?.body ?? ''))
    const structured = { strategy: payload.strategy ?? '', ...payload, evaluation: { misconceptions: [], evidence: [], confidence: 0.8, revisionConcepts: [], ...payload.evaluation } }
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(structured) }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
  return { fetchImpl, calls }
}

test('adaptive flow: failed recall, alternative explanation, basic checkpoint, and later retention mastery', async () => {
  const db = await seededDb()
  const env = { DB: binding(db), GEMINI_API_KEY: 'test-secret' } as never

  try {
    // 1. A failed recall attempt records evidence, a revision flag, and a dynamic profile.
    const failed = geminiReturns({
      text: 'Not quite. Elasticity compares percentage changes, not raw slopes.',
      evaluation: { stage: 'recall', status: 'failed', score: 35, feedback: 'You compared raw changes.', misconceptions: ['Confuses slope with elasticity'], nextAction: 'basic_checkpoint', revisionConcepts: ['percentage change'] },
    })
    await handleLearning({ operation: 'tutor_response', stage: 'recall', chapterId: 'chapter-1', message: 'Elasticity is the slope of the demand curve.', context }, env, principal, undefined, failed.fetchImpl)
    assert.equal((db.prepare("SELECT state FROM learning_sessions WHERE mode = 'practice'").get() as { state: string }).state, 'needs_revision')
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM revision_flags WHERE status = 'open'").get() as { n: number }).n, 1)
    let profile = db.prepare("SELECT * FROM chapter_learning_state WHERE user_id = 'u' AND chapter_id = 'chapter-1'").get() as Record<string, unknown>
    assert.equal(profile.mastery_status, 'needs_revision')
    assert.equal(profile.last_misconception, 'Confuses slope with elasticity')
    assert.equal(profile.last_next_action, 'basic_checkpoint')

    // 2. Gemini is asked for a different explanation and stores it as support, not mastery evidence.
    const support = geminiReturns({
      text: 'Try a smaller idea first: if price rises 10% and quantity falls 20%, demand is elastic. Basic checkpoint: what single ratio does elasticity compare?',
      strategy: 'concrete numerical example',
      evaluation: { stage: 'recall', status: 'pending', score: null, feedback: '', nextAction: 'basic_checkpoint' },
    })
    await handleLearning({ operation: 'support_explanation', stage: 'recall', chapterId: 'chapter-1', message: 'I am stuck.', context }, env, principal, undefined, support.fetchImpl)
    assert.match(support.calls[0], /Different way|different way|DIFFERENT way/)
    assert.match(support.calls[0], /Elasticity measures responsiveness/)
    assert.match(support.calls[0], /adaptiveState/)
    const adaptiveSupport = db.prepare("SELECT kind, strategy, passed FROM adaptive_support ORDER BY created_at").all() as Array<{ kind: string; strategy: string; passed: number | null }>
    assert.equal(adaptiveSupport.length, 1)
    assert.equal(adaptiveSupport[0].kind, 'explanation')
    assert.equal(adaptiveSupport[0].strategy, 'concrete numerical example')
    assert.equal(adaptiveSupport[0].passed, null)
    profile = db.prepare("SELECT * FROM chapter_learning_state WHERE user_id = 'u' AND chapter_id = 'chapter-1'").get() as Record<string, unknown>
    assert.equal(profile.support_attempts, 1)
    assert.equal(profile.foundational_understanding, 0)
    const buildingAfterSupport = db.prepare("SELECT state, stage, needs_revision FROM buildings WHERE chapter_id = 'chapter-1'").get() as { state: string; stage: number; needs_revision: number }
    // A failed attempt marks the building for revision; the support turn starts construction without claiming a milestone.
    assert.equal(buildingAfterSupport.state, 'fading')
    assert.equal(buildingAfterSupport.needs_revision, 1)
    assert.ok(buildingAfterSupport.stage >= 1)

    // 3. Passing the basic checkpoint lets the learner move forward but keeps the revision flag and does not mark mastery.
    const checkpoint = geminiReturns({
      text: 'Yes. You identified the percentage-change ratio. This shows the basic idea. Continue, but review this concept later.',
      evaluation: { stage: 'recall', status: 'successful', score: 78, feedback: 'Basic idea demonstrated.', nextAction: 'continue' },
    })
    await handleLearning({ operation: 'checkpoint', stage: 'recall', chapterId: 'chapter-1', attempt: 'It compares percentage change in quantity with percentage change in price.', context }, env, principal, undefined, checkpoint.fetchImpl)
    const sessionAfterCheckpoint = db.prepare("SELECT state, current_activity FROM learning_sessions WHERE mode = 'practice'").get() as { state: string; current_activity: string }
    assert.equal(sessionAfterCheckpoint.state, 'active')
    assert.equal(sessionAfterCheckpoint.current_activity, 'teach_back')
    profile = db.prepare("SELECT * FROM chapter_learning_state WHERE user_id = 'u' AND chapter_id = 'chapter-1'").get() as Record<string, unknown>
    assert.equal(profile.foundational_understanding, 1)
    assert.equal(profile.checkpoint_passed, 1)
    assert.equal(profile.checkpoint_attempts, 1)
    assert.equal(profile.mastery_status, 'needs_revision')
    assert.equal(profile.completion_status, 'in_progress')
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM revision_flags WHERE status = 'open'").get() as { n: number }).n, 1)
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM learning_evidence WHERE evidence_type = 'recall'").get() as { n: number }).n, 1, 'checkpoint is not stored as full stage mastery evidence')

    // 4. A checkpoint pass never awards mastery; a later delayed Prove It check does.
    const proveIt = geminiReturns({
      text: 'Correct. Demand is elastic because the percentage quantity change is larger.',
      evaluation: { stage: 'application', status: 'successful', score: 91, feedback: 'Retention confirmed.', nextAction: 'continue' },
    })
    await handleLearning({ operation: 'tutor_response', stage: 'application', mode: 'prove_it', chapterId: 'chapter-1', message: 'Quantity changes by a larger percentage than price, so demand is elastic.', context }, env, principal, undefined, proveIt.fetchImpl)
    profile = db.prepare("SELECT * FROM chapter_learning_state WHERE user_id = 'u' AND chapter_id = 'chapter-1'").get() as Record<string, unknown>
    assert.equal(profile.mastery_status, 'mastered')
    assert.equal(profile.completion_status, 'completed')
    const building = db.prepare("SELECT state, stage, needs_revision FROM buildings WHERE chapter_id = 'chapter-1'").get() as { state: string; stage: number; needs_revision: number }
    assert.equal(building.state, 'solid')
    assert.equal(building.stage, 5)
    assert.equal(building.needs_revision, 0)

    // 5. Saved session restore returns the support turns and the adaptive profile.
    const restored = await getLearningSession(env, principal, 'chapter-1', 'practice')
    assert.equal(restored.adaptive.foundational, true)
    assert.equal(restored.adaptive.checkpointPassed, true)
    assert.ok(restored.turns.some((turn) => turn.activity === 'support_explanation'))
    assert.ok(restored.turns.some((turn) => turn.activity === 'checkpoint'))
    assert.ok(restored.adaptive.misconceptions.includes('Confuses slope with elasticity'))
  } finally {
    db.close()
  }
})

test('a checkpoint labelled successful without a passing score is normalized to failed', async () => {
  const db = await seededDb()
  const env = { DB: binding(db), GEMINI_API_KEY: 'test-secret' } as never
  try {
    const lowScore = geminiReturns({
      text: 'Almost. Look at percentage change again.',
      evaluation: { stage: 'recall', status: 'successful', score: 40, feedback: 'Not the core idea yet.', nextAction: 'continue' },
    })
    const result = await handleLearning({ operation: 'checkpoint', stage: 'recall', chapterId: 'chapter-1', attempt: 'Price goes up.', context }, env, principal, undefined, lowScore.fetchImpl)
    assert.equal(result.evaluation.status, 'failed')
    const session = db.prepare("SELECT state, current_activity FROM learning_sessions WHERE mode = 'practice'").get() as { state: string; current_activity: string }
    assert.equal(session.state, 'needs_revision')
    assert.equal(session.current_activity, 'recall')
    const profile = db.prepare("SELECT foundational_understanding, checkpoint_passed, mastery_status FROM chapter_learning_state WHERE user_id = 'u' AND chapter_id = 'chapter-1'").get() as Record<string, unknown>
    assert.equal(profile.foundational_understanding, 0)
    assert.equal(profile.checkpoint_passed, 0)
    assert.equal(profile.mastery_status, 'needs_revision')
  } finally {
    db.close()
  }
})
