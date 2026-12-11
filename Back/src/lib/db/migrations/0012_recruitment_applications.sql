-- 홈페이지 지원서 접수 (사용자 요청 2026-12-11): 메일 대신 홈페이지로 지원. 비회원이 제출, 관리자만 열람.
-- 지원서 PDF는 비공개 저장소(Blob private)에 두고 file_key만 기록한다.
CREATE TABLE IF NOT EXISTS recruitment_applications (
  id TEXT PRIMARY KEY,
  cohort INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  department TEXT NOT NULL,
  student_year INTEGER NOT NULL,
  team TEXT NOT NULL CHECK (team IN ('DERIVATIVES','QUANT','IBD','RESEARCH')),
  file_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  privacy_consent_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS recruitment_applications_cohort_email_idx ON recruitment_applications (cohort, lower(email)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS recruitment_applications_created_idx ON recruitment_applications (created_at DESC);

ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_action_check;
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_action_check CHECK (action IN ('USER_APPROVED','USER_REJECTED','ROLE_CHANGED','POST_CREATED','POST_UPDATED','POST_DELETED','ATTACHMENT_DOWNLOADED','INTERVIEW_VIEWED','BANNER_UPDATED','APPLICATION_FORM_UPDATED','RECRUITMENT_ASSET_UPDATED','PROFILE_UPDATED','PROFILE_PHOTO_UPDATED','PASSWORD_RESET_REQUESTED','PASSWORD_RESET_COMPLETED','REPORT_VISIBILITY_CHANGED','SCHEDULE_CREATED','SCHEDULE_UPDATED','SCHEDULE_DELETED','SETTING_UPDATED','APPLICATION_VIEWED','APPLICATION_DELETED'));
