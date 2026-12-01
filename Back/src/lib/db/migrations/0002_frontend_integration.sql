ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS cohort INTEGER;
ALTER TABLE users ADD COLUMN IF NOT EXISTS team TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_consent_at TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS users_active_email_ci_idx ON users(lower(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_login_id_ci_idx ON users(lower(login_id));

ALTER TABLE posts ADD COLUMN IF NOT EXISTS team TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS sub_kind TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS cohort INTEGER;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS employment_type TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS presenters JSONB;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS event_date TEXT;
UPDATE posts SET team='RESEARCH', sub_kind=CASE WHEN category IN ('industry','corporate') THEN category ELSE sub_kind END WHERE board_type='PUBLIC_REPORT' AND team IS NULL;
UPDATE posts SET team=CASE board_type WHEN 'TEAM_IB_OUTPUT' THEN 'IBD' WHEN 'TEAM_RESEARCH_OUTPUT' THEN 'RESEARCH' WHEN 'TEAM_DERIVATIVES_OUTPUT' THEN 'DERIVATIVES' WHEN 'TEAM_QUANT_OUTPUT' THEN 'QUANT' ELSE team END WHERE team IS NULL AND board_type IN ('TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT');
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_board_type_check;
ALTER TABLE posts ADD CONSTRAINT posts_board_type_check CHECK (board_type IN ('PUBLIC_REPORT','TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT','MEMBER_NOTICE','INTERVIEW_REVIEW','RECRUIT_MATERIAL','CASE_STUDY'));

CREATE TABLE IF NOT EXISTS member_profiles (
 id TEXT PRIMARY KEY, user_id TEXT UNIQUE REFERENCES users(id), name TEXT NOT NULL, cohort INTEGER,
 team TEXT, department TEXT, careers JSONB NOT NULL DEFAULT '[]'::jsonb, photo_key TEXT,
 public_consent_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
 role_title TEXT, is_executive BOOLEAN NOT NULL DEFAULT FALSE, sort_order INTEGER NOT NULL DEFAULT 0, updated_by TEXT,
 CHECK (public_consent_at IS NULL OR (cohort IS NOT NULL AND cohort BETWEEN 0 AND 99))
);
CREATE TABLE IF NOT EXISTS password_reset_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), token_hash TEXT UNIQUE NOT NULL, expires_at TEXT NOT NULL, consumed_at TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS password_reset_active_idx ON password_reset_tokens(token_hash, expires_at) WHERE consumed_at IS NULL;
CREATE TABLE IF NOT EXISTS schedule_events (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT, starts_at TEXT NOT NULL, ends_at TEXT, scope TEXT NOT NULL DEFAULT 'ALL', source_post_id TEXT UNIQUE REFERENCES posts(id), recurrence TEXT, created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS request_rate_limits (bucket TEXT NOT NULL, window_start BIGINT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(bucket, window_start));

ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_action_check;
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_action_check CHECK (action IN ('USER_APPROVED','USER_REJECTED','ROLE_CHANGED','POST_CREATED','POST_UPDATED','POST_DELETED','ATTACHMENT_DOWNLOADED','INTERVIEW_VIEWED','BANNER_UPDATED','APPLICATION_FORM_UPDATED','RECRUITMENT_ASSET_UPDATED','PROFILE_UPDATED','PROFILE_PHOTO_UPDATED','PASSWORD_RESET_REQUESTED','PASSWORD_RESET_COMPLETED','REPORT_VISIBILITY_CHANGED','SCHEDULE_CREATED','SCHEDULE_UPDATED','SCHEDULE_DELETED','SETTING_UPDATED'));

INSERT INTO site_settings(key,value,updated_at) VALUES ('recruiting', '{"status":"SOON","cohort":39,"start":"2026-07-13","end":"2026-08-03","rows":[{"k":"서류 접수","s":"07-13","e":"07-26","note":"26일 자정까지"},{"k":"모집 설명회","s":"07-24","e":"07-24","note":"오후 7시 · Zoom","dot":true},{"k":"서류 결과 발표","s":"07-27","e":"07-28","soft":true},{"k":"스탁피치 제출","s":"07-30","e":"07-30","note":"리서치팀 지원자 · 자정","dot":true},{"k":"대면 면접","s":"07-31","e":"08-02"},{"k":"최종 합격 발표","s":"08-03","e":"08-03","dot":true}],"applyEmail":""}'::jsonb, now()::text) ON CONFLICT(key) DO NOTHING;
INSERT INTO site_settings(key,value,updated_at) VALUES ('schedule_recurring', '{"enabled":true,"rule":"WEEKLY_MON_THU","time":"19:00","scope":"ALL","title":"정기 세션","startDate":"2026-11-01","endDate":"2026-12-17"}'::jsonb, now()::text) ON CONFLICT(key) DO NOTHING;
