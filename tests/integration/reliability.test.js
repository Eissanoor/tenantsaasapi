import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import * as OTPAuth from 'otpauth';
import { startTestRuntime } from '../fixtures/runtime.js';
import { seedPlatformAdmin } from '../../src/modules/tenants/platform.service.js';
import { Branch } from '../../src/modules/tenants/branch.model.js';
import { Role } from '../../src/modules/access/role.model.js';
import { Tenant } from '../../src/modules/tenants/tenant.model.js';
import { AuditLog } from '../../src/modules/reliability/auditLog.model.js';
import { OutboxEvent } from '../../src/modules/reliability/outboxEvent.model.js';
import { ProcessedEvent } from '../../src/modules/reliability/processedEvent.model.js';
import { branchRepository, roleRepository } from '../../src/modules/reliability/repositories.js';
import { withTransaction } from '../../src/core/transaction/transactionManager.js';
import { writeAudit } from '../../src/modules/reliability/audit.service.js';
import { tenantScope } from '../../src/modules/reliability/scope.js';
import {
  claimOutboxBatch,
  enqueueOutboxEvent,
  processOutboxBatch,
  replayDeadLetter,
} from '../../src/modules/reliability/outbox.service.js';
import { OUTBOX_STATE } from '../../src/constants/reliability.js';

const PLATFORM_EMAIL = 'platform-phase3@tenantsaas.test';
const PLATFORM_PASSWORD = 'PlatformPass123!';
const OWNER_EMAIL = 'owner-phase3@tenantsaas.test';
const OWNER_PASSWORD = 'OwnerPass123!';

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

describe('phase 3 reliability engines', () => {
  let runtime;
  let platformAuth;
  let ownerAuth;
  let tenant;
  let businessTypeId;

  beforeAll(async () => {
    runtime = await startTestRuntime();
    await seedPlatformAdmin({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
      name: 'Platform Admin',
    });
    const seededAgain = await seedPlatformAdmin({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
      name: 'Platform Admin',
    });
    expect(seededAgain.created).toBe(false);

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
      .send({ method: 'createModule', name: 'Sales', code: 'sales-p3', permissions: ['sales.read'] });
    const typeResponse = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'createBusinessType',
        name: 'Phase 3 Shop',
        code: 'phase3-shop',
        defaultModuleIds: [moduleResponse.body.data.id],
      });
    businessTypeId = typeResponse.body.data.id;
  });

  afterAll(async () => {
    await runtime?.stop();
  });

  it('enforces tenant scope for find, count, update, aggregation, populate and bulk writes', async () => {
    const tenantA = new mongoose.Types.ObjectId();
    const tenantB = new mongoose.Types.ObjectId();
    const branchA = await Branch.create({ tenantId: tenantA, name: 'A', code: 'a' });
    await Branch.create({ tenantId: tenantB, name: 'B', code: 'b' });
    const roleB = await Role.create({
      tenantId: tenantB,
      name: 'Secret',
      code: 'secret',
      permissions: ['roles.manage'],
    });

    const found = await branchRepository.find(tenantA);
    expect(found).toHaveLength(1);
    expect(String(found[0]._id)).toBe(String(branchA._id));
    expect(await branchRepository.count(tenantA)).toBe(1);
    await expect(branchRepository.find(null)).rejects.toThrow(/Tenant context/);
    await expect(branchRepository.find(tenantA, { filter: { tenantId: tenantB } })).rejects.toThrow(
      /cannot be overridden/,
    );

    await expect(branchRepository.findById(tenantA, (await Branch.findOne({ tenantId: tenantB }))._id)).rejects.toThrow(
      /not found/i,
    );

    const updated = await branchRepository.updateById(tenantA, branchA._id, { name: 'A2' });
    expect(updated.name).toBe('A2');
    await expect(
      branchRepository.updateById(tenantA, (await Branch.findOne({ tenantId: tenantB }))._id, { name: 'Hacked' }),
    ).rejects.toThrow(/not found/i);

    const aggregated = await branchRepository.aggregate(tenantA, [{ $match: { status: 'active' } }]);
    expect(aggregated).toHaveLength(1);
    await expect(branchRepository.aggregate(tenantA, [{ $match: { tenantId: tenantB } }])).rejects.toThrow(
      /cannot be overridden/,
    );
    await expect(branchRepository.aggregate(tenantA, [{ $lookup: { from: 'roles' } }])).rejects.toThrow(
      /Check the submitted fields/,
    );

    const populated = await roleRepository.populateScoped(
      tenantA,
      [{ roleId: roleB._id }],
      { path: 'roleId', model: Role, select: 'name code' },
    );
    expect(populated[0].roleId).toBeNull();

    await branchRepository.bulkWrite(tenantA, [
      {
        updateOne: {
          filter: { code: 'b' },
          update: { $set: { name: 'Should stay B' } },
        },
      },
    ]);
    expect((await Branch.findOne({ tenantId: tenantB, code: 'b' })).name).toBe('B');
  });

  it('rolls back command side effects when a transaction fails', async () => {
    const tenantId = new mongoose.Types.ObjectId();

    await expect(
      withTransaction(async (session) => {
        await Branch.create([{ tenantId, name: 'Temp', code: 'temp' }], { session });
        await writeAudit({
          scope: tenantScope(tenantId),
          actorType: 'system',
          action: 'test.rollback',
          resourceType: 'Branch',
          session,
        });
        throw new Error('forced reliability rollback');
      }),
    ).rejects.toThrow(/forced reliability rollback/);

    expect(await Branch.countDocuments({ tenantId })).toBe(0);
    expect(await AuditLog.countDocuments({ scopeKey: String(tenantId) })).toBe(0);
  });

  it('creates one tenant for duplicate onboarding and rejects a changed payload', async () => {
    const missingKey = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({
        method: 'onboardTenant',
        name: 'Phase 3 Tenant',
        code: 'phase3-tenant',
        slug: 'phase3-tenant',
        businessTypeId,
        owner: { name: 'Owner P3', email: OWNER_EMAIL },
      });
    expect(missingKey.status).toBe(400);

    const body = {
      method: 'onboardTenant',
      name: 'Phase 3 Tenant',
      code: 'phase3-tenant',
      slug: 'phase3-tenant',
      businessTypeId,
      owner: { name: 'Owner P3', email: OWNER_EMAIL },
    };

    const first = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .set('Idempotency-Key', 'phase3-onboard-1')
      .send(body);
    expect(first.status).toBe(201);
    tenant = first.body.data;

    const duplicate = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .set('Idempotency-Key', 'phase3-onboard-1')
      .send(body);
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.data.tenant.id).toBe(tenant.tenant.id);
    expect(await Tenant.countDocuments({ code: 'phase3-tenant' })).toBe(1);

    const conflict = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .set('Idempotency-Key', 'phase3-onboard-1')
      .send({ ...body, name: 'Changed Name' });
    expect(conflict.status).toBe(409);

    const accept = await request(runtime.app).post('/api/v1/auth/invitations/accept').send({
      token: tenant.invitationToken,
      name: 'Owner P3',
      password: OWNER_PASSWORD,
    });
    expect(accept.status).toBe(200);

    const login = await request(runtime.app).post('/api/v1/auth/login').send({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
    });
    ownerAuth = login.body.data;

    const audit = await request(runtime.app)
      .post('/api/v1/platform')
      .set('Authorization', `Bearer ${platformAuth.accessToken}`)
      .send({ method: 'listAuditLogs' });
    expect(audit.status).toBe(200);
    expect(audit.body.data.some((entry) => entry.action === 'platform.tenants.onboard')).toBe(true);
    expect(JSON.stringify(audit.body)).not.toMatch(/invitationToken":"[^R]/);

    const tenantAudit = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerAuth.accessToken}`)
      .set('x-tenant-id', tenant.tenant.id)
      .send({ method: 'listAuditLogs' });
    expect(tenantAudit.status).toBe(200);

    const mutate = await request(runtime.app)
      .post('/api/v1/tenant')
      .set('Authorization', `Bearer ${ownerAuth.accessToken}`)
      .set('x-tenant-id', tenant.tenant.id)
      .send({ method: 'updateAuditLog', id: audit.body.data[0].id, action: 'hacked' });
    expect(mutate.status).toBe(400);

    await expect(AuditLog.updateOne({ _id: audit.body.data[0].id }, { $set: { action: 'hacked' } })).rejects.toThrow(
      /append-only/,
    );
  });

  it('keeps failed outbox dispatch retryable and processes a crashed lease once', async () => {
    const tenantId = new mongoose.Types.ObjectId();
    const event = await enqueueOutboxEvent({
      scope: tenantScope(tenantId),
      eventType: 'test.created',
      aggregateType: 'Test',
      aggregateId: tenantId,
      payload: { ok: true },
    });

    const failed = await processOutboxBatch({ fail: true });
    expect(failed.claimed).toBeGreaterThan(0);
    const afterFail = await OutboxEvent.findById(event._id);
    expect(afterFail.state).toBe(OUTBOX_STATE.FAILED);
    expect(afterFail.availableAt.getTime()).toBeGreaterThan(Date.now() - 1000);

    afterFail.availableAt = new Date(Date.now() - 1000);
    afterFail.attempts = 8;
    await afterFail.save();

    const dead = await processOutboxBatch({ fail: true });
    expect(dead.results.some((result) => result.dead)).toBe(true);
    expect((await OutboxEvent.findById(event._id)).state).toBe(OUTBOX_STATE.DEAD);

    await replayDeadLetter(event._id);
    const claimed = await claimOutboxBatch();
    expect(claimed.some((item) => String(item._id) === String(event._id))).toBe(true);

    await OutboxEvent.updateOne(
      { _id: event._id },
      { $set: { leaseUntil: new Date(Date.now() - 1000), state: OUTBOX_STATE.PROCESSING } },
    );

    const recovered = await processOutboxBatch();
    expect(recovered.claimed).toBeGreaterThan(0);
    expect((await OutboxEvent.findById(event._id)).state).toBe(OUTBOX_STATE.PUBLISHED);
    expect(await ProcessedEvent.countDocuments({ eventId: event._id })).toBe(1);

    await OutboxEvent.updateOne(
      { _id: event._id },
      { $set: { state: OUTBOX_STATE.PENDING, availableAt: new Date(), leaseUntil: null } },
    );
    await processOutboxBatch();
    expect(await ProcessedEvent.countDocuments({ eventId: event._id })).toBe(1);
  });
});
