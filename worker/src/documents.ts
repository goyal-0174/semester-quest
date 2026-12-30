import type { SessionPrincipal } from './security'
import { extractPdf, PdfExtractionError, type PdfExtractionResult } from './pdf/extractor'
import { GEMINI_MODEL, GeminiError } from './gemini'
import { fetchGeminiWithRetry } from './geminiTransport'
import { createDocumentStorage, storedDocument, type DocumentStorage } from './documentStorage'

export type DocumentEnv = { DB: D1Database; DOCUMENTS_BUCKET?: R2Bucket; GEMINI_API_KEY?: string }

type ExistingDocument = { id: string; processing_status: string; storage_key: string | null; processing_error?: string | null }
type UploadPointer = { documentId: string; courseId: string; status: string; chapters: unknown[] }
type CourseRow = { id: string }
type OutlineChapter = { title: string; summary: string; learningObjective: string; order: number; pageStart: number; pageEnd: number }

export class DocumentProcessingError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) { super(message); this.name = 'DocumentProcessingError' }
}

const outlineSchema = {
  type: 'object',
  properties: {
    chapters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' }, summary: { type: 'string' }, learningObjective: { type: 'string' }, order: { type: 'integer' }, pageStart: { type: 'integer' }, pageEnd: { type: 'integer' },
        },
        required: ['title', 'summary', 'learningObjective', 'order', 'pageStart', 'pageEnd'],
      },
    },
  },
  required: ['chapters'],
} as const

function cleanName(name: string): string {
  return name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Imported course'
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, '0')).join('')
}

async function stableId(parts: string[]): Promise<string> {
  return sha256(new TextEncoder().encode(JSON.stringify(parts)))
}

async function courseForUpload(env: DocumentEnv, principal: SessionPrincipal, form: FormData, now: string): Promise<string> {
  const requested = form.get('courseId')
  if (typeof requested === 'string' && requested.trim()) {
    const row = await env.DB.prepare('SELECT courses.id FROM courses JOIN semesters ON semesters.id = courses.semester_id WHERE courses.id = ?1 AND semesters.user_id = ?2').bind(requested.trim(), principal.userId).first<CourseRow>()
    if (!row) throw new DocumentProcessingError('COURSE_NOT_FOUND', 'The selected course does not belong to this learner.', 404)
    return row.id
  }
  const semesterLabel = typeof form.get('semester') === 'string' ? String(form.get('semester')).trim().slice(0, 120) : 'Fall 2026'
  const courseName = typeof form.get('courseName') === 'string' ? cleanName(String(form.get('courseName'))) : 'Imported course'
  const label = semesterLabel || 'Fall 2026'
  const semesterId = crypto.randomUUID()
  const courseId = await stableId(['course', principal.userId, label, courseName])
  await env.DB.batch([
    env.DB.prepare('INSERT INTO semesters (id, user_id, label, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4) ON CONFLICT(user_id, label) DO NOTHING').bind(semesterId, principal.userId, semesterLabel || 'Fall 2026', now),
    env.DB.prepare('INSERT OR IGNORE INTO courses (id, semester_id, name, description, created_at, updated_at) SELECT ?1, semesters.id, ?2, ?3, ?4, ?4 FROM semesters WHERE semesters.user_id = ?5 AND semesters.label = ?6').bind(courseId, courseName, 'Imported from a private PDF document.', now, principal.userId, label),
  ])
  const row = await env.DB.prepare('SELECT courses.id FROM courses JOIN semesters ON semesters.id = courses.semester_id WHERE courses.id = ?1 AND semesters.user_id = ?2').bind(courseId, principal.userId).first<CourseRow>()
  if (!row) throw new DocumentProcessingError('COURSE_CREATE_FAILED', 'The course could not be created.', 500)
  return row.id
}

async function outlineWithGemini(extraction: PdfExtractionResult, apiKey: string | undefined): Promise<OutlineChapter[]> {
  if (!apiKey) throw new DocumentProcessingError('MISSING_GEMINI_SECRET', 'Document chapter generation is not configured.', 500)
  const pages = extraction.pages.map((page) => `PAGE ${page.pageNumber}\n${page.text}`).join('\n\n').slice(0, 100_000)
  const controller = new AbortController()
  // Gemini can take 20-40 seconds for real textbook PDFs, including one
  // transient 503 retry. Keep the request inside Cloudflare's 100s limit.
  const timer = setTimeout(() => controller.abort(), 45_000)
  try {
    const response = await fetchGeminiWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Identify meaningful chapter divisions from the supplied document. Never invent chapters. Preserve page ranges. Return only JSON matching the schema.' }] },
        contents: [{ role: 'user', parts: [{ text: `Create an ordered chapter outline from this extracted PDF text. Each page range must be within pages 1-${extraction.pageCount}.\n\n${pages}` }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1_500, responseMimeType: 'application/json', responseJsonSchema: outlineSchema },
      }),
    })
    if (!response.ok) throw new DocumentProcessingError('GEMINI_OUTLINE_FAILED', `Gemini chapter generation failed (${response.status}).`, 502)
    const body = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text) throw new DocumentProcessingError('GEMINI_OUTLINE_FAILED', 'Gemini returned no chapter outline.', 502)
    let parsed: unknown
    try { parsed = JSON.parse(text) } catch { throw new DocumentProcessingError('GEMINI_OUTLINE_FAILED', 'Gemini returned malformed chapter outline JSON.', 502) }
    const chapters = (parsed as { chapters?: unknown }).chapters
    if (!Array.isArray(chapters) || chapters.length === 0) throw new DocumentProcessingError('NO_CHAPTERS', 'No meaningful chapters could be identified in this PDF.')
    const normalized = chapters.map((item, index) => {
      const value = item as Record<string, unknown>
      const pageStart = Number(value.pageStart)
      const pageEnd = Number(value.pageEnd)
      const title = typeof value.title === 'string' ? value.title.trim().slice(0, 240) : ''
      if (!title || !Number.isInteger(pageStart) || !Number.isInteger(pageEnd) || pageStart < 1 || pageEnd < pageStart || pageEnd > extraction.pageCount) throw new DocumentProcessingError('INVALID_CHAPTER_OUTLINE', 'Gemini returned an invalid page range.', 502)
      return { title, summary: typeof value.summary === 'string' ? value.summary.trim().slice(0, 2_000) : '', learningObjective: typeof value.learningObjective === 'string' ? value.learningObjective.trim().slice(0, 2_000) : '', order: index, pageStart, pageEnd }
    })
    return normalized.sort((a, b) => a.pageStart - b.pageStart).map((chapter, index) => ({ ...chapter, order: index }))
  } catch (error) {
    if (error instanceof DocumentProcessingError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') throw new DocumentProcessingError('GEMINI_TIMEOUT', 'Gemini chapter generation timed out.', 504)
    if (error instanceof Error && error.name === 'AbortError') throw new DocumentProcessingError('GEMINI_TIMEOUT', 'Gemini chapter generation timed out.', 504)
    throw new DocumentProcessingError('GEMINI_OUTLINE_FAILED', 'Gemini chapter generation could not be completed.', 502)
  } finally { clearTimeout(timer) }
}

export async function analyzeMaterial(request: Request, env: DocumentEnv) {
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File)) throw new DocumentProcessingError('FILE_REQUIRED', 'A PDF file is required.')
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new DocumentProcessingError('PDF_ONLY', 'Only PDF uploads are supported.')
  if (file.size > 5 * 1024 * 1024) throw new PdfExtractionError('FILE_TOO_LARGE', 'The PDF exceeds the maximum supported file size.')
  const extraction = await extractPdf(new Uint8Array(await file.arrayBuffer()))
  const chapters = await outlineWithGemini(extraction, env.GEMINI_API_KEY)
  return {
    title: cleanName(file.name),
    sourceName: file.name,
    chapters: chapters.map((chapter, index) => ({ id: `preview-${index + 1}`, title: chapter.title, summary: chapter.summary, order: chapter.order })),
  }
}

function chapterForPage(chapters: OutlineChapter[], page: number): OutlineChapter | undefined {
  return chapters.find((chapter) => page >= chapter.pageStart && page <= chapter.pageEnd)
}

async function existingResponse(env: DocumentEnv, courseId: string, hash: string, storage: DocumentStorage) {
  const existing = await env.DB.prepare('SELECT id, processing_status, storage_key, processing_error FROM documents WHERE course_id = ?1 AND file_hash = ?2').bind(courseId, hash).first<ExistingDocument>()
  if (!existing) return null
  const stored = existing.storage_key ? storedDocument(storage, existing.storage_key) : { mode: 'extracted_only' as const, storageKey: null, originalRetained: false }
  if (existing.processing_status !== 'ready') return { documentId: existing.id, courseId, status: existing.processing_status, chapters: [], processingError: existing.processing_error ?? null, storage: stored.mode, originalRetained: stored.originalRetained }
  const chapters = await env.DB.prepare('SELECT id, title, summary, learning_objective, order_index FROM chapters WHERE document_id = ?1 ORDER BY order_index ASC').bind(existing.id).all<{ id: string; title: string; summary: string; learning_objective: string; order_index: number }>()
  return { documentId: existing.id, courseId, status: 'ready', chapters: chapters.results.map((chapter) => ({ id: chapter.id, title: chapter.title, summary: chapter.summary, learningObjective: chapter.learning_objective, order: chapter.order_index })), storage: stored.mode, originalRetained: stored.originalRetained }
}

async function rememberUpload(env: DocumentEnv, principal: SessionPrincipal, key: string | undefined, pointer: UploadPointer, now: string) {
  if (!key) return
  await env.DB.prepare(`INSERT OR IGNORE INTO idempotency_keys
    (user_id, operation, key, response_status, response_body, created_at)
    VALUES (?1, 'document_upload', ?2, 202, ?3, ?4)`)
    .bind(principal.userId, key, JSON.stringify(pointer), now).run()
}

export async function getUploadStatus(env: DocumentEnv, principal: SessionPrincipal, key: string) {
  const entry = await env.DB.prepare(`SELECT response_body FROM idempotency_keys
    WHERE user_id = ?1 AND operation = 'document_upload' AND key = ?2`)
    .bind(principal.userId, key).first<{ response_body: string | null }>()
  if (!entry?.response_body) return null
  const pointer = JSON.parse(entry.response_body) as UploadPointer
  const document = await env.DB.prepare(`SELECT documents.id, documents.course_id, documents.file_hash
    FROM documents JOIN courses ON courses.id = documents.course_id
    JOIN semesters ON semesters.id = courses.semester_id
    WHERE documents.id = ?1 AND semesters.user_id = ?2`)
    .bind(pointer.documentId, principal.userId).first<{ id: string; course_id: string; file_hash: string }>()
  if (!document) return null
  return existingResponse(env, document.course_id, document.file_hash, createDocumentStorage(env.DOCUMENTS_BUCKET))
}

export async function handleDocumentUpload(request: Request, env: DocumentEnv, principal: SessionPrincipal, idempotencyKey?: string) {
  const storage = createDocumentStorage(env.DOCUMENTS_BUCKET)
  if (idempotencyKey) {
    const replay = await getUploadStatus(env, principal, idempotencyKey)
    if (replay && replay.status !== 'failed') return replay
  }
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File)) throw new DocumentProcessingError('FILE_REQUIRED', 'A PDF file is required.')
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new DocumentProcessingError('PDF_ONLY', 'Only PDF uploads are supported.')
  if (file.size > 5 * 1024 * 1024) throw new PdfExtractionError('FILE_TOO_LARGE', 'The PDF exceeds the maximum supported file size.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const hash = await sha256(bytes)
  const now = new Date().toISOString()
  // Older uploads created a new course on every attempt. Prefer an existing
  // matching document in this learner's semester, including completed imports.
  const requestedCourse = form.get('courseId')
  const semester = String(form.get('semester') || 'Fall 2026').trim().slice(0, 120) || 'Fall 2026'
  const name = cleanName(typeof form.get('courseName') === 'string' ? String(form.get('courseName')) : 'Imported course')
  const prior = !requestedCourse ? await env.DB.prepare(`SELECT documents.course_id FROM documents
    JOIN courses ON courses.id = documents.course_id JOIN semesters ON semesters.id = courses.semester_id
    WHERE semesters.user_id = ?1 AND semesters.label = ?2 AND courses.name = ?3 AND documents.file_hash = ?4
    ORDER BY CASE documents.processing_status WHEN 'ready' THEN 0 WHEN 'processing' THEN 1 ELSE 2 END, documents.created_at DESC LIMIT 1`)
    .bind(principal.userId, semester, name, hash).first<{ course_id: string }>() : null
  const courseId = prior?.course_id ?? await courseForUpload(env, principal, form, now)
  const duplicate = await existingResponse(env, courseId, hash, storage)
  if (duplicate && duplicate.status !== 'failed' && duplicate.status !== 'processing') {
    await rememberUpload(env, principal, idempotencyKey, duplicate, now)
    return duplicate
  }
  let documentId = duplicate?.documentId ?? crypto.randomUUID()
  const storageKey = `users/${principal.userId}/documents/${documentId}.pdf`
  const stored = storedDocument(storage, storageKey)
  if (duplicate?.status === 'processing') {
    const expired = new Date(Date.now() - 120_000).toISOString()
    const claim = await env.DB.prepare(`UPDATE documents SET processed_at = ?1
      WHERE id = ?2 AND processing_status = 'processing' AND COALESCE(processed_at, created_at) < ?3`)
      .bind(now, documentId, expired).run()
    if (!claim.meta.changes) {
      await rememberUpload(env, principal, idempotencyKey, duplicate, now)
      return duplicate
    }
  } else if (duplicate) {
    const claim = await env.DB.prepare(`UPDATE documents SET processing_status = 'processing', processing_error = NULL, processed_at = ?1
      WHERE id = ?2 AND processing_status = 'failed'`).bind(now, documentId).run()
    if (!claim.meta.changes) return (await existingResponse(env, courseId, hash, storage))!
  } else {
    const insert = await env.DB.prepare(`INSERT OR IGNORE INTO documents
      (id, course_id, original_filename, mime_type, storage_key, file_hash, processing_status, created_at, processed_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'processing', ?7, ?7)`)
      .bind(documentId, courseId, file.name.slice(0, 255), 'application/pdf', stored.storageKey, hash, now).run()
    if (!insert.meta.changes) {
      const winner = await existingResponse(env, courseId, hash, storage)
      if (!winner) throw new DocumentProcessingError('UPLOAD_CONFLICT', 'Please retry this upload.', 409)
      await rememberUpload(env, principal, idempotencyKey, winner, now)
      return winner
    }
  }
  try {
    await rememberUpload(env, principal, idempotencyKey, { documentId, courseId, status: 'processing', chapters: [] }, now)
    await storage.put(storageKey, bytes, file.name, principal.userId, documentId)
    const extraction = await extractPdf(bytes)
    const chapters = await outlineWithGemini(extraction, env.GEMINI_API_KEY)
    const chapterIds = chapters.map(() => crypto.randomUUID())
    const statements: D1PreparedStatement[] = []
    chapters.forEach((chapter, index) => {
      const chapterId = chapterIds[index]
      statements.push(env.DB.prepare('INSERT INTO chapters (id, course_id, document_id, title, summary, learning_objective, order_index, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind(chapterId, courseId, documentId, chapter.title, chapter.summary, chapter.learningObjective, index, now))
      statements.push(env.DB.prepare('INSERT INTO buildings (id, course_id, chapter_id, name, architecture_type, local_position_json, state, stage, revision_priority, needs_revision, recommended_activity, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, \'dashed_ghost\', 0, 0, 0, ?7, ?8, ?8)').bind(crypto.randomUUID(), courseId, chapterId, chapter.title, ['library', 'laboratory', 'research_center', 'spire_tower', 'modern_glass'][index % 5], JSON.stringify([((index % 5) - 2) * 2.4, 0, Math.floor(index / 5) * 2.4]), 'Start with source-free recall.', now))
    })
    extraction.pages.forEach((page, index) => {
      const chapter = chapterForPage(chapters, page.pageNumber)
      if (page.text.trim() && chapter) statements.push(env.DB.prepare('INSERT INTO document_chunks (id, document_id, chapter_id, section_title, page_start, page_end, text, sequence_number) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind(crypto.randomUUID(), documentId, chapterIds[chapters.indexOf(chapter)], chapter.title, page.pageNumber, page.pageNumber, page.text.trim(), index))
    })
    statements.push(env.DB.prepare('UPDATE documents SET processing_status = \'ready\', processed_at = ?1, processing_error = NULL WHERE id = ?2').bind(new Date().toISOString(), documentId))
    const response = { documentId, courseId, status: 'ready', chapters: chapters.map((chapter, index) => ({ id: chapterIds[index], title: chapter.title, summary: chapter.summary, learningObjective: chapter.learningObjective, order: index })), storage: stored.mode, originalRetained: stored.originalRetained }
    if (idempotencyKey) statements.push(env.DB.prepare(`UPDATE idempotency_keys SET response_status = 201, response_body = ?1
      WHERE user_id = ?2 AND operation = 'document_upload' AND key = ?3`)
      .bind(JSON.stringify(response), principal.userId, idempotencyKey))
    await env.DB.batch(statements)
    return response
  } catch (error) {
    const message = error instanceof PdfExtractionError || error instanceof DocumentProcessingError ? error.message : 'Document processing failed.'
    await env.DB.prepare('UPDATE documents SET processing_status = \'failed\', processing_error = ?1 WHERE id = ?2').bind(message.slice(0, 500), documentId).run()
    if (error instanceof PdfExtractionError || error instanceof DocumentProcessingError) throw error
    throw new DocumentProcessingError('PROCESSING_FAILED', 'Document processing failed.', 500)
  }
}

export async function getDocumentFile(env: DocumentEnv, principal: SessionPrincipal, documentId: string) {
  const row = await env.DB.prepare(`SELECT documents.storage_key, documents.original_filename
      FROM documents JOIN courses ON courses.id = documents.course_id
      JOIN semesters ON semesters.id = courses.semester_id
      WHERE documents.id = ?1 AND semesters.user_id = ?2`).bind(documentId, principal.userId).first<{ storage_key: string | null; original_filename: string }>()
  if (!row) throw new DocumentProcessingError('DOCUMENT_NOT_FOUND', 'Document not found.', 404)
  if (!row.storage_key) throw new DocumentProcessingError('ORIGINAL_NOT_RETAINED', 'The original PDF was not retained because private R2 storage is unavailable.', 404)
  const object = await createDocumentStorage(env.DOCUMENTS_BUCKET).get(row.storage_key)
  if (!object) throw new DocumentProcessingError('DOCUMENT_NOT_FOUND', 'Document content is unavailable.', 404)
  return { body: object.body, filename: row.original_filename, contentType: object.httpMetadata?.contentType ?? 'application/pdf', etag: object.httpEtag }
}

export async function deleteDocument(env: DocumentEnv, principal: SessionPrincipal, documentId: string) {
  const row = await env.DB.prepare(`SELECT documents.storage_key
      FROM documents JOIN courses ON courses.id = documents.course_id
      JOIN semesters ON semesters.id = courses.semester_id
      WHERE documents.id = ?1 AND semesters.user_id = ?2`).bind(documentId, principal.userId).first<{ storage_key: string | null }>()
  if (!row) throw new DocumentProcessingError('DOCUMENT_NOT_FOUND', 'Document not found.', 404)
  if (row.storage_key) await createDocumentStorage(env.DOCUMENTS_BUCKET).delete(row.storage_key)
  await env.DB.prepare('DELETE FROM documents WHERE id = ?1').bind(documentId).run()
  return { ok: true, documentId }
}

export function documentError(error: unknown): { code: string; message: string; status: number } {
  if (error instanceof PdfExtractionError) return { code: error.code, message: error.message, status: 400 }
  if (error instanceof DocumentProcessingError) return { code: error.code, message: error.message, status: error.status }
  if (error instanceof GeminiError) return { code: error.code, message: 'Document AI processing failed.', status: 502 }
  return { code: 'DOCUMENT_PROCESSING_FAILED', message: 'Document processing failed.', status: 500 }
}
