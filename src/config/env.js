import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';
import { ERROR_CODES } from '../core/errors/errorCodes.js';
import { AppError } from '../core/errors/AppError.js';

const PLACEHOLDER_PATTERN = /replace-with-|changeme|example-secret/i;

const booleanFromString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    API_PREFIX: z
      .string()
      .regex(/^\/[A-Za-z0-9/_-]*$/, 'API_PREFIX must be a path starting with /')
      .default('/api/v1'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    REDIS_URL: z.string().min(1).optional(),
    REDIS_CACHE_URL: z.string().min(1, 'REDIS_CACHE_URL is required'),
    REDIS_QUEUE_URL: z.string().min(1, 'REDIS_QUEUE_URL is required'),
    REDIS_SECURITY_URL: z.string().min(1, 'REDIS_SECURITY_URL is required'),
    CORS_ORIGINS: z.string().min(1, 'CORS_ORIGINS is required'),
    PUBLIC_APP_URL: z.string().url('PUBLIC_APP_URL must be a valid URL'),
    ACCESS_TOKEN_SECRET: z.string().min(32, 'ACCESS_TOKEN_SECRET must be at least 32 characters'),
    REFRESH_TOKEN_PEPPER: z.string().min(32, 'REFRESH_TOKEN_PEPPER must be at least 32 characters'),
    ACCESS_TOKEN_TTL: z.string().min(1).default('10m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(14),
    COOKIE_SECURE: booleanFromString.default('false'),
    TURNSTILE_SITE_KEY: z.string().min(1, 'TURNSTILE_SITE_KEY is required'),
    TURNSTILE_SECRET_KEY: z.string().min(1, 'TURNSTILE_SECRET_KEY is required'),
    STORAGE_ENDPOINT: z.string().min(1, 'STORAGE_ENDPOINT is required'),
    STORAGE_BUCKET: z.string().min(1, 'STORAGE_BUCKET is required'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    DOCS_ENABLED: booleanFromString.default('true'),
    TRUST_PROXY: booleanFromString.default('false'),
    SMTP_HOST: z.string().optional().default(''),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: booleanFromString.default('false'),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().optional().default(''),
  })
  .superRefine((value, ctx) => {
    const origins = value.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean);

    if (origins.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'CORS_ORIGINS must contain at least one exact origin',
      });
    }

    if (origins.includes('*')) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'CORS_ORIGINS cannot use a wildcard',
      });
    }

    if (value.NODE_ENV === 'production') {
      if (!value.COOKIE_SECURE) {
        ctx.addIssue({
          code: 'custom',
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE must be true in production',
        });
      }

      if (PLACEHOLDER_PATTERN.test(value.ACCESS_TOKEN_SECRET)) {
        ctx.addIssue({
          code: 'custom',
          path: ['ACCESS_TOKEN_SECRET'],
          message: 'ACCESS_TOKEN_SECRET cannot use a placeholder in production',
        });
      }

      if (PLACEHOLDER_PATTERN.test(value.REFRESH_TOKEN_PEPPER)) {
        ctx.addIssue({
          code: 'custom',
          path: ['REFRESH_TOKEN_PEPPER'],
          message: 'REFRESH_TOKEN_PEPPER cannot use a placeholder in production',
        });
      }

      if (!value.SMTP_HOST || !value.SMTP_FROM) {
        ctx.addIssue({
          code: 'custom',
          path: ['SMTP_HOST'],
          message: 'SMTP_HOST and SMTP_FROM are required in production to send password reset OTPs',
        });
      }
    }
  });

function formatEnvIssues(issues) {
  return issues.map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`).join('; ');
}

function isLoopbackUrl(value = '') {
  try {
    const normalized = String(value)
      .replace(/^mongodb\+srv/i, 'https')
      .replace(/^mongodb/i, 'http')
      .replace(/^rediss/i, 'https')
      .replace(/^redis/i, 'http');
    const hostname = new URL(normalized).hostname.replace(/^\[|\]$/g, '');
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return /localhost|127\.0\.0\.1|\[::1\]/i.test(String(value));
  }
}

function applyRedisUrlFallback(source) {
  const hostedRedisUrl =
    source.REDIS_URL && !isLoopbackUrl(source.REDIS_URL) ? source.REDIS_URL : '';
  const onVercel = process.env.VERCEL === '1';

  const resolveRedisUrl = (current) => {
    if (current && !(onVercel && isLoopbackUrl(current))) {
      return current;
    }

    return hostedRedisUrl || current;
  };

  return {
    ...source,
    REDIS_CACHE_URL: resolveRedisUrl(source.REDIS_CACHE_URL),
    REDIS_QUEUE_URL: resolveRedisUrl(source.REDIS_QUEUE_URL),
    REDIS_SECURITY_URL: resolveRedisUrl(source.REDIS_SECURITY_URL),
  };
}

function assertHostedDatastores(config) {
  if (process.env.VERCEL !== '1') {
    return;
  }

  const localEntries = [
    ['MONGODB_URI', config.MONGODB_URI],
    ['REDIS_CACHE_URL', config.REDIS_CACHE_URL],
    ['REDIS_QUEUE_URL', config.REDIS_QUEUE_URL],
    ['REDIS_SECURITY_URL', config.REDIS_SECURITY_URL],
  ].filter(([, value]) => isLoopbackUrl(value));

  if (localEntries.length === 0) {
    return;
  }

  const names = localEntries.map(([name]) => name).join(', ');
  throw new AppError({
    code: ERROR_CODES.CONFIG_ERROR,
    message: `Invalid environment configuration: ${names} cannot use localhost on Vercel. Set hosted MongoDB and Redis URLs in the Vercel project environment variables.`,
    statusCode: 500,
    expose: true,
  });
}

export function loadEnv(source = process.env, { loadFile = true } = {}) {
  if (
    loadFile &&
    source === process.env &&
    process.env.NODE_ENV !== 'test' &&
    process.env.VERCEL !== '1'
  ) {
    loadDotenv();
  }

  const parsed = envSchema.safeParse(applyRedisUrlFallback(source));

  if (!parsed.success) {
    throw new AppError({
      code: ERROR_CODES.CONFIG_ERROR,
      message: `Invalid environment configuration: ${formatEnvIssues(parsed.error.issues)}`,
      statusCode: 500,
      expose: true,
    });
  }

  assertHostedDatastores(parsed.data);

  const corsOrigins = parsed.data.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (parsed.data.NODE_ENV !== 'production') {
    corsOrigins.push(
      `http://localhost:${parsed.data.PORT}`,
      `http://127.0.0.1:${parsed.data.PORT}`,
    );
  }

  return Object.freeze({
    ...parsed.data,
    TRUST_PROXY: parsed.data.TRUST_PROXY || process.env.VERCEL === '1',
    corsOrigins: [...new Set(corsOrigins)],
    isProduction: parsed.data.NODE_ENV === 'production',
    isTest: parsed.data.NODE_ENV === 'test',
    smtpConfigured: Boolean(parsed.data.SMTP_HOST && parsed.data.SMTP_FROM),
  });
}
