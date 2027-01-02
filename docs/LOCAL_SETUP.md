# Local backend setup

This backend is a JavaScript ES-module Express API. Phase 1 starts the process, validates configuration, and exposes health and documentation routes. Phase 2 adds identity, tenant onboarding, and scoped session bootstrap. Phase 3 adds idempotent commands, audit logs, counters, and a transactional outbox worker. Phase 4 adds scoped Redis caching, cache metrics, and outbox invalidation.

## Requirements

- Node.js 22 or later
- npm
- MongoDB replica set (standalone MongoDB cannot run the later transaction workflows)
- Three Redis endpoints: cache, queue, and security

Preferred local stack: Docker Compose.

## Preferred path: Docker Compose

```bash
npm ci
copy .env.example .env
```

On macOS or Linux use `cp .env.example .env`.

Edit `.env` and replace the placeholder secrets with strong random values. Keep local URLs on `127.0.0.1`.

```bash
docker compose up -d
npm run db:setup
npm run db:migrate
npm run db:seed
npm run seed:platform-admin
npm run dev
npm run worker
```

Then open:

- Liveness: http://localhost:5000/health/live
- Readiness: http://localhost:5000/health/ready
- API root: http://localhost:5000/api/v1
- Scalar docs: http://localhost:5000/docs
- OpenAPI: http://localhost:5000/openapi.json

`npm run db:setup` initiates a single-node replica set named `rs0`. That is for local development only, not high availability.

`npm run seed:platform-admin` reads `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` from the environment. There is no public signup and no default production password. Local development login returns `accessToken` from that email and password. Test and production platform login still require MFA.

Platform and tenant work uses two endpoints: `POST /api/v1/platform` and `POST /api/v1/tenant`. The client sends `method` in the JSON body. Create methods such as `onboardTenant` and `createBranch` require an `Idempotency-Key` header. Repeating the same key and body returns the original result. `npm run worker` publishes outbox events after the API process is running and invalidates cache namespaces from those events. Cached reads return `x-cache: HIT` or `MISS`. Cache policies are documented in `docs/cache-policies.md`.

Local Turnstile uses the `local-dev` secret. After repeated failed logins, send `turnstileToken: "dev-pass"`.

Password reset uses a 6-digit OTP. `POST /api/v1/auth/password/reset` checks that the email exists, then sends the OTP when `SMTP_HOST` and `SMTP_FROM` are set. Without SMTP in local development, the response includes `otp` so the reset can be completed in Scalar. Confirm with `POST /api/v1/auth/password/reset/confirm` using `email`, `otp`, and the new `password`.

When `onboardTenant` includes an owner email, the API creates a random password and emails the owner a welcome message with the login details and business information. Without SMTP in local development, the onboard response includes `temporaryPassword` so the owner can sign in from Scalar.

When `inviteMembership` adds a staff member, the API creates a temporary password and emails the username, password, role, branch, and business details. Without SMTP in local development, the invite response includes `temporaryPassword` so the staff member can sign in from Scalar.

## Replica set notes

A replica set is required before transaction tests. Initialize it and wait until readiness reports `replicaSet: up`.

If MongoDB is already installed as a Windows service on port `27017` and is **standalone**, do not convert that service unless you intend to. Use the fallback below so this project gets its own replica set on port `27018`.

## Fallback path without Docker

This machine can start a project-only replica set and Redis-compatible servers:

```bash
npm run deps:local
```

Keep that process open. In a second terminal, set:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27018/tenant_saas?replicaSet=rs0
REDIS_CACHE_URL=redis://127.0.0.1:6379
REDIS_QUEUE_URL=redis://127.0.0.1:6380
REDIS_SECURITY_URL=redis://127.0.0.1:6381
```

Then:

```bash
npm run db:setup
npm run db:migrate
npm run db:seed
npm run seed:platform-admin
npm run dev
npm run worker
```

`deps:local` uses the installed `mongod` binary and disposable Redis-compatible processes. Docker Compose remains the documented default.

If `npm run dev` fails with `ECONNREFUSED 127.0.0.1:6379`, Redis is not running. Start `npm run deps:local` first and keep that terminal open. The API cannot start without Redis.

## Useful commands

```bash
npm run lint
npm run test
npm run test:integration
npm run docs:generate
npm run db:migrate
npm run db:seed
npm run seed:platform-admin
npm run worker
```

Integration tests start a disposable MongoDB replica set and Redis processes. They do not bind the production port.

## Invalid configuration

The process refuses to start when required environment variables are missing or unsafe. There is no fallback production signing secret.

## Stop

Press `Ctrl+C`. The server closes HTTP, Redis, and MongoDB connections before exit.

## Deploy to Vercel

`vercel.json` deploys this Express API as one Vercel Function. The root `server.js` file is the Vercel entrypoint: it connects MongoDB and Redis, then exports the app. Local `npm start` still uses `src/server.js`.

1. Host MongoDB as a replica set (MongoDB Atlas) and host Redis, for example Upstash. Copy the TLS Redis URL (`rediss://...`).
2. In the Vercel project, set Root Directory to `backend` if the Git repo is the parent folder.
3. Add the production environment variables from `.env.example`. Use strong secrets, set `NODE_ENV=production`, `COOKIE_SECURE=true`, and point `PUBLIC_APP_URL` at the deployed frontend origin. The API allows CORS from all origins.
4. Replace the local Redis URLs. Set `REDIS_CACHE_URL`, `REDIS_QUEUE_URL`, and `REDIS_SECURITY_URL` to the hosted Redis URL, or set one `REDIS_URL` and leave the three local Redis values unset. `127.0.0.1` Redis works only on your machine.
5. Deploy with Git or `vercel deploy --prod`. Do not upload `.env`; Vercel reads project environment variables.

Vercel does not run `npm run worker`. Keep that process on a long-running host when background jobs are required. After the first production deploy, run `npm run db:migrate`, `npm run db:seed`, and `npm run seed:platform-admin` against the hosted database.
