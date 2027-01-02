# Cache policies

Phase 4 caches authorized bootstrap and safe metadata reads on `REDIS_CACHE_URL` only. Queue and security Redis stay separate.

## What is cached

| Domain | TTL | Cached | Notes |
| --- | --- | --- | --- |
| bootstrap | 30s | yes | After live membership/session checks. Key includes user, permissions, membership version, branch. |
| businessTypes | 30m | yes | Platform catalogue |
| modules | 30m | yes | Platform catalogue |
| tenants | 30s | yes | Platform tenant list |
| branches | 3m | yes | Tenant namespace plus permission/branch visibility |
| roles | 3m | yes | Tenant namespace |
| memberships | 30s | yes | Tenant namespace |
| settings | 3m | yes | Tenant namespace |
| units, categories, products, dashboard | later phases | reserved | Same manager and key rules |
| stock | 0 | no | Authoritative inventory |
| money | 0 | no | Authoritative balances and journals |
| auth | 0 | no | Passwords, token bodies, permission decisions |

Audit logs are never cached.

## Keys

```text
erp:v1:{namespace}:vis:{visibility}:ver:{version}:q:{queryHash}
```

- `namespace` includes the tenant or platform scope, for example `tenant:{tenantId}:branches`.
- `visibility` is a hash of user id, permissions, branch assignment, membership version, and role.
- `version` comes from `erp:v1:ver:{namespace}`. Writes bump that integer. Old keys expire by TTL. The cache never uses `KEYS` or `FLUSHALL`.

The same resource id in two tenants cannot share a response because the tenant id is part of the namespace.

## Invalidation

Writes bump namespaces immediately after commit, then the outbox consumer `cache.invalidate` bumps them again. Role, module, membership, branch, and settings writes also bump the tenant bootstrap namespace.

A revoked session or membership is checked live before any cached bootstrap or tenant read is returned.

## Failure behaviour

- Cache hit/miss is reported on `x-cache` and `POST /api/v1/platform` method `cacheMetrics`.
- Concurrent misses for the same key share one loader.
- If Redis is down, reads fall back to MongoDB with a concurrency cap of 8 and a 4s loader timeout.
- When fallback or in-flight capacity is exhausted, the API returns 503 instead of opening unbounded database load.
- If a namespace version changes while a value is loading, the stale value is returned to the waiter and is not stored.

## Realtime

`createRealtimeHub` records targeted user or tenant notices only. Phase 4 does not broadcast to every connection.
