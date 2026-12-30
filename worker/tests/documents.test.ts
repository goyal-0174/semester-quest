import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import { handleDocumentUpload } from '../src/documents'

class Statement {
  constructor(public readonly sql: string, public readonly values: unknown[] = [], private readonly db: FakeDb) {}
  bind(...values: unknown[]) { return new Statement(this.sql, values, this.db) }
  async first<T>() {
    if (this.sql.includes('FROM idempotency_keys')) return this.db.idempotency as T | null
    if (this.sql.includes('FROM courses')) return this.db.course as T | null
    if (this.sql.includes('FROM documents')) return this.db.document as T | null
    return null
  }
  async all<T>() { return { results: (this.db.chapters ?? []) as T[] } }
  async run() {
    this.db.runs.push(this)
    return { success: true, meta: { changes: this.sql.includes('COALESCE(processed_at, created_at)') ? 0 : 1 } }
  }
}

class FakeDb {
  batches: Statement[][] = []
  runs: Statement[] = []
  course: unknown = { id: 'course-1' }
  document: unknown = null
  chapters: unknown[] = []
  idempotency: unknown = null
  prepare(sql: string) { return new Statement(sql, [], this) }
  async batch(statements: Statement[]) { this.batches.push(statements); return [] }
}

class FakeBucket {
  objects = new Map<string, { value: Uint8Array; options: unknown }>()
  async put(key: string, value: Uint8Array, options: unknown) { this.objects.set(key, { value: new Uint8Array(value), options }) }
}

const principal = { userId: 'user-1', sessionId: 'session-1', displayName: 'Learner', expiresAt: '2099-01-01T00:00:00.000Z' }
const fixture = resolve('worker/tests/fixtures/valid-single-page.pdf')

function request(bytes: Uint8Array, name = 'notes.pdf', type = 'application/pdf') {
  const form = new FormData()
  form.append('file', new File([bytes], name, { type }))
  form.append('courseName', 'Economics')
  return new Request('https://local.test/api/documents/upload', { method: 'POST', body: form })
}

function env(db = new FakeDb(), bucket = new FakeBucket()) { return { DB: db, DOCUMENTS_BUCKET: bucket, GEMINI_API_KEY: 'test-secret' } }
function envWithoutR2(db = new FakeDb()) { return { DB: db, GEMINI_API_KEY: 'test-secret' } }

test('rejects non-PDF uploads before storage', async () => {
  const db = new FakeDb(); const bucket = new FakeBucket()
  await assert.rejects(() => handleDocumentUpload(request(new Uint8Array([1, 2, 3]), 'notes.txt', 'text/plain'), env(db, bucket), principal), /Only PDF/)
  assert.equal(bucket.objects.size, 0)
})

test('rejects a course owned by another learner', async () => {
  const db = new FakeDb(); db.course = null
  const form = new FormData(); form.append('file', new File([await readFile(fixture)], 'notes.pdf', { type: 'application/pdf' })); form.append('courseId', 'other-course')
  await assert.rejects(() => handleDocumentUpload(new Request('https://local.test', { method: 'POST', body: form }), env(db), principal), /does not belong/)
})

test('stores failures privately and marks malformed PDFs failed', async () => {
  const db = new FakeDb(); const bucket = new FakeBucket()
  await assert.rejects(() => handleDocumentUpload(request(new Uint8Array([37, 80, 68, 70, 45, 49])), env(db, bucket), principal), /PDF|parser|corrupt/i)
  assert.equal(bucket.objects.size, 1)
  assert.match([...bucket.objects.keys()][0], /^users\/user-1\/documents\/.*\.pdf$/)
  const options = (bucket.objects.values().next().value as { options: { httpMetadata: { contentType: string; cacheControl: string }; customMetadata: { ownerId: string; documentId: string } } }).options
  assert.equal(options.httpMetadata.contentType, 'application/pdf')
  assert.equal(options.httpMetadata.cacheControl, 'private, no-store')
  assert.equal(options.customMetadata.ownerId, 'user-1')
  assert.match(options.customMetadata.documentId, /^[0-9a-f-]{36}$/)
  assert.ok(db.runs.some((statement) => statement.sql.includes("processing_status = 'failed'")))
})

test('persists Gemini chapters, page chunks, buildings, and a ready document', async () => {
  const db = new FakeDb(); const bucket = new FakeBucket()
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ chapters: [{ title: 'Supply and Demand', summary: 'Core market relationships.', learningObjective: 'Explain equilibrium.', order: 0, pageStart: 1, pageEnd: 1 }] }) }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
  try {
    const result = await handleDocumentUpload(request(await readFile(fixture)), env(db, bucket), principal, 'valid-upload-1')
    assert.equal(result.status, 'ready')
    assert.equal(result.courseId, 'course-1')
    assert.equal(result.chapters.length, 1)
    assert.match(result.chapters[0].id, /^[0-9a-f-]{36}$/)
    assert.ok(db.runs.some((statement) => statement.sql.includes('INTO documents')))
    const sql = db.batches.flat().map((statement) => statement.sql).join('\n')
    assert.match(sql, /INSERT INTO chapters/)
    assert.match(sql, /INSERT INTO document_chunks/)
    assert.match(sql, /INSERT INTO buildings/)
    assert.match(sql, /processing_status = 'ready'/)
    assert.ok(db.runs.some((statement) => statement.sql.includes('INTO idempotency_keys')))
    assert.match(sql, /UPDATE idempotency_keys/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('processes a PDF without R2 and records extracted-only storage', async () => {
  const db = new FakeDb()
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ chapters: [{ title: 'Supply and Demand', summary: 'Core market relationships.', learningObjective: 'Explain equilibrium.', order: 0, pageStart: 1, pageEnd: 1 }] }) }] } }] }), { status: 200 })) as typeof fetch
  try {
    const result = await handleDocumentUpload(request(await readFile(fixture)), envWithoutR2(db), principal)
    assert.equal(result.status, 'ready')
    assert.equal(result.storage, 'extracted_only')
    assert.equal(result.originalRetained, false)
  const insert = db.runs.find((statement) => statement.sql.includes('INTO documents'))
    assert.equal(insert?.values[4], null)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('returns an existing processing document without a second insert', async () => {
  const db = new FakeDb(); const bucket = new FakeBucket(); db.document = { id: 'document-1', processing_status: 'processing', storage_key: 'users/user-1/documents/document-1.pdf' }
  const result = await handleDocumentUpload(request(new Uint8Array([1, 2, 3]), 'same.pdf', 'application/pdf'), env(db, bucket), principal)
  assert.deepEqual(result, { documentId: 'document-1', courseId: 'course-1', status: 'processing', chapters: [], processingError: null, storage: 'r2', originalRetained: true })
  assert.equal(bucket.objects.size, 0)
  assert.equal(db.batches.flat().filter((statement) => statement.sql.includes('INSERT INTO documents')).length, 0)
})

test('replays a successful idempotency response without reading the file', async () => {
  const db = new FakeDb()
  db.idempotency = { response_body: JSON.stringify({ documentId: 'document-1', courseId: 'course-1', status: 'ready', chapters: [{ id: 'chapter-1' }] }) }
  db.document = { id: 'document-1', course_id: 'course-1', file_hash: 'hash', processing_status: 'ready', storage_key: null }
  db.chapters = [{ id: 'chapter-1', title: 'Chapter', summary: '', learning_objective: '', order_index: 0 }]
  const result = await handleDocumentUpload(request(new Uint8Array([1, 2, 3]), 'same.pdf'), env(db), principal, 'retry-1')
  assert.equal(result.documentId, 'document-1')
  assert.equal(result.status, 'ready')
  assert.equal(result.chapters[0].id, 'chapter-1')
  assert.equal(db.runs.length, 0)
})
