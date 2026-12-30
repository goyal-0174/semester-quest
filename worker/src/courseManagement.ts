import type { SessionPrincipal } from './security'

export class CourseManagementError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) {
    super(message)
    this.name = 'CourseManagementError'
  }
}

function courseName(body: unknown): string {
  const raw = typeof body === 'object' && body !== null ? (body as { name?: unknown }).name : undefined
  if (typeof raw !== 'string') throw new CourseManagementError('INVALID_COURSE_NAME', 'A course name is required.', 400)
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, 160)
  if (!name) throw new CourseManagementError('INVALID_COURSE_NAME', 'A course name is required.', 400)
  return name
}

async function ownedCourse(env: { DB: D1Database }, principal: SessionPrincipal, courseId: string) {
  const row = await env.DB.prepare(
    `SELECT courses.id, courses.name FROM courses
       JOIN semesters ON semesters.id = courses.semester_id
      WHERE courses.id = ?1 AND semesters.user_id = ?2`,
  ).bind(courseId, principal.userId).first<{ id: string; name: string }>()
  if (!row) throw new CourseManagementError('COURSE_NOT_FOUND', 'Course not found.', 404)
  return row
}

export async function renameCourse(env: { DB: D1Database }, principal: SessionPrincipal, courseId: string, body: unknown) {
  const name = courseName(body)
  await ownedCourse(env, principal, courseId)
  const now = new Date().toISOString()
  await env.DB.prepare('UPDATE courses SET name = ?1, updated_at = ?2 WHERE id = ?3').bind(name, now, courseId).run()
  return { ok: true, courseId, name }
}

/**
 * Deletes one owned course and every record that belongs to it. The ownership
 * check runs first, and all deletes are scoped to chapters/documents/sessions
 * that belong to this course id only, so other subjects are untouched.
 */
export async function deleteCourse(env: { DB: D1Database }, principal: SessionPrincipal, courseId: string) {
  await ownedCourse(env, principal, courseId)
  const chapters = 'SELECT id FROM chapters WHERE course_id = ?1'
  const sessions = `SELECT id FROM learning_sessions WHERE chapter_id IN (${chapters})`
  const documents = 'SELECT id FROM documents WHERE course_id = ?1'
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(`DELETE FROM observatory_recommendations WHERE chapter_id IN (${chapters})`).bind(courseId),
    env.DB.prepare(`DELETE FROM adaptive_support WHERE chapter_id IN (${chapters})`).bind(courseId),
    env.DB.prepare(`DELETE FROM chapter_learning_state WHERE chapter_id IN (${chapters})`).bind(courseId),
    env.DB.prepare(`DELETE FROM revision_flags WHERE chapter_id IN (${chapters})`).bind(courseId),
    env.DB.prepare(`DELETE FROM learning_evidence WHERE chapter_id IN (${chapters})`).bind(courseId),
    env.DB.prepare(`DELETE FROM evaluations WHERE session_id IN (${sessions})`).bind(courseId),
    env.DB.prepare(`DELETE FROM learning_turns WHERE session_id IN (${sessions})`).bind(courseId),
    env.DB.prepare('DELETE FROM learning_sessions WHERE chapter_id IN (SELECT id FROM chapters WHERE course_id = ?1)').bind(courseId),
    env.DB.prepare(`DELETE FROM document_chunks WHERE document_id IN (${documents})`).bind(courseId),
    env.DB.prepare('DELETE FROM buildings WHERE course_id = ?1').bind(courseId),
    env.DB.prepare('DELETE FROM chapters WHERE course_id = ?1').bind(courseId),
    env.DB.prepare('DELETE FROM documents WHERE course_id = ?1').bind(courseId),
    env.DB.prepare('DELETE FROM courses WHERE id = ?1').bind(courseId),
  ]
  await env.DB.batch(statements)
  return { ok: true, courseId }
}

export function courseError(error: unknown): { code: string; message: string; status: number } {
  if (error instanceof CourseManagementError) return { code: error.code, message: error.message, status: error.status }
  return { code: 'INTERNAL_ERROR', message: 'Course request could not be completed.', status: 500 }
}
