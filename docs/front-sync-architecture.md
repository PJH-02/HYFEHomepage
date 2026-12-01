# Front → Fork 동기화 · 빌드 · 배포 아키텍처 (개발자용)

## 1. 소유권 경계 (Ownership)
- **원본 (`Front/design/`)**: 팀원이 HTML, CSS, 시안 JS, 이미지를 수정하는 유일한 원본입니다.
- **자동 생성물 (Git 추적 제외, `.gitignore` 등록)**:
  - `Back/public/design/` (`mockup/home.html`, `mockup/home.css`, `mockup/img/*`, `design-system/*.css`, `source-sha256.json`)
  - `Back/public/legacy/` (`app/globals.css`, `styles/tokens.css`)
  - `Back/src/lib/frontend/generated/` (`home.js`, `runtime.js`, `runtime-source.ts`, `source.ts`)
  - 사람이 직접 수정하거나 복사하지 않습니다.
- **실제 API·런타임 연결 코드 (`Back/src/lib/frontend/adapters.js`, `bootstrap.ts`, `FrontendPage.tsx`, `Back/src/app/api/**`)**: 백엔드 개발자가 유지보수하며 실제 인증·DB·Blob·권한을 처리합니다.

## 2. 변환·검증 파이프라인 (`Back/scripts/lib/design-pipeline.ts`)
- `Back/scripts/sync-design.ts`와 `Back/scripts/verify-design.ts`가 공통 모듈 `design-pipeline.ts`를 호출합니다.
- **DOM 계약 검증 (`validateDesignContract`)**: 필수 ID, `[data-f]` + `.field__helper`, `[data-pw]` 토글, `#suTeam` 4개 팀 옵션, `data-member`/`data-guest`/`member-bar`/`admin-only` 마커가 누락되면 누락 요소와 기능 영역을 명시하여 즉시 실패합니다.
- **시안 스크립트 치환 (`transformAuthoredScript`)**: 버전 번호 주석(`v8`, `v33`, `v82` 등)이나 고정 기수 숫자(`LATEST = 39`, `ME = '김준형'`)에 의존하지 않고 코드 식별자·정규식 경계로 시안용 가짜 로그인·회원가입·로그아웃·승인·다운로드·해시 라우팅을 제거하고 `BOOTSTRAP` 및 `installLiveAdapters()`로 연결합니다.
- **중복 실행 방지 (`verifyDesign`)**: 생성된 `home.js`에 시안용 `loginForm.addEventListener`, `signupForm.addEventListener`, `findIdForm.addEventListener`, `findPwForm.addEventListener`, `SAMPLE_DOCX`, `samplePdf`, `hashchange`가 남아 있지 않음을 검증합니다.

## 3. 개발·프로덕션·Vercel 빌드 연결 (`Back/package.json`)
```json
"prepare:design": "npm run sync:design && npm run verify:design",
"predev": "npm run prepare:design",
"dev": "next dev",
"prebuild": "npm run prepare:design",
"build": "next build",
"vercel-build": "npm run prepare:design && npm run migrate && next build"
```
- `npm run dev`: `predev`가 `prepare:design`을 1회 실행한 뒤 `next dev`를 시작합니다.
- `npm run build`: `prebuild`가 `prepare:design`을 1회 실행한 뒤 `next build`를 실행합니다.
- `npm run vercel-build`: `prepare:design`을 가장 먼저 실행하여 **Front 변환·계약 검증 실패 시 DB 마이그레이션(`npm run migrate`) 전에 즉시 중단**합니다. 성공 시에만 `migrate` → `next build`를 실행합니다. CI에서는 `prepare:design` 실행 후 `npx next build`를 호출해 중복 실행을 피합니다.
- **개발 중 제한사항**: `npm run dev`는 `Front/design/` 파일 변경을 실시간 감시(watch)하지 않습니다. 개발 서버 실행 중 `Front/design/`을 수정한 경우 `Back/`에서 `npm run prepare:design`을 실행하고 필요 시 개발 서버를 재시작(또는 브라우저 새로고침)해야 반영됩니다.

## 4. Vercel Ignored Build Step (`Back/scripts/vercel-ignore-build.sh`)
- `Back/vercel.json`의 `ignoreCommand`는 `bash scripts/vercel-ignore-build.sh` (34자 ≤ 256자 제한)입니다.
- Root Directory가 `Back`이어도 `git rev-parse --show-toplevel`로 저장소 루트를 찾아 `Front`와 `Back` 두 경로의 변경을 모두 검사합니다.
- **종료 코드 규칙**:
  - `1` (빌드 실행): `Front/` 또는 `Back/` 변경 시, 최초 배포/이전 SHA 없음/all-zero SHA/유효하지 않은 SHA/shallow clone으로 비교 불가 시.
  - `0` (빌드 생략): `Front/`와 `Back/` 모두 변경이 없는 커밋(예: 루트 `docs/`, `README.md`, `.github/`만 수정된 커밋).

## 5. 팀 원본 → Fork 전체 자동 동기화 및 자동 Merge
- **원본 즉시 트리거 (`.github/workflows/trigger-fork-sync.yml`)**: `Sunnyhan5651/HYFE_Homepage`의 `main`에 push/merge가 발생하면(`Front/`, `Back/` 등 경로 무관) `FORK_SYNC_TOKEN`을 사용해 `PJH-02/HYFEHomepage`의 `sync-upstream.yml`을 즉시 `workflow_dispatch` 호출합니다.
- **대상 제한**: `sync-upstream.yml`은 `github.repository == 'PJH-02/HYFEHomepage'`에서만 실행됩니다(6시간 `schedule` + `workflow_dispatch` 지원).
- **동기화 범위 (`.github/scripts/sync-upstream.sh`)**: `Sunnyhan5651/HYFE_Homepage`의 지정 브랜치(기본 `main`) 전체 트리를 기준으로 비교합니다. fast-forward 가능하면 원본 커밋을 그대로 유지하고, 분기된 경우에도 merge/동기화 커밋을 생성합니다.
- **중복 방지**: `no_changes`(동일 트리) 또는 `already_synced`(이미 `sync/upstream-main`에 반영됨) 시 중복 커밋·PR을 만들지 않습니다.
- **검증 및 자동 Merge**: `sync` 잡이 `sync/upstream-main` → `main` PR을 생성하면 `verify` 잡(`workflow_call` → `.github/workflows/ci.yml`)이 전체 CI 검증을 실행하고, 통과 시 `auto_merge` 잡이 자동으로 PR을 `main`에 merge하고 브랜치를 삭제합니다.
