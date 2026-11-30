# HYFE_Homepage 통합 계획 — 백엔드 매칭 · CI/CD · Vercel 설정

작성일: 2026-11-30 · 대상 저장소: `PJH-02/HYFE_Homepage` (fork, upstream = `Sunnyhan5651/HYFE_Homepage`)

---

## 0. 현재 상태 진단

| 영역 | 상태 |
|---|---|
| `Front/` | **Next.js 앱이 아님.** 정적 시안 `design/mockup/home.html`(2,853줄, 모든 페이지가 한 파일) + 디자인 시스템(`tokens.css`, `components.css`) + 이미지. 데이터는 전부 하드코딩 예시. |
| `Back/` | 기존 사이트(`HYFE_website`, hyfe-website.vercel.app)와 **파일이 완전히 동일**. Next.js 16 + React 19, 자체 세션 인증, Neon Postgres(`@neondatabase/serverless`), Vercel Blob(private). 기존 디자인의 페이지까지 포함. |
| CI | 없음 (`.github/` 없음) |
| 배포 | Vercel 프로젝트 `HYFE_website`(기존 코드)만 연결됨 |

### 반드시 먼저 고쳐야 할 백엔드 구조 문제

1. **DB 저장 방식이 "전체 덤프 후 전체 재삽입".**
   `postgres-store.ts`의 `savePostgresDatabase()`는 매 쓰기마다 모든 테이블을 `DELETE` 한 뒤 전부 다시 `INSERT` 함.
   - Vercel 서버리스에서 요청 두 개가 동시에 쓰면 **나중 요청이 앞 요청의 변경을 지움**(lost update).
   - `audit_logs`가 쌓일수록 모든 쓰기가 느려짐.
   - 기존 앱과 새 앱이 **같은 DB를 동시에 쓰면, 기존 앱이 새 컬럼(email 등) 값을 지워버림** → DB 공유 금지(§7 참고).
2. 회원가입 API가 `team` 필드를 **명시적으로 거부**함 (`signup/route.ts`) — 시안은 팀·기수·이메일을 필수로 받음.
3. 이메일 컬럼이 없어 아이디/비밀번호 찾기 불가.
4. "Vercel Blob DB"라는 표현 정리: **Blob은 파일 저장소, DB가 아님.** 구조화 데이터는 Neon Postgres, 파일(PDF·사진·지원서)은 Blob.

---

## 1. 목표 아키텍처

```
GitHub PJH-02/HYFE_Homepage (main)
 ├─ Front/design/        ← 디자인 원본(팀원이 upstream에서 계속 수정) — 배포 대상 아님
 └─ Back/                ← 유일한 Next.js 앱 (Vercel Root Directory)
     ├─ src/styles/      ← Front의 tokens.css · components.css 복사(단일 원본은 Front)
     ├─ public/img/      ← Front/design/mockup/img 복사
     ├─ src/app/         ← 시안 기준으로 다시 만든 페이지
     └─ src/lib/db/      ← 행 단위 SQL로 다시 쓴 리포지토리
            │
            ├─ Neon Postgres (Vercel Marketplace 연동, preview는 브랜치 DB)
            └─ Vercel Blob (private store, 다운로드는 API 경유)
```

- 프론트를 따로 배포하지 않고 **Back 안의 Next.js로 시안을 이식**. (시안 README도 "Next.js로 옮김"을 전제로 함)
- 기존 `src/app/api/**` 라우트 함수 시그니처는 최대한 유지하고, 내부 리포지토리만 교체 → 기존 기능 보존.

---

## 2. 라우트 매핑 (시안 ↔ 기존 백엔드)

| 시안 주소 | 접근 | 기존 백엔드 | 해야 할 일 |
|---|---|---|---|
| `/` | 공개 | `/` | 시안 홈으로 교체. REPORTS 섹션 = 공개 리포트 최신 4개(DB) |
| `/about` `/history` `/curriculum` `/alumni` | 공개 | 동일 경로 존재 | 시안 디자인으로 교체. 연혁은 `history_events`, 알럼나이는 `alumni_profiles` 유지(초기엔 시안 값으로 seed) |
| `/member` | **공개** (기수별 멤버 소개) | 회원 전용 허브 | **의미가 바뀜.** 새 `member_profiles` 기반 공개 명단. 기존 허브는 `/lounge`로 이동 |
| `/member/edit` | 로그인 | 없음 | **신규** 내 정보 수정 + 사진 업로드 (§4.2) |
| `/reports`, `/reports/[id]` | 공개(학회원 공개 글은 비회원 목록에서 숨김) | `PUBLIC_REPORT` | 팀 탭·세부 분류·검색·관리자 공개 범위 토글 추가 (§4.3) |
| `/api/reports/[id]/download` | 공개/회원 | 없음 (`/api/attachments/[id]/download` 존재) | **신규** — 리포트의 대표 PDF 바로 내려받기 |
| `/recruiting` | 공개 | `/recruiting` + 지원서/가이드 다운로드 | 디자인 교체. 모집 상태·일정을 관리자 설정값으로 (§4.6) |
| `/lounge`, `/lounge/schedule` | 회원 | 없음 | **신규** 일정표 (§4.5) |
| `/lounge/interviews` | 회원 | `/member/interviews` (`INTERVIEW_REVIEW`) | 경로 이동 + 필드 추가(회사·부서·정규직/인턴·기수) + 서버 검색 |
| `/lounge/case-study` | 회원 | 없음 | **신규** 게시판 `CASE_STUDY` |
| (시안에 없음) 팀 게시판·공지·마켓 | 회원 | `/member/teams/*`, `/member/notices`, `/member/market` | **기능 유지**: `/lounge/teams/*`, `/lounge/notices`, `/lounge/market`로 옮기고 Lounge 하위 탭에 노출 |
| `/login` | 공개 | `/login` | "로그인 상태 유지"(세션 8시간 ↔ 30일), 회원 전용 접근 시 안내 문구 + `?next=` 복귀 |
| `/signup` | 공개 | `/signup` | 이름·기수·팀·아이디(중복확인)·비번·이메일·개인정보 동의 |
| `/find-id`, `/find-password` | 공개 | 없음 | **신규** — 이메일 발송 (§4.1) |
| `/logout` | — | `POST /api/auth/logout` | 링크가 아닌 **POST 버튼**으로 구현(CSRF). 회원 전용 페이지였으면 홈으로 |
| `/admin` | 관리자 | `/admin` + users/posts/banners/recruiting/audit-logs | 첫 화면 = 가입 승인(대기/승인/거절, 거절자 재승인). **기존 하위 관리 화면 모두 유지**, 시안 디자인 셸만 적용 |

기존 경로는 `next.config.ts`의 `redirects()`로 301 처리:
`/member/interviews/* → /lounge/interviews/*`, `/member/teams/* → /lounge/teams/*`, `/member/notices/* → /lounge/notices/*`, `/member/market/* → /lounge/market/*`, `/reports/industry|session|recruiting → /reports?...`.
※ `/member` 자체는 리다이렉트하지 않음(새 공개 페이지).

---

## 3. DB 스키마 변경 (Neon Postgres)

모든 변경은 **추가형(expand)** 마이그레이션. 컬럼 삭제는 전환 완료 후 별도(contract) 단계.
`schema.sql` 단일 파일 → `migrations/0001_*.sql …` 순번 파일 + `schema_migrations` 테이블로 전환.

### 3.1 기존 테이블 확장

```sql
-- users
ALTER TABLE users ADD COLUMN email TEXT;                 -- 신규 가입자 필수, 기존 회원은 NULL 허용
CREATE UNIQUE INDEX users_email_idx ON users (lower(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;
ALTER TABLE users ADD COLUMN cohort INTEGER;             -- 입회 기수
ALTER TABLE users ADD COLUMN team TEXT CHECK (team IN ('DERIVATIVES','QUANT','IBD','RESEARCH'));
ALTER TABLE users ADD COLUMN privacy_consent_at TEXT;

-- posts
ALTER TABLE posts ADD COLUMN team TEXT;                  -- 리포트 팀 탭
ALTER TABLE posts ADD COLUMN sub_kind TEXT;              -- 리서치: 산업/기업, IBD: IPO/M&A
ALTER TABLE posts ADD COLUMN subject TEXT;               -- 기업·딜·전략 이름 (시안 'co')
ALTER TABLE posts ADD COLUMN cohort INTEGER;
ALTER TABLE posts ADD COLUMN employment_type TEXT;       -- 면접 후기: 정규직/인턴
ALTER TABLE posts ADD COLUMN department TEXT;            -- 면접 후기: 부서
ALTER TABLE posts ADD COLUMN presenters JSONB;           -- Case Study 발표자 [{team,name}]
ALTER TABLE posts ADD COLUMN event_date TEXT;            -- Case Study 발표일
-- board_type CHECK에 'CASE_STUDY' 추가 (제약 재생성)
-- audit_logs.action CHECK에 추가: PROFILE_UPDATED, PROFILE_PHOTO_UPDATED, PASSWORD_RESET_REQUESTED,
--   PASSWORD_RESET_COMPLETED, REPORT_VISIBILITY_CHANGED, SCHEDULE_UPDATED, SITE_SETTING_UPDATED
```

기존 `category`(market/corporate/industry…)는 유지. 리포트 기존 글은 마이그레이션 스크립트로 `team='RESEARCH'`, `sub_kind`=category 매핑(industry→산업, corporate→기업) 기본값 채움.

### 3.2 신규 테이블

```sql
CREATE TABLE member_profiles (         -- /member 공개 카드. 계정 없는 과거 기수도 관리자가 등록 가능
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE REFERENCES users(id),
  name TEXT NOT NULL,
  cohort INTEGER NOT NULL,
  team TEXT,
  role_title TEXT,                     -- 임원 역할(회장, 팀장 …). 관리자만 수정
  is_executive BOOLEAN NOT NULL DEFAULT FALSE,
  department TEXT,                     -- 학과 · 학번
  careers JSONB NOT NULL DEFAULT '[]', -- [{org, type: 'intern'|'full'}]
  photo_key TEXT,                      -- Blob 키
  public_consent_at TEXT,              -- NULL이면 공개 명단에서 제외
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE password_reset_tokens (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL,            -- 원문 저장 금지(SHA-256)
  expires_at TEXT NOT NULL,            -- 30분
  used_at TEXT, created_at TEXT NOT NULL
);

CREATE TABLE schedule_events (          -- Lounge 일정표
  id TEXT PRIMARY KEY,
  event_date TEXT NOT NULL, event_time TEXT,
  scope TEXT NOT NULL CHECK (scope IN ('ALL','DERIVATIVES','QUANT','IBD','RESEARCH','CASE_STUDY')),
  title TEXT NOT NULL,
  case_study_post_id TEXT REFERENCES posts(id),
  recurrence TEXT,                      -- 'WEEKLY_MON_THU' 등 정규 세션
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE site_settings (            -- 모집 상태(예정/모집중/마감), 모집 일정 행, 기수 번호 등
  key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL
);
```

### 3.3 리포지토리 재작성 (필수)

- `loadDemoDatabase()/saveDemoDatabase()` 전체 스냅샷 방식 제거 → 함수별 **행 단위 SQL**(`SELECT … WHERE`, `UPDATE … WHERE id=$1`, 트랜잭션).
- `user-repository`, `post-repository`, `admin-repository`의 **export 시그니처는 유지** → API 라우트·테스트 대부분 그대로 동작.
- 로그인 실패 횟수·조회수·다운로드 수는 `UPDATE … SET n = n + 1` 원자 연산.
- 목록/검색은 SQL `ILIKE` + 페이지네이션(기존 `listPaginated*` 유지). 면접 후기 150개 이상 → 서버 검색.
- 로컬 개발/테스트: JSON 파일 대신 **PGlite**(프로세스 내 Postgres)로 같은 SQL 실행 → 외부 DB 없이 `npm run dev`/`npm test` 유지. `HYFE_DB_ADAPTER=local`의 의미를 "PGlite"로 바꿈.

---

## 4. 기능별 매칭 상세

### 4.1 인증 (로그인 · 가입 · 찾기)

| 항목 | 내용 |
|---|---|
| 가입 | `POST /api/auth/signup` 필드 확장: `name, cohort(0~현재), team, loginId, password, passwordConfirm, email, privacyConsent`. 아이디 규칙 시안 기준 `^[A-Za-z0-9]{4,16}$`(기존 계정은 기존 규칙 그대로 로그인 가능). `team` 거부 로직 삭제. 비밀번호: 영문+숫자 혼합 8자 이상 |
| 아이디 중복 확인 | **신규** `GET /api/auth/check-login-id?loginId=` → `{available}`. IP 기준 rate limit |
| 로그인 유지 | `POST /api/auth/login`에 `keep` → 쿠키 `maxAge` 8h / 30d. 세션 토큰 만료도 동일하게 |
| 아이디 찾기 | **신규** `POST /api/auth/find-id {name,email}` → 화면에는 항상 "일치하는 계정이 있으면 메일을 보냈습니다"(계정 존재 여부 노출 방지), 아이디는 **메일로** 발송 |
| 비밀번호 찾기 | **신규** `POST /api/auth/password-reset/request {loginId,email}` → 토큰 메일(30분, 1회용) → `/reset-password?token=` 페이지 → `POST /api/auth/password-reset/confirm` |
| 메일 발송 | 시안 메모는 Supabase Auth를 가정했지만, 기존 자체 인증을 유지하는 편이 기능 보존에 안전. **Resend**(Vercel 연동, 무료 3,000건/월) 사용 권장. 발신 도메인 인증 필요 |
| 기존 회원 | email 없음 → 로그인 후 상단 바/`/member/edit`에서 이메일 등록 유도(찾기 기능은 등록 후 사용 가능) |
| `/api/auth/me` | `cohort`, `team`, `email 등록 여부`, `pendingApprovalCount`(관리자) 추가 → 상단 "37기 ○○○님 어서오세요" 바, 관리자 승인 대기 배지 |

### 4.2 마이페이지 `/member/edit` + 사진 업로드

API
- `GET /api/profile/me` · `PATCH /api/profile/me` — 본인: 이름, 학과·학번, 경력, 공개 동의, 이메일. **기수·역할은 본인 수정 불가**(서버에서 무시).
- `GET/PATCH /api/admin/profiles/[id]`, `POST /api/admin/profiles` — 관리자: 모든 필드, "수정할 사람" 선택, 계정 없는 사람 등록.
- `POST /api/profile/me/photo`, `POST /api/admin/profiles/[id]/photo` — 사진 업로드.
- `GET /api/profiles/[id]/photo` — 공개 카드용 이미지 프록시.
- 승인(`approveUser`) 시 `member_profiles` 행 자동 생성(가입 때 받은 이름·기수·팀으로).

사진 업로드 흐름
1. 브라우저에서 3:4로 자르고 최대 900×1200 / WebP·JPEG 압축(캔버스) → 보통 300KB 이하 → **함수 경유 업로드**(Vercel 함수 본문 4.5MB 한도 안).
2. 서버: 로그인·권한 확인 → 확장자 + **매직바이트로 이미지 검증**(jpg/png/webp만, SVG 금지) → 2MB 상한.
3. Blob 키 `profiles/{profileId}/{uuid}.webp`로 `put`(private) → DB `photo_key` 갱신 → 이전 사진 `del()`.
4. 공개 표시: `/api/profiles/[id]/photo`가 `public_consent_at`이 있을 때만 스트리밍, `Cache-Control: public, max-age=3600, s-maxage=86400`. 키에 uuid가 들어가 사진을 바꾸면 URL이 바뀜(`?v=updated_at`) → 캐시 문제 없음.
5. 동의 철회 시 즉시 공개 카드·사진 비노출.

`/member` 공개 페이지: 기수 탭(10개씩) → 임원진(`is_executive`) + 학회원 카드. 서버 컴포넌트에서 `member_profiles WHERE public_consent_at IS NOT NULL` 조회. 본인/관리자에게만 카드의 "수정" 링크 노출.

### 4.3 리포트

- 공개 범위: 기존 `visibility` 재사용 — `PUBLIC`=전체 공개, `PRIVATE`=학회원 공개.
- 비회원 목록 쿼리에서 `PRIVATE` 글을 **아예 제외**(시안 v60 규칙). 회원은 자물쇠 배지와 함께 표시.
- 필터: `team`, `sub_kind`, `q`(제목·subject·팀명 검색), 페이지네이션.
- **신규** `PATCH /api/admin/reports/[id]/visibility` — 목록 표의 공개 범위 select. 감사 로그 기록.
- **신규** `GET /api/reports/[id]/download` — 대표 첨부(PDF) 스트리밍, 권한 확인, `download_count` 증가. 기존 `/api/attachments/[id]/download`도 유지.
- 작성/수정(`/reports/new`, `/reports/[id]/edit`)에 팀·세부 분류·subject·기수 입력 추가. 첨부는 기존 Blob 클라이언트 직접 업로드(대용량 multipart) 유지.

### 4.4 Lounge 게시판 (면접 후기 · Case Study · 기존 팀/공지/마켓)

- 면접 후기: `INTERVIEW_REVIEW` + `subject`(회사), `department`, `employment_type`, `cohort`. 검색 범위 `scope=title|body|title_body|author` 서버 처리, 본문 일치 시 스니펫 반환. 기존 `copyProtection`, 열람 감사 로그(`INTERVIEW_VIEWED`) 유지.
- Case Study: `BOARD_POLICY.CASE_STUDY = { readRole: MEMBER, createRole: MEMBER(또는 ADMIN), allowAttachments: true, storage: private }`. 분류(거시/주식/채권/알파 전략)는 `category`, 발표자 4명은 `presenters`, 발표일 `event_date`. 글 저장 시 `schedule_events`에 Case Study 일정 자동 생성/갱신.
- 기존 팀 게시판·공지·마켓은 로직 그대로, 경로만 `/lounge/*`로.

### 4.5 일정표

- `GET /api/lounge/schedule?month=2026-11&scope=` → 단건 일정 + 반복 규칙(정규 세션 월·목 19:00) 펼친 결과.
- `POST/PATCH/DELETE /api/admin/schedule` — 입력 권한은 관리자(초기). 팀장 권한이 필요하면 `users`에 `team_lead_of` 추가 후 해당 팀 일정만 허용(2차).

### 4.6 모집 · 관리자 설정

- `site_settings`: `recruiting.status`(SOON/OPEN/CLOSED), `recruiting.cohort`(39), `recruiting.schedule`(시안 gantt 행 배열), `recruiting.applyEmail`.
- `/admin/recruiting`에 상태·일정 편집 UI 추가(기존 지원서/가이드 업로드 유지).
- 홈 RECRUITING 섹션과 `/recruiting` 배지·일정이 이 값을 읽음.

### 4.7 관리자

- `/admin` 첫 화면 = 가입 승인 표(대기/승인/거절 탭, 이름·아이디·기수·팀·신청일). 거절된 사람 **재승인** 허용(`approveUser`가 `rejected_at` 초기화).
- 기존 `/admin/users`(역할 변경), `/admin/posts`, `/admin/banners`, `/admin/recruiting`, `/admin/audit-logs` 모두 유지 + 신규 `/admin/profiles`, `/admin/schedule`.
- 배너: 시안의 페이지별 기본 머리 사진을 기본값으로, 관리자가 배너를 올리면 덮어쓰기(기존 기능 유지).

---

## 5. 로그인 후에만 보이는 페이지 처리

| 계층 | 방법 |
|---|---|
| 라우팅 | Next.js 16 `src/proxy.ts`(구 middleware): `/lounge/**`, `/member/edit`, `/admin/**`, `/reports/new`, `/reports/*/edit` 접근 시 세션 쿠키 서명만 빠르게 검사 → 없으면 `/login?next=<경로>&gate=1` |
| 서버 컴포넌트 | 각 보호 레이아웃(`app/lounge/layout.tsx`, `app/admin/layout.tsx`)에서 `requireRole()`로 **DB 기준 재확인**(승인 대기·거절·역할 강등 반영). proxy만으로 권한 판정하지 않음 |
| API | 모든 `/api/member|lounge|admin|profile/**`에서 기존처럼 `getSessionUser()` + `hasRoleAtLeast()` 검사(이중 방어 유지) |
| 헤더 | 서버에서 세션을 읽어 렌더 → 비로그인 시 `Lounge` 메뉴 자체를 렌더하지 않음(시안의 `data-member hidden`을 클래스 토글이 아닌 조건부 렌더로) |
| 상태별 안내 | PENDING_USER: "관리자 승인 후 이용 가능" 화면, 회원 전용 진입 시 로그인 화면 상단 경고(`loginGate`) |
| 캐시/색인 | 기존 `privateHeaders`(noindex, no-store)를 `/lounge/:path*`, `/member/edit`, `/api/profile/:path*`에도 적용. `robots.ts`, `sitemap.ts`에서 제외 |
| 로그아웃 | 현재 경로가 보호 경로면 `/`로, 아니면 그 자리 새로고침 |

---

## 6. 프론트 이식 방식

1. `Front/design/design-system/tokens.css`, `components.css` → `Back/src/styles/`로 복사(스크립트 `npm run sync:design`으로 재복사 가능하게). 기존 `src/styles/tokens.css`·`globals.css`는 교체.
2. `home.html`의 `<style>`(약 1,000줄)을 페이지별 CSS로 분할(`app/(site)/*.css` 또는 CSS Modules). 새 색·간격 값 금지(시안 규칙).
3. 이미지 `mockup/img/**` → `Back/public/img/**`, `next/image` 사용.
4. 공통 컴포넌트: Header(데스크톱 nav + 전체 메뉴 패널), MemberBar, Footer, PageHero(배너 연동), Segment, Tabs, Field, Badge, EmptyState, Pagination.
5. 시안의 "시안 전용" 스크립트(해시 라우터, 시안 상태 패널, PDF 흉내, 예시 데이터)는 **이식하지 않음**. 인터랙션(탭, 펼침, 달력, 검색 입력)만 클라이언트 컴포넌트로.
6. Anime.js는 CDN 대신 npm(`animejs`)으로, `prefers-reduced-motion` 존중 유지.
7. 기존 `components/layout/*`, `SubHero`, 옛 페이지는 새 컴포넌트로 교체 후 삭제.

---

## 7. Vercel · Neon · Blob 설정

### 7.1 새 프로젝트 만들기

1. Vercel → Add New → Project → `PJH-02/HYFE_Homepage` import
2. **Root Directory: `Back`**, Framework: Next.js, Node 22.x, Install `npm ci`
3. Build Command: `npm run vercel-build` (§8.3)
4. Settings → Git → **Ignored Build Step**: `git diff --quiet HEAD^ HEAD -- .` (Back 밖, 즉 `Front/`만 바뀐 커밋은 빌드 생략)
5. 프로젝트 이름: `hyfe-homepage` → 기본 주소 `hyfe-homepage.vercel.app`

### 7.2 DB (Neon Postgres)

- Storage → Neon 연결. **기존 HYFE_website의 Neon DB를 그대로 공유하지 말 것** (§0의 전체 재삽입 문제로 기존 앱이 새 컬럼 데이터를 지움).
- 개발 기간: 기존 prod DB에서 **Neon 브랜치**(`dev-homepage`)를 떠서 새 프로젝트의 Development/Preview에 연결 → 실제 데이터 모양으로 테스트.
- Neon 연동의 "Preview 배포마다 브랜치 DB 생성" 옵션 켜기 → PR마다 독립 DB.
- Production: 전환일(§9)에 기존 DB를 마이그레이션한 뒤 연결.

### 7.3 Blob

- 기존 Blob store(private)를 새 프로젝트에도 **Connect** 가능(같은 Vercel 팀일 때). 파일은 키 기반이라 두 앱이 같이 읽어도 안전. 단, 새 앱만 `profiles/` 프리픽스를 씀.
- 개발/Preview용으로 **별도 store**(`hyfe-blob-dev`)를 만들어 Development·Preview 환경에만 연결 → 테스트 파일이 운영 store에 섞이지 않게.
- 기존 앱이 다른 Vercel 계정 소유라 Connect가 불가하면: 새 store 생성 → `scripts/copy-blobs.ts`(list → get → put, 동일 키)로 복사 후 DB `storage_key` 그대로 사용.

### 7.4 환경 변수

| 이름 | Prod | Preview/Dev | 비고 |
|---|---|---|---|
| `DATABASE_URL` | Neon prod | Neon 브랜치 | 연동 시 자동 |
| `BLOB_READ_WRITE_TOKEN` | prod store | dev store | 연동 시 자동 |
| `BLOB_ACCESS`, `NEXT_PUBLIC_BLOB_ACCESS` | `private` | `private` | |
| `AUTH_SECRET` | 32바이트 랜덤(**기존과 동일 값이면 기존 로그인 세션 유지**) | 별도 값 | |
| `COOKIE_NAME` | `hyfe_session` | 동일 | `demo` 접두어 제거 |
| `APP_BASE_URL` | 최종 도메인 | `https://$VERCEL_BRANCH_URL` | 메일 링크용 |
| `RESEND_API_KEY`, `MAIL_FROM` | 운영 키 | 테스트 키 | 신규 |
| `MAX_UPLOAD_MB`, `MAX_PHOTO_MB` | 50 / 2 | 동일 | |
| `ADMIN_SEED_*` | 최초 1회만 | — | 시드 후 삭제 |
| `HYFE_DB_ADAPTER`, `HYFE_STORAGE_ADAPTER` | 설정 안 함 | 설정 안 함 | 로컬에서만 `local` |

---

## 8. CI/CD

### 8.1 브랜치 전략

- `main` = Production. 작업은 `feat/*` 브랜치 → PR → CI 통과 + Vercel Preview 확인 → merge.
- GitHub 브랜치 보호: `main`에 CI 필수, force push 금지.
- 팀원 디자인 반영: `git fetch upstream && git merge upstream/main` (팀원은 `Front/`만 수정하므로 충돌 거의 없음). 디자인 반영 후 `npm run sync:design`으로 Back에 복사하는 PR.

### 8.2 GitHub Actions (`.github/workflows/ci.yml`, 저장소 루트)

```yaml
name: CI
on:
  pull_request:
    paths: ["Back/**", ".github/**"]
  push:
    branches: [main]
    paths: ["Back/**", ".github/**"]
jobs:
  check:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: Back } }
    env: { HYFE_DB_ADAPTER: local, HYFE_STORAGE_ADAPTER: local, AUTH_SECRET: ci-secret }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: Back/package-lock.json }
      - run: npm ci
      - run: npm run typecheck
      - run: npm test            # PGlite 기반 단위·통합 테스트(권한, 업로드 검증, 마이그레이션)
      - run: npm run build
      - run: npm run smoke       # 빌드 결과를 띄워 주요 경로 상태코드 확인
```

추가 권장: PR에 Playwright 스모크(로그인 → 사진 업로드 → 회원 전용 접근 차단)를 Vercel Preview URL 대상으로 실행(`deployment_status` 이벤트).

### 8.3 배포 · 마이그레이션

- Vercel Git 연동이 배포 담당(PR → Preview, main → Production). GitHub Actions는 검사만.
- `package.json`: `"vercel-build": "tsx scripts/migrate.ts && next build"`
  - `migrate.ts`는 `schema_migrations` 기준 미적용 파일만 트랜잭션으로 실행, 멱등.
  - Preview는 Neon 브랜치 DB에, Production은 prod DB에 적용.
- 규칙: 마이그레이션은 **항상 이전 코드와 호환되는 추가형**. 컬럼 삭제·이름 변경은 다음 배포에서.
- 롤백: Vercel "Instant Rollback"(코드) + Neon 시점 복구(PITR)(데이터).

---

## 9. 데이터 이전 · 전환(컷오버) 절차

1. (D-7) Neon 브랜치로 기존 데이터 복제 → 새 앱 Preview에서 마이그레이션·기존 계정 로그인·첨부 다운로드 확인.
2. (D-day) 기존 HYFE_website를 **읽기 전용 공지/점검 모드**로(관리자 쓰기 중단) — 두 앱이 같은 데이터를 동시에 쓰지 않게.
3. prod DB 백업(Neon 브랜치 스냅샷) → 새 프로젝트 Production에 prod DB·Blob 연결 → 배포(마이그레이션 자동 실행).
4. 검증: 기존 계정 로그인, 리포트·첨부·지원서 다운로드, 가입→승인, 사진 업로드.
5. 도메인 이동: 기존 프로젝트에서 `hyfe-website.vercel.app`(또는 커스텀 도메인) 제거 → 새 프로젝트에 추가. 기존 프로젝트는 삭제하지 말고 일정 기간 보존(롤백용), Git 연결만 해제.
6. `AUTH_SECRET`·`COOKIE_NAME`을 기존과 같게 두면 기존 로그인 유지, 바꾸면 전원 재로그인(권장: 바꾸고 공지).

---

## 10. 작업 순서 (PR 단위)

| # | PR | 핵심 산출물 |
|---|---|---|
| 1 | 인프라 기초 | `.github/workflows/ci.yml`, 패키지 이름·README 정리, Vercel 새 프로젝트 + dev Neon 브랜치 + dev Blob store |
| 2 | DB 계층 재작성 | 마이그레이션 러너, 행 단위 SQL 리포지토리, PGlite 테스트. 기존 테스트 전부 통과(기능 보존 증명) |
| 3 | 스키마 확장 | §3 마이그레이션, seed 갱신, 기존 리포트 기본값 채움 |
| 4 | 디자인 시스템·레이아웃 | 토큰/컴포넌트 CSS, Header/Footer/MemberBar/PageHero, 이미지, 공개 정적 페이지(홈·About·History·Curriculum·Alumni·Recruiting) |
| 5 | 인증 | 가입 확장, 아이디 중복 확인, 로그인 유지, 아이디/비번 찾기 + 메일, `proxy.ts`, 보호 레이아웃 |
| 6 | Member · 마이페이지 · 사진 | `member_profiles` API, 사진 업로드/프록시, `/member`, `/member/edit` |
| 7 | Reports | 필터·검색·공개 범위 토글·PDF 바로 다운로드, 작성 폼 확장 |
| 8 | Lounge | 일정표, 면접 후기 이동·확장, Case Study, 기존 팀/공지/마켓 이동 + 리다이렉트 |
| 9 | Admin | 가입 승인 첫 화면·재승인, 프로필·일정·모집 설정 화면, 기존 관리 화면 디자인 적용 |
| 10 | 전환 | §9 절차, 도메인 이동, 기존 프로젝트 보존 |

PR 4와 PR 5~9는 PR 3 이후 병렬 진행 가능(파일이 겹치지 않음).

---

## 11. 결정이 필요한 항목 (기본값 = 권장)

1. **면접 후기 열람 권한** — 시안: "회원 전용" / 기존: `INTERVIEW_REVIEWER` 이상. → 기본값: **기존 권한 유지**(기능 보존), 관리자가 회원에게 역할 부여. 원하면 `readRole: MEMBER`로 한 줄 변경.
2. **메일 발송 서비스** — 기본값: Resend + 학회 도메인(없으면 Resend 기본 발신 주소로 시작).
3. **일정 입력 권한** — 기본값: 관리자만. 팀장 권한은 2차.
4. **기존 세션 유지 여부** — 기본값: 새 `AUTH_SECRET`(전원 재로그인).
5. **기존 Vercel 프로젝트·스토리지 소유 계정** — 같은 Vercel 팀이면 Blob/Neon Connect, 아니면 복사 스크립트.
6. **Case Study 작성 권한** — 기본값: 회원 누구나 작성, 본인/관리자 수정.
