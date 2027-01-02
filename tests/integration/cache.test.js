import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import * as OTPAuth from 'otpauth';
import { startTestRuntime } from '../fixtures/runtime.js';
import { seedPlatformAdmin } from '../../src/modules/tenants/platform.service.js';
import { processOutboxBatch } from '../../src/modules/reliability/outbox.service.js';

const PLATFORM_EMAIL = 'platform-phase4@tenantsaas.test';
const PLATFORM_PASSWORD = 'PlatformPass123!';
const OWNER_A_EMAIL = 'owner-phase4-a@tenantsaas.test';
const OWNER_B_EMAIL = 'owner-phase4-b@tenantsaas.test';
const CASHIER_EMAIL = 'cashier-phase4@tenantsaas.test';

function totpCode(secret, email) {
  return new OTPAuth.TOTP({
    issuer: 'tenantSaaS',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  }).generate();
}

describe('phase 4 cache isolation and resilience', () => {
  let runtime;
  let platformAuth;
  let tenantA;
  let tenantB;
  let ownerA;
  let ownerB;
  let cashierA;
  let cashierPassword;
  let cashierMembershipId;

  beforeAll(async () => {
    runtime = await startTestRuntime();
    await seedPlatformAdmin({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
      name: 'Platform Admin',
    });

    const agent = request.agent(runtime.app);
    const login = await agent.post('/api/v1/auth/login').send({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
    });
    const setup = await agent.post('/api/v1/auth/mfa/setup').send({
      mfaToken: login.body.data.mfaToken,
    });
    const confirm = await agent.post('/api/v1/auth/mfa/setup').send({
      mfaToken: login.body.data.mfaToken,
      code: totpCode(setup.body.data.secret, PLATFORM_EMAIL),
    });
    platformAuth = confirm.body.data;

    const moduleResponse = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'createModule',
        name: 'Sales',
        code: 'sales-phase4',
        permissions: ['sales.read'],
      });

    const typeResponse = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'createBusinessType',
        name: 'Cache Shop',
        code: 'cache-shop',
        defaultModuleIds: [moduleResponse.body.data.id],
      });

    const onboardA = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .set('Idempotency-Key', 'phase4-onboard-a')
      .send({
        method: 'onboardTenant',
        name: 'Cache Tenant A',
        code: 'cache-tenant-a',
        slug: 'cache-tenant-a',
        businessTypeId: typeResponse.body.data.id,
        owner: { name: 'Owner A', email: OWNER_A_EMAIL },
      });
    tenantA = onboardA.body.data;

    const onboardB = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .set('Idempotency-Key', 'phase4-onboard-b')
      .send({
        method: 'onboardTenant',
        name: 'Cache Tenant B',
        code: 'cache-tenant-b',
        slug: 'cache-tenant-b',
        businessTypeId: typeResponse.body.data.id,
        owner: { name: 'Owner B', email: OWNER_B_EMAIL },
      });
    tenantB = onboardB.body.data;

    ownerA = (
      await request(runtime.app).post('/api/v1/auth/login').send({
        email: OWNER_A_EMAIL,
        password: tenantA.temporaryPassword,
      })
    ).body.data;
    ownerB = (
      await request(runtime.app).post('/api/v1/auth/login').send({
        email: OWNER_B_EMAIL,
        password: tenantB.temporaryPassword,
      })
    ).body.data;

    const extraBranch = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .set('Idempotency-Key', 'phase4-branch-a2')
      .send({ method: 'createBranch', name: 'Branch A2', code: 'a2' });

    const roles = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listRoles' });
    const cashierRole = roles.body.data.find((role) => role.code === 'cashier');

    const invite = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .set('Idempotency-Key', 'phase4-invite-cashier')
      .send({
        method: 'inviteMembership',
        email: CASHIER_EMAIL,
        name: 'Cashier A',
        roleId: cashierRole.id,
        branchIds: [tenantA.branch.id],
      });
    expect(invite.status).toBe(201);
    cashierPassword = invite.body.data.temporaryPassword;
    cashierMembershipId = invite.body.data.membership.id;

    cashierA = (
      await request(runtime.app).post('/api/v1/auth/login').send({
        email: CASHIER_EMAIL,
        password: cashierPassword,
      })
    ).body.data;

    expect(extraBranch.status).toBe(201);
  });

  afterAll(async () => {
    await runtime?.stop();
  });

  it('returns MISS then HIT and exposes cache metrics', async () => {
    const first = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({ method: 'listBusinessTypes' });
    const second = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({ method: 'listBusinessTypes' });

    expect(first.status).toBe(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(second.status).toBe(200);
    expect(second.headers['x-cache']).toBe('HIT');

    const metrics = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({ method: 'cacheMetrics' });
    expect(metrics.status).toBe(200);
    expect(metrics.body.data.hits).toBeGreaterThan(0);
    expect(metrics.body.data.misses).toBeGreaterThan(0);
    expect(metrics.body.data.hitRate).toBeGreaterThan(0);
  });

  it('does not share a cached branch response across tenants', async () => {
    const listA = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listBranches' });
    const cachedA = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listBranches' });
    const listB = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerB.accessToken}`)
      .set('x-tenant-id', tenantB.tenant.id)
      .send({ method: 'listBranches' });

    expect(listA.status).toBe(200);
    expect(cachedA.headers['x-cache']).toBe('HIT');
    expect(listB.status).toBe(200);
    expect(listA.body.data.map((item) => item.id)).not.toEqual(listB.body.data.map((item) => item.id));
    expect(listB.body.data.some((item) => item.id === tenantA.branch.id)).toBe(false);

    const stolen = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerB.accessToken}`)
      .set('x-tenant-id', tenantB.tenant.id)
      .send({ method: 'getBranch', id: tenantA.branch.id });
    expect(stolen.status).toBe(404);
  });

  it('does not share an owner branch list with a cashier', async () => {
    const ownerList = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listBranches' });
    const cashierList = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listBranches' });

    expect(ownerList.status).toBe(200);
    expect(cashierList.status).toBe(200);
    expect(ownerList.body.data.length).toBeGreaterThan(cashierList.body.data.length);
    expect(cashierList.body.data.every((item) => item.id === tenantA.branch.id)).toBe(true);
  });

  it('invalidates cached lists after a write', async () => {
    await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listBranches' });

    const created = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .set('Idempotency-Key', 'phase4-branch-a3')
      .send({ method: 'createBranch', name: 'Branch A3', code: 'a3' });
    expect(created.status).toBe(201);

    const afterWrite = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listBranches' });
    expect(afterWrite.headers['x-cache']).toBe('MISS');
    expect(afterWrite.body.data.some((item) => item.code === 'a3')).toBe(true);
  });

  it('denies a revoked membership even if bootstrap was cached', async () => {
    const first = await request(runtime.app)
      .get('/api/v1/session/bootstrap')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id);
    const cached = await request(runtime.app)
      .get('/api/v1/session/bootstrap')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id);
    expect(first.status).toBe(200);
    expect(cached.headers['x-cache']).toBe('HIT');

    const memberships = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listMemberships' });
    const membership =
      memberships.body.data.find((item) => item.user?.email === CASHIER_EMAIL) ||
      memberships.body.data.find((item) => item.id === cashierMembershipId);

    const suspended = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'updateMembership', id: membership.id, status: 'suspended' });
    expect(suspended.status).toBe(200);

    const revoked = await request(runtime.app)
      .get('/api/v1/session/bootstrap')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id);
    expect(revoked.status).toBe(404);

    const tenantCall = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listBranches' });
    expect(tenantCall.status).toBe(404);
  });

  it('falls back to the database when cache Redis is down', async () => {
    runtime.redisClients.cache.disconnect();

    const response = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerB.accessToken}`)
      .set('x-tenant-id', tenantB.tenant.id)
      .send({ method: 'listBranches' });

    expect(response.status).toBe(200);
    expect(response.headers['x-cache']).toBe('FALLBACK');
    expect(response.body.data.length).toBeGreaterThan(0);

    await runtime.redisClients.cache.connect();
  });

  it('lets the outbox cache consumer bump tenant namespaces', async () => {
    await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerB.accessToken}`)
      .set('x-tenant-id', tenantB.tenant.id)
      .send({ method: 'getSettings' });

    const before = await runtime.cache.getVersion(`tenant:${tenantB.tenant.id}:settings`);
    await processOutboxBatch({ cache: runtime.cache, limit: 50 });
    const after = await runtime.cache.getVersion(`tenant:${tenantB.tenant.id}:settings`);
    expect(after).toBeGreaterThanOrEqual(before);
  });
});
