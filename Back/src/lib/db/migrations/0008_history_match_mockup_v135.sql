-- 실제 사이트 History를 시안 v135 연혁과 똑같이 맞춘다(사용자 요청 2026-12-09).
-- 연혁은 관리자 수정 API가 없어 DB 내용은 마이그레이션으로만 바뀐다. 그래서 전부 지우고 시안 목록을 그대로 넣는다.
-- 화면 매핑(frontend-mapper): content = 대회·항목 이름, term_label = 결과(오른쪽 작은 글씨), is_highlight = 수상 여부.
-- sort_order 순서가 같은 해 안의 줄 순서가 된다. 2008–2020 안내 줄과 IVY 문구는 화면 코드가 직접 그린다.
DELETE FROM history_events;

INSERT INTO history_events (id, year, term_label, month, content, is_highlight, sort_order, created_at, updated_at)
VALUES
  ('history-2026-recruit',      2026, NULL,                 NULL, '39기 모집 · 파생상품 · 퀀트 · IBD · 리서치 4개 팀', FALSE, 10, now()::text, now()::text),
  ('history-2026-hasfca-h1',    2026, '초대 우승',          NULL, 'HASFCA 연합세션 (리서치팀) · 상반기',              TRUE,  11, now()::text, now()::text),
  ('history-2026-hasfca-h2',    2026, '2회 우승',           NULL, 'HASFCA 연합세션 (리서치팀) · 하반기',              TRUE,  12, now()::text, now()::text),
  ('history-2026-hiffy-h2',     2026, '초대 우승',          NULL, 'HIFFY 연합세션 · 하반기',                          TRUE,  13, now()::text, now()::text),
  ('history-2025-iqc',          2025, '한국 본선 2팀 진출', NULL, 'WorldQuant International Quant Championship',      TRUE,  20, now()::text, now()::text),
  ('history-2025-cfa',          2025, '한국 본선 입상',     NULL, 'CFA Research Challenge',                           TRUE,  21, now()::text, now()::text),
  ('history-2024-cfa',          2024, '한국 본선 입상 · 결선 진출', NULL, 'CFA Research Challenge',                   TRUE,  30, now()::text, now()::text),
  ('history-2023-iqc',          2023, '한국 본선 입상',     NULL, 'WorldQuant International Quant Championship',      TRUE,  40, now()::text, now()::text),
  ('history-2023-cfa',          2023, '한국 본선 입상',     NULL, 'CFA Research Challenge',                           TRUE,  41, now()::text, now()::text),
  ('history-2022-db',           2022, '본선 입상',          NULL, 'DB GAPS 투자대회 · DB 금융경제공모전',              TRUE,  50, now()::text, now()::text),
  ('history-2022-cfa',          2022, '한국 본선 입상',     NULL, 'CFA Research Challenge',                           TRUE,  51, now()::text, now()::text),
  ('history-2021-cfa',          2021, '한국 본선 입상',     NULL, 'CFA Research Challenge',                           TRUE,  60, now()::text, now()::text),
  ('history-2021-krx',          2021, '본선 입상',          NULL, '한국거래소 파생상품 경진대회',                     TRUE,  61, now()::text, now()::text),
  ('history-2007-founded',      2007, NULL,                 NULL, '한양대학교 금융공학회 결성',                       FALSE, 70, now()::text, now()::text);
