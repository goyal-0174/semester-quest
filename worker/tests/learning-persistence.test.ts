import assert from 'node:assert/strict'
import test from 'node:test'
import { persistResult } from '../src/learning'

class FakeStatement {
  constructor(public readonly sql: string, public readonly values: unknown[] = []) {}
  bind(...values: unknown[]) { return new FakeStatement(this.sql, values) }
}

function fakeDb() {
  const batches: FakeStatement[][] = []
  return {
    batches,
    prepare(sql: string) { return new FakeStatement(sql) },
    async batch(statements: FakeStatement[]) { batches.push(statements); return [] },
  }
}

const principal = { userId: 'user-1', sessionId: 'demo-1', displayName: 'Learner', expiresAt: '2099-01-01T00:00:00.000Z' }
const request = { operation: 'tutor_response' as const, stage: 'teach_back' as const, message: 'My explanation', attempt: undefined, chapterId: 'chapter-1', sessionId: undefined, mode: 'practice' as const, context: { selectedSources: [], previousAttempts: [], learningHistory: [] } }
const session = { id: 'session-1', mode: 'practice' as const, state: 'active', current_activity: 'teach_back' }

function result(status: 'successful' | 'failed', score: number) {
  return { text: 'Keep connecting the concepts.', modelVersion: 'test-model', evaluation: { stage: 'teach_back' as const, status, score, feedback: 'Explain the causal link.', misconceptions: ['Causality'], evidence: ['Student supplied an explanation.'], confidence: 0.8 } }
}

test('persists evaluation evidence and idempotency record in one D1 batch', async () => {
  const db = fakeDb()
  const saved = await persistResult({ DB: db } as never, principal, request, session, result('successful', 82), 'retry-key-1')
  assert.equal(saved.sessionId, 'session-1')
  assert.equal(db.batches.length, 1)
  const sql = db.batches[0].map((statement) => statement.sql).join('\n')
  assert.match(sql, /INSERT INTO learning_turns/)
  assert.match(sql, /INSERT INTO evaluations/)
  assert.match(sql, /INSERT INTO learning_evidence/)
  assert.match(sql, /UPDATE revision_flags SET status = 'cleared'/)
  assert.match(sql, /INSERT INTO idempotency_keys/)
})

test('persists an open revision flag for a failed evaluation', async () => {
  const db = fakeDb()
  await persistResult({ DB: db } as never, principal, request, session, result('failed', 35))
  const sql = db.batches[0].map((statement) => statement.sql).join('\n')
  assert.match(sql, /INSERT INTO revision_flags/)
})
