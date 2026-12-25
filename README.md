# tenantSaaS — Backend development README

**Implementation guide and phase-by-phase Cursor IDE prompts**  
Stack: JavaScript (ES modules), Node.js, Express, Mongoose, MongoDB, Redis, BullMQ, Socket.IO, Scalar/OpenAPI.  
Architecture: one modular backend, one shared logical database, multi-tenant collections.  
Companion to the completed frontend design and the original 18-phase / 116-model backend architecture.

> This is a development specification, not a completed backend. Use it to implement one phase at a time. Do not generate the whole ERP in one Cursor request. API paths, permission codes, latency targets and security thresholds below are proposed contracts; reconcile them with the actual frontend and document any changes.

Phase 1 local run instructions: [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md). Progress tracking: [docs/PROGRESS.md](docs/PROGRESS.md).

## 1. Where to start — the first working system

Do not begin with the products, POS, accounting or manufacturing pages. Those features depend on knowing which business owns each request, who is allowed to use it and which branch and modules are active.

Start in this order:

1. **Foundation:** initialize the backend, environment, local MongoDB replica set, Redis, error handling, health routes and Scalar documentation.
2. **Platform identity (Super Admin first):** build secure login, a bootstrap-only initial platform administrator, business types and global module catalogue.
3. **Business onboarding:** Super Admin registers a tenant, creates its first branch, invites an owner, assigns available modules and an explicit development entitlement policy.
4. **Business Admin:** owner logs in, selects the business and branch, manages staff, roles, branch access and settings.
5. **Staff/User:** invited cashier, accountant or storekeeper signs in and receives only assigned routes, permissions and data.
6. **Reliability and caching:** reusable scoped repositories, query builder, transactions, idempotency, audit, outbox, numbering and Redis.
7. **Business operations:** products and parties -> inventory -> accounting -> sales/purchasing/POS.
8. **Scale and advanced modules:** reports, synchronization, subscriptions, support, tailoring, manufacturing, quality and projects.
9. **Production:** security verification, monitoring, backups, measured load tests and deployment.

Your first successful end-to-end demo should be:

```text
Platform admin login
  -> Create Business Type "Battery Shop"
  -> Register tenant "Al Noor Battery"
  -> Create Main Branch, assign modules and invite owner
  -> Owner accepts invitation and signs in
  -> Owner adds cashier and assigns main-branch role
  -> Cashier signs in and receives only permitted modules
  -> Another tenant is created
  -> Prove neither tenant can read or modify the other's data
```

Only after that test passes should you build operational CRUD and transaction screens.

### Resolve early dependencies without duplicating models

The existing catalogue counts PlatformAdmin in phase 12. Implement that **same model** early in phase 2 for the platform bootstrap; phase 12 completes its support and platform management workflows. Do not create a second Admin model. The phase allocations remain 116 distinct planned models.

Create a fail-closed Module/Entitlement interface in phase 2. In development only, a seeded explicit entitlement may allow a test tenant access; use clearly labeled dev-only policy, never an unconditional allow. Before real customer onboarding, complete phase 12 billing/entitlement foundations (it can be advanced after phase 4), with validated subscription states. Do not implement real payment integrations before you have provider, currency and billing requirements. Phase 17 requires production entitlement enforcement.

Audit and idempotency are phase 3: keep phase 2 authentication audit events safe from the beginning (structured logging with no secrets), wire durable audit as soon as phase 3 exists. Warehouses belong to phase 5, inventory phase 6. In phase 5 customer/supplier account references may be pending until the accounting engine exists; require accounts before financial posting. Do not invent duplicates of planned models for unmet dependencies.

## 2. Phase map

| Phase | Work | Planned models | Dependency / checkpoint |
|---:|---|---:|---|
| 1 | Project foundation and infrastructure | 0 | Local server + health + docs |
| 2 | Identity and tenant management | 10 | Platform -> owner -> staff isolation |
| 3 | Core reliability and reusable engines | 5 | Safe writes, idempotency, audit |
| 4 | Advanced Redis cache management | 0 | Permission-aware performance |
| 5 | Product and master data | 13 | First operational forms |
| 6 | Inventory and warehouse | 11 | Stock movements + reservation |
| 7 | Accounting and finance | 12 | Balanced ledger + controlled posting |
| 8 | Sales, purchasing and POS | 12 | Complete ERP pilot |
| 9 | Fast APIs and minimum endpoint strategy | 0 | Contract and pagination audit |
| 10 | Reports and background jobs | 6 | Reconciled summaries and exports |
| 11 | Offline synchronization | 4 | Idempotent scoped sync |
| 12 | Subscriptions and support | 11 | Real entitlement and platform billing |
| 13 | Services and tailoring | 9 | Work orders and measurements |
| 14 | Manufacturing and MRP | 10 | BOM, consumption and output |
| 15 | Quality and production costing | 6 | Quality release and actual cost |
| 16 | Project management | 7 | Tasks, timesheets and costs |
| 17 | Production deployment, scalability and security | 0 | Staging, load, restore tests |
| 18 | Final architecture audit | 0 | Release sign-off |
| | **Total** | **116** | Catalogue, not implemented collection count |

## 3. How to use this README in Cursor IDE

1. Create a backend folder in the existing tenantSaaS repository or a separate backend repository; do not overwrite the frontend.
2. Put this file at the backend root as `README.md`. If the repo already has a README, preserve it and save this as `docs/BACKEND_PLAN.md`, then link it from the existing README.
3. Open the project in Cursor. Add the existing frontend route/API design and original architecture documents to the project documentation if available. Do not upload production environment files or real client data to the IDE.
4. Use the **Initial Cursor prompt** below. Have Cursor inspect the repo, identify dependencies, write a plan and implement only phase 1.
5. Review actual changes and run tests in a local/test environment. Commit a checkpoint.
6. Copy the prompt in the next phase, or use the short continuation prompt. Never move forward with failing isolation, accounting, stock or authentication tests.

### Initial Cursor prompt — copy this first

```text
Act as senior Node.js backend architect for tenantSaaS. Read README.md
(or docs/BACKEND_PLAN.md), existing frontend/API contracts, and repository files.

We have completed frontend design. Build the BACKEND only. Use JavaScript ES
modules, Node.js/Express, MongoDB/Mongoose, Redis, BullMQ, Socket.IO and
Scalar/OpenAPI. One shared database and shared tenant-scoped collections.

Inspect current files first. Do not delete working code, change frontend design,
create a second database per tenant, expose secrets, install unrelated packages,
or implement all 18 phases at once. If the repo has an existing stack or contract
conflict, report it and propose a compatible plan before changing it.

Implement PHASE 1 only. Follow its exact tasks, folder structure, commands,
security baseline and acceptance criteria in this README. Create an implementation
checklist in docs/PROGRESS.md and mark only verified tasks complete. Use test
fixtures, not production data. Run the actual available lint and test commands,
show results, explain blockers, and list changed files and next steps. Stop at the
phase 1 gate. Do not implement phase 2 until I approve.
```

### Continue with each phase

```text
Read README.md and docs/PROGRESS.md. Inspect current code and previous test
results. Implement Phase N only, including its models, services, validations,
routes, Scalar documentation, migrations/seeds, tests and acceptance checks.
Reuse the existing foundation. Preserve tenant isolation and API contracts.
Do not mark any task complete without evidence. Report changed files, commands,
results, risks and unresolved decisions. Stop when the phase gate is reached.
```

## 4. Architecture and repository layout

Use a modular monolith first. One deployable API plus separate worker process(es); do not start with microservices. Each domain owns its models and published service contracts. Controllers must not query Mongoose directly. A domain may own multiple models, not every model needs a controller.

```text
tenantSaaS/
  frontend/                       # existing design/app; keep intact
  backend/
    README.md
    package.json
    package-lock.json
    .env.example
    .gitignore
    Dockerfile
    docker-compose.yml
    eslint.config.js
    docs/
      PROGRESS.md
      decisions/
      contracts/
    src/
      app.js                      # app factory, no listen side effects
      server.js                   # startup + graceful shutdown
      config/
        env.js
        logger.js
        limits.js
        cachePolicies.js
      routes/
        api.v1.routes.js
        system.routes.js
      middleware/
        requestId.js
        authenticate.js
        tenantContext.js
        branchScope.js
        requirePermission.js
        requireModule.js
        requireSubscription.js
        validate.js
        rateLimit.js
        errorHandler.js
      core/
        repository/
        controller/
        service/
        errors/
        response/
        query/
        pagination/
        cache/
        transaction/
        events/
        audit/
        numbering/
        validation/
        sync/
      infrastructure/
        database/                # connection, plugins, indexes, migrations
        redis/                   # cache, rate-limit/security and queue clients
        queue/
        storage/
        monitoring/
        socket/
      modules/
        auth/
        tenants/
        access/
        system/
        catalog/
        parties/
        inventory/
        accounting/
        sales/
        purchases/
        pos/
        reports/
        sync/
        saas/
        support/
        services/
        manufacturing/
        quality/
        projects/
      workers/
        worker.js
        outbox.worker.js
        report.worker.js
        export.worker.js
        notification.worker.js
        reconciliation.worker.js
      docs/                      # Scalar + OpenAPI registry
      utils/
      constants/
    scripts/                     # idempotent seeds, migrations, indexes
    ops/                         # Nginx, backup/restore, monitoring
    tests/
      unit/
      integration/
      security/
      fixtures/
      performance/
```

Example feature:

```text
src/modules/catalog/product/
  product.model.js
  product.repository.js
  product.service.js
  product.controller.js
  product.validation.js
  product.routes.js
  product.openapi.js
  product.constants.js
  index.js                      # explicit published service interface
```

Request flow: authenticate -> resolve allowed workspace -> check active tenant, membership, module/subscription, permission and branch -> validate DTO -> controller -> service -> scoped repository -> MongoDB. Cache only after authorization. Cross-module writes call published service methods with the same MongoDB session. Outbox events commit with business writes; workers dispatch after commit. Reject dependency cycles and avoid a generic CRUD endpoint capable of operating on arbitrary model names.

## 5. Packages and local environment

Install dependency versions compatible with the selected supported Node LTS release; check official docs, commit lockfile and do not hardcode unverified latest versions. Choose one library per purpose. Suggested packages:

| Stage | Packages / tools and purpose |
|---|---|
| 1 | express, mongoose, zod, dotenv (or native environment loading), helmet, cors, compression, pino, pino-http — HTTP, config, validation, logging |
| 1 | @scalar/express-api-reference, OpenAPI registry/generator compatible with selected Zod version — Scalar documentation |
| 1–2 | ioredis (or node-redis, choose one), rate-limiter-flexible or express-rate-limit with Redis-backed store, argon2 (or bcrypt), jose (or jsonwebtoken, choose one), cookie-parser — authentication and rate limits |
| 2 | nodemailer or configured email provider adapter, Turnstile server verification using fetch, optional MFA library after verified compatibility |
| 3–8 | decimal.js — precise currency/quantity math; BullMQ — durable background jobs; crypto for random IDs, hashing and token generation |
| 10–12 | socket.io, @socket.io/redis-adapter when multi-instance, S3-compatible SDK, secure upload adapter, PDF/CSV/XLSX generation in workers |
| Dev | nodemon or Node watch mode, eslint, prettier, vitest or node:test, supertest, Docker Compose, test fixtures, k6 for load tests |

Prefer native features where practical. Never put JWT keys, MongoDB passwords, Redis passwords, Turnstile secret or storage credentials in source code. Expose only frontend-safe public keys.

Example environment contract (placeholders only, validate at startup):

```dotenv
NODE_ENV=development
PORT=5000
API_PREFIX=/api/v1
MONGODB_URI=<local replica-set URI, no production credentials>
REDIS_CACHE_URL=<local cache URL>
REDIS_QUEUE_URL=<local durable queue URL>
REDIS_SECURITY_URL=<local rate-limit and auth state URL>
CORS_ORIGINS=http://localhost:5173
PUBLIC_APP_URL=http://localhost:5173
ACCESS_TOKEN_SECRET=<strong random environment secret>
REFRESH_TOKEN_PEPPER=<separate strong random secret>
ACCESS_TOKEN_TTL=10m
REFRESH_TOKEN_TTL_DAYS=14
COOKIE_SECURE=false
TURNSTILE_SITE_KEY=<public test key>
TURNSTILE_SECRET_KEY=<server-only test secret>
STORAGE_ENDPOINT=<local or configured object store>
STORAGE_BUCKET=<bucket>
LOG_LEVEL=info
DOCS_ENABLED=true
```

Development-only non-secure cookies are limited to localhost. Production requires HTTPS and secure cookies, managed secrets and exact trusted proxy/origin configuration. Validate environment variables with clear errors; no fallback production signing secret. Use private Redis/MongoDB network.

Expected scripts created by phase 1 (run only after Cursor has created and documented them):

```bash
npm ci
docker compose up -d
npm run db:setup
npm run dev
npm run lint
npm run test
npm run test:integration
npm run docs:generate
```

Initialize MongoDB replica set and verify readiness before transaction tests. Standalone MongoDB is not sufficient for multi-document transaction workflows; use a single-node replica set for local development, not high availability. In production plan independent replica-set members, external backups and tested restores. Keep Redis cache eviction separate from security counters and queue data; retain durable queue state and use a no-eviction policy where required.

## 6. Identity, security and tenant isolation (non-negotiable)

- User is a global identity, not a tenant. Tenant is a business. TenantMembership links user to tenant, tenant Role, authorized branches and status. PlatformAdmin is separate; a tenant Role never gives platform authority.
- Tenant-owned models have immutable required tenantId, timestamps and schemaVersion. Branch-scoped operations also validate branchId or parent warehouse/project scope. Global model exceptions are listed in Appendix A. Mixed-scope records require explicit scopeType/scopeKey; global and tenant repository methods separate.
- A requested tenant slug/header is only a selector; resolve membership server-side on every request and reject suspended tenants/users, revoked membership, denied branch, disabled module or unavailable entitlement. Use server-validated immutable context. Do not merge raw req.query/body into MongoDB filters. Every read, update, delete, count, aggregation, lookup/populate, bulk write and worker job is scope-aware; validate related IDs within the same authorized tenant. Set tenantId from context only. Never expose raw sensitive records.
- Super Admin support access is not general access to tenant data. If later needed, explicit time-limited audited delegation and appropriate approvals; default deny.
- Validate every DTO with Zod, allowlist operators, sort and projection fields, cap payloads and batch size, reject unrecognized sensitive fields and unsafe Mongo operators. Use private DB credentials with least privilege.
- Hints and security errors must not reveal account existence or another tenant's resource details. Strong password hashing, reset/invitation tokens stored hashed with expiry/single-use; generic login errors.
- Access token short-lived, frontend memory only; opaque high-entropy rotating refresh token in HttpOnly Secure cookie with appropriate SameSite. Hash stored refresh token and revoke family on reuse. Validate issuer/audience/expiry/algorithm. CSRF protection for cookie-authenticated mutations, including refresh/logout. Use exact CORS allowlist; no wildcard credentials. MFA mandatory for platform administrators, require step-up for high-impact changes. Do not return raw credentials in logs or DTOs.
- Redis-backed throttling: account and IP/device signals with atomic counters and TTL. Starting policy: failures 1–2 normal; 3 wait 10s; 4 wait 30s + CAPTCHA; 5 wait 60s; 6 wait 2 min; 7 wait 5 min; 8+ temporary 15 min restriction with recovery. Keep a configurable observation window and safe recovery; monitor denial-of-service and adapt. Enforce server-side even after browser refresh. Return 429 with Retry-After and appropriate challenge indication without account enumeration. Turnstile secret stays on server; verify single-use token, expected hostname/action and success. Use fail-closed security behavior if Redis/verification unavailable; no infinite lockout.
- Live access changes: persist version/revocation, invalidate cached authorization, disconnect affected sockets and notify frontend to reload bootstrap. Backend blocks requests immediately; don't wait for the socket event.
- PII, uploaded files, audit/history, dashboards and exports have scope-specific access. Redact telemetry; no secrets, raw payment details, sensitive record snapshots in logs.

### Proposed initial permission codes

Platform: platform.tenants.read/create/update/suspend, platform.modules.manage, platform.plans.manage, platform.billing.read, platform.support.reply, platform.security.revoke. Tenant: products.read/create/update, inventory.read/transfer/adjust, sales.read/create/post/return, accounts.read, journals.post, reports.export, users.invite, roles.manage, settings.update. Use allowlisted per-action codes, not an unrestricted wildcard; store roles as permission sets and map frontend guards to these exact agreed codes.

## 7. Reusable engines and data contracts

| Engine | Rule |
|---|---|
| TenantContext / PermissionEngine | Resolve identity and membership, role, branch, entitlements and scope; fail closed |
| BaseRepository | Explicit mandatory scoped predicate for all data operations, projection allowlist; bounded aggregation; never expose raw model or arbitrary pipeline |
| BaseController / ApiResponse | Normalize HTTP responses, errors and requestId; services own business logic |
| QueryBuilder / Pagination | Allowlisted filters/sort/projections; default limit 25, max 100; deterministic cursor + _id tie-breaker |
| Validation / OpenAPI | Zod input and output DTOs; documented endpoint contract, security requirements and examples |
| TransactionManager | Pass one session through cross-domain service calls; bounded retries for transient failures; no external side effects inside DB transaction |
| Idempotency | Tenant/operation/key unique, request hash binding, return same accepted result; reject key reuse with different body |
| Counter | Atomic tenant/scoped document sequences; unique document numbers; distinguish drafts and posted records |
| AuditEngine | Immutable action history, actor/scope/correlation ID, redacted before/after fields |
| EventEngine | Transactional OutboxEvent, lease/retry, consumer dedupe via ProcessedEvent, dead-letter/replay controls |
| CacheManager | Cache-aside after authorization, versioned namespace, TTL jitter, bounded fallback; invalidate after commit |
| Module/Subscription/Usage | Dependency rules, quotas and status checks, concurrent limit enforcement |
| Sync/ReportEngine | Explicit typed commands, scoped change feed, projection checkpoints and authorized exports |

MongoDB design: explicit plural snake_case collection names. ObjectIds are not automatic foreign keys. Check all relationships. Store currency and quantities as Decimal128 or validated integer minor units for money; use decimal.js arithmetic, JSON decimal strings and rounding policy. Preserve original price, currency, unit and tax snapshots on posted documents. Use separate expanding histories/items/ledger lines; embed only bounded config/attributes. Store files in object storage, metadata in MongoDB. Postings remain immutable; correct via reversals/returns. Archive referenced master data instead of deleting it. Use index migrations, not uncontrolled automatic index changes in production.

### API conventions (coordinate with frontend)

Base: /api/v1. JSON examples:

```json
{"success":true,"data":[],"meta":{"limit":25,"hasNextPage":false,"nextCursor":null},"requestId":"req-example"}
```

```json
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"Check the submitted fields","details":[{"field":"name","message":"Required"}]},"requestId":"req-example"}
```

Document 400, 401, 403, 404, 409, 422, 429, 500/503 consistently. 404 for resources concealed across scope; 409 for business conflicts/version/idempotency mismatch. No stack traces to clients. If frontend already implements other field names, agree a compatible versioned contract, not two competing response shapes.

- GET /api/v1/products?limit=25&search=battery&status=active&sort=-createdAt&cursor=... ; one list endpoint for filtering/search/sort/projection/cursor. Offset allowed for small masters, cap deep pages. Signed/opaque cursor binds tenant, authorization, filter, sort and position. Fetch limit+1; avoid total count by default. Compound index follows equality filters and sort. Use indexed search or a suitable search service; never arbitrary unbounded regex.
- GET /api/v1/session/bootstrap returns authorized user, active tenant, branch choices, permissions, enabled modules, subscription summary, settings, feature flags and versions. Stable aliases only if frontend already expects /bootstrap; document one canonical route.
- GET /api/v1/metadata?include=allowedKeys and GET /api/v1/dashboard/summary reduce chatter using bounded authorized data. Do not send all data on every screen.
- POST /api/v1/sales or explicit /sales/:id/post posts complete bounded command. Do not let frontend directly change StockMovement, JournalLine or AccountBalance. Use explicit state-transition commands.
- POST /api/v1/reports and GET /api/v1/reports/:id provide queued jobs and permission-checked downloads.
- POST /api/v1/sync/push and GET /api/v1/sync/pull for bounded scoped synchronization.
- GET /docs and /openapi.json use Scalar; protect both in production. Record authentication, permission/branch/module requirements, examples, idempotency header and validation errors. Validate spec and run contract smoke tests.

### Redis and real-time conventions

Example cache namespace: erp:v1:tenant:T:branch:B:visibility:V:products:version:12:queryHash. Visibility fingerprint includes permission, user-specific visibility if applicable, branch and tenant; version changes after commits. Separate platform/global keys from tenant keys. Never cache raw tokens or authoritative stock/account balances for posting. Suggested stale times: units/business types 30 min, categories 10 min, products 1–5 min, dashboard 30 sec, stock 0–10 sec; permission changes revoke immediately, not just TTL. Use version increments or precise invalidation, not KEYS/FLUSHALL in production. Protect DB during cache outage with bounded concurrency and timeouts. Rate limiter and queue outages have distinct fail-safe behavior.

Socket.IO: authenticate and authorize room membership server-side. Tenant/branch/user rooms only if currently allowed; platform rooms separate. Emit small committed-event IDs/resource references, not private full documents. Examples: sale.created, inventory.updated, permissions.updated, module.updated, settings.updated, subscription.updated, notification.created, support.message.created, report.completed, session.revoked. Reconcile on reconnect. Workers consume at least once; deduplicate. No external delivery should be assumed exactly once.

## 8. Phase-by-phase Cursor implementation prompts

Each section contains a ready-to-use scope. Prepend the continuation prompt (section 3). The phase gates are required, not optional. The Appendix contains model fields/relationships/indexes copied from the agreed architecture; use those as the starting schema, not a substitute for DTO, state machine, migration and test design. If an additional model is truly necessary, document and approve the catalogue change before implementation.

### Phase 1 — Project foundation and infrastructure (0 business models)

**Goal:** a runnable empty backend, no business CRUD.

**Cursor prompt:**

```text
Inspect the repo and use the agreed folder structure. Initialize a JavaScript
ES-module Express backend with package scripts, lockfile, .env.example, .gitignore,
ESLint, local Docker Compose MongoDB replica set and Redis services. Use app factory
and separate server startup, validated configuration, graceful shutdown and DB/Redis
connection lifecycle. Add request ID, sanitized structured logs, Helmet, exact CORS,
body size limits, validation and centralized error/response helpers. Define GET
/health/live and /health/ready (no secrets; readiness checks required dependencies).
Set up /api/v1 router, OpenAPI registry and Scalar /docs and /openapi.json; document
health routes. Add local seed/migration scaffolding, test app factory, integration
fixtures and CI scripts. Document how to initialize replica set and run the server.
Implement no domain models yet. Run lint and tests, prove replica-set transactions
work using disposable fixtures, and stop.
```

**Acceptance:** clean install; invalid env fails clearly; liveness and readiness distinguish unavailable DB; safe errors/correlation ID; Scalar renders; integration tests start without binding a real production port; graceful stop; development commands verified. Commit `phase-01-foundation` only after passing.

### Phase 2 — Identity and tenant management (10 catalogue models)

**Goal:** Super Admin -> tenant owner -> staff works end to end. Model details: Appendix A. PlatformAdmin from phase 12 is implemented now as an early dependency; do not count it twice.

**Cursor prompt:**

```text
Build User, Tenant, BusinessType, TenantMembership, Branch, Role, Module,
TenantModule, RefreshToken, TenantSettings and early PlatformAdmin from appendix.
Implement normalized identities, hashed password, login, invitation/reset using
secure one-time token strategy (bounded schema or approved explicit model change),
refresh rotation, logout, device/session revocation, risk-based login throttling,
Turnstile server verification and platform MFA. Use Redis counters; never trust
frontend timeout. First platform admin is created only by an idempotent secure
CLI seed, never a public signup endpoint. No default production password.

Implement platform policies and protected platform routes to manage business types,
module catalogue, tenants and onboarding. Onboarding transaction creates tenant,
default branch, settings, owner membership, configured role/module links. Owner
accepts invitation; existing global User can own multiple tenants. Add owner/admin
branch management, user invitations, role/permissions, tenant membership suspension,
authorized workspace switching and branch selection. Prevent self-escalation,
unauthorized grants and loss of last owner. Use permission and module registry,
server-side tenant context, entitlement interface (explicit dev-only test policy
until real subscriptions implemented). Return one scoped session bootstrap API.
Document all routes and schemas in Scalar. Add two-tenant fixtures, role/branch
tests, token replay and throttling tests, suspension and platform/tenant separation.
```

**Suggested API groups:** `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/invitations/accept`, `/auth/password/reset` (request and confirm separate), `/auth/mfa/*`, `/session/bootstrap`, `/session/workspace`, `/platform/tenants`, `/platform/business-types`, `/platform/modules`, `/branches`, `/memberships`, `/roles`, `/settings`. Scope every group separately.

**Acceptance:** platform owner creates A and B tenants; owner A can manage own staff, not B; cashier cannot grant roles or enter platform; branch A cashier cannot see branch B data; refresh rotation/reuse, 429 countdown, CAPTCHA enforcement, session revoke and safe recovery tested. Invitation and MFA flows verified; no hardcoded admin. Frontend login and dynamic navigation can now connect to real API.

### Phase 3 — Core reliability and reusable engines (5 models)

**Cursor prompt:**

```text
Implement IdempotencyRecord, Counter, AuditLog, OutboxEvent and ProcessedEvent.
Build scoped BaseRepository, service helpers, query allowlists, bounded pagination,
transaction manager and standardized API middleware. Add atomic document sequence
allocation, request-hash idempotency with permanent business operation identity
where needed, redacted append-only audit and transactional outbox. Add worker
leases, retry with backoff, dead-letter and dedupe; projection update and processed
marker same transaction. Migrate phase 2 onboarding to durable audited operations.
Do not implement stock or journals yet. Test scope enforcement for find/count/update/
aggregation/populate/bulk writes and worker jobs; test transaction rollback, duplicate
commands, changed-payload key conflicts, worker crash and replay.
```

**Acceptance:** duplicate onboarding/commands create one intended resource; rollback removes command side effects; failed dispatch remains retryable; audit cannot be edited through ordinary APIs; every tenant repository requires scope. Seed scripts idempotent.

### Phase 4 — Advanced Redis cache management (0 models)

**Cursor prompt:**

```text
Build CacheManager with scoped keys, per-domain policy, TTL/jitter, versioned
namespaces, bounded single-flight and fallback, metrics and after-commit outbox
invalidation. Keep cache, durable BullMQ and security/rate-limit state separate.
Cache authorized bootstrap/metadata and safe read endpoints; do not cache passwords,
token bodies, permission decisions beyond revocation, or authoritative stock/money.
Use permission/version aware cache keys, invalidate roles/modules/settings on writes.
Implement a Socket.IO connection abstraction if needed for future events, not broad
broadcasts. Test tenant/permission isolation, cache stampede, Redis outage, version
race and revoked access; measure cache hit/miss.
```

**Acceptance:** same ID in distinct tenant scopes cannot share a response; revoked user cannot use stale cache; cache failure doesn't create uncontrolled database load; security failures deny restricted operations. Document cache policies.

### Phase 5 — Product and master data (13 models)

**Cursor prompt:**

```text
Implement Category, Brand, Unit, PackingUnit, AttributeDefinition, Product,
ProductVariant, Customer, Supplier, Employee, Warehouse, PriceList, PriceListItem.
Use existing scoped repository and configurable list endpoints. Model category tree
without cycles, typed dynamic attributes, variants/SKU/barcode, base unit conversion,
historical price validity and optional serial/batch tracking policy. Customer/supplier
account linkage uses existing service contract; no financial posting before phase 7.
Validate all references within tenant; warehouses belong to permitted branches.
Support archive/status workflow, searchable paginated dropdowns, filters and projections,
bulk import with validation/preview and bounded transactions; defer large import jobs
to report-worker infrastructure. Document DTOs, indexes, error examples and permission
codes. Seed battery, solar, clothing examples as development fixtures, not business-
specific duplicate collections. Test duplicate SKU within tenant, same SKU across
tenants, variants/custom attributes, invalid unit conversion and denied warehouse.
```

**Acceptance:** real frontend product/category/customer/supplier/employee/warehouse lists work; tenant-safe search and filters; nonmatching reference denied; no duplicate models per business type.

### Phase 6 — Inventory and warehouse (11 models)

**Cursor prompt:**

```text
Implement InventoryBalance, StockMovement, StockTransfer, StockTransferItem,
StockAdjustment, StockAdjustmentItem, ProductDamage, ProductSerial, ProductBatch,
StockReservation, InventoryLotBalance. Centralize stock engine commands: receipt,
issue, reserve, release, transfer, adjust, damage, trace, reverse. Use Decimal128
quantity and validated unit conversions; conditional atomic balance updates prevent
oversell, reserve available quantity, maintain batch/serial/lot constraints and
append movement history. Transfer workflow draft/approval/dispatch/receipt/reversal
must model in-transit stock explicitly; no direct balance edit. Integrate accounting
through an interface, require finance for final financially significant postings once
phase 7 exists; never expose inconsistent posted stock/ledger. Record cost snapshots
and policy (initial weighted average proposal, confirm business and lot requirements).
Test concurrent issues, partial receipts, invalid lot, serial duplicates, reversal,
cross-branch authorization and rollback.
```

**Acceptance:** opening/receipt/transfer/damage quantities reconcile; competing issues cannot produce negative available stock; movements immutable; branch scopes verified. Example APIs `/inventory/balances`, `/inventory/movements`, `/stock-transfers/:id/dispatch`, `/stock-transfers/:id/receive`, `/stock-adjustments/:id/approve`.

### Phase 7 — Accounting and finance (12 models)

**Cursor prompt:**

```text
Implement Account, AccountCategory, JournalEntry, JournalLine, Voucher, Payment,
Expense, ExpenseCategory, FiscalPeriod, AccountBalance, BankAccount, Cashbook.
Build a reusable double-entry posting engine service: validate account posting type,
tenant, currency, period, exact debit/credit totals and unique source identity.
Post journal header/lines and materialized balances atomically; posted entries
immutable, corrections via linked reversing entries. Use decimal strings, Decimal128
and explicit rounding; no JS binary-float currency. Support chart-of-accounts seeding,
payment/receipt/journal voucher commands, expenses, bank/cash accounts and balances.
Define how AR/AP control or subaccounts link parties; fiscal close and reopening
require policy and authorized action. Implement date/branch ledger, trial balance,
profit and loss, balance sheet, cash flow with agreed classification and source
reconciliation (summary optimization later). Wire stock accounting posting rules and
opening balances through approved entries. Never allow direct AccountBalance or
JournalLine CRUD. Test balanced/unbalanced, closed periods, reversal, concurrent
posting, duplicate source, currency precision, branch scope and reconciliation.
```

**Acceptance example:** receive PKR 10,000 cash from a debtor -> Debit Cash 10,000, Credit Accounts Receivable 10,000; totals match, receivable reduces. Pay expense PKR 2,000 -> Debit Expense 2,000, Credit Cash 2,000. Run tests with framework and accounting domain review. Report totals reconcile to posted journals, not raw drafts.

### Phase 8 — Sales, purchasing and POS (12 models)

**Cursor prompt:**

```text
Implement Sale, SaleItem, SaleReturn, SaleReturnItem, Purchase, PurchaseItem,
PurchaseReturn, PurchaseReturnItem, Quotation, QuotationItem, PaymentAllocation,
POSSession. Build quotation-to-sale, sale draft/post, receipts, purchase/receiving,
returns and POS opening/closing. Confirm whether separate PO and goods receipt
documents are required; use planned Purchase state workflow or propose an approved
catalogue extension, not accidental duplicate schema. Prices/taxes/discounts/totals/
remaining quantities calculated server-side; snapshot values on accepted posting.
Use stock/reservation and accounting service contracts within one transaction:
idempotency+invoice number, header/items, stock movements and lot changes, journal
entry/lines and balances, payment/allocation, audit+outbox. Commit all or roll back.
External PDF/email/payment calls run after commit. Returns reference eligible
original lines, prevent over-return, preserve original costs and reverse posted facts.
POS checkout verifies session and authorized branch. Verify duplicate checkout,
concurrency, rollback, insufficient stock, partial payments and returns, invoice
uniqueness, FIFO/average cost policy as approved, and ledger reconciliation.
```

**Acceptance:** demo purchase 10 units at PKR 1,000, sell 2 at PKR 1,500; inventory 8, revenue 3,000, cost 2,000, gross profit 1,000 before expenses/tax, accounting balances. Retry same operation produces no duplicate. Frontend owner/cashier workflows ready for controlled pilot with test data.

### Phase 9 — Fast APIs and minimum endpoint strategy (0 models)

**Cursor prompt:**

```text
Audit routes and frontend contracts. Consolidate repeated list variants into one
validated endpoint per resource, server-side pagination/search/filter/sort, field
projection and indexed queries. Build bounded bootstrap, metadata and dashboard
aggregates. Use lean reads where appropriate, batching for N+1, cursor bound to
scope/filter/sort with deterministic tie-breaker, maximum payload/page limits.
Measure query explain plans with representative tenant sizes; add justified compound
indexes through migrations. Avoid unbounded aggregation/populate and arbitrary
generic endpoints. Document response schemas and timings in Scalar, run contract
tests and baseline load tests; compare p50/p95, query counts and cache hit rate
before/after. Preserve frontend compatibility.
```

**Acceptance:** repeated reads and large lists meet measured test goals; no stale authorized data after permission changes; no unnecessary endpoint aliases. Initial targets are in section 9.

### Phase 10 — Reports and background jobs (6 models)

**Cursor prompt:**

```text
Implement DailySummary, MonthlySummary, ProductSalesSummary, InventorySummary,
ReportJob, ExportJob. Workers consume committed outbox events idempotently, project
by tenant/branch/business timezone/currency, record freshness checkpoints and
rebuild/reconcile against authoritative posted records. Provide summary endpoints,
filters, drilldowns, report request/status/cancel and short-lived authorized downloads.
CSV/XLSX/PDF generated in worker with bounded cursor streaming; prevent spreadsheet
formula injection; storage private. Verify permission on enqueue, execution and
download; scope snapshots never exceed current access. Add job progress, retry,
failed state, retention and notification event. Test crash/retry/rebuild, returned
sales, date boundaries, revoked access, large export and reconciliation.
```

**Acceptance:** sales totals, gross profit, expenses, top customers/products and stock valuation reconcile to transactions; report shows generated/refreshed time; worker restart does not double totals; user cannot fetch other tenant's export.

### Phase 11 — Offline synchronization (4 models)

**Cursor prompt:**

```text
Implement Device, SyncChange, SyncOperation, SyncCheckpoint. Register approved
devices and authorized branch scope; build bootstrap snapshot with consistent server
watermark, bounded push and ordered pull with tombstones, server-issued sequence
and scoped cursor/checkpoint. Use client UUID operation IDs and base version;
dispatch explicit allowed commands to the same online service engines, never direct
DB writes. Distinguish accepted, duplicate, conflict, unauthorized, retryable
responses per operation. Revalidate session/permissions, branch, subscription and
stock at replay. Choose provisional offline sales with visible reconciliation or
preallocated device stock quotas; reject overselling and never auto-overwrite
financial records. Local user authentication remains online; restrict offline
access duration and cache PII. Increment checkpoint only after client confirms
durable local apply; expire old checkpoints and support full resync. Test out-of-order
push, duplicate/retry, edits, conflicts, device revoke, tenant switch, long
disconnect and tombstone retention.
```

**Acceptance:** React PWA can queue approved local drafts/transactions and sync safely; server accepts same operation once; revoked device cannot sync; provisional receipts clearly not final until accepted; conflict resolution explicit. Super Admin, permissions, accounting posting and subscriptions online-only.

### Phase 12 — Subscriptions and support (11 models)

**Cursor prompt:**

```text
Implement SubscriptionPlan, Subscription, SubscriptionPayment, FeatureFlag,
TenantUsage, ModuleConfiguration, SupportTicket, SupportMessage, PlatformAdmin
(already seeded in phase 2; extend same model), File, Notification. Replace dev-only
entitlement policy with real module/plan limits, grace period, expiry, suspension and
concurrent quota enforcement. Preserve historical plan terms as snapshots/versioned
terms without mutating active agreements. Billing state changes only after verified
server payment event or authorized audited manual confirmation. If payment provider
not chosen, use an adapter/test fixture and do not pretend production payment is
configured. Webhooks verify signature, event identity and replay; no raw card data.
Provide platform plans/tenants/billing/flags/support/health endpoints and tenant
subscription/settings/support endpoints with separate permission scopes. Upload files
to private object storage using validated size/type, content safety and short-lived
authorized access; no secrets/automatic raw requests. Add notifications and
authenticated Socket.IO rooms, Redis adapter if scaled; send redacted scoped events.
Live changes invalidate permissions/settings/entitlement cache; revoke sessions and
refresh bootstrap. Support tickets attach approved diagnostics, screenshot/video/audio
files; assigned agent only. Test suspension/expiry/quota race, verified payments,
feature dependency conflicts, ticket privacy, uploads and socket isolation.
```

**Acceptance:** owner sees actual subscribed modules; plan change and permission changes reflect live; following direct URL denied when module disabled; payment webhook replay harmless; support never crosses tenants; staff cannot access platform. Complete this gate before external tenant onboarding/production.

### Phase 13 — Services and tailoring (9 models)

**Cursor prompt:**

```text
Implement ServiceCategory, Service, WorkOrder, WorkOrderItem, MeasurementTemplate,
CustomerMeasurement, WorkerAssignment, WorkOrderStatusHistory, Appointment.
Build service catalogue, flexible versioned measurement templates, customer-specific
measurements and work order workflow from quote/booking to assignment, fitting/
completion/delivery and invoice through existing sales/accounting services. Persist
measurement/template snapshot for historical work orders; validate units, ordered
dates, staff/branch permissions, appointment conflicts and allowed state transitions.
Record status history and audit. Support installation/repair/tailoring through
configurable service types, not separate implementations. Test privacy, assignment
permissions, snapshot stability, reassign/cancel and duplicate invoice creation.
```

**Acceptance:** tailor sees assigned jobs only; owner schedules customer appointment, stores measurements, assigns worker, tracks status and creates one invoice; customer history stays correct when measurement changes.

### Phase 14 — Manufacturing and MRP (10 models)

**Cursor prompt:**

```text
Implement BillOfMaterials, BOMItem, ManufacturingRouting, ProductionOrder,
ProductionOperation, ProductionOperationLog, WorkCenter, MaterialConsumption,
ProductionOutput, ProductionWaste. Version BOM/routing, prevent dependency cycles,
validate output/inputs/yield/units. MRP calculates material demand, available/reserved
stock and shortages; do not auto-purchase without approved policy. Plan/release
production order using frozen BOM version, reserve and issue materials, record
operations/time/consumption/output/waste, track WIP through accounting service.
Output remains provisional or quarantined until required quality/cost phase releases
it; do not sell unapproved output. Use stock and journal engines, audit/idempotency.
Test multi-level BOM, insufficient materials, yield variance, concurrent issue,
partial output, scrap, reversal and correct tenant.
```

**Acceptance:** approved clothing BOM produces tracked rows and shortages; consumed raw stock and WIP reconcile; no duplicate output; approved lifecycle enforced.

### Phase 15 — Quality and production costing (6 models)

**Cursor prompt:**

```text
Implement QualityTemplate, QualityInspection, QualityInspectionResult, DefectRecord,
ProductionCost, OverheadAllocation. Version inspection templates/checklists and link
receiving/production lot or output. Record measured criteria and pass/fail, quarantine
and approved release/rework/reject; authorize inspector and preserve history. Compute
actual production cost from material, labor and approved overhead allocations; compare
planned vs actual and calculate variance using decimal arithmetic and agreed scrap/
cost policy. Finalize cost and inventory transfer through same transaction and
accounting service, use auditable reversal if necessary. Prevent duplicate overhead/
cost posting. Test failed inspection cannot release stock, invalid criteria,
allocation consistency, quantity/cost reconciliation and closed fiscal period.
```

**Acceptance:** failed output cannot enter available stock; approved output cost traceable to source material/labor/overhead; WIP and inventory value reconcile to journal.

### Phase 16 — Project management (7 models)

**Cursor prompt:**

```text
Implement Project, ProjectTask, ProjectMilestone, ProjectMember, ProjectMaterial,
ProjectExpense, Timesheet. Scope project access by tenant/branch/customer and
membership. Create project from customer/quotation where relevant, assign team,
tasks and milestones, record and approve timesheets, issue project materials via
inventory, record expenses via accounting. Budget and actuals come from authoritative
linked costs; invoice through sales, not duplicate invoice model. Validate dates,
allowed workflow transitions, member permission and time/quantity. Provide project
summary, tasks/status, cost/budget reports and scoped events. Test unauthorized
member, repeated material issue, timesheet approval, budget reconciliation and
project completion/cancel policy.
```

**Acceptance:** solar installation or construction project tracks materials, task progress, labor and expenses; posted project costs match linked ledger; employee only sees assigned scope.

### Phase 17 — Production deployment, scalability and security (0 models)

**Cursor prompt:**

```text
Prepare staging deployment (no unapproved production changes): Dockerfile/Compose,
Nginx TLS reverse proxy, stateless API, worker process, private MongoDB replica set,
separate Redis cache/security/queue, object storage, secrets management. Define
readiness/liveness, graceful shutdown, structured redacted logs, monitoring and
alarms, queue age, storage usage and query profiler controls. Provide database
migration/index rollout and rollback strategy, encrypted off-site backups, restore
test, disaster recovery and documented RPO/RTO targets. Validate helmet/CSP where
appropriate, CORS, CSRF, authentication/MFA/revocation, rate limits, uploads and docs
restrictions; audit dependencies, least privilege and no public DB ports. Run
representative k6 scenarios, track p95 and errors and capacity. Fix real bottlenecks;
do not claim performance/HA without measured evidence. Document deployment process
and staging acceptance; require owner approval before any production deployment.
```

**Acceptance:** stage using realistic test data, successful restore verified, health checks fail correctly, worker restart safe, no public datastore, production docs controlled, secrets external, performance results documented and critical security issues resolved.

### Phase 18 — Final architecture audit (0 models)

**Cursor prompt:**

```text
Audit all completed phases against README and actual frontend routes/contracts.
Produce model inventory (compare to 116 with documented approved changes), ownership
and index review, dependency graph, API/OpenAPI contract report, test and performance
results with limitations, and release checklist. Run comprehensive regression:
multi-tenant/cross-branch/roles/sockets/cache/jobs/exports, posting/reversal,
idempotency/concurrency, offline resync, report reconciliation, subscription expiry,
worker crash and backup restore. Confirm every sensitive operation is backend-
authorized. Find dead/unnecessary endpoints and duplicate code; propose compatible
cleanup, do not delete working functionality or drop collections without approval.
Update docs/PROGRESS.md and deployment/runbook. Report remaining bugs and risks.
Do not mark production-ready until all required gates pass and the owner approves.
```

**Acceptance:** complete audited backlog and evidence-backed release decision. Frontend integrations for platform owner, business owner, cashier, accountant and industry modules tested. All unresolved limitations listed explicitly.

## 9. Testing, performance and stage gates

### Test matrix

- Unit: validation, exact decimals, permission evaluation, cursor signing, numbering, calculations, business state rules.
- Integration: actual disposable MongoDB replica set and Redis, transactional writes, scoped repositories, HTTP with Supertest, idempotency collisions and database failure.
- Tenant/branch security: attempts using foreign IDs in URL/body/filter, aggregate and population, cache, exports, worker payload, socket handshake/room and sync.
- Authentication: refresh replay, MFA, lockout recovery, expired sessions, global vs tenant authority, disabled account, CSRF and token redaction.
- Domain: stock reservations, concurrent issue, batch/serial, journal debit/credit equality, fiscal periods, sale/return/payment posting and rollback.
- Offline: duplicate/reordered operations, baseVersion conflicts, device revocation, snapshot and cursor expiration, missing changes.
- Frontend contract: test real API examples against current frontend, including errors, list pagination, bootstrap and access invalidation.
- Performance: record p50/p95/p99, throughput/error rate, DB query count, cache hit rate and index explain; run realistic scoped workload, not empty database speed.
- Recovery: backup/restore, migration recovery, event replay and report rebuild.

Suggested **initial server-side p95 goals**, not guarantees: cached reads <50 ms; indexed reads <100 ms; paginated lists <150 ms; normal writes <300 ms; complete sale posting <500 ms under a defined workload. Test on target infrastructure, report concurrency, dataset size, cache state, network scope and failure rate. No guaranteed scale without measurements.

### Example docs/PROGRESS.md

```markdown
# Backend development progress
- [ ] Phase 01 — foundation
- [ ] Phase 02 — identity and tenant management
- [ ] Phase 03 — reliability
...
For each phase:
- Status: not started / in progress / blocked / verified
- Changed files and model/index migration list
- OpenAPI paths and permissions
- Commands run and test results (actual output summary)
- Isolation/security verification
- Known issues, decisions and next steps
- Review/approval
```

### Definition of done for every phase

- Relevant models, indexes, relationships and DTOs implemented; no duplicate collections.
- Reusable services and permission-checked endpoints specified; no unvalidated input.
- OpenAPI and Scalar documentation updated with request/response examples and security contracts.
- Seed/migration repeatable and safe; no production data destructive actions.
- Unit/integration and negative isolation tests pass; errors mapped predictably.
- Transaction/idempotency where needed, event/cache invalidation only after commit, scoped reports.
- Frontend API contract reviewed; no unapproved UI changes.
- Actual test commands reported, Git diff reviewed and phase checkpoint committed after user approval.

## 10. Deployment strategy for your VPS

Start locally, then staging. One VPS can host an initial small pilot with resource sizing measured from real workload, not a claim of high availability. Use persistent volumes, private network, TLS through Nginx and external encrypted backups; avoid exposing database/Redis ports publicly. A single machine failure can still stop everything. Move to independent database replicas and horizontally scaled stateless API/worker instances when evidence demands it. Monitor disk growth, indexes, RAM, CPU, latency, connection pools, queue lag and backups. Do not set fixed customer capacity before load tests. Do not self-host operational data before recovery, access control and retention are planned.

## 11. References and scope notes

Internal references: Universal_SaaS_ERP_Backend_Architecture.docx (source of catalogue and 18 phases), Universal_SaaS_ERP_All_Phases_Explained.docx, Universal_SaaS_ERP_Frontend_Architecture.docx and the three panel docs. This README consolidates those designs into implementation instructions; the example endpoints, early platform dependency, package selection and development-only entitlement policy are recommended planning decisions, not evidence of existing code.

Authoritative security/transaction references to check while implementing:
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Cloudflare Turnstile server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [MongoDB production transaction considerations](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)
- [MongoDB replica-set members](https://www.mongodb.com/docs/manual/core/replica-set-members/)

## Appendix A — Complete model catalogue (116 planned models)

Fields, relationships, indexes and scope are retained from the previous backend architecture. T = tenant-owned (implicit required tenantId); G = global; T/G or G/T = explicit mixed scope. U = unique index; T within an index means tenantId. N:1, 1:N and N:M are relationship cardinalities, not automatic FK enforcement. Validate every referenced object and branch in the service before writing. Candidate indexes require explain and migration tests. Partial unique numbers for drafts with unassigned invoice/document number; TTL only on intentionally expiring records, with expiry greater than safe retry/replay window. All fields are planned, not implemented schemas.

### Phase 2 — Identity and tenant management (10 models)

#### User — G
- **Key fields:** name, emailNormalized, phone, passwordHash, status, lastLoginAt
- **Relationships:** 1 User to many TenantMembership and RefreshToken records; global identity, no tenantId.
- **Indexes:** U(emailNormalized); status

#### Tenant — G
- **Key fields:** name, code, slug, businessTypeId, ownerId, status, operations[], settingsVersion
- **Relationships:** N:1 BusinessType; ownerId → User; 1:N Branch, TenantMembership, TenantModule, Subscription; 1:1 TenantSettings.
- **Indexes:** U(slug); U(code)

#### BusinessType — G
- **Key fields:** name, code, description, defaultModuleIds[], status
- **Relationships:** N:M Module using bounded default IDs; 1:N Tenant.
- **Indexes:** U(code)

#### TenantMembership — T
- **Key fields:** userId, roleId, branchIds[], allBranches, status, authVersion
- **Relationships:** N:1 User, Role and Tenant; bounded authorized Branch IDs. N:M User–Tenant bridge.
- **Indexes:** U(T,userId); T,roleId

#### Branch — T
- **Key fields:** name, code, address, phone, status
- **Relationships:** N:1 Tenant; 1:N Warehouse, Sale, Purchase, Employee.
- **Indexes:** U(T,code); T,status

#### Role — T
- **Key fields:** name, code, permissions[], isSystemRole, status
- **Relationships:** 1:N TenantMembership; permissions are allowlisted module action codes.
- **Indexes:** U(T,code)

#### Module — G
- **Key fields:** name, code, permissions[], dependencyIds[], status
- **Relationships:** N:M self dependency; 1:N TenantModule; plans enable many modules.
- **Indexes:** U(code)

#### TenantModule — T
- **Key fields:** moduleId, enabled, configuration, version
- **Relationships:** N:1 Module; bridge between Tenant and Module; configuration is bounded.
- **Indexes:** U(T,moduleId)

#### RefreshToken — G
- **Key fields:** userId, sessionId, tokenHash, familyId, expiresAt, revokedAt
- **Relationships:** N:1 User; rotation family links sessions, not plaintext tokens.
- **Indexes:** U(tokenHash); userId,sessionId; TTL(expiresAt)

#### TenantSettings — T
- **Key fields:** currency, timezone, language, invoiceSettings, businessSettings, version
- **Relationships:** 1:1 Tenant; bounded settings (keep Tenant.settingsVersion only).
- **Indexes:** U(T)

### Phase 3 — Core reliability (5 models)

#### IdempotencyRecord — T
- **Key fields:** operation, key, requestHash, responseRef, state, expiresAt
- **Relationships:** N:1 business resource via typed responseRef; atomic with accepted command.
- **Indexes:** U(T,operation,key); TTL(expiresAt)*

#### Counter — T
- **Key fields:** scope, periodKey, value
- **Relationships:** One sequence per tenant/document kind/period; referenced logically by Sale, Purchase, Voucher and sync.
- **Indexes:** U(T,scope,periodKey)

#### AuditLog — T/G
- **Key fields:** actorId, actorType, action, resourceType, resourceId, branchId?, requestId, result, at
- **Relationships:** N:1 User or PlatformAdmin; typed target reference. Use explicit global audit scope.
- **Indexes:** T,at,_id; T,resourceType,resourceId,at

#### OutboxEvent — T
- **Key fields:** eventType, aggregateType, aggregateId, payload, state, attempts, availableAt, leaseUntil
- **Relationships:** Typed aggregate reference; 1:N ProcessedEvent; created in business transaction.
- **Indexes:** state,availableAt; T,aggregateType,aggregateId

#### ProcessedEvent — T
- **Key fields:** eventId, consumer, processedAt
- **Relationships:** N:1 OutboxEvent; marks atomic projection work by consumer.
- **Indexes:** U(T,eventId,consumer)

### Phase 5 — Product and master data (13 models)

#### Category — T
- **Key fields:** name, code, parentId?, status, attributeDefinitionIds[]
- **Relationships:** Self parent 1:N children; 1:N Product; bounded attribute assignments.
- **Indexes:** U(T,code); T,parentId,status

#### Brand — T
- **Key fields:** name, code, status
- **Relationships:** 1:N Product; optional brand on Product.
- **Indexes:** U(T,code)

#### Unit — T
- **Key fields:** name, symbol, dimension, precision, baseUnitId?, factorToBase
- **Relationships:** Self base unit; 1:N ProductVariant, PackingUnit; only same-dimension generic conversions.
- **Indexes:** U(T,symbol)

#### PackingUnit — T
- **Key fields:** variantId, unitId, label, baseQuantity, barcode?
- **Relationships:** N:1 ProductVariant and Unit; product-specific pack conversion.
- **Indexes:** U(T,variantId,label)

#### AttributeDefinition — T
- **Key fields:** code, label, dataType, required, options[], defaultValue, rules, appliesTo, status
- **Relationships:** N:M Category via bounded assignments; used by Product and ProductVariant attributes by stable code.
- **Indexes:** U(T,code)

#### Product — T
- **Key fields:** name, categoryId, brandId?, productType, trackingType, attributes, imageFileIds[], status
- **Relationships:** N:1 Category/Brand; 1:N ProductVariant; N:M File (bounded images).
- **Indexes:** T,categoryId,status,createdAt,_id; T,status,normalizedName

#### ProductVariant — T
- **Key fields:** productId, sku, barcode?, unitId, attributeValues, purchasePrice, salePrice, status
- **Relationships:** N:1 Product and Unit; 1:N InventoryBalance, StockMovement and transaction items.
- **Indexes:** U(T,sku); partial U(T,barcode); T,productId

#### Customer — T
- **Key fields:** name, phone, email?, address, accountId?, creditLimit, status
- **Relationships:** Optional N:1 Account (receivables subaccount); 1:N Sale, Quotation, WorkOrder, Project and CustomerMeasurement.
- **Indexes:** T,normalizedName; T,phone

#### Supplier — T
- **Key fields:** name, phone, email?, address, accountId?, status
- **Relationships:** Optional N:1 Account; 1:N Purchase, PurchaseReturn, Payment.
- **Indexes:** T,normalizedName; T,phone

#### Employee — T
- **Key fields:** branchId, userId?, name, designation, laborRate?, status
- **Relationships:** N:1 Branch; optional User; 1:N WorkerAssignment, Timesheet and ProjectMember.
- **Indexes:** T,branchId,status; partial U(T,userId)

#### Warehouse — T
- **Key fields:** branchId, code, name, address, type, status
- **Relationships:** N:1 Branch; 1:N InventoryBalance, StockMovement, InventoryLotBalance.
- **Indexes:** U(T,code); T,branchId,status

#### PriceList — T
- **Key fields:** name, currency, scope, validFrom, validTo, status
- **Relationships:** 1:N PriceListItem; optional assignment using Customer/Branch configuration.
- **Indexes:** U(T,name); T,status

#### PriceListItem — T
- **Key fields:** priceListId, variantId, minQuantity, price
- **Relationships:** N:1 PriceList and ProductVariant; quantity tiers.
- **Indexes:** U(T,priceListId,variantId,minQuantity)

### Phase 6 — Inventory and warehouse (11 models)

#### InventoryBalance — T
- **Key fields:** warehouseId, variantId, quantity, reservedQuantity, averageCost, version
- **Relationships:** N:1 Warehouse and ProductVariant; one current balance per pair.
- **Indexes:** U(T,warehouseId,variantId)

#### StockMovement — T
- **Key fields:** warehouseId, variantId, batchId?, serialId?, qtyDelta, unitCost, referenceType, referenceId, at
- **Relationships:** N:1 Warehouse, ProductVariant, optional ProductBatch/ProductSerial; source document typed ref.
- **Indexes:** T,warehouseId,variantId,at,_id; T,referenceType,referenceId

#### StockTransfer — T
- **Key fields:** fromWarehouseId, toWarehouseId, number, status, requestedBy, postedAt
- **Relationships:** Two Warehouse references; 1:N StockTransferItem; stock movements on posting.
- **Indexes:** U(T,number); T,status,createdAt,_id

#### StockTransferItem — T
- **Key fields:** transferId, variantId, quantity, batchId?, serialId?
- **Relationships:** N:1 StockTransfer, ProductVariant and optional lot/serial references.
- **Indexes:** T,transferId

#### StockAdjustment — T
- **Key fields:** warehouseId, number, reason, status, approvedBy, journalEntryId?
- **Relationships:** N:1 Warehouse; 1:N StockAdjustmentItem; optional posted JournalEntry.
- **Indexes:** U(T,number); T,warehouseId,createdAt,_id

#### StockAdjustmentItem — T
- **Key fields:** adjustmentId, variantId, qtyDelta, unitCost, batchId?, serialId?
- **Relationships:** N:1 StockAdjustment and ProductVariant; optional lot/serial reference.
- **Indexes:** T,adjustmentId

#### ProductDamage — T
- **Key fields:** warehouseId, variantId, qty, reason, batchId?, serialId?, status, journalEntryId?
- **Relationships:** N:1 Warehouse and ProductVariant; posted StockMovement and optional JournalEntry.
- **Indexes:** T,warehouseId,createdAt,_id

#### ProductSerial — T
- **Key fields:** variantId, serialNo, warehouseId?, status, purchaseItemId?, saleItemId?
- **Relationships:** N:1 ProductVariant, optional Warehouse/PurchaseItem/SaleItem; quantity is one.
- **Indexes:** U(T,variantId,serialNo); T,warehouseId,status

#### ProductBatch — T
- **Key fields:** variantId, batchNo, manufacturedAt?, expiryAt?, status
- **Relationships:** N:1 ProductVariant; 1:N InventoryLotBalance and StockMovement.
- **Indexes:** U(T,variantId,batchNo); T,expiryAt

#### StockReservation — T
- **Key fields:** warehouseId, variantId, batchId?, serialId?, referenceType, referenceId, quantity, status, expiresAt
- **Relationships:** N:1 Warehouse and ProductVariant; typed reservation source (order/device/project).
- **Indexes:** T,warehouseId,variantId,status; T,status,expiresAt

#### InventoryLotBalance — T
- **Key fields:** warehouseId, variantId, batchId, quantity, reservedQuantity, version
- **Relationships:** N:1 Warehouse, ProductVariant and ProductBatch; reconcile with InventoryBalance.
- **Indexes:** U(T,warehouseId,variantId,batchId)

### Phase 7 — Accounting and finance (12 models)

#### Account — T
- **Key fields:** code, name, type, categoryId?, parentId?, currency, isPosting, status
- **Relationships:** N:1 AccountCategory; self hierarchy; 1:N JournalLine and AccountBalance.
- **Indexes:** U(T,code); T,parentId

#### AccountCategory — T
- **Key fields:** name, code, accountType, parentId?
- **Relationships:** Self parent; 1:N Account.
- **Indexes:** U(T,code)

#### JournalEntry — T
- **Key fields:** branchId, entryNo, date, fiscalPeriodId, sourceType, sourceId, status, debitTotal, creditTotal, reversalOfId?
- **Relationships:** N:1 Branch/FiscalPeriod; 1:N JournalLine; typed source; self reversal.
- **Indexes:** U(T,entryNo); T,branchId,date,_id; T,sourceType,sourceId

#### JournalLine — T
- **Key fields:** journalEntryId, accountId, branchId, date, debit, credit, customerId?, supplierId?, projectId?
- **Relationships:** N:1 JournalEntry, Account and Branch; optional party/Project dimensions.
- **Indexes:** T,journalEntryId; T,accountId,date,_id

#### Voucher — T
- **Key fields:** voucherNo, type, date, journalEntryId, branchId, status, narration
- **Relationships:** N:1 Branch; one posted journal per voucher; journal may originate from other modules instead.
- **Indexes:** U(T,voucherNo); partial U(T,journalEntryId)

#### Payment — T
- **Key fields:** branchId, direction, customerId?, supplierId?, method, amount, currency, cashbookId?, bankAccountId?, journalEntryId, status
- **Relationships:** N:1 party/Branch/BankAccount or Cashbook; 1:N PaymentAllocation; posted JournalEntry.
- **Indexes:** T,branchId,createdAt,_id; T,customerId,createdAt

#### Expense — T
- **Key fields:** branchId, categoryId, amount, date, supplierId?, journalEntryId, status
- **Relationships:** N:1 ExpenseCategory, Branch, optional Supplier; posted JournalEntry; may link to ProjectExpense.
- **Indexes:** T,branchId,date,_id

#### ExpenseCategory — T
- **Key fields:** name, code, accountId, status
- **Relationships:** N:1 Account; 1:N Expense.
- **Indexes:** U(T,code)

#### FiscalPeriod — T
- **Key fields:** name, startDate, endDate, status, closedAt, closedBy
- **Relationships:** 1:N JournalEntry and AccountBalance; non-overlapping periods.
- **Indexes:** U(T,startDate); T,status,endDate

#### AccountBalance — T
- **Key fields:** accountId, branchId, fiscalPeriodId, opening, debitTotal, creditTotal, closing
- **Relationships:** N:1 Account, Branch and FiscalPeriod; transactional projection of journal lines.
- **Indexes:** U(T,accountId,branchId,fiscalPeriodId)

#### BankAccount — T
- **Key fields:** name, maskedNumber, bankName, accountId, currency, status
- **Relationships:** N:1 linked ledger Account; 1:N Payment.
- **Indexes:** U(T,accountId)

#### Cashbook — T
- **Key fields:** name, branchId, accountId, currency, status
- **Relationships:** N:1 Branch and Account; 1:N Payment and POSSession. Cash entries derived from journals.
- **Indexes:** U(T,branchId,accountId)

### Phase 8 — Sales, purchasing and POS (12 models)

#### Sale — T
- **Key fields:** branchId, warehouseId, customerId?, invoiceNo, status, totals, currency, customerSnapshot, journalEntryId?, posSessionId?, projectId?, quotationId?
- **Relationships:** N:1 Branch, Warehouse, Customer, POSSession, Project, optional Quotation; 1:N SaleItem/SaleReturn/PaymentAllocation; posted JournalEntry.
- **Indexes:** U(T,invoiceNo)*; T,branchId,createdAt,_id; T,customerId,createdAt

#### SaleItem — T
- **Key fields:** saleId, variantId, unitId, quantity, unitPrice, discount, tax, lineTotal, costOfGoods, productSnapshot
- **Relationships:** N:1 Sale and ProductVariant/Unit; 1:N SaleReturnItem; lot/serial details bounded or recorded via StockMovement.
- **Indexes:** T,saleId; T,variantId,createdAt,_id

#### SaleReturn — T
- **Key fields:** saleId, branchId, returnNo, reason, status, total, journalEntryId?
- **Relationships:** N:1 Sale/Branch; 1:N SaleReturnItem; posted reversal JournalEntry.
- **Indexes:** U(T,returnNo); T,saleId

#### SaleReturnItem — T
- **Key fields:** returnId, saleItemId, quantity, amount, disposition
- **Relationships:** N:1 SaleReturn and original SaleItem; validate cumulative returned qty.
- **Indexes:** T,returnId; T,saleItemId

#### Purchase — T
- **Key fields:** branchId, warehouseId, supplierId, number, supplierInvoiceNo?, documentKind, status, totals, journalEntryId?, orderId?
- **Relationships:** N:1 Branch, Warehouse, Supplier; self order link; 1:N PurchaseItem, PurchaseReturn and PaymentAllocation.
- **Indexes:** U(T,number); T,supplierId,createdAt,_id

#### PurchaseItem — T
- **Key fields:** purchaseId, variantId, unitId, quantity, unitCost, tax, lineTotal, orderItemId?, snapshot
- **Relationships:** N:1 Purchase, ProductVariant and Unit; optional original PurchaseItem; 1:N PurchaseReturnItem.
- **Indexes:** T,purchaseId; T,variantId,createdAt

#### PurchaseReturn — T
- **Key fields:** purchaseId, branchId, returnNo, status, reason, total, journalEntryId?
- **Relationships:** N:1 Purchase and Branch; 1:N PurchaseReturnItem; posted JournalEntry.
- **Indexes:** U(T,returnNo); T,purchaseId

#### PurchaseReturnItem — T
- **Key fields:** returnId, purchaseItemId, quantity, amount
- **Relationships:** N:1 PurchaseReturn and original PurchaseItem.
- **Indexes:** T,returnId; T,purchaseItemId

#### Quotation — T
- **Key fields:** customerId, branchId, quoteNo, validUntil, status, totals, projectId?, workOrderId?
- **Relationships:** N:1 Customer/Branch; optional Project/WorkOrder; 1:N QuotationItem; converted Sale references quote via source.
- **Indexes:** U(T,quoteNo); T,customerId,createdAt

#### QuotationItem — T
- **Key fields:** quotationId, variantId?, serviceId?, quantity, unitPrice, lineTotal, snapshot
- **Relationships:** N:1 Quotation; exactly one ProductVariant or Service reference.
- **Indexes:** T,quotationId

#### PaymentAllocation — T
- **Key fields:** paymentId, targetType, targetId, amount, date
- **Relationships:** N:1 Payment; typed target Sale, Purchase or approved WorkOrder/Project billing document; prevent double allocation.
- **Indexes:** T,paymentId; T,targetType,targetId

#### POSSession — T
- **Key fields:** branchId, cashbookId, openedBy, openedAt, openingCash, closedAt?, closingCash?, status
- **Relationships:** N:1 Branch, Cashbook and User; 1:N Sale; reconcile closing against payments.
- **Indexes:** T,branchId,status,openedAt

### Phase 10 — Reports and background jobs (6 models)

#### DailySummary — T
- **Key fields:** branchId, businessDate, salesNet, costOfGoods, purchases, expenses, receipts, counts, refreshedAt
- **Relationships:** N:1 Branch; projection of journals/sales/returns by business date.
- **Indexes:** U(T,branchId,businessDate)

#### MonthlySummary — T
- **Key fields:** branchId, monthKey, salesNet, costOfGoods, purchases, expenses, receipts, refreshedAt
- **Relationships:** N:1 Branch; aggregate DailySummary, reconcile source records.
- **Indexes:** U(T,branchId,monthKey)

#### ProductSalesSummary — T
- **Key fields:** branchId, variantId, periodKey, qtySold, netRevenue, costOfGoods, refreshedAt
- **Relationships:** N:1 Branch and ProductVariant; projection from SaleItem and returns.
- **Indexes:** U(T,branchId,variantId,periodKey)

#### InventorySummary — T
- **Key fields:** warehouseId, variantId, businessDate, openingQty, receipts, issues, closingQty, value, refreshedAt
- **Relationships:** N:1 Warehouse and ProductVariant; stock movement/balance projection.
- **Indexes:** U(T,warehouseId,variantId,businessDate)

#### ReportJob — T
- **Key fields:** requestedBy, reportType, filters, branchScope, state, progress, resultFileId?, failureCode?
- **Relationships:** N:1 User, optional File; BullMQ job ID is operational reference.
- **Indexes:** T,requestedBy,createdAt,_id; T,state

#### ExportJob — T
- **Key fields:** requestedBy, resource, format, filters, state, reportJobId?, fileId?, expiresAt
- **Relationships:** N:1 User, optional ReportJob and File; authorized export only.
- **Indexes:** T,requestedBy,createdAt; T,state

### Phase 11 — Offline synchronization (4 models)

#### Device — T
- **Key fields:** branchId, deviceKey, name, registeredBy, status, lastSeenAt, permissionVersion
- **Relationships:** N:1 Branch/User; 1:N SyncOperation and SyncCheckpoint; reservations can use Device as typed source.
- **Indexes:** U(T,deviceKey); T,branchId,status

#### SyncChange — T
- **Key fields:** sequence, branchId?, resourceType, resourceId, version, operation, changedAt, tombstone
- **Relationships:** Typed resource reference; append in same commit or reliable ordered derivation; scope authorization.
- **Indexes:** U(T,sequence); T,branchId,sequence

#### SyncOperation — T
- **Key fields:** deviceId, operationId, command, requestHash, baseVersion, resultRef, state, reason
- **Relationships:** N:1 Device; typed accepted business result; atomic idempotency.
- **Indexes:** U(T,deviceId,operationId)

#### SyncCheckpoint — T
- **Key fields:** deviceId, scopeKey, lastSequence, lastSyncedAt, expiresAt
- **Relationships:** N:1 Device; checkpoint per authorized scope, resync when expired.
- **Indexes:** U(T,deviceId,scopeKey)

### Phase 12 — Subscriptions and support (11 models)

#### SubscriptionPlan — G
- **Key fields:** name, code, billingInterval, price, currency, limits, moduleIds[], status
- **Relationships:** N:M Module; 1:N Subscription; version terms or snapshot on subscription.
- **Indexes:** U(code)

#### Subscription — T
- **Key fields:** planId, startAt, endAt, graceUntil, status, activeFlag, planSnapshot, autoRenew
- **Relationships:** N:1 SubscriptionPlan; 1:N SubscriptionPayment; one active entitlement per tenant.
- **Indexes:** T,status,endAt; partial U(T,activeFlag)

#### SubscriptionPayment — T
- **Key fields:** subscriptionId, amount, currency, method, providerRef?, status, paidAt
- **Relationships:** N:1 Subscription; platform billing, not tenant's sales Payment.
- **Indexes:** partial U(T,providerRef); T,subscriptionId

#### FeatureFlag — G/T
- **Key fields:** featureCode, enabled, rollout, scopeType, scopeKey, tenantId?, moduleId?
- **Relationships:** Optional Tenant override and Module reference; global defaults distinct from tenant records.
- **Indexes:** U(scopeType,scopeKey,featureCode)

#### TenantUsage — T
- **Key fields:** periodKey, resource, used, reserved, updatedAt
- **Relationships:** N:1 Tenant; quota projection per billing period/resource.
- **Indexes:** U(T,periodKey,resource)

#### ModuleConfiguration — T
- **Key fields:** tenantModuleId, configurationKey, value, version
- **Relationships:** N:1 TenantModule; larger per-config entries; avoid duplicating its basic configuration.
- **Indexes:** U(T,tenantModuleId,configurationKey)

#### SupportTicket — T
- **Key fields:** number, createdBy, subject, priority, status, assignedAdminId?
- **Relationships:** N:1 User and optional PlatformAdmin; 1:N SupportMessage.
- **Indexes:** U(T,number); T,status,createdAt,_id

#### SupportMessage — T
- **Key fields:** ticketId, senderType, senderId, body, attachmentFileIds[]
- **Relationships:** N:1 SupportTicket; typed actor User or PlatformAdmin; bounded File references.
- **Indexes:** T,ticketId,createdAt,_id

#### PlatformAdmin — G
- **Key fields:** userId, permissions[], status, mfaRequired
- **Relationships:** 1:1 User; platform-only permissions; does not grant tenant access automatically.
- **Indexes:** U(userId)
- **Implementation order:** create in phase 2 for secure platform bootstrap; extend in phase 12 without creating a duplicate.

#### File — T
- **Key fields:** objectKey, name, mimeType, size, uploadedBy, status, resourceType?, resourceId?
- **Relationships:** N:1 User; typed resource or linked via bounded Product/SupportMessage/ReportJob references.
- **Indexes:** U(T,objectKey); T,resourceType,resourceId

#### Notification — T
- **Key fields:** userId, type, title, message, resourceType?, resourceId?, readAt?
- **Relationships:** N:1 User and authorized tenant membership; optional typed resource.
- **Indexes:** T,userId,readAt,createdAt,_id

### Phase 13 — Services and tailoring (9 models)

#### ServiceCategory — T
- **Key fields:** code, name, parentId?, status
- **Relationships:** Self hierarchy; 1:N Service.
- **Indexes:** U(T,code)

#### Service — T
- **Key fields:** categoryId, name, code, defaultPrice, serviceVariantId?, attributeDefinitions[], status
- **Relationships:** N:1 ServiceCategory; optional service ProductVariant; 1:N WorkOrderItem.
- **Indexes:** U(T,code)

#### WorkOrder — T
- **Key fields:** branchId, customerId, orderNo, status, promisedDate, workflowVersion, quotationId?, finalSaleId?
- **Relationships:** N:1 Branch/Customer; optional Quotation and Sale; 1:N WorkOrderItem, WorkerAssignment, WorkOrderStatusHistory, Appointment.
- **Indexes:** U(T,orderNo); T,branchId,status,promisedDate

#### WorkOrderItem — T
- **Key fields:** workOrderId, serviceId, variantId?, measurementId?, quantity, laborPrice, status, designSnapshot
- **Relationships:** N:1 WorkOrder, Service, optional ProductVariant and CustomerMeasurement; material usage via StockMovement.
- **Indexes:** T,workOrderId

#### MeasurementTemplate — T
- **Key fields:** code, name, garmentType, version, unit, fields[], status
- **Relationships:** 1:N CustomerMeasurement; bounded field definitions per version.
- **Indexes:** U(T,code,version)

#### CustomerMeasurement — T
- **Key fields:** customerId, templateId, version, values, measuredAt, measuredBy
- **Relationships:** N:1 Customer, MeasurementTemplate and User; 1:N WorkOrderItem.
- **Indexes:** T,customerId,templateId,measuredAt

#### WorkerAssignment — T
- **Key fields:** workOrderId, workOrderItemId?, employeeId, task, assignedAt, completedAt?, laborCost
- **Relationships:** N:1 WorkOrder, optional WorkOrderItem, Employee.
- **Indexes:** T,employeeId,assignedAt; T,workOrderId

#### WorkOrderStatusHistory — T
- **Key fields:** workOrderId, fromStatus, toStatus, actorId, at, note
- **Relationships:** N:1 WorkOrder and User; append-only transition history.
- **Indexes:** T,workOrderId,at,_id

#### Appointment — T
- **Key fields:** customerId, branchId, workOrderId?, employeeId?, startAt, endAt, status
- **Relationships:** N:1 Customer/Branch, optional WorkOrder and Employee.
- **Indexes:** T,branchId,startAt; T,employeeId,startAt

### Phase 14 — Manufacturing and MRP (10 models)

#### BillOfMaterials — T
- **Key fields:** finishedVariantId, code, version, outputQty, status, routingId?
- **Relationships:** N:1 ProductVariant and optional ManufacturingRouting; 1:N BOMItem and ProductionOrder.
- **Indexes:** U(T,code,version); T,finishedVariantId,status

#### BOMItem — T
- **Key fields:** bomId, materialVariantId, quantity, unitId, expectedWastePct
- **Relationships:** N:1 BillOfMaterials, raw ProductVariant and Unit.
- **Indexes:** T,bomId

#### ManufacturingRouting — T
- **Key fields:** code, version, operationDefinitions[], status
- **Relationships:** Bounded ordered definitions reference WorkCenter; 1:N BOM/ProductionOrder.
- **Indexes:** U(T,code,version)

#### ProductionOrder — T
- **Key fields:** branchId, bomId, routingId, finishedVariantId, orderNo, plannedQty, status, plannedStart, dueAt, inputWarehouseId, outputWarehouseId
- **Relationships:** N:1 BOM/Routing/Variant/Branch and two Warehouses; 1:N Operations, Consumption, Output, Waste and ProductionCost.
- **Indexes:** U(T,orderNo); T,branchId,status,dueAt

#### ProductionOperation — T
- **Key fields:** productionOrderId, workCenterId, sequence, name, status, startedAt?, completedAt?
- **Relationships:** N:1 ProductionOrder and WorkCenter; 1:N ProductionOperationLog and QualityInspection.
- **Indexes:** U(T,productionOrderId,sequence)

#### ProductionOperationLog — T
- **Key fields:** operationId, employeeId?, eventType, minutes, quantity, at
- **Relationships:** N:1 ProductionOperation and optional Employee; labor/time tracking.
- **Indexes:** T,operationId,at,_id

#### WorkCenter — T
- **Key fields:** branchId, code, name, capacity, costRate, status
- **Relationships:** N:1 Branch; 1:N ProductionOperation.
- **Indexes:** U(T,code)

#### MaterialConsumption — T
- **Key fields:** productionOrderId, operationId?, variantId, warehouseId, quantity, unitCost, stockMovementId
- **Relationships:** N:1 ProductionOrder, optional Operation, ProductVariant, Warehouse and StockMovement.
- **Indexes:** T,productionOrderId; partial U(T,stockMovementId)

#### ProductionOutput — T
- **Key fields:** productionOrderId, variantId, warehouseId, quantity, batchId?, stockMovementId, unitCost
- **Relationships:** N:1 ProductionOrder, Variant, Warehouse, optional Batch; one associated StockMovement.
- **Indexes:** T,productionOrderId; partial U(T,stockMovementId)

#### ProductionWaste — T
- **Key fields:** productionOrderId, operationId?, variantId, quantity, reason, cost, stockMovementId?
- **Relationships:** N:1 ProductionOrder, optional Operation, Variant and StockMovement.
- **Indexes:** T,productionOrderId

### Phase 15 — Quality and production costing (6 models)

#### QualityTemplate — T
- **Key fields:** code, name, version, applicableStage, checks[], status
- **Relationships:** 1:N QualityInspection; bounded parameter definitions.
- **Indexes:** U(T,code,version)

#### QualityInspection — T
- **Key fields:** templateId, productionOrderId?, operationId?, batchId?, purchaseItemId?, variantId, inspectedQty, acceptedQty, rejectedQty, status, inspectorId
- **Relationships:** N:1 Template, Variant, User; typed/validated inspection context; 1:N InspectionResult and DefectRecord.
- **Indexes:** T,productionOrderId,createdAt; T,batchId,status

#### QualityInspectionResult — T
- **Key fields:** inspectionId, checkCode, observedValue, outcome, note
- **Relationships:** N:1 QualityInspection; references check from saved Template version.
- **Indexes:** U(T,inspectionId,checkCode)

#### DefectRecord — T
- **Key fields:** inspectionId, variantId, quantity, reason, disposition, reworkOperationId?
- **Relationships:** N:1 QualityInspection, Variant and optional ProductionOperation.
- **Indexes:** T,inspectionId

#### ProductionCost — T
- **Key fields:** productionOrderId, outputId?, costVersion, materialCost, laborCost, overheadCost, wasteCost, total, unitCost, journalEntryId?, status
- **Relationships:** N:1 ProductionOrder, optional ProductionOutput and JournalEntry; preserve versions and avoid double posting.
- **Indexes:** U(T,productionOrderId,costVersion)

#### OverheadAllocation — T
- **Key fields:** productionCostId, accountId, allocationBasis, rate, quantity, amount
- **Relationships:** N:1 ProductionCost and Account; allocation evidence.
- **Indexes:** T,productionCostId

### Phase 16 — Project management (7 models)

#### Project — T
- **Key fields:** branchId, customerId, projectNo, name, status, budget, startDate, endDate, quotationId?
- **Relationships:** N:1 Branch/Customer; optional Quotation; 1:N Task, Milestone, Member, Material, Expense and Timesheet; linked Sale/JournalLine.
- **Indexes:** U(T,projectNo); T,branchId,status

#### ProjectTask — T
- **Key fields:** projectId, milestoneId?, assigneeEmployeeId?, title, status, dueAt, estimatedHours
- **Relationships:** N:1 Project; optional ProjectMilestone and Employee.
- **Indexes:** T,projectId,status,dueAt

#### ProjectMilestone — T
- **Key fields:** projectId, name, dueAt, status, billingAmount, saleId?
- **Relationships:** N:1 Project; optional Sale for a billing milestone.
- **Indexes:** T,projectId,dueAt

#### ProjectMember — T
- **Key fields:** projectId, employeeId, role, status
- **Relationships:** N:M Project and Employee via bridge.
- **Indexes:** U(T,projectId,employeeId)

#### ProjectMaterial — T
- **Key fields:** projectId, taskId?, variantId, warehouseId, plannedQty, actualQty, stockMovementId?
- **Relationships:** N:1 Project, optional Task, Variant and Warehouse; actuals reconcile against StockMovement.
- **Indexes:** T,projectId; T,stockMovementId

#### ProjectExpense — T
- **Key fields:** projectId, expenseId, allocatedAmount, taskId?
- **Relationships:** N:1 Project and authoritative Expense, optional Task; avoid duplicate postings.
- **Indexes:** U(T,projectId,expenseId)

#### Timesheet — T
- **Key fields:** projectId, taskId?, employeeId, workDate, minutes, rateSnapshot, status, approvedBy?
- **Relationships:** N:1 Project, optional Task, Employee and User approver; labor costs used by reports/accounting.
- **Indexes:** T,projectId,workDate; T,employeeId,workDate

---

**Next action:** open Cursor, add this README to the backend root, copy the Initial Cursor prompt, and implement only Phase 1. Review the running health routes, Scalar documentation and tests before approving Phase 2.
