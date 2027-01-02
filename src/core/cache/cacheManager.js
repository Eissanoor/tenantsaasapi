import { cacheRuntime } from '../../config/cachePolicies.js';
import { unavailableError } from '../errors/AppError.js';
import { hashRequest } from '../../utils/hash.js';

const PREFIX = 'erp:v1';

function jitterTtl(ttlSeconds) {
  const jitter = 0.9 + Math.random() * 0.2;
  return Math.max(1, Math.round(ttlSeconds * jitter));
}

export class CacheManager {
  constructor({
    redis,
    logger,
    fallbackConcurrency = cacheRuntime.fallbackConcurrency,
    maxInflight = cacheRuntime.maxInflight,
    loadTimeoutMs = cacheRuntime.loadTimeoutMs,
  } = {}) {
    this.redis = redis;
    this.logger = logger;
    this.fallbackConcurrency = fallbackConcurrency;
    this.maxInflight = maxInflight;
    this.loadTimeoutMs = loadTimeoutMs;
    this.inflight = new Map();
    this.fallbackActive = 0;
    this.metricsState = {
      hits: 0,
      misses: 0,
      waits: 0,
      sets: 0,
      errors: 0,
      fallbacks: 0,
      rejected: 0,
      invalidations: 0,
    };
  }

  versionKey(namespace) {
    return `${PREFIX}:ver:${namespace}`;
  }

  buildKey({ namespace, visibility, version, query }) {
    return `${PREFIX}:${namespace}:vis:${visibility}:ver:${version}:q:${hashRequest(query || {})}`;
  }

  metrics() {
    const lookups = this.metricsState.hits + this.metricsState.misses;
    return {
      ...this.metricsState,
      lookups,
      hitRate: lookups ? Number((this.metricsState.hits / lookups).toFixed(4)) : 0,
      inflight: this.inflight.size,
      fallbackActive: this.fallbackActive,
    };
  }

  async redisAvailable() {
    return Boolean(this.redis && this.redis.status === 'ready');
  }

  async getVersion(namespace) {
    if (!(await this.redisAvailable())) {
      return 0;
    }

    try {
      const value = await this.redis.get(this.versionKey(namespace));
      return Number(value || 0);
    } catch {
      this.metricsState.errors += 1;
      return 0;
    }
  }

  async bumpVersion(namespace) {
    if (!(await this.redisAvailable())) {
      this.metricsState.errors += 1;
      return null;
    }

    try {
      const next = await this.redis.incr(this.versionKey(namespace));
      this.metricsState.invalidations += 1;
      return next;
    } catch {
      this.metricsState.errors += 1;
      return null;
    }
  }

  async bumpVersions(namespaces = []) {
    const unique = [...new Set(namespaces.filter(Boolean))];
    return Promise.all(unique.map((namespace) => this.bumpVersion(namespace)));
  }

  async getOrLoad({ namespace, visibility, query, policy, loader }) {
    if (!policy?.cacheable) {
      return { value: await loader(), cache: 'BYPASS' };
    }

    const version = await this.getVersion(namespace);
    const key = this.buildKey({ namespace, visibility, version, query });
    const redisUp = await this.redisAvailable();

    if (redisUp) {
      try {
        const cached = await this.redis.get(key);
        if (cached) {
          const value = JSON.parse(cached);
          this.metricsState.hits += 1;
          return { value, cache: 'HIT' };
        }
      } catch {
        this.metricsState.errors += 1;
      }
    }

    this.metricsState.misses += 1;

    if (this.inflight.has(key)) {
      this.metricsState.waits += 1;
      const value = await this.inflight.get(key);
      return { value, cache: 'WAIT' };
    }

    if (this.inflight.size >= this.maxInflight) {
      this.metricsState.rejected += 1;
      throw unavailableError('Cache load capacity is exhausted');
    }

    const pending = this.loadAndStore({
      key,
      namespace,
      version,
      policy,
      loader,
      redisUp,
    });
    this.inflight.set(key, pending);

    try {
      const value = await pending;
      return { value, cache: redisUp ? 'MISS' : 'FALLBACK' };
    } finally {
      this.inflight.delete(key);
    }
  }

  async loadAndStore({ key, namespace, version, policy, loader, redisUp }) {
    if (!redisUp) {
      if (this.fallbackActive >= this.fallbackConcurrency) {
        this.metricsState.rejected += 1;
        throw unavailableError('Cache is unavailable and fallback capacity is exhausted');
      }

      this.fallbackActive += 1;
      this.metricsState.fallbacks += 1;
      try {
        return await this.withTimeout(loader);
      } finally {
        this.fallbackActive -= 1;
      }
    }

    const value = await this.withTimeout(loader);
    const currentVersion = await this.getVersion(namespace);
    if (currentVersion !== version) {
      return value;
    }

    try {
      await this.redis.set(key, JSON.stringify(value), 'EX', jitterTtl(policy.ttlSeconds));
      this.metricsState.sets += 1;
    } catch {
      this.metricsState.errors += 1;
    }

    return value;
  }

  async withTimeout(loader) {
    let timer;
    try {
      return await Promise.race([
        loader(),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(unavailableError('Cache loader timed out'));
          }, this.loadTimeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createCacheManager(options) {
  return new CacheManager(options);
}
