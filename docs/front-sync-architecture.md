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

## 5. 팀 원본 → Fork 자동 동기화 (`.github/workflows/sync-upstream-front.yml`)
- **대상 제한**: `github.repository == 'PJH-02/HYFEHomepage'`에서만 실행됩니다.
- **동기화 범위**: `.github/scripts/sync-upstream-front.sh`가 `Sunnyhan5651/HYFE_Homepage`의 지정 브랜치(기본 `main`)에서 **`Front/` 디렉터리만** 가져옵니다. `Back/`, `.github/`, `docs/`, 운영 설정은 절대 덮어쓰지 않습니다.
- **중복 방지·추적성**: 변경이 없으면(`no_changes`) 커밋·PR을 만들지 않습니다. 이미 `sync/upstream-front` 브랜치에 동일한 `Front/` 트리가 반영되어 있으면(`already_synced`) 중복 커밋을 만들지 않습니다. 커밋 메시지와 PR 본문에 원본 저장소·브랜치·커밋 SHA를 기록합니다.
- **PR 기본 정책**: `sync/upstream-front` → `main` PR을 생성·갱신하며 **자동 merge는 비활성화**되어 있습니다.
- **CI 검증 연계**: 기본 `GITHUB_TOKEN`으로 생성한 커밋/PR은 GitHub 보안 정책상 다른 `on: pull_request` 워크플로우를 자동 트리거하지 않습니다. 이를 보완하기 위해 `sync-upstream-front.yml`의 `verify` 잡이 `workflow_call`로 `.github/workflows/ci.yml`을 직접 호출하여 `sync/upstream-front` ref를 검증합니다. 별도 PAT/GitHub App 토큰(`SYNC_PR_TOKEN`)을 Secrets에 등록하면 외부 `on: pull_request` 이벤트 트리거도 가능합니다.
