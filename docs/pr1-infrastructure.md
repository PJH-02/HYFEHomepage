# PR1 인프라 준비 체크리스트

## 애플리케이션 설정

- [x] Vercel 프로젝트 `hyfe-homepage` 존재 확인, Root Directory `Back` 확인
- [x] Node.js 버전을 `22.x`로 변경하고 대시보드에서 확인
- [x] Install Command `npm ci`, Build Command `npm run build` 확인
- [ ] System Environment Variables 접근 활성화 확인 (API에서 설정 요청했으나 별도 재조회 미완료)
- [ ] Git 연결 및 자동 배포는 변경을 push하고 배포를 명시적으로 요청한 뒤에 활성화
- [ ] Front 변경만 있는 커밋은 `Back/vercel.json`의 ignore step에서 빌드를 건너뜀. 첫 배포 또는 유효한 이전 배포 SHA가 없을 때는 빌드함

## 환경 변수 이름

이 이름은 현재 코드에서 읽는 변수입니다. 값과 실제 Vercel 설정은 이 문서에서 만들지 않습니다.

| 변수 | 용도 | PR1 상태 |
|---|---|---|
| `DATABASE_URL` | Postgres 연결 | 신규 `neon_hyfe`가 Preview/Production에 연결되어 있음. Development용 `dev-homepage` 연결 문자열은 추가 폼에 입력했으나 **저장 전 중단** |
| `VERCEL_OIDC_TOKEN` + `BLOB_STORE_ID` | Blob 저장소 접근 | `hyfe-blob-dev`를 Development/Preview에 OIDC 방식으로 연결. 별도 read-write token 환경 변수는 추가하지 않음. 배포에서 실제 업로드/다운로드 검증 필요 |
| `BLOB_ACCESS` / `NEXT_PUBLIC_BLOB_ACCESS` | 업로드 접근 정책 | Development/Preview에 모두 `private` 등록 완료 |
| `MAX_UPLOAD_MB` / `SIGNED_URL_TTL_SECONDS` | 업로드 크기 / 서명 URL 제한 | Development/Preview에 `50` / `90` 등록 완료 |
| `AUTH_SECRET` | 세션 서명 | 신규 무작위 값 등록 완료: Development는 encrypted, Preview는 sensitive. Production은 미설정. 값은 문서·로그에 기록하지 않음 |
| `COOKIE_NAME` | 세션 쿠키 이름 | Development/Preview에 `hyfe_session` 등록 완료 |
| `LOCAL_DB_PATH`, `LOCAL_PUBLIC_STORAGE`, `LOCAL_PRIVATE_STORAGE` | 로컬 데이터·파일 경로 | 로컬 개발/CI에서만 사용 |
| `HYFE_DB_ADAPTER`, `HYFE_STORAGE_ADAPTER` | 어댑터 선택 | `local`은 로컬 개발/CI 전용. 운영에는 설정하지 않음 |

## 원격 상태

- Vercel 팀 접근 승인 후 조회·설정 가능. 프로젝트 ID: `prj_6SS9wxjbyt9G22yhhCvaVqKeqM0M`.
- 신규 Neon 프로젝트 `neon_hyfe`: `summer-bird-54750921`, Free. 기존 `HYFE_db`와 별도 자원으로 확인.
- 개발 브랜치 `dev-homepage`: `br-hidden-morning-bieehfcb`, 부모는 신규 프로젝트의 `main`, 자동 삭제 Never. 생성 성공 확인. **기존 운영 DB의 데이터 복제는 수행하지 않음**.
- Neon의 Preview 자동 분기 설정을 선택해 Save Changes 실행. 별도 재열람 및 실제 Preview 배포에서 분기 생성 검증은 미완료. Production 자동 분기는 선택하지 않음.
- 개발 Blob `hyfe-blob-dev`: `store_HFA0Jk3aRyDqYVZH`, private, ICN1. Development/Preview 연결 및 Production 제외를 확인.
- Git 연결, push, 배포, 마이그레이션, seed:production, 운영 전환은 수행하지 않음. 기존 `hyfe-website`의 자원·데이터 변경 없음.
- PR1에서는 새 이메일 발송 또는 프로필 사진 기능을 설정하지 않음

## 사용자 수동 작업 (2026-11-30 역할 분담 반영)

Codex는 코드 작업만 수행하고, 이후 Vercel/Neon/Blob 대시보드 조작은 사용자가 수행합니다.

1. 열려 있는 `DATABASE_URL` 추가 폼은 아직 저장되지 않았습니다. Development만 선택해 `dev-homepage` 브랜치의 pooled 연결 문자열을 저장하세요. Preview/Production의 기존 DATABASE_URL을 덮어쓰지 마세요. Development는 Vercel의 sensitive 유형을 지원하지 않으므로 일반 암호화 환경 변수 방식으로 저장합니다.
2. Neon → Projects → `hyfe-homepage` → Update Project Connection에서 Create Database Branch For Deployment의 **Preview 선택 / Production 미선택**을 재확인하세요. 실제 자동 분기 동작은 코드 준비 후 Preview 배포에서 확인합니다.
3. `hyfe-blob-dev`는 이미 private이며 Development/Preview에만 연결되어 있습니다. `BLOB_STORE_ID`와 배포 시 제공되는 OIDC 인증을 사용합니다. 기존 앱과 동일한 토큰 방식을 원하면 이 개발 저장소의 read-write token을 Development/Preview에만 등록하세요. 비밀값을 채팅이나 Git에 붙이지 마세요.
4. 새 Front 기준 통합은 아직 구현 전입니다. 코드를 배포할 시점에 Git 저장소를 연결하고 PR Preview를 확인하세요. 현재 build는 `npm run build`이며 PR2 마이그레이션 러너 완성 후 배포 명령을 갱신합니다.
5. 기존 `hyfe-website`와 설정 방식은 같게 해도 실제 개발 DB·Blob 자원은 분리합니다. 기존 DB 전체 스냅샷 쓰기 문제를 수정하기 전에는 운영 DB를 공유하지 않습니다. 기존 데이터 복제·이전 검증은 별도로 남아 있습니다.

## 설정 근거

- [Vercel Ignored Build Step](https://vercel.com/docs/project-configuration/project-settings): Root Directory에서 실행하며 종료 코드 0은 생략, 1은 빌드를 의미합니다.
- [Vercel System Environment Variables](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_git_previous_sha): 이전 성공 배포 SHA를 기준으로 비교하고, 첫 배포나 기준 커밋을 찾을 수 없는 경우 빌드합니다.
