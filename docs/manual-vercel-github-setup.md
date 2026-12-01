# 사람이 직접 수행할 Vercel · GitHub 외부 설정 체크리스트

> [!IMPORTANT]
> 이 문서는 코드 작업 완료 후 운영자가 Vercel 및 GitHub 대시보드에서 직접 확인·설정해야 하는 항목입니다. 기존 `DATABASE_URL`, `AUTH_SECRET`, Blob 토큰, 도메인 설정은 변경하거나 출력하지 마세요.

## 1. Vercel 대시보드 설정 (`hyfe-homepage`)

1. **연결 저장소 및 Production Branch 확인**
   - Project Settings → Git → Connected Git Repository가 **`PJH-02/HYFEHomepage`**인지 확인합니다.
   - Production Branch가 **`main`**인지 확인합니다.
2. **Root Directory 및 외부 경로 포함 설정 (필수)**
   - Project Settings → Build and Deployment → Root Directory: **`Back`** 유지.
   - 같은 섹션의 **"Include source files outside of the Root Directory in the Build Step"** 옵션을 **반드시 활성화(체크)** 합니다.
   - 이 옵션이 꺼져 있으면 Vercel 빌드 컨테이너에 `../Front/design`이 복사되지 않아 `npm run prepare:design`이 실패합니다.
3. **Front-only 커밋 시 Vercel 자체 최적화 확인**
   - Vercel은 Root Directory가 `Back`일 때 자체 경로 최적화로 `Front/`만 바뀐 커밋을 건너뛸 수 있습니다.
   - 위 "Include source files outside of the Root Directory..." 활성화 후 `Front/`만 바뀐 테스트 PR/커밋에서 Vercel이 빌드를 생략하지 않고 `ignoreCommand`(`bash scripts/vercel-ignore-build.sh`)를 실제로 평가해 빌드를 실행하는지 확인합니다.
4. **Install / Build / Ignored Build Step 설정 및 Dashboard Override 확인**
   - 코드(`Back/vercel.json`) 기준 설정:
     - Framework Preset: `Next.js`
     - Node.js Version: `22.x`
     - Install Command: `npm ci`
     - Build Command: `npm run vercel-build` (내부적으로 `prepare:design` → `migrate` → `next build` 실행)
     - Ignored Build Step: `bash scripts/vercel-ignore-build.sh`
   - Vercel 대시보드에서 위 항목에 수동 **Override**가 켜져 있다면 끄거나 `Back/vercel.json`과 동일한 값으로 맞춥니다.
5. **설정 후 재배포 및 확인 순서**
   - PR을 `main`에 merge한 뒤 Vercel Deployment 로그에서 `Synced 69 source assets from Front/design` → `Verified exact authored source preservation` → `migrate` → `next build` 순서를 확인합니다.
   - 배포 완료 후 `https://hyfe-homepage.vercel.app/`에서 최신 Front 디자인(폰트·문구·이미지)과 로그인/회원가입/리포트 동작을 확인합니다.

## 2. GitHub 저장소 설정 (`PJH-02/HYFEHomepage`)

1. **Actions 및 Schedule 활성화**
   - Settings → Actions → General → **Allow all actions and reusable workflows** (또는 필요한 액션 허용) 확인.
   - fork 저장소에서는 기본으로 Actions 및 `schedule`이 비활성화될 수 있으므로 Actions 탭에서 `Sync Upstream Front` 및 `Back CI` 워크플로우가 활성화(Enable)되어 있는지 확인합니다.
   - 참고: GitHub Actions의 `schedule`(`cron: "0 */6 * * *"`)은 플랫폼 부하에 따라 정확한 시각보다 수십 분 지연되거나 일시적으로 건너뛸 수 있습니다. 즉시 동기화가 필요하면 Actions 탭에서 `Sync Upstream Front` → **Run workflow**(`workflow_dispatch`)를 수동 실행하세요.
2. **Workflow 권한 및 PR 생성 허용**
   - Settings → Actions → General → Workflow permissions:
     - 최소 권한 원칙으로 기본은 `Read repository contents and packages permissions`를 유지해도 됩니다(`sync-upstream-front.yml`의 `sync` 잡이 `contents: write`, `pull-requests: write`를 명시적으로 요청함).
     - 단, **"Allow GitHub Actions to create and approve pull requests"** 체크박스는 **반드시 체크**해야 `gh pr create`가 동작합니다.
3. **기본 `GITHUB_TOKEN` vs 추가 토큰(`SYNC_PR_TOKEN`)**
   - **기본 `GITHUB_TOKEN`만 사용하는 경우(현재 기본값)**:
     - 동기화 브랜치 push, PR 생성/갱신, 그리고 `sync-upstream-front.yml` 내부 `verify` 잡(`workflow_call` → `ci.yml`) 실행까지 추가 Secret 없이 동작합니다.
     - 단, `GITHUB_TOKEN`이 만든 PR은 외부 `on: pull_request` 체크를 자동 트리거하지 않습니다.
   - **외부 `on: pull_request` 체크까지 자동 트리거하려면**:
     - Fine-grained Personal Access Token 또는 GitHub App 토큰을 발급(대상 저장소: `PJH-02/HYFEHomepage`만, 최소 권한: `Contents: Read and write`, `Pull requests: Read and write`, `Workflows: Read and write`는 불필요)하여 Repository Secret 이름 **`SYNC_PR_TOKEN`**으로 등록합니다.
4. **브랜치 보호 및 필수 검사**
   - Settings → Branches → `main` 보호 규칙에서 **Require a pull request before merging** 및 상태 검사(`Back CI / verify`)를 필수로 설정하는 것을 권장합니다.
5. **자동 merge를 추후 도입할 경우 (현재 비활성)**
   - 현재는 안전을 위해 PR 생성까지만 자동화되어 있습니다.
   - 향후 자동 merge를 켜려면: (a) 저장소 설정에서 Allow auto-merge 활성화, (b) `SYNC_PR_TOKEN` 등록 및 브랜치 보호 필수 검사 연결, (c) 운영자 승인 후 workflow에 `gh pr merge --auto --squash` 단계 추가가 필요합니다.
