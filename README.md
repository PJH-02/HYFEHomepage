# HYFE 홈페이지 저장소

`Front/`는 정적 디자인 시안과 디자인 시스템의 참고 자료입니다. 실행 가능한 웹 앱은 `Back/`의 Next.js 앱 하나입니다.
Node.js 22.x가 필요합니다.

## 로컬 개발

```bash
cd Back
npm ci
cp .env.example .env.local
npm run seed
npm run dev
```

예시의 `HYFE_DB_ADAPTER=local`과 `HYFE_STORAGE_ADAPTER=local`은 로컬 개발 전용입니다. 개발 서버는 `http://localhost:3000`에서 열립니다. 운영 계정이나 운영 DB 설정을 넣지 마세요.

## 검증

`Back/`에서 실행합니다.

```bash
npm ci
npm run prepare:design
npm run seed
npm run typecheck
npm test
npm run build
npm run smoke
npm run smoke:http
```

- 팀원용 디자인 수정 안내: [Front 팀원 작업 안내](docs/front-team-guide.md)
- 개발자용 생성·검증·동기화 구조: [Front 동기화 아키텍처](docs/front-sync-architecture.md)
- 사람이 직접 수행할 Vercel·GitHub 설정: [Vercel·GitHub 수동 설정 체크리스트](docs/manual-vercel-github-setup.md)
- 클라우드 DB·Blob·환경변수 전환 안내: [수동 설정 안내](docs/manual-cloud-setup.md), 코드 검증 결과: [통합 검증 기록](docs/integration-acceptance.md)

원본 `Front/design/`은 디자인의 유일한 원본입니다. `npm run dev`, `npm run build`, `npm run vercel-build` 실행 시 `prepare:design`(`sync:design` + `verify:design`)이 자동으로 실행되어 `Back/public/design/`, `Back/public/legacy/`, `Back/src/lib/frontend/generated/`를 생성합니다(이 생성 파일들은 Git에 커밋하지 않으며 직접 편집하지 않습니다).
