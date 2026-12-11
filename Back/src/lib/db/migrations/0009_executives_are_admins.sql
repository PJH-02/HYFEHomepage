-- 관리자가 임원진으로 지정한 프로필에 연결된 계정은 모두 관리자 계정으로 (사용자 요청 2026-12-11).
-- 앞으로는 관리자 프로필 저장 시 API가 같은 일을 한다(promoteExecutiveAccount). 이 마이그레이션은 이미 지정된 임원진을 한 번 맞춘다.
UPDATE users SET role = 'ADMIN', approved_at = COALESCE(approved_at, now()::text), updated_at = now()::text
WHERE deleted_at IS NULL AND rejected_at IS NULL AND role <> 'ADMIN'
  AND id IN (SELECT user_id FROM member_profiles WHERE is_executive = TRUE AND deleted_at IS NULL AND user_id IS NOT NULL);
