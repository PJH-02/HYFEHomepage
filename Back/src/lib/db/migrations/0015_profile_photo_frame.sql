-- 증명사진 수동 보정값(관리자). "확대,좌우,위아래" 예: 1.12,0.5,0.3 — 확대 1~1.5배, 좌우·위아래는 확대로 생긴 여유 중 위치(0~1).
-- 비어 있으면 화면에서 머리 꼭대기·어깨선을 재서 자동으로 맞춘다. 사진을 새로 올리면 비운다.
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS photo_frame TEXT;
