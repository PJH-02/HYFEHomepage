-- 연합 학술제 공식 표기는 HAFSCA(현수막 「제2회 HAFSCA 연합 학술제」 기준). 0006·0008에서 HASFCA로 잘못 넣은 표기를 고친다.
UPDATE history_events SET content = replace(content, 'HASFCA', 'HAFSCA'), updated_at = now()::text WHERE content LIKE '%HASFCA%';
