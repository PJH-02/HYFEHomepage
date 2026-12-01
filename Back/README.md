# HYFE Homepage

한양대학교 금융공학회 HYFE 웹사이트입니다.

## Scope

현재 기본 실행은 로컬 PGlite 어댑터입니다. `HYFE_DB_ADAPTER=local`이면 `data/pglite/`에 로컬 Postgres 호환 DB를 만들고, 앱이 시작될 때 `src/lib/db/migrations/`의 SQL 마이그레이션을 자동 적용합니다. 로컬/테스트에서도 저장소 코드는 Neon과 동일한 파라미터화 SQL과 트랜잭션을 사용합니다. 로컬 데모 데이터는 `npm run seed`로만 생성되며, 빈 DB에서 자동으로 데모 계정을 만들지 않습니다.

Node.js 22.x가 필요합니다. `.env.example`은 로컬 전용 예시이며 실제 비밀값을 포함하지 않습니다. 로컬 어댑터를 명시하려면 `.env.local`에 `HYFE_DB_ADAPTER=local`, `HYFE_STORAGE_ADAPTER=local`을 설정하세요. 이 설정은 운영에서 사용하지 않습니다.

운영(Neon)에서는 `DATABASE_URL`이 필수이며, 없으면 앱이 로컬 데모 DB로 조용히 대체하지 않고 시작 시 실패합니다. 요청 처리 중에는 운영 마이그레이션을 실행하지 않습니다. Vercel의 `npm run vercel-build`가 `npm run migrate`를 먼저 실행하고 앱을 빌드합니다. `saveDemoDatabase()`는 로컬/테스트 픽스처 초기화 전용이며 원격 어댑터가 선택되면 거부합니다. 직접 진행할 설정과 DB 공유 전환 절차는 [수동 설정 안내](../docs/manual-cloud-setup.md)를 참고하세요.

## Setup

```bash
npm ci
cp .env.example .env.local
npm run seed
npm run dev
```

Open `http://localhost:3000`.

## Docker Preview

```bash
docker compose up --build
```

Open `http://localhost:3000`.

## Local Demo Accounts

| Role | ID | Password |
|---|---|---|
| Admin | `admin` | `admin1234` |
| Pending User | `pending` | `pending1234` |
| Member | `member` | `member1234` |
| Interview Reviewer | `interview` | `interview1234` |

These seeded accounts are for local development only; they are not production credentials.

## Verification

```bash
npm run sync:design
npm run verify:design
npm run seed
npm run typecheck
npm test
npm run build
npm run smoke
npm run smoke:http
```
