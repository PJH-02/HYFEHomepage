-- 지원서 '기본사항'을 홈페이지 양식에서 직접 받기 (사용자 요청 2026-12-11): 임원진이 표로 바로 볼 수 있게.
-- 사진은 비공개 저장소(photo_key), 나머지는 칸으로. 이전에 받은 지원서는 비어 있을 수 있어 NULL 허용.
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS birth_date TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS grade INTEGER;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS student_no TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS double_major TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS high_school TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS military TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS career_goal TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS graduation_expected TEXT;
ALTER TABLE recruitment_applications ADD COLUMN IF NOT EXISTS photo_key TEXT;
