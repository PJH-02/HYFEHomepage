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
npm run seed
npm run typecheck
npm test
npm run build
npm run smoke
npm run smoke:http
```

배포 및 통합 단계는 [통합 계획](docs/integration-plan.md)과 [PR1 인프라 체크리스트](docs/pr1-infrastructure.md)를 참고하세요.
