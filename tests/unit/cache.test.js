import { describe, expect, it } from 'vitest';
import { CacheManager } from '../../src/core/cache/cacheManager.js';
import { cachePolicies } from '../../src/config/cachePolicies.js';
import { visibilityFingerprint } from '../../src/core/cache/visibility.js';
import { namespacesForEvent } from '../../src/modules/cache/invalidation.js';
import { createRealtimeHub } from '../../src/core/realtime/hub.js';

function createFakeRedis() {
  const store = new Map();
  return {
    status: 'ready',
    store,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async set(key, value) {
      store.set(key, value);
      return 'OK';
    },
    async incr(key) {
      const next = Number(store.get(key) || 0) + 1;
      store.set(key, String(next));
      return next;
    },
  };
}

describe('cache manager', () => {
  it('does not cache authoritative stock, money, or auth payloads', () => {
    expect(cachePolicies.stock.cacheable).toBe(false);
    expect(cachePolicies.money.cacheable).toBe(false);
    expect(cachePolicies.auth.cacheable).toBe(false);
    expect(cachePolicies.bootstrap.cacheable).toBe(true);
  });

  it('builds different visibility fingerprints for different permissions', () => {
    const owner = visibilityFingerprint({
      userId: 'u1',
      permissions: ['roles.manage', 'branches.manage'],
    });
    const cashier = visibilityFingerprint({
      userId: 'u2',
      permissions: ['products.read'],
    });
    expect(owner).not.toBe(cashier);
  });

  it('returns a miss then a hit and records metrics', async () => {
    const cache = new CacheManager({ redis: createFakeRedis() });
    let loads = 0;
    const loader = async () => {
      loads += 1;
      return { ok: true };
    };

    const first = await cache.getOrLoad({
      namespace: 'platform:modules',
      visibility: 'admin',
      query: {},
      policy: cachePolicies.modules,
      loader,
    });
    const second = await cache.getOrLoad({
      namespace: 'platform:modules',
      visibility: 'admin',
      query: {},
      policy: cachePolicies.modules,
      loader,
    });

    expect(first.cache).toBe('MISS');
    expect(second.cache).toBe('HIT');
    expect(loads).toBe(1);
    expect(cache.metrics().hits).toBe(1);
    expect(cache.metrics().misses).toBe(1);
    expect(cache.metrics().hitRate).toBe(0.5);
  });

  it('collapses a stampede into one loader call', async () => {
    const cache = new CacheManager({ redis: createFakeRedis() });
    let loads = 0;
    const loader = async () => {
      loads += 1;
      await new Promise((resolve) => setTimeout(resolve, 40));
      return { loads };
    };

    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        cache.getOrLoad({
          namespace: 'tenant:a:branches',
          visibility: 'owner',
          query: { limit: 20 },
          policy: cachePolicies.branches,
          loader,
        }),
      ),
    );

    expect(loads).toBe(1);
    expect(results.filter((item) => item.cache === 'MISS')).toHaveLength(1);
    expect(results.filter((item) => item.cache === 'WAIT').length).toBeGreaterThan(0);
  });

  it('skips SET when the namespace version changes during load', async () => {
    const redis = createFakeRedis();
    const cache = new CacheManager({ redis });
    const loader = async () => {
      await cache.bumpVersion('tenant:a:roles');
      return { stale: true };
    };

    const first = await cache.getOrLoad({
      namespace: 'tenant:a:roles',
      visibility: 'owner',
      query: {},
      policy: cachePolicies.roles,
      loader,
    });
    expect(first.value).toEqual({ stale: true });

    let loads = 0;
    const second = await cache.getOrLoad({
      namespace: 'tenant:a:roles',
      visibility: 'owner',
      query: {},
      policy: cachePolicies.roles,
      loader: async () => {
        loads += 1;
        return { stale: false };
      },
    });

    expect(second.cache).toBe('MISS');
    expect(second.value).toEqual({ stale: false });
    expect(loads).toBe(1);
  });

  it('bounds database fallback when Redis is unavailable', async () => {
    const redis = createFakeRedis();
    redis.status = 'end';
    const cache = new CacheManager({
      redis,
      fallbackConcurrency: 2,
      loadTimeoutMs: 1000,
    });

    let active = 0;
    let maxActive = 0;
    const loader = async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 40));
      active -= 1;
      return { ok: true };
    };

    const settled = await Promise.allSettled(
      Array.from({ length: 6 }, (_, index) =>
        cache.getOrLoad({
          namespace: `tenant:${index}:branches`,
          visibility: 'owner',
          query: {},
          policy: cachePolicies.branches,
          loader,
        }),
      ),
    );

    expect(maxActive).toBeLessThanOrEqual(2);
    expect(settled.some((item) => item.status === 'rejected')).toBe(true);
    expect(cache.metrics().rejected).toBeGreaterThan(0);
    expect(cache.metrics().fallbacks).toBeGreaterThan(0);
  });

  it('keeps tenant namespaces isolated for the same resource id', () => {
    const tenantA = namespacesForEvent({
      eventType: 'branch.updated',
      tenantId: 'tenant-a',
    });
    const tenantB = namespacesForEvent({
      eventType: 'branch.updated',
      tenantId: 'tenant-b',
    });
    expect(tenantA).toContain('tenant:tenant-a:branches');
    expect(tenantB).toContain('tenant:tenant-b:branches');
    expect(tenantA).not.toEqual(tenantB);
  });

  it('emits targeted realtime notices without a global broadcast', () => {
    const hub = createRealtimeHub();
    hub.joinTenant('tenant-a', 'conn-1');
    hub.joinTenant('tenant-b', 'conn-2');
    const notice = hub.emitToTenant('tenant-a', 'bootstrap.reload', { tenantId: 'tenant-a' });
    expect(notice.recipients).toEqual(['conn-1']);
    expect(hub.recentEvents()).toHaveLength(1);
  });
});
