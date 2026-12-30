import assert from 'node:assert/strict'
import test from 'node:test'
import { getCatalog } from '../src/catalog'

const principal = { userId: 'user-1', sessionId: 'session-1', displayName: 'Learner', expiresAt: '2099-01-01T00:00:00.000Z' }

class CatalogStatement {
  constructor(private readonly rows: unknown[]) {}
  bind() { return this }
  async all<T>() { return { results: this.rows as T[] } }
}

test('hydrates owned semesters, courses, documents, chapters, buildings, and progress', async () => {
  const rows = [{
    semester_id: 'semester-1', semester_label: 'Fall 2026', course_id: 'course-1', course_name: 'Economics', course_description: 'Imported',
    document_id: 'document-1', original_filename: 'notes.pdf', document_status: 'ready', storage_key: null, document_created_at: '2026-12-30', document_processed_at: '2026-12-30', document_processing_error: null,
    chapter_id: 'chapter-1', chapter_title: 'Supply and Demand', chapter_summary: 'Markets', learning_objective: 'Explain equilibrium', order_index: 0,
    building_id: 'building-1', architecture_type: 'library', local_position_json: '[1,0,2]', building_state: 'fading', building_stage: 2, revision_priority: 70, needs_revision: 1, recommended_activity: 'Recall',
    recall_score: 72, teach_back_score: 65, application_score: null, open_revision_reason: 'Recall is fading', open_revision_priority: 70, last_evidence_at: '2026-12-30',
  }]
  const db = { prepare() { return new CatalogStatement(rows) } }
  const result = await getCatalog({ DB: db } as never, principal)
  const course = result.semesters[0].courses[0]
  assert.equal(result.semesters.length, 1)
  assert.equal(course.documents[0].storage, 'extracted_only')
  assert.equal(course.documents[0].originalRetained, false)
  assert.equal(course.chapters[0].id, 'chapter-1')
  assert.equal(course.chapters[0].building.state, 'fading')
  assert.equal(course.chapters[0].progress.openRevision?.priority, 70)
})
