/**
 * Cache policies are the single source of truth for TTL and cacheability.
 * Authoritative stock and money are never cached. Permission changes revoke
 * immediately through live auth checks, not TTL expiry.
 */
export const cachePolicies = Object.freeze({
  bootstrap: { ttlSeconds: 30, cacheable: true },
  businessTypes: { ttlSeconds: 30 * 60, cacheable: true },
  modules: { ttlSeconds: 30 * 60, cacheable: true },
  tenants: { ttlSeconds: 30, cacheable: true },
  branches: { ttlSeconds: 3 * 60, cacheable: true },
  roles: { ttlSeconds: 3 * 60, cacheable: true },
  memberships: { ttlSeconds: 30, cacheable: true },
  settings: { ttlSeconds: 3 * 60, cacheable: true },
  units: { ttlSeconds: 30 * 60, cacheable: true },
  categories: { ttlSeconds: 10 * 60, cacheable: true },
  products: { ttlSeconds: 3 * 60, cacheable: true },
  dashboard: { ttlSeconds: 30, cacheable: true },
  stock: { ttlSeconds: 0, cacheable: false },
  money: { ttlSeconds: 0, cacheable: false },
  auth: { ttlSeconds: 0, cacheable: false },
});

export const cacheRuntime = Object.freeze({
  fallbackConcurrency: 8,
  maxInflight: 100,
  loadTimeoutMs: 4000,
});
