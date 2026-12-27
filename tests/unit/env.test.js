import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const validEnv = {
  NODE_ENV: 'test',
  PORT: '5000',
  API_PREFIX: '/api/v1',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/tenant_saas_test?replicaSet=rs0',
  REDIS_CACHE_URL: 'redis://127.0.0.1:6379',
  REDIS_QUEUE_URL: 'redis://127.0.0.1:6380',
  REDIS_SECURITY_URL: 'redis://127.0.0.1:6381',
  CORS_ORIGINS: 'http://localhost:5173',
  PUBLIC_APP_URL: 'http://localhost:5173',
  ACCESS_TOKEN_SECRET: 'test-access-token-secret-value-32chars',
  REFRESH_TOKEN_PEPPER: 'test-refresh-token-pepper-value-32ch',
  ACCESS_TOKEN_TTL: '10m',
  REFRESH_TOKEN_TTL_DAYS: '14',
  COOKIE_SECURE: 'false',
  TURNSTILE_SITE_KEY: 'test-site-key',
  TURNSTILE_SECRET_KEY: 'test-secret-key',
  STORAGE_ENDPOINT: 'http://127.0.0.1:9000',
  STORAGE_BUCKET: 'tenantsaas-test',
  LOG_LEVEL: 'silent',
  DOCS_ENABLED: 'true',
  TRUST_PROXY: 'false',
};

describe('loadEnv', () => {
  it('loads a valid environment contract', () => {
    const config = loadEnv(validEnv, { loadFile: false });
    expect(config.PORT).toBe(5000);
    expect(config.CORS_ORIGINS).toBe('http://localhost:5173');
    expect(config.COOKIE_SECURE).toBe(false);
  });

  it('fails clearly when required secrets are missing', () => {
    expect(() =>
      loadEnv(
        {
          ...validEnv,
          ACCESS_TOKEN_SECRET: 'short',
        },
        { loadFile: false },
      ),
    ).toThrow(/ACCESS_TOKEN_SECRET/);
  });

  it('allows wildcard CORS origins', () => {
    const config = loadEnv(
      {
        ...validEnv,
        CORS_ORIGINS: '*',
      },
      { loadFile: false },
    );

    expect(config.CORS_ORIGINS).toBe('*');
  });

  it('defaults CORS origins to all origins when unset', () => {
    const envWithoutCors = { ...validEnv };
    delete envWithoutCors.CORS_ORIGINS;
    const config = loadEnv(envWithoutCors, { loadFile: false });

    expect(config.CORS_ORIGINS).toBe('*');
  });

  it('uses REDIS_URL when the split Redis URLs are omitted', () => {
    const config = loadEnv(
      {
        ...validEnv,
        REDIS_URL: 'rediss://default:token@example.upstash.io:6379',
        REDIS_CACHE_URL: '',
        REDIS_QUEUE_URL: '',
        REDIS_SECURITY_URL: '',
      },
      { loadFile: false },
    );

    expect(config.REDIS_CACHE_URL).toBe('rediss://default:token@example.upstash.io:6379');
    expect(config.REDIS_QUEUE_URL).toBe('rediss://default:token@example.upstash.io:6379');
    expect(config.REDIS_SECURITY_URL).toBe('rediss://default:token@example.upstash.io:6379');
  });
});
