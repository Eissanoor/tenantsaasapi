import { createHash } from 'node:crypto';
import { rateLimitedError, unavailableError } from '../../core/errors/AppError.js';

const WINDOW_SECONDS = 15 * 60;

const DELAYS = {
  3: 10,
  4: 30,
  5: 60,
  6: 120,
  7: 300,
};

function accountKey(email) {
  return createHash('sha256').update(email).digest('hex');
}

function delayFor(failures) {
  if (failures >= 8) {
    return 15 * 60;
  }
  return DELAYS[failures] || 0;
}

async function readState(redis, key) {
  const raw = await redis.get(key);
  return raw ? JSON.parse(raw) : { failures: 0, lockedUntil: 0 };
}

export async function assertLoginAllowed({ redis, email, ip }) {
  try {
    const keys = [`sec:login:ip:${ip}`, `sec:login:acct:${accountKey(email)}`];
    const states = await Promise.all(keys.map((key) => readState(redis, key)));
    const failures = Math.max(...states.map((state) => state.failures));
    const lockedUntil = Math.max(...states.map((state) => state.lockedUntil || 0));
    const now = Date.now();

    if (lockedUntil > now) {
      throw rateLimitedError({
        retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000),
        captchaRequired: failures >= 4,
      });
    }

    return { failures, captchaRequired: failures >= 4 };
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw unavailableError('Login protection is unavailable');
  }
}

export async function recordLoginFailure({ redis, email, ip }) {
  try {
    const keys = [`sec:login:ip:${ip}`, `sec:login:acct:${accountKey(email)}`];
    let maxFailures = 0;

    for (const key of keys) {
      const state = await readState(redis, key);
      state.failures += 1;
      const delay = delayFor(state.failures);
      state.lockedUntil = delay ? Date.now() + delay * 1000 : 0;
      await redis.set(key, JSON.stringify(state), 'EX', WINDOW_SECONDS);
      maxFailures = Math.max(maxFailures, state.failures);
    }

    return {
      failures: maxFailures,
      captchaRequired: maxFailures >= 4,
      retryAfterSeconds: delayFor(maxFailures),
    };
  } catch {
    throw unavailableError('Login protection is unavailable');
  }
}

export async function clearLoginFailures({ redis, email, ip }) {
  await redis.del(`sec:login:ip:${ip}`, `sec:login:acct:${accountKey(email)}`);
}
