ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_completed_at TEXT;

UPDATE users u
SET profile_completed_at = COALESCE(u.profile_completed_at, CURRENT_TIMESTAMP::text)
WHERE EXISTS (
  SELECT 1 FROM member_profiles p
  WHERE p.user_id = u.id AND p.deleted_at IS NULL
    AND length(trim(p.name)) BETWEEN 2 AND 40
    AND trim(p.name) !~ '[[:cntrl:]<>]'
    AND p.department IS NOT NULL
    AND length(trim(p.department)) BETWEEN 1 AND 120
    AND trim(p.department) ~ '[가-힣A-Za-z]'
    AND trim(p.department) !~ '[[:cntrl:]<>]'
);
