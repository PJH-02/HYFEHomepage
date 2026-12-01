ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS executive_cohort INTEGER;
ALTER TABLE member_profiles DROP CONSTRAINT IF EXISTS member_profiles_executive_cohort_check;
ALTER TABLE member_profiles ADD CONSTRAINT member_profiles_executive_cohort_check CHECK (executive_cohort IS NULL OR (executive_cohort BETWEEN 0 AND 99));
