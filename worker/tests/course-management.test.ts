import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { CourseManagementError, deleteCourse, renameCourse } from '../src/courseManagement'

class Statement {
  constructor(readonly db: DatabaseSync, readonly sql: string, readonly values: unknown[] = []) {}
  bind(...values: unknown[]) { return new Statement(this.db, this.sql, values) }
  private args() { return Object.fromEntries(this.values.map((value, index) => [String(index + 1), value])) as Record<string, string | number | null> }
  async first<T>() { return (this.db.prepare(this.sql).get(this.args()) ?? null) as T | null }
  async all<T>() { return { results: this.db.prepare(this.sql).all(this.args()) as T[] } }
  async run() { return { meta: { changes: Number(this.db.prepare(this.sql).run(this.args()).changes) } } }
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
  db.exec("INSERT INTO users VALUES ('u1', 'Learner One', 'now', 'now'), ('u2', 'Learner Two', 'now', 'now')")
  db.exec("INSERT INTO semesters (id, user_id, label, created_at, updated_at) VALUES ('s1', 'u1', 'Fall 2026', 'now', 'now'), ('s2', 'u2', 'Fall 2026', 'now', 'now')")
  db.exec("INSERT INTO courses (id, semester_id, name, description, created_at, updated_at) VALUES ('c1', 's1', 'Course One', '', 'now', 'now'), ('c2', 's1', 'Course Two', '', 'now', 'now'), ('c3', 's2', 'Other Learner Course', '', 'now', 'now')")
  for (const [course, chapter, owner] of [['c1', 'ch1', 'u1'], ['c2', 'ch2', 'u1'], ['c3', 'ch3', 'u2']] as const) {
    const short = course
    db.exec(`INSERT INTO documents (id, course_id, original_filename, mime_type, processing_status, created_at) VALUES ('doc-${short}', '${course}', '${short}.pdf', 'application/pdf', 'ready', 'now')`)
    db.exec(`INSERT INTO chapters (id, course_id, document_id, title, summary, learning_objective, order_index, created_at) VALUES ('${chapter}', '${course}', 'doc-${short}', 'Chapter ${short}', '', '', 0, 'now')`)
    db.exec(`INSERT INTO document_chunks (id, document_id, chapter_id, section_title, page_start, page_end, text, sequence_number) VALUES ('chunk-${short}', 'doc-${short}', '${chapter}', 'Section', 1, 1, 'Text ${short}', 0)`)
    db.exec(`INSERT INTO buildings (id, course_id, chapter_id, name, architecture_type, local_position_json, state, stage, revision_priority, needs_revision, recommended_activity, created_at, updated_at) VALUES ('b-${short}', '${course}', '${chapter}', 'Building ${short}', 'library', '[0,0,0]', 'solid', 3, 0, 0, '', 'now', 'now')`)
    db.exec(`INSERT INTO learning_sessions (id, user_id, chapter_id, mode, state, current_activity, started_at, last_activity_at) VALUES ('session-${short}', '${owner}', '${chapter}', 'practice', 'active', 'teach_back', 'now', 'now')`)
    db.exec(`INSERT INTO learning_turns (id, session_id, sequence_number, activity, student_text, assistant_text, created_at) VALUES ('turn-${short}', 'session-${short}', 0, 'recall', 'answer', 'feedback', 'now')`)
    db.exec(`INSERT INTO evaluations (id, session_id, turn_id, stage, status, score, feedback, created_at) VALUES ('eval-${short}', 'session-${short}', 'turn-${short}', 'recall', 'successful', 80, 'good', 'now')`)
    db.exec(`INSERT INTO learning_evidence (id, user_id, chapter_id, session_id, evidence_type, score, demonstrated, created_at) VALUES ('evidence-${short}', '${owner}', '${chapter}', 'session-${short}', 'recall', 80, 1, 'now')`)
    db.exec(`INSERT INTO revision_flags (id, user_id, chapter_id, reason, priority, status, created_at) VALUES ('flag-${short}', '${owner}', '${chapter}', 'review', 50, 'open', 'now')`)
    db.exec(`INSERT INTO adaptive_support (id, user_id, chapter_id, session_id, kind, gemini_text, created_at) VALUES ('support-${short}', '${owner}', '${chapter}', 'session-${short}', 'explanation', 'try this', 'now')`)
    db.exec(`INSERT INTO chapter_learning_state (user_id, chapter_id, completion_status, foundational_understanding, mastery_status, updated_at) VALUES ('${owner}', '${chapter}', 'in_progress', 1, 'not_mastered', 'now')`)
    db.exec(`INSERT INTO observatory_recommendations (id, user_id, chapter_id, priority, reason, generated_at) VALUES ('rec-${short}', '${owner}', '${chapter}', 50, 'review', 'now')`)
  }
  return db
}

const learnerOne = { userId: 'u1', sessionId: 'demo-1', displayName: 'Learner One', expiresAt: '2099-01-01T00:00:00.000Z' }

test('renames an owned course and rejects another learner\'s course', async () => {
  const db = await seededDb()
  try {
    const env = { DB: binding(db) } as never
    const renamed = await renameCourse(env, learnerOne, 'c2', { name: '  Linear   Algebra  ' })
    assert.equal(renamed.name, 'Linear Algebra')
    assert.equal((db.prepare("SELECT name FROM courses WHERE id = 'c2'").get() as { name: string }).name, 'Linear Algebra')
    assert.equal((db.prepare("SELECT name FROM courses WHERE id = 'c1'").get() as { name: string }).name, 'Course One')
    await assert.rejects(() => renameCourse(env, learnerOne, 'c3', { name: 'Stolen' }), (error: unknown) => error instanceof CourseManagementError && error.code === 'COURSE_NOT_FOUND' && error.status === 404)
    await assert.rejects(() => renameCourse(env, learnerOne, 'c2', { name: '   ' }), (error: unknown) => error instanceof CourseManagementError && error.code === 'INVALID_COURSE_NAME')
    assert.equal((db.prepare("SELECT name FROM courses WHERE id = 'c3'").get() as { name: string }).name, 'Other Learner Course')
  } finally { db.close() }
})

test('deletes one owned course with all related records and leaves other courses untouched', async () => {
  const db = await seededDb()
  try {
    const env = { DB: binding(db) } as never
    await assert.rejects(() => deleteCourse(env, learnerOne, 'c3'), (error: unknown) => error instanceof CourseManagementError && error.status === 404)
    const result = await deleteCourse(env, learnerOne, 'c1')
    assert.equal(result.ok, true)

    for (const table of ['documents', 'chapters', 'buildings', 'learning_sessions', 'learning_turns', 'evaluations', 'learning_evidence', 'revision_flags', 'adaptive_support', 'document_chunks', 'observatory_recommendations']) {
      const count = (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n
      assert.equal(count, 2, `${table} should keep the two other courses' records`)
    }
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM chapter_learning_state").get() as { n: number }).n, 2)
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM courses").get() as { n: number }).n, 2)
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM chapters WHERE course_id = 'c2'").get() as { n: number }).n, 1)
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM chapters WHERE course_id = 'c3'").get() as { n: number }).n, 1)
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM chapters WHERE course_id = 'c1'").get() as { n: number }).n, 0)
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM buildings WHERE course_id = 'c1'").get() as { n: number }).n, 0)
    await assert.rejects(() => deleteCourse(env, learnerOne, 'c1'), (error: unknown) => error instanceof CourseManagementError && error.status === 404)
  } finally { db.close() }
})
