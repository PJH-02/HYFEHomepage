ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS student_year INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'member_profiles_student_year_range') THEN
    ALTER TABLE member_profiles ADD CONSTRAINT member_profiles_student_year_range CHECK (student_year IS NULL OR student_year BETWEEN 1950 AND 2100);
  END IF;
END $$;

UPDATE member_profiles SET student_year = CASE
  WHEN department ~ '^.+ +[0-9]{4}학번$' AND substring(department from '([0-9]{4})학번')::integer BETWEEN 1950 AND extract(year from now() at time zone 'Asia/Seoul')::integer THEN substring(department from '([0-9]{4})학번')::integer
  WHEN department ~ '^.+ +[0-9]{2}학번$' AND (CASE WHEN substring(department from '([0-9]{2})학번')::integer >= 50 THEN 1900 ELSE 2000 END + substring(department from '([0-9]{2})학번')::integer) BETWEEN 1950 AND extract(year from now() at time zone 'Asia/Seoul')::integer THEN CASE WHEN substring(department from '([0-9]{2})학번')::integer >= 50 THEN 1900 ELSE 2000 END + substring(department from '([0-9]{2})학번')::integer
  ELSE NULL END,
department = CASE
  WHEN department ~ '^.+ +[0-9]{4}학번$' AND substring(department from '([0-9]{4})학번')::integer BETWEEN 1950 AND extract(year from now() at time zone 'Asia/Seoul')::integer THEN regexp_replace(department, ' +[0-9]{4}학번$', '')
  WHEN department ~ '^.+ +[0-9]{2}학번$' AND (CASE WHEN substring(department from '([0-9]{2})학번')::integer >= 50 THEN 1900 ELSE 2000 END + substring(department from '([0-9]{2})학번')::integer) BETWEEN 1950 AND extract(year from now() at time zone 'Asia/Seoul')::integer THEN regexp_replace(department, ' +[0-9]{2}학번$', '')
  ELSE department END
WHERE student_year IS NULL AND department IS NOT NULL;
