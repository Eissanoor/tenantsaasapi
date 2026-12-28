import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import * as OTPAuth from 'otpauth';
import { startTestRuntime } from '../fixtures/runtime.js';
import { seedPlatformAdmin } from '../../src/modules/tenants/platform.service.js';

const PLATFORM_EMAIL = 'platform@tenantsaas.test';
const PLATFORM_PASSWORD = 'PlatformPass123!';
const OWNER_A_EMAIL = 'owner-a@tenantsaas.test';
const OWNER_B_EMAIL = 'owner-b@tenantsaas.test';
const CASHIER_EMAIL = 'cashier-a@tenantsaas.test';
const OWNER_PASSWORD = 'OwnerPass123!';
const CASHIER_PASSWORD = 'CashierPass123!';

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

async function clearLoginThrottle(redis) {
  const keys = await redis.keys('sec:login:*');
  if (keys.length) {
    await redis.del(...keys);
  }
}

async function unlockLoginThrottle(redis) {
  const keys = await redis.keys('sec:login:*');
  for (const key of keys) {
    const state = JSON.parse(await redis.get(key));
    state.lockedUntil = 0;
    await redis.set(key, JSON.stringify(state), 'EX', 900);
  }
}

describe('phase 2 identity and tenant isolation', () => {
  let runtime;
  let platformSecret;
  let platformAuth;
  let tenantA;
  let tenantB;
  let ownerA;
  let ownerB;
  let cashierA;
  let branchA2;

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

  it('creates the first platform admin only through the seed helper and requires MFA', async () => {
    const agent = request.agent(runtime.app);
    const login = await agent.post('/api/v1/auth/login').send({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
    });

    expect(login.status).toBe(200);
    expect(login.body.data.mfaSetupRequired).toBe(true);
    expect(login.body.data.accessToken).toBeUndefined();

    const setup = await agent.post('/api/v1/auth/mfa/setup').send({
      mfaToken: login.body.data.mfaToken,
    });
    expect(setup.status).toBe(200);
    platformSecret = setup.body.data.secret;

    const confirm = await agent.post('/api/v1/auth/mfa/setup').send({
      mfaToken: login.body.data.mfaToken,
      code: totpCode(platformSecret, PLATFORM_EMAIL),
    });

    expect(confirm.status).toBe(200);
    expect(confirm.body.data.accessToken).toBeTruthy();
    expect(confirm.body.data.platformAdmin).toBe(true);
    platformAuth = confirm.body.data;
  });

  it('lets the platform admin onboard two isolated tenants', async () => {
    const moduleResponse = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'createModule',
        name: 'Sales',
        code: 'sales',
        permissions: ['sales.read', 'sales.create'],
      });
    expect(moduleResponse.status).toBe(201);

    const typeResponse = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'createBusinessType',
        name: 'Battery Shop',
        code: 'battery-shop',
        defaultModuleIds: [moduleResponse.body.data.id],
      });
    expect(typeResponse.status).toBe(201);

    const updatedModule = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'updateModule',
        id: moduleResponse.body.data.id,
        name: 'Sales Updated',
        status: 'active',
      });
    expect(updatedModule.status).toBe(200);
    expect(updatedModule.body.data.name).toBe('Sales Updated');

    const updatedType = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'updateBusinessType',
        id: typeResponse.body.data.id,
        name: 'Battery Shop Updated',
        status: 'active',
      });
    expect(updatedType.status).toBe(200);
    expect(updatedType.body.data.name).toBe('Battery Shop Updated');

    const onboardA = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .set('Idempotency-Key', 'onboard-tenant-a')
      .send({
        method: 'onboardTenant',
        name: 'Tenant A',
        code: 'tenant-a',
        slug: 'tenant-a',
        businessTypeId: typeResponse.body.data.id,
        owner: { name: 'Owner A', email: OWNER_A_EMAIL },
      });
    expect(onboardA.status).toBe(201);
    expect(onboardA.body.data.invitationToken).toBeTruthy();
    tenantA = onboardA.body.data;

    const updatedTenant = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'updateTenant',
        tenantId: tenantA.tenant.id,
        name: 'Tenant A Updated',
      });
    expect(updatedTenant.status).toBe(200);
    expect(updatedTenant.body.data.name).toBe('Tenant A Updated');

    const onboardB = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .set('Idempotency-Key', 'onboard-tenant-b')
      .send({
        method: 'onboardTenant',
        name: 'Tenant B',
        code: 'tenant-b',
        slug: 'tenant-b',
        businessTypeId: typeResponse.body.data.id,
        owner: { name: 'Owner B', email: OWNER_B_EMAIL },
      });
    expect(onboardB.status).toBe(201);
    tenantB = onboardB.body.data;

    const acceptA = await request(runtime.app).post('/api/v1/auth/invitations/accept').send({
      token: tenantA.invitationToken,
      name: 'Owner A',
      password: OWNER_PASSWORD,
    });
    expect(acceptA.status).toBe(200);

    const acceptB = await request(runtime.app).post('/api/v1/auth/invitations/accept').send({
      token: tenantB.invitationToken,
      name: 'Owner B',
      password: OWNER_PASSWORD,
    });
    expect(acceptB.status).toBe(200);
  });

  it('lets owner A manage staff but not tenant B', async () => {
    const login = await request(runtime.app).post('/api/v1/auth/login').send({
      email: OWNER_A_EMAIL,
      password: OWNER_PASSWORD,
    });
    expect(login.status).toBe(200);
    ownerA = login.body.data;

    const bootstrap = await request(runtime.app)
      .get('/api/v1/session/bootstrap')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id);
    expect(bootstrap.status).toBe(200);
    expect(bootstrap.body.data.activeTenant.id).toBe(tenantA.tenant.id);
    expect(bootstrap.body.data.permissions).toContain('users.invite');

    const foreign = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantB.tenant.id)
      .send({ method: 'listMemberships' });
    expect(foreign.status).toBe(404);

    const extraBranch = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .set('Idempotency-Key', 'branch-a2-create')
      .send({ method: 'createBranch', name: 'Branch A2', code: 'a2' });
    expect(extraBranch.status).toBe(201);
    branchA2 = extraBranch.body.data;

    const updatedBranch = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({
        method: 'updateBranch',
        id: branchA2.id,
        name: 'Branch A2 Updated',
        status: 'active',
      });
    expect(updatedBranch.status).toBe(200);
    expect(updatedBranch.body.data.name).toBe('Branch A2 Updated');
    expect(updatedBranch.body.data.status).toBe('active');
    branchA2 = updatedBranch.body.data;

    const createdRole = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .set('Idempotency-Key', 'role-stock-create')
      .send({
        method: 'createRole',
        name: 'Stock',
        code: 'stock',
        permissions: ['products.read'],
      });
    expect(createdRole.status).toBe(201);

    const updatedRole = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({
        method: 'updateRole',
        id: createdRole.body.data.id,
        name: 'Stock Updated',
      });
    expect(updatedRole.status).toBe(200);
    expect(updatedRole.body.data.name).toBe('Stock Updated');

    const settings = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'getSettings' });
    expect(settings.status).toBe(200);

    const updatedSettings = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({
        method: 'updateSettings',
        language: 'en',
        version: settings.body.data.version,
      });
    expect(updatedSettings.status).toBe(200);
    expect(updatedSettings.body.data.language).toBe('en');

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
      .set('Idempotency-Key', 'invite-cashier-a')
      .send({
        method: 'inviteMembership',
        email: CASHIER_EMAIL,
        name: 'Cashier A',
        roleId: cashierRole.id,
        branchIds: [tenantA.branch.id],
      });
    expect(invite.status).toBe(201);

    const acceptCashier = await request(runtime.app).post('/api/v1/auth/invitations/accept').send({
      token: invite.body.data.invitationToken,
      name: 'Cashier A',
      password: CASHIER_PASSWORD,
    });
    expect(acceptCashier.status).toBe(200);

    const memberships = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'listMemberships' });
    const cashierMembership = memberships.body.data.find((item) => item.user?.email === CASHIER_EMAIL);
    expect(cashierMembership).toBeTruthy();

    const suspendedMembership = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({
        method: 'updateMembership',
        id: cashierMembership.id,
        status: 'suspended',
      });
    expect(suspendedMembership.status).toBe(200);
    expect(suspendedMembership.body.data.status).toBe('suspended');

    const restoredMembership = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({
        method: 'updateMembership',
        id: cashierMembership.id,
        status: 'active',
      });
    expect(restoredMembership.status).toBe(200);
    expect(restoredMembership.body.data.status).toBe('active');
  });

  it('prevents a cashier from granting roles or entering platform routes', async () => {
    const login = await request(runtime.app).post('/api/v1/auth/login').send({
      email: CASHIER_EMAIL,
      password: CASHIER_PASSWORD,
    });
    cashierA = login.body.data;

    const roles = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .set('Idempotency-Key', 'cashier-role-create')
      .send({ method: 'createRole', name: 'Hacker', code: 'hacker', permissions: ['roles.manage'] });
    expect(roles.status).toBe(403);

    const platform = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .send({ method: 'listTenants' });
    expect(platform.status).toBe(403);

    const hiddenBranch = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'getBranch', id: branchA2.id });
    expect(hiddenBranch.status).toBe(404);

    const allowedBranch = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${cashierA.accessToken}`)
      .set('x-tenant-id', tenantA.tenant.id)
      .send({ method: 'getBranch', id: tenantA.branch.id });
    expect(allowedBranch.status).toBe(200);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const agent = request.agent(runtime.app);
    const login = await agent.post('/api/v1/auth/login').send({
      email: OWNER_B_EMAIL,
      password: OWNER_PASSWORD,
    });
    ownerB = login.body.data;
    const firstCsrf = ownerB.csrfToken;
    const firstCookie = login.headers['set-cookie'];

    const refreshed = await agent.post('/api/v1/auth/refresh').set('x-csrf-token', firstCsrf);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    const reuse = await request(runtime.app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookie)
      .set('x-csrf-token', firstCsrf);
    expect(reuse.status).toBe(401);

    const afterReuse = await agent
      .post('/api/v1/auth/refresh')
      .set('x-csrf-token', refreshed.body.data.csrfToken);
    expect(afterReuse.status).toBe(401);
  });

  it('enforces login throttling, CAPTCHA and safe recovery', async () => {
    await clearLoginThrottle(runtime.redisClients.security);

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const response = await request(runtime.app).post('/api/v1/auth/login').send({
        email: 'missing@tenantsaas.test',
        password: 'wrong-password',
      });
      if (attempt < 3) {
        expect(response.status).toBe(401);
        expect(response.body.error.message).toBe('Invalid email or password');
      } else {
        expect(response.status).toBe(429);
        expect(response.headers['retry-after']).toBeTruthy();
        expect(response.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
      }
    }

    await unlockLoginThrottle(runtime.redisClients.security);

    const fourth = await request(runtime.app).post('/api/v1/auth/login').send({
      email: 'missing@tenantsaas.test',
      password: 'wrong-password',
    });
    expect(fourth.status).toBe(429);

    await unlockLoginThrottle(runtime.redisClients.security);

    const captchaMissing = await request(runtime.app).post('/api/v1/auth/login').send({
      email: OWNER_A_EMAIL,
      password: OWNER_PASSWORD,
    });
    expect(captchaMissing.status).toBe(403);
    expect(captchaMissing.body.error.message).toMatch(/CAPTCHA/i);

    const recovered = await request(runtime.app).post('/api/v1/auth/login').send({
      email: OWNER_A_EMAIL,
      password: OWNER_PASSWORD,
      turnstileToken: 'test-pass',
    });
    expect(recovered.status).toBe(200);
    ownerA = recovered.body.data;

    await clearLoginThrottle(runtime.redisClients.security);
  });

  it('revokes a session immediately and blocks a suspended tenant', async () => {
    const sessions = await request(runtime.app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${ownerA.accessToken}`);
    expect(sessions.status).toBe(200);
    const current = sessions.body.data.find((session) => session.current);
    expect(current).toBeTruthy();

    const revoked = await request(runtime.app)
      .delete(`/api/v1/auth/sessions/${current.sessionId}`)
      .set('Authorization', `Bearer ${ownerA.accessToken}`);
    expect(revoked.status).toBe(200);

    const blocked = await request(runtime.app)
      .get('/api/v1/session/bootstrap')
      .set('Authorization', `Bearer ${ownerA.accessToken}`);
    expect(blocked.status).toBe(401);

    const loginB = await request(runtime.app).post('/api/v1/auth/login').send({
      email: OWNER_B_EMAIL,
      password: OWNER_PASSWORD,
    });
    expect(loginB.status).toBe(200);

    const suspend = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({ method: 'suspendTenant', tenantId: tenantB.tenant.id });
    expect(suspend.status).toBe(200);

    const suspendedAccess = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${loginB.body.data.accessToken}`)
      .set('x-tenant-id', tenantB.tenant.id)
      .send({ method: 'listBranches' });
    expect(suspendedAccess.status).toBe(404);
  });

  it('lets a superadmin create another superadmin who can log in', async () => {
    const created = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'createAdmin',
        name: 'Second Admin',
        email: 'second-admin@tenantsaas.test',
        password: 'SecondAdminPass123!',
      });
    expect(created.status).toBe(201);
    expect(created.body.data.email).toBe('second-admin@tenantsaas.test');

    const login = await request(runtime.app).post('/api/v1/auth/login').send({
      email: 'second-admin@tenantsaas.test',
      password: 'SecondAdminPass123!',
    });
    expect(login.status).toBe(200);
    expect(login.body.data.mfaSetupRequired).toBe(true);
  });

  it('does not give a tenant owner platform authority', async () => {
    const login = await request(runtime.app).post('/api/v1/auth/login').send({
      email: OWNER_A_EMAIL,
      password: OWNER_PASSWORD,
    });
    expect(login.status).toBe(200);

    const platform = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`)
      .set('Idempotency-Key', 'owner-cannot-onboard')
      .send({
        method: 'onboardTenant',
        name: 'Nope',
        code: 'nope',
        slug: 'nope',
        businessTypeId: tenantA.tenant.id,
        owner: { name: 'X', email: 'x@tenantsaas.test' },
      });
    expect(platform.status).toBe(403);
  });
});
