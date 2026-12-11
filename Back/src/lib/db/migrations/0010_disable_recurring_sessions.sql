-- 정기 세션 전부 끄기 (사용자 요청 2026-12-11): 39기 일정은 엑셀 일괄 등록으로 넣는다.
-- 1) 사이트 설정의 월·목 자동 정기 세션 끄기 (값은 남겨 두어 관리자가 다시 켤 수 있음)
UPDATE site_settings SET value = jsonb_set(value, '{enabled}', 'false'::jsonb), updated_at = now()::text WHERE key = 'schedule_recurring';
-- 2) 관리자가 '반복'으로 등록한 일정도 숨김 (지우지 않고 deleted_at만 채움 → 되돌릴 수 있음)
UPDATE schedule_events SET deleted_at = now()::text, updated_at = now()::text WHERE recurrence = 'WEEKLY_MON_THU' AND deleted_at IS NULL;
