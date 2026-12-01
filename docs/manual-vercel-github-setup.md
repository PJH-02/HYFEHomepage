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

## 2. GitHub 저장소 설정 (`Sunnyhan5651/HYFE_Homepage` 및 `PJH-02/HYFEHomepage`)

1. **원본(`Sunnyhan5651/HYFE_Homepage`) → Fork 즉시 동기화 토큰 (`FORK_SYNC_TOKEN`) 설정**
   - GitHub에서 Fine-grained Personal Access Token을 발급합니다.
     - Repository access: **`PJH-02/HYFEHomepage`** 만 선택
     - Permissions: **`Actions: Read and write`** (다른 권한 불필요)
   - **`Sunnyhan5651/HYFE_Homepage`** → Settings → Secrets and variables → Actions → New repository secret:
     - Name: **`FORK_SYNC_TOKEN`**
     - Value: 발급한 토큰
   - 이 설정이 완료되면 원본 `main`에 push/merge 직후 `.github/workflows/trigger-fork-sync.yml`이 즉시 fork의 `sync-upstream.yml`을 실행합니다.
2. **Fork(`PJH-02/HYFEHomepage`) Actions 및 Schedule 활성화**
   - Settings → Actions → General → **Allow all actions and reusable workflows** 확인.
   - Actions 탭에서 **`Sync Upstream to Fork`** 및 **`Back CI`** 워크플로우가 활성화되어 있는지 확인합니다.
   - 참고: `schedule`(`cron: "0 */6 * * *"`)은 보조 수단이며 지연될 수 있으므로, 즉시 동기화는 위 1번(`FORK_SYNC_TOKEN`) 또는 Actions → **Run workflow**로 실행합니다.
3. **Workflow 권한 및 PR 생성·자동 Merge 허용**
   - `PJH-02/HYFEHomepage` → Settings → Actions → General → Workflow permissions:
     - **"Allow GitHub Actions to create and approve pull requests"** 체크박스를 **반드시 체크**합니다.
   - `sync-upstream.yml`은 `verify` 잡(`Back CI`)이 통과한 경우에만 `auto_merge` 잡으로 PR을 `main`에 자동 merge합니다.
4. **브랜치 보호 규칙을 사용하는 경우**
   - `main` 브랜치 보호에서 **Require status checks**를 켠 경우, 기본 `GITHUB_TOKEN`이 만든 PR에서는 외부 `on: pull_request` 체크가 돌지 않아 자동 merge가 대기할 수 있습니다. 이 경우 `PJH-02/HYFEHomepage` Secrets에 **`SYNC_PR_TOKEN`**(대상: `PJH-02/HYFEHomepage`, 권한: `Contents: Read and write`, `Pull requests: Read and write`)을 등록하고 Settings → General → **Allow auto-merge**를 켜면 됩니다.
