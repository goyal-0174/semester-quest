import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { getCatalog } from '../src/catalog'
import { getUploadStatus, handleDocumentUpload } from '../src/documents'

class Statement {
  constructor(readonly db: DatabaseSync, readonly sql: string, readonly values: unknown[] = []) {}
  bind(...values: unknown[]) { return new Statement(this.db, this.sql, values) }
  private args() { return Object.fromEntries(this.values.map((value, index) => [String(index + 1), value])) as Record<string, string | number | null> }
  async first<T>() { return (this.db.prepare(this.sql).get(this.args()) ?? null) as T | null }
  async all<T>() { return { results: this.db.prepare(this.sql).all(this.args()) as T[] } }
  async run() { return { meta: { changes: Number(this.db.prepare(this.sql).run(this.args()).changes) } } }
}

test('retries reuse real D1-shaped records and restore the exact upload', async () => {
  const db = new DatabaseSync(':memory:')
  for (const migration of (await readdir('worker/migrations')).filter((name) => name.endsWith('.sql')).sort()) {
    db.exec(await readFile(`worker/migrations/${migration}`, 'utf8'))
  }
  db.exec("INSERT INTO users VALUES ('u', 'Learner', 'now', 'now')")
  const binding = {
    prepare(sql: string) { return new Statement(db, sql) },
    async batch(statements: Statement[]) {
      db.exec('BEGIN')
      try {
        for (const statement of statements) await statement.run()
        db.exec('COMMIT')
      } catch (error) { db.exec('ROLLBACK'); throw error }
    },
  }
  const principal = { userId: 'u', sessionId: 's', displayName: 'Learner', expiresAt: '2099-01-01' }
  const bytes = await readFile('worker/tests/fixtures/academic-multipage.pdf')
  const request = () => {
    const form = new FormData()
    form.append('file', new File([bytes], 'academic.pdf', { type: 'application/pdf' }))
    form.append('courseName', 'Academic')
    form.append('semester', 'Fall')
    return new Request('https://example.test/api/documents/upload', { method: 'POST', body: form })
  }
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = (async () => {
    calls++
    if (calls === 1) return new Response('Rejected', { status: 400 })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      chapters: [{ title: 'Elasticity', summary: 'Responsiveness', learningObjective: 'Explain elasticity', order: 0, pageStart: 1, pageEnd: 6 }],
    }) }] } }] }), { status: 200 })
  }) as typeof fetch
  const env = { DB: binding, GEMINI_API_KEY: 'test' } as never
  try {
    await assert.rejects(() => handleDocumentUpload(request(), env, principal, 'key-1'), /generation failed/)
    assert.equal((await getUploadStatus(env, principal, 'key-1'))?.status, 'failed')
    const first = await handleDocumentUpload(request(), env, principal, 'key-1')
    const replay = await handleDocumentUpload(request(), env, principal, 'key-1')
    const newKey = await handleDocumentUpload(request(), env, principal, 'key-2')
    const recovered = await getUploadStatus(env, principal, 'key-2')
    assert.equal(first.status, 'ready')
    assert.equal(replay.documentId, first.documentId)
    assert.equal(newKey.documentId, first.documentId)
    assert.equal(recovered?.documentId, first.documentId)
    assert.equal(calls, 2)
    for (const table of ['courses', 'documents', 'chapters', 'buildings']) {
      assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n, 1)
    }
    const catalog = await getCatalog(env, principal)
    assert.equal(catalog.semesters[0].courses[0].documents[0].chapters[0].id, first.chapters[0].id)
    assert.equal(await getUploadStatus(env, { ...principal, userId: 'other' }, 'key-1'), null)
    db.prepare("INSERT INTO documents (id, course_id, original_filename, mime_type, file_hash, processing_status, created_at) VALUES ('doc2', ?1, 'second.pdf', 'application/pdf', 'hash2', 'ready', 'now')").run({ '1': first.courseId })
    db.prepare("INSERT INTO chapters (id, course_id, document_id, title, order_index, created_at) VALUES ('chapter2', ?1, 'doc2', 'Second', 1, 'now')").run({ '1': first.courseId })
    const multiple = (await getCatalog(env, principal)).semesters[0].courses[0].documents
    assert.deepEqual(multiple.find((doc) => doc.id === first.documentId)?.chapters.map((chapter) => chapter.id), [first.chapters[0].id])
    assert.deepEqual(multiple.find((doc) => doc.id === 'doc2')?.chapters.map((chapter) => chapter.id), ['chapter2'])
  } finally { globalThis.fetch = originalFetch; db.close() }
})
