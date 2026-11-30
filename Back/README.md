# HYFE Homepage

한양대학교 금융공학회 HYFE 웹사이트입니다.

## Scope

현재 기본 실행은 로컬 데모 어댑터입니다. `data/demo-db.json`은 단일 JSON 스냅샷으로 저장되며 동시 쓰기나 다중 인스턴스 운영에 적합하지 않습니다. Postgres 어댑터는 현재 전체 스냅샷을 다시 저장하므로 기존 서비스와 DB를 공유하면 안 됩니다. Neon 분리 브랜치와 운영 전환은 PR2 이후 별도 검증합니다.

Node.js 22.x가 필요합니다. `.env.example`은 로컬 전용 예시이며 실제 비밀값을 포함하지 않습니다. 로컬 어댑터를 명시하려면 `.env.local`에 `HYFE_DB_ADAPTER=local`, `HYFE_STORAGE_ADAPTER=local`을 설정하세요. 이 설정은 운영에서 사용하지 않습니다.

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
npm run seed
npm run typecheck
npm test
npm run build
npm run smoke
npm run smoke:http
```
