INSERT INTO history_events (id, year, term_label, month, content, is_highlight, sort_order, created_at, updated_at)
VALUES
  ('history-2026-hasfca-h1', 2026, '상반기', NULL, 'HASFCA 연합세션(리서치팀) 초대 우승', TRUE, 10, now()::text, now()::text),
  ('history-2026-hasfca-h2', 2026, '하반기', NULL, 'HASFCA 연합세션(리서치팀) 2회 우승', TRUE, 11, now()::text, now()::text),
  ('history-2026-hiffy-h2', 2026, '하반기', NULL, 'HIFFY 연합세션 초대 우승', TRUE, 12, now()::text, now()::text)
ON CONFLICT (id) DO NOTHING;

UPDATE history_events
SET content = '한양금융공학회 설립 — 파생상품에 대한 관심을 학내의 깊이 있는 학습으로 이어 가기 위해 세워졌습니다.'
WHERE year = 2007
  AND content = '한양금융공학회 설립 — 파생상품에 대한 관심을 학내의 깊이 있는 학습으로';
