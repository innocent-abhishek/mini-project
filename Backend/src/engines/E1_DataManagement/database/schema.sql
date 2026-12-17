-- PatentFind PostgreSQL 18 Relational Schema
-- Migrated from MongoDB Atlas (database: patentfind)

BEGIN;

-- ============================================================
-- 1. USERS & AUTHENTICATION
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  normalized_email VARCHAR(255) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'STUDENT', 'RESEARCHER', 'ATTORNEY')),
  country VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  city VARCHAR(100) NOT NULL,
  organization VARCHAR(200),
  role_specific_details JSONB,
  recovery_attempts INTEGER NOT NULL DEFAULT 0,
  is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  account_status VARCHAR(30) NOT NULL DEFAULT 'PENDING_VERIFICATION'
    CHECK (account_status IN ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DISABLED')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_account_status ON users (account_status);

CREATE TABLE IF NOT EXISTS user_security_questions (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer_hash TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, question)
);

CREATE INDEX IF NOT EXISTS idx_user_security_questions_user_id ON user_security_questions (user_id);

CREATE TABLE IF NOT EXISTS refresh_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  device_metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_refresh_sessions_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE NOT VALID
);

CREATE INDEX IF NOT EXISTS idx_refresh_sessions_user_id ON refresh_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_expires_at ON refresh_sessions (expires_at);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id ON email_verification_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_expires_at ON email_verification_tokens (expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at ON password_reset_tokens (expires_at);

-- ============================================================
-- 2. AUDIT LOGGING
-- ============================================================

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  action VARCHAR(200) NOT NULL,
  target_id TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp_desc ON audit_logs (timestamp DESC);

-- ============================================================
-- 3. NORMALIZED PATENT DOMAIN MODEL
-- ============================================================

CREATE TABLE IF NOT EXISTS patent_master (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  abstract TEXT,
  raw_extra JSONB,
  created_by TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_patent_master_created_by
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL NOT VALID,
  CONSTRAINT fk_patent_master_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES users(id) ON DELETE SET NULL NOT VALID
);

CREATE INDEX IF NOT EXISTS idx_patent_master_is_deleted ON patent_master (is_deleted);
CREATE INDEX IF NOT EXISTS idx_patent_master_created_at_desc ON patent_master (created_at DESC);

CREATE TABLE IF NOT EXISTS publication_details (
  patent_id TEXT PRIMARY KEY REFERENCES patent_master(id) ON DELETE CASCADE,
  jurisdiction TEXT,
  kind TEXT,
  display_key TEXT,
  lens_id TEXT,
  publication_date DATE,
  publication_date_raw TEXT,
  publication_year INTEGER
);

CREATE INDEX IF NOT EXISTS idx_publication_details_jurisdiction ON publication_details (jurisdiction) WHERE length(jurisdiction) <= 64;
CREATE INDEX IF NOT EXISTS idx_publication_details_display_key ON publication_details (display_key);
CREATE INDEX IF NOT EXISTS idx_publication_details_lens_id ON publication_details (lens_id);
CREATE INDEX IF NOT EXISTS idx_publication_details_pub_date ON publication_details (publication_date);
CREATE INDEX IF NOT EXISTS idx_publication_details_pub_year ON publication_details (publication_year);

CREATE TABLE IF NOT EXISTS application_details (
  patent_id TEXT PRIMARY KEY REFERENCES patent_master(id) ON DELETE CASCADE,
  application_number TEXT,
  application_date DATE,
  application_date_raw TEXT,
  earliest_priority_date DATE,
  earliest_priority_date_raw TEXT
);

CREATE INDEX IF NOT EXISTS idx_application_details_app_num ON application_details (application_number);
CREATE INDEX IF NOT EXISTS idx_application_details_app_date ON application_details (application_date);
CREATE INDEX IF NOT EXISTS idx_application_details_earliest_prio ON application_details (earliest_priority_date);

CREATE TABLE IF NOT EXISTS document_details (
  patent_id TEXT PRIMARY KEY REFERENCES patent_master(id) ON DELETE CASCADE,
  document_type TEXT,
  has_full_text BOOLEAN NOT NULL DEFAULT FALSE,
  original_patent_url TEXT
);

CREATE INDEX IF NOT EXISTS idx_document_details_doc_type ON document_details (document_type);
CREATE INDEX IF NOT EXISTS idx_document_details_has_full_text ON document_details (has_full_text);

CREATE TABLE IF NOT EXISTS legal_status (
  patent_id TEXT PRIMARY KEY REFERENCES patent_master(id) ON DELETE CASCADE,
  status TEXT
);

CREATE INDEX IF NOT EXISTS idx_legal_status_status ON legal_status (status);

CREATE TABLE IF NOT EXISTS citation_details (
  patent_id TEXT PRIMARY KEY REFERENCES patent_master(id) ON DELETE CASCADE,
  cites_patent_count INTEGER NOT NULL DEFAULT 0,
  cited_by_patent_count INTEGER NOT NULL DEFAULT 0,
  npl_citation_count INTEGER NOT NULL DEFAULT 0,
  npl_resolved_citation_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sequence_details (
  patent_id TEXT PRIMARY KEY REFERENCES patent_master(id) ON DELETE CASCADE,
  sequence_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS family_details (
  patent_id TEXT PRIMARY KEY REFERENCES patent_master(id) ON DELETE CASCADE,
  simple_family_size INTEGER NOT NULL DEFAULT 0,
  extended_family_size INTEGER NOT NULL DEFAULT 0,
  simple_family_jurisdictions TEXT[] NOT NULL DEFAULT '{}',
  extended_family_jurisdictions TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS family_member (
  id BIGSERIAL PRIMARY KEY,
  patent_id TEXT NOT NULL REFERENCES patent_master(id) ON DELETE CASCADE,
  family_type VARCHAR(16) NOT NULL CHECK (family_type IN ('SIMPLE', 'EXTENDED')),
  member_key TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (patent_id, family_type, member_key, position)
);

CREATE INDEX IF NOT EXISTS idx_family_member_patent_id ON family_member (patent_id);

CREATE TABLE IF NOT EXISTS applicant (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS patent_applicant (
  patent_id TEXT NOT NULL REFERENCES patent_master(id) ON DELETE CASCADE,
  applicant_id INTEGER NOT NULL REFERENCES applicant(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (patent_id, applicant_id)
);

CREATE INDEX IF NOT EXISTS idx_patent_applicant_applicant_id ON patent_applicant (applicant_id);

CREATE TABLE IF NOT EXISTS inventor (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS patent_inventor (
  patent_id TEXT NOT NULL REFERENCES patent_master(id) ON DELETE CASCADE,
  inventor_id INTEGER NOT NULL REFERENCES inventor(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (patent_id, inventor_id)
);

CREATE INDEX IF NOT EXISTS idx_patent_inventor_inventor_id ON patent_inventor (inventor_id);

CREATE TABLE IF NOT EXISTS priority_details (
  id SERIAL PRIMARY KEY,
  priority_number TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS patent_priority (
  patent_id TEXT NOT NULL REFERENCES patent_master(id) ON DELETE CASCADE,
  priority_id INTEGER NOT NULL REFERENCES priority_details(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (patent_id, priority_id)
);

CREATE INDEX IF NOT EXISTS idx_patent_priority_priority_id ON patent_priority (priority_id);

CREATE TABLE IF NOT EXISTS classification (
  id SERIAL PRIMARY KEY,
  scheme VARCHAR(10) NOT NULL CHECK (scheme IN ('CPC', 'IPCR')),
  code TEXT NOT NULL,
  UNIQUE (scheme, code)
);

CREATE TABLE IF NOT EXISTS patent_classification (
  patent_id TEXT NOT NULL REFERENCES patent_master(id) ON DELETE CASCADE,
  classification_id INTEGER NOT NULL REFERENCES classification(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (patent_id, classification_id)
);

CREATE INDEX IF NOT EXISTS idx_patent_classification_class_id ON patent_classification (classification_id);

-- ============================================================
-- 4. PERSISTENT INVERTED INDEX, METADATA & BENCHMARKS
-- ============================================================

CREATE TABLE IF NOT EXISTS inverted_index_terms (
  term TEXT PRIMARY KEY,
  doc_frequency INTEGER NOT NULL DEFAULT 0,
  postings JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inverted_index_terms_doc_freq ON inverted_index_terms (doc_frequency);
CREATE INDEX IF NOT EXISTS idx_inverted_index_terms_postings_gin ON inverted_index_terms USING GIN (postings jsonb_path_ops);

CREATE TABLE IF NOT EXISTS search_index_metadata (
  id TEXT PRIMARY KEY,
  index_version VARCHAR(50) NOT NULL DEFAULT '1.0.0',
  build_status VARCHAR(20) NOT NULL DEFAULT 'IDLE'
    CHECK (build_status IN ('IDLE', 'BUILDING', 'READY', 'FAILED')),
  document_count INTEGER NOT NULL DEFAULT 0,
  total_terms INTEGER NOT NULL DEFAULT 0,
  build_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_build_duration_ms INTEGER NOT NULL DEFAULT 0,
  build_error TEXT,
  indexed_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  all_patent_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_search_index_metadata_status ON search_index_metadata (build_status);
CREATE INDEX IF NOT EXISTS idx_search_index_metadata_ts_desc ON search_index_metadata (build_timestamp DESC);

CREATE TABLE IF NOT EXISTS search_benchmarks (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_latest BOOLEAN NOT NULL DEFAULT TRUE,
  dataset JSONB NOT NULL,
  comparison JSONB NOT NULL,
  concurrency JSONB NOT NULL,
  queries JSONB NOT NULL,
  worker_telemetry JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_search_benchmarks_is_latest ON search_benchmarks (is_latest);
CREATE INDEX IF NOT EXISTS idx_search_benchmarks_ts_desc ON search_benchmarks (timestamp DESC);

COMMIT;

