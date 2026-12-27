import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startTestRuntime } from '../fixtures/runtime.js';
import { seedPlatformAdmin } from '../../src/modules/tenants/platform.service.js';

const PLATFORM_EMAIL = 'reset-admin@tenantsaas.test';
const PLATFORM_PASSWORD = 'PlatformPass123!';
const NEW_PASSWORD = 'UpdatedPass123!';

describe('password reset OTP', () => {
  let runtime;

  beforeAll(async () => {
    runtime = await startTestRuntime();
    await seedPlatformAdmin({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
      name: 'Platform Admin',
    });
  });

  afterAll(async () => {
    await runtime?.stop();
  });

  it('rejects an unknown email before creating an OTP', async () => {
    const response = await request(runtime.app).post('/api/v1/auth/password/reset').send({
      email: 'missing@tenantsaas.test',
    });

    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe('No account exists for this email');
  });

  it('issues an OTP for an existing email and updates the password', async () => {
    const requested = await request(runtime.app).post('/api/v1/auth/password/reset').send({
      email: PLATFORM_EMAIL,
    });

    expect(requested.status).toBe(200);
    expect(requested.body.data.sent).toBe(true);
    expect(requested.body.data.otp).toMatch(/^\d{6}$/);

    const rejected = await request(runtime.app).post('/api/v1/auth/password/reset/confirm').send({
      email: PLATFORM_EMAIL,
      otp: '000000',
      password: NEW_PASSWORD,
    });
    expect(rejected.status).toBe(401);

    const confirmed = await request(runtime.app).post('/api/v1/auth/password/reset/confirm').send({
      email: PLATFORM_EMAIL,
      otp: requested.body.data.otp,
      password: NEW_PASSWORD,
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.reset).toBe(true);

    const oldLogin = await request(runtime.app).post('/api/v1/auth/login').send({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(runtime.app).post('/api/v1/auth/login').send({
      email: PLATFORM_EMAIL,
      password: NEW_PASSWORD,
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.data.mfaSetupRequired).toBe(true);
  });
});
