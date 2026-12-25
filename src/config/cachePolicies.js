/**
 * Cache policies are defined in Phase 1 so later phases reuse one source of truth.
 * Phase 4 implements CacheManager behavior. Authoritative stock and money are never cached.
 */
export const cachePolicies = Object.freeze({
  units: { ttlSeconds: 30 * 60 },
  businessTypes: { ttlSeconds: 30 * 60 },
  categories: { ttlSeconds: 10 * 60 },
  products: { ttlSeconds: 3 * 60 },
  dashboard: { ttlSeconds: 30 },
  stock: { ttlSeconds: 5 },
});
