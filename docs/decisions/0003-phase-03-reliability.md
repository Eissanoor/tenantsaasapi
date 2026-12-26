# 0003 — Phase 3 reliability engines and mixed-scope records

## Status

Accepted for Phase 3.

## Decisions

- Catalogue models implemented: IdempotencyRecord, Counter, AuditLog, OutboxEvent, ProcessedEvent.
- `AuditLog` is mixed scope (`tenant` or `platform`). Platform onboarding happens before a tenant id exists, so `IdempotencyRecord`, `OutboxEvent` and `ProcessedEvent` also carry `scopeType` and `scopeKey`. Tenant-owned rows still require `tenantId`.
- Unique idempotency identity is `(scopeType, scopeKey, operation, key)`. The same key with a different request hash returns 409.
- Command routes that create durable resources require the `Idempotency-Key` header: tenant onboarding, branch create, role create, and membership invite.
- Audit logs are append-only. Ordinary APIs can list them and cannot update or delete them.
- Outbox consumers write `ProcessedEvent` in the same transaction as projection work. A crashed worker leaves the event retryable after the lease expires.
- Counters are tenant-owned sequences allocated with an atomic increment.

## Consequences

Phase 4 can invalidate caches from committed outbox events. Stock and journal posting stay out of Phase 3.
