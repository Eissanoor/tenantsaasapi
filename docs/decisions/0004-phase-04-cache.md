# 0004 — Phase 4 cache manager and scoped invalidation

## Status

Accepted for Phase 4.

## Decisions

- Cache state lives only on `REDIS_CACHE_URL`. BullMQ/queue and login-throttle Redis stay separate.
- Keys are versioned namespaces. Invalidation increments `erp:v1:ver:{namespace}` instead of scanning keys.
- Reads are cached only after authentication and authorization. Visibility hashes include permissions and membership version.
- Authoritative stock, money, passwords, token bodies, and audit logs are not cached.
- Immediate after-commit bumps keep lists fresh. The outbox consumer `cache.invalidate` repeats the bump for durability.
- Redis outage falls back to MongoDB with bounded concurrency. Exhausted fallback returns 503.
- Socket.IO is not required in this phase. A connection hub records targeted user/tenant notices for later events.

## Consequences

Phase 5 product and master-data reads can reuse the same CacheManager, policies, and invalidation path.
