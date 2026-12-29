PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 80),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS demo_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_demo_sessions_token_hash ON demo_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_demo_sessions_user_id ON demo_sessions(user_id);

CREATE TABLE IF NOT EXISTS semesters (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 120),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, label)
);

CREATE INDEX IF NOT EXISTS idx_semesters_user_id ON semesters(user_id);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY NOT NULL,
  semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_courses_semester_id ON courses(semester_id);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  original_filename TEXT NOT NULL CHECK (length(original_filename) BETWEEN 1 AND 255),
  mime_type TEXT NOT NULL,
  storage_key TEXT,
  file_hash TEXT,
  processing_status TEXT NOT NULL CHECK (processing_status IN ('uploaded', 'processing', 'ready', 'failed')),
  processing_error TEXT,
  created_at TEXT NOT NULL,
  processed_at TEXT,
  UNIQUE(course_id, file_hash)
);

CREATE INDEX IF NOT EXISTS idx_documents_course_id ON documents(course_id);

CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 240),
  summary TEXT NOT NULL DEFAULT '',
  learning_objective TEXT NOT NULL DEFAULT '',
  order_index INTEGER NOT NULL CHECK (order_index >= 0),
  created_at TEXT NOT NULL,
  UNIQUE(course_id, order_index)
);

CREATE INDEX IF NOT EXISTS idx_chapters_course_id ON chapters(course_id);

CREATE TABLE IF NOT EXISTS document_chunks (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
  section_title TEXT NOT NULL DEFAULT '',
  page_start INTEGER CHECK (page_start IS NULL OR page_start >= 1),
  page_end INTEGER CHECK (page_end IS NULL OR page_end >= page_start),
  text TEXT NOT NULL CHECK (length(text) > 0),
  sequence_number INTEGER NOT NULL CHECK (sequence_number >= 0),
  UNIQUE(document_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id ON document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_chapter_id ON document_chunks(chapter_id);

CREATE TABLE IF NOT EXISTS buildings (
  id TEXT PRIMARY KEY NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL UNIQUE REFERENCES chapters(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 240),
  architecture_type TEXT NOT NULL,
  local_position_json TEXT NOT NULL DEFAULT '[0,0,0]',
  state TEXT NOT NULL CHECK (state IN ('solid', 'fading', 'dashed_ghost', 'under_construction')),
  stage INTEGER NOT NULL DEFAULT 0 CHECK (stage BETWEEN 0 AND 5),
  revision_priority INTEGER NOT NULL DEFAULT 0 CHECK (revision_priority BETWEEN 0 AND 100),
  needs_revision INTEGER NOT NULL DEFAULT 0 CHECK (needs_revision IN (0, 1)),
  recommended_activity TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_buildings_course_id ON buildings(course_id);

CREATE TABLE IF NOT EXISTS learning_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('practice', 'prove_it')),
  state TEXT NOT NULL CHECK (state IN ('active', 'completed', 'needs_revision', 'abandoned', 'failed_recovery')),
  current_activity TEXT NOT NULL,
  completion_reason TEXT,
  started_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_learning_sessions_user_id ON learning_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_chapter_id ON learning_sessions(chapter_id);

CREATE TABLE IF NOT EXISTS learning_turns (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES learning_sessions(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL CHECK (sequence_number >= 0),
  activity TEXT NOT NULL,
  student_text TEXT,
  assistant_text TEXT,
  source_references_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE(session_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_learning_turns_session_id ON learning_turns(session_id);

CREATE TABLE IF NOT EXISTS evaluations (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES learning_sessions(id) ON DELETE CASCADE,
  turn_id TEXT NOT NULL REFERENCES learning_turns(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('recall', 'teach_back', 'application', 'delayed_retention')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'successful', 'failed')),
  score INTEGER CHECK (score IS NULL OR score BETWEEN 0 AND 100),
  feedback TEXT NOT NULL DEFAULT '',
  misconceptions_json TEXT NOT NULL DEFAULT '[]',
  evidence_json TEXT NOT NULL DEFAULT '{}',
  confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  model_version TEXT,
  prompt_version TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_evaluations_session_id ON evaluations(session_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_turn_id ON evaluations(turn_id);

CREATE TABLE IF NOT EXISTS learning_evidence (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES learning_sessions(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('recall', 'teach_back', 'application', 'delayed_retention')),
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  demonstrated INTEGER NOT NULL CHECK (demonstrated IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_learning_evidence_user_chapter ON learning_evidence(user_id, chapter_id);

CREATE TABLE IF NOT EXISTS revision_flags (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  priority INTEGER NOT NULL CHECK (priority BETWEEN 0 AND 100),
  status TEXT NOT NULL CHECK (status IN ('open', 'cleared')),
  created_at TEXT NOT NULL,
  cleared_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_revision_flags_user_status ON revision_flags(user_id, status);

CREATE TABLE IF NOT EXISTS observatory_recommendations (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL CHECK (priority BETWEEN 0 AND 100),
  reason TEXT NOT NULL,
  evidence_summary TEXT NOT NULL DEFAULT '',
  generated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_observatory_recommendations_user ON observatory_recommendations(user_id, priority DESC);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  operation TEXT NOT NULL,
  key TEXT NOT NULL,
  response_status INTEGER,
  response_body TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY(user_id, operation, key)
);
