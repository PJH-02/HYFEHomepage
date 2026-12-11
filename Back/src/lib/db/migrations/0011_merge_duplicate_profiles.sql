-- 같은 사람 프로필이 두 개 생긴 것 합치기 (사용자 요청 2026-12-11)
-- 원인: 관리자가 먼저 만든 프로필(계정 연결 없음)이 있는데, 가입·본인 프로필 저장 때 그 프로필에 연결하지 않고 새 프로필을 만들었다.
--       예) 38기 정아연: 관리자 임원 프로필(경력 3개) + 본인 계정 프로필(경력 없음, 다른 사진) → Member 38기에 두 번 표시.
-- 처리: 계정에 연결된 프로필(P)과 같은 기수·같은 이름(공백 무시)의 연결 안 된 프로필(T)이 정확히 하나면
--       T를 남기고(관리자가 넣은 정보·사진 유지) 계정을 T로 옮긴 뒤 P는 숨김(deleted_at). T에 비어 있는 칸만 P 값으로 채운다.
-- 재발 방지는 claimUnlinkedProfile(가입 승인 · 내 프로필 저장 · 사진 올리기 때 먼저 연결)에서 한다.
CREATE TEMP TABLE profile_merge ON COMMIT DROP AS
SELECT p.id AS dup_id, t.id AS keep_id, p.user_id, p.department, p.student_year, p.careers, p.photo_key, p.public_consent_at
FROM member_profiles p
JOIN member_profiles t
  ON t.user_id IS NULL AND t.deleted_at IS NULL AND t.id <> p.id
 AND t.cohort = p.cohort
 AND regexp_replace(t.name, '\s', '', 'g') = regexp_replace(p.name, '\s', '', 'g')
WHERE p.user_id IS NOT NULL AND p.deleted_at IS NULL
  AND (SELECT count(*) FROM member_profiles x
       WHERE x.user_id IS NULL AND x.deleted_at IS NULL AND x.cohort = p.cohort
         AND regexp_replace(x.name, '\s', '', 'g') = regexp_replace(p.name, '\s', '', 'g')) = 1;

-- 1) 계정 쪽 프로필은 숨기고 계정 연결을 푼다 (user_id는 UNIQUE라 먼저 비워야 옮길 수 있음)
UPDATE member_profiles p SET user_id = NULL, deleted_at = now()::text, updated_at = now()::text
FROM profile_merge m WHERE p.id = m.dup_id;

-- 2) 관리자 프로필에 계정을 연결하고, 비어 있는 칸만 채운다
UPDATE member_profiles t SET
  user_id = m.user_id,
  department = COALESCE(NULLIF(t.department, ''), m.department),
  student_year = COALESCE(t.student_year, m.student_year),
  careers = CASE WHEN jsonb_array_length(COALESCE(t.careers, '[]'::jsonb)) = 0 THEN m.careers ELSE t.careers END,
  photo_key = COALESCE(t.photo_key, m.photo_key),
  public_consent_at = COALESCE(t.public_consent_at, m.public_consent_at),
  updated_at = now()::text
FROM profile_merge m WHERE t.id = m.keep_id;
