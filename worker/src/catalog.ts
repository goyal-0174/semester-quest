import type { SessionPrincipal } from './security'

type CatalogRow = {
  semester_id: string
  semester_label: string
  course_id: string
  course_name: string
  course_description: string
  document_id: string | null
  original_filename: string | null
  document_status: string | null
  storage_key: string | null
  document_created_at: string | null
  document_processed_at: string | null
  document_processing_error: string | null
  chapter_id: string | null
  chapter_title: string | null
  chapter_summary: string | null
  learning_objective: string | null
  order_index: number | null
  building_id: string | null
  architecture_type: string | null
  local_position_json: string | null
  building_state: string | null
  building_stage: number | null
  revision_priority: number | null
  needs_revision: number | null
  recommended_activity: string | null
  recall_score: number | null
  teach_back_score: number | null
  application_score: number | null
  open_revision_reason: string | null
  open_revision_priority: number | null
  last_evidence_at: string | null
  completion_status: string | null
  foundational_understanding: number | null
  mastery_status: string | null
  support_attempts: number | null
  checkpoint_passed: number | null
  last_next_action: string | null
  last_misconception: string | null
}

export type CatalogChapter = {
  id: string
  documentId: string | null
  title: string
  summary: string
  learningObjective: string
  order: number
  building: {
    id: string | null
    architecture: string | null
    localPosition: [number, number, number]
    state: string | null
    stage: number
    revisionPriority: number
    needsRevision: boolean
    recommendedActivity: string
  }
  progress: {
    recallScore: number | null
    teachBackScore: number | null
    applicationScore: number | null
    lastEvidenceAt: string | null
    openRevision: { reason: string; priority: number } | null
    completionStatus: 'not_started' | 'in_progress' | 'completed'
    foundational: boolean
    masteryStatus: 'not_mastered' | 'needs_revision' | 'mastered'
    supportAttempts: number
    checkpointPassed: boolean
    nextAction: 'continue' | 'revise' | 'basic_checkpoint'
    misconception: string
  }
}

export type CatalogDocument = {
  id: string
  filename: string
  status: string
  storage: 'r2' | 'extracted_only'
  originalRetained: boolean
  createdAt: string
  processedAt: string | null
  processingError: string | null
  chapters: CatalogChapter[]
}

export type CatalogCourse = {
  id: string
  name: string
  description: string
  documents: CatalogDocument[]
  chapters: CatalogChapter[]
}

export type CatalogSemester = {
  id: string
  label: string
  courses: CatalogCourse[]
}

function position(value: string | null): [number, number, number] {
  try {
    const parsed = JSON.parse(value ?? '[0,0,0]')
    return Array.isArray(parsed) && parsed.length === 3 && parsed.every((item) => typeof item === 'number') ? parsed as [number, number, number] : [0, 0, 0]
  } catch { return [0, 0, 0] }
}

function chapter(row: CatalogRow): CatalogChapter | null {
  if (!row.chapter_id || !row.chapter_title) return null
  return {
    id: row.chapter_id,
    documentId: row.document_id,
    title: row.chapter_title,
    summary: row.chapter_summary ?? '',
    learningObjective: row.learning_objective ?? '',
    order: row.order_index ?? 0,
    building: {
      id: row.building_id,
      architecture: row.architecture_type,
      localPosition: position(row.local_position_json),
      state: row.building_state,
      stage: row.building_stage ?? 0,
      revisionPriority: row.revision_priority ?? 0,
      needsRevision: row.needs_revision === 1 || Boolean(row.open_revision_reason),
      recommendedActivity: row.recommended_activity ?? 'Start with source-free recall.',
    },
    progress: {
      recallScore: row.recall_score,
      teachBackScore: row.teach_back_score,
      applicationScore: row.application_score,
      lastEvidenceAt: row.last_evidence_at,
      openRevision: row.open_revision_reason ? { reason: row.open_revision_reason, priority: row.open_revision_priority ?? 0 } : null,
      completionStatus: (row.completion_status === 'completed' || row.completion_status === 'in_progress' ? row.completion_status : 'not_started') as 'not_started' | 'in_progress' | 'completed',
      foundational: row.foundational_understanding === 1 || row.checkpoint_passed === 1,
      masteryStatus: (row.mastery_status === 'mastered' || row.mastery_status === 'needs_revision' ? row.mastery_status : 'not_mastered') as 'not_mastered' | 'needs_revision' | 'mastered',
      supportAttempts: row.support_attempts ?? 0,
      checkpointPassed: row.checkpoint_passed === 1,
      nextAction: (row.last_next_action === 'revise' || row.last_next_action === 'basic_checkpoint' ? row.last_next_action : 'continue') as 'continue' | 'revise' | 'basic_checkpoint',
      misconception: row.last_misconception ?? '',
    },
  }
}

export async function getCatalog(env: { DB: D1Database }, principal: SessionPrincipal) {
  const rows = await env.DB.prepare(`SELECT
      semesters.id AS semester_id, semesters.label AS semester_label,
      courses.id AS course_id, courses.name AS course_name, courses.description AS course_description,
      documents.id AS document_id, documents.original_filename, documents.processing_status AS document_status,
      documents.storage_key, documents.created_at AS document_created_at, documents.processed_at AS document_processed_at,
      documents.processing_error AS document_processing_error,
      chapters.id AS chapter_id, chapters.title AS chapter_title, chapters.summary AS chapter_summary,
      chapters.learning_objective, chapters.order_index,
      buildings.id AS building_id, buildings.architecture_type, buildings.local_position_json,
      buildings.state AS building_state, buildings.stage AS building_stage, buildings.revision_priority,
      buildings.needs_revision, buildings.recommended_activity,
      (SELECT MAX(learning_evidence.score) FROM learning_evidence WHERE learning_evidence.chapter_id = chapters.id AND learning_evidence.user_id = semesters.user_id AND learning_evidence.evidence_type = 'recall') AS recall_score,
      (SELECT MAX(learning_evidence.score) FROM learning_evidence WHERE learning_evidence.chapter_id = chapters.id AND learning_evidence.user_id = semesters.user_id AND learning_evidence.evidence_type = 'teach_back') AS teach_back_score,
      (SELECT MAX(learning_evidence.score) FROM learning_evidence WHERE learning_evidence.chapter_id = chapters.id AND learning_evidence.user_id = semesters.user_id AND learning_evidence.evidence_type = 'application') AS application_score,
      (SELECT revision_flags.reason FROM revision_flags WHERE revision_flags.chapter_id = chapters.id AND revision_flags.user_id = semesters.user_id AND revision_flags.status = 'open' ORDER BY revision_flags.priority DESC LIMIT 1) AS open_revision_reason,
      (SELECT revision_flags.priority FROM revision_flags WHERE revision_flags.chapter_id = chapters.id AND revision_flags.user_id = semesters.user_id AND revision_flags.status = 'open' ORDER BY revision_flags.priority DESC LIMIT 1) AS open_revision_priority,
      (SELECT MAX(learning_evidence.created_at) FROM learning_evidence WHERE learning_evidence.chapter_id = chapters.id AND learning_evidence.user_id = semesters.user_id) AS last_evidence_at,
      chapter_learning_state.completion_status, chapter_learning_state.foundational_understanding, chapter_learning_state.mastery_status,
      chapter_learning_state.support_attempts, chapter_learning_state.checkpoint_passed, chapter_learning_state.last_next_action, chapter_learning_state.last_misconception
    FROM semesters
    JOIN courses ON courses.semester_id = semesters.id
    LEFT JOIN documents ON documents.course_id = courses.id
    LEFT JOIN chapters ON chapters.course_id = courses.id AND chapters.document_id = documents.id
    LEFT JOIN buildings ON buildings.chapter_id = chapters.id
    LEFT JOIN chapter_learning_state ON chapter_learning_state.chapter_id = chapters.id AND chapter_learning_state.user_id = semesters.user_id
    WHERE semesters.user_id = ?1
    ORDER BY semesters.label, courses.name, documents.created_at, chapters.order_index`).bind(principal.userId).all<CatalogRow>()

  const semesters = new Map<string, CatalogSemester>()
  const courses = new Map<string, CatalogCourse>()
  const documents = new Map<string, CatalogDocument>()
  for (const row of rows.results) {
    let semester = semesters.get(row.semester_id)
    if (!semester) { semester = { id: row.semester_id, label: row.semester_label, courses: [] }; semesters.set(row.semester_id, semester) }
    let course = courses.get(row.course_id)
    if (!course) { course = { id: row.course_id, name: row.course_name, description: row.course_description, documents: [], chapters: [] }; courses.set(row.course_id, course); semester.courses.push(course) }
    const currentChapter = chapter(row)
    if (currentChapter && !course.chapters.some((item) => item.id === currentChapter.id)) course.chapters.push(currentChapter)
    if (row.document_id && !documents.has(row.document_id)) {
      const document: CatalogDocument = { id: row.document_id, filename: row.original_filename ?? 'document.pdf', status: row.document_status ?? 'uploaded', storage: row.storage_key ? 'r2' : 'extracted_only', originalRetained: Boolean(row.storage_key), createdAt: row.document_created_at ?? '', processedAt: row.document_processed_at, processingError: row.document_processing_error, chapters: [] }
      documents.set(row.document_id, document); course.documents.push(document)
    }
    if (currentChapter && row.document_id) {
      const document = documents.get(row.document_id)
      if (document && !document.chapters.some((item) => item.id === currentChapter.id)) document.chapters.push(currentChapter)
    }
  }
  return { semesters: [...semesters.values()] }
}
