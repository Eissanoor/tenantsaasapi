export const HEADER_IDEMPOTENCY = 'idempotency-key';

export const SCOPE_TYPE = Object.freeze({
  TENANT: 'tenant',
  PLATFORM: 'platform',
});

export const PLATFORM_SCOPE_KEY = 'platform';

export const IDEMPOTENCY_STATE = Object.freeze({
  STARTED: 'started',
  COMPLETED: 'completed',
  FAILED: 'failed',
});

export const OUTBOX_STATE = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  PUBLISHED: 'published',
  FAILED: 'failed',
  DEAD: 'dead',
});

export const OUTBOX_MAX_ATTEMPTS = 8;
export const OUTBOX_LEASE_MS = 30_000;
export const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1000;
