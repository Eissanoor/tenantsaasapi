import {
  CASHIER_PERMISSIONS,
  OWNER_PERMISSIONS,
  PLATFORM_PERMISSIONS,
} from '../../constants/permissions.js';
import { MEMBERSHIP_STATUS, TENANT_STATUS, USER_STATUS } from '../../constants/auth.js';
import { conflictError, notFoundError } from '../../core/errors/AppError.js';
import { listModelPage } from '../../core/query/listPage.js';
import { withTransaction } from '../../core/transaction/transactionManager.js';
import { createTemporaryPassword, hashPassword, normalizeEmail } from '../../utils/crypto.js';
import { User } from '../auth/user.model.js';
import { PlatformAdmin } from '../auth/platformAdmin.model.js';
import { sendTenantWelcomeEmail } from '../auth/mail.service.js';
import { BusinessType } from './businessType.model.js';
import { Module } from './module.model.js';
import { Tenant } from './tenant.model.js';
import { Branch } from './branch.model.js';
import { TenantSettings } from './tenantSettings.model.js';
import { TenantModule } from './tenantModule.model.js';
import { Role } from '../access/role.model.js';
import { TenantMembership } from '../access/tenantMembership.model.js';
import { runIdempotentCommand } from '../reliability/command.service.js';
import { writeAudit } from '../reliability/audit.service.js';
import { allocateSequence } from '../reliability/counter.service.js';
import { enqueueOutboxEvent } from '../reliability/outbox.service.js';
import { platformScope, tenantScope } from '../reliability/scope.js';

function publicBusinessType(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    code: doc.code,
    description: doc.description || null,
    defaultModuleIds: (doc.defaultModuleIds || []).map(String),
    status: doc.status,
  };
}

function publicModule(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    code: doc.code,
    permissions: doc.permissions,
    dependencyIds: (doc.dependencyIds || []).map(String),
    status: doc.status,
  };
}

function publicTenant(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    code: doc.code,
    slug: doc.slug,
    status: doc.status,
    businessTypeId: String(doc.businessTypeId),
    ownerId: String(doc.ownerId),
  };
}

export async function createBusinessType(body) {
  const existing = await BusinessType.findOne({ code: body.code.toLowerCase() });
  if (existing) {
    throw conflictError('Business type code already exists');
  }

  const created = await BusinessType.create({
    name: body.name,
    code: body.code.toLowerCase(),
    description: body.description,
    defaultModuleIds: body.defaultModuleIds || [],
  });

  await enqueueOutboxEvent({
    scope: platformScope(),
    eventType: 'businessType.created',
    aggregateType: 'BusinessType',
    aggregateId: created._id,
    payload: { businessTypeId: String(created._id) },
  });

  return created;
}

export async function listBusinessTypes({ query, secret }) {
  return listModelPage({
    model: BusinessType,
    baseFilter: {},
    query,
    secret,
    scopeKey: 'platform:business-types',
    allowedSorts: ['name', 'createdAt'],
    allowedFilters: ['status'],
    mapItem: publicBusinessType,
  });
}

export async function updateBusinessType({ id, body, actor, requestId }) {
  if (body.defaultModuleIds) {
    const modules = await Module.find({ _id: { $in: body.defaultModuleIds }, status: 'active' });
    if (modules.length !== body.defaultModuleIds.length) {
      throw notFoundError('One or more modules were not found');
    }
  }

  return withTransaction(async (session) => {
    const businessType = await BusinessType.findById(id).session(session);
    if (!businessType) {
      throw notFoundError('Resource not found');
    }

    const before = publicBusinessType(businessType);
    if (body.name) businessType.name = body.name;
    if (body.description !== undefined) businessType.description = body.description;
    if (body.defaultModuleIds) businessType.defaultModuleIds = body.defaultModuleIds;
    if (body.status) businessType.status = body.status;
    await businessType.save({ session });

    const after = publicBusinessType(businessType);
    await writeAudit({
      scope: platformScope(),
      actorId: actor?.userId,
      actorType: 'platformAdmin',
      action: 'platform.business-types.update',
      resourceType: 'BusinessType',
      resourceId: businessType._id,
      requestId,
      before,
      after,
      session,
    });

    await enqueueOutboxEvent({
      scope: platformScope(),
      eventType: 'businessType.updated',
      aggregateType: 'BusinessType',
      aggregateId: businessType._id,
      payload: { businessTypeId: String(businessType._id) },
      session,
    });

    return businessType;
  });
}

export async function createModule(body) {
  const existing = await Module.findOne({ code: body.code.toLowerCase() });
  if (existing) {
    throw conflictError('Module code already exists');
  }

  const created = await Module.create({
    name: body.name,
    code: body.code.toLowerCase(),
    permissions: body.permissions || [],
    dependencyIds: body.dependencyIds || [],
  });

  await enqueueOutboxEvent({
    scope: platformScope(),
    eventType: 'module.created',
    aggregateType: 'Module',
    aggregateId: created._id,
    payload: { moduleId: String(created._id) },
  });

  return created;
}

export async function listModules({ query, secret }) {
  return listModelPage({
    model: Module,
    baseFilter: {},
    query,
    secret,
    scopeKey: 'platform:modules',
    allowedSorts: ['name', 'createdAt'],
    allowedFilters: ['status'],
    mapItem: publicModule,
  });
}

export async function updateModule({ id, body, actor, requestId }) {
  if (body.dependencyIds) {
    if (body.dependencyIds.some((dependencyId) => String(dependencyId) === String(id))) {
      throw conflictError('A module cannot depend on itself');
    }
    const dependencies = await Module.find({ _id: { $in: body.dependencyIds } });
    if (dependencies.length !== body.dependencyIds.length) {
      throw notFoundError('One or more modules were not found');
    }
  }

  return withTransaction(async (session) => {
    const moduleDoc = await Module.findById(id).session(session);
    if (!moduleDoc) {
      throw notFoundError('Resource not found');
    }

    const before = publicModule(moduleDoc);
    if (body.name) moduleDoc.name = body.name;
    if (body.permissions) moduleDoc.permissions = body.permissions;
    if (body.dependencyIds) moduleDoc.dependencyIds = body.dependencyIds;
    if (body.status) moduleDoc.status = body.status;
    await moduleDoc.save({ session });

    const after = publicModule(moduleDoc);
    await writeAudit({
      scope: platformScope(),
      actorId: actor?.userId,
      actorType: 'platformAdmin',
      action: 'platform.modules.update',
      resourceType: 'Module',
      resourceId: moduleDoc._id,
      requestId,
      before,
      after,
      session,
    });

    await enqueueOutboxEvent({
      scope: platformScope(),
      eventType: 'module.updated',
      aggregateType: 'Module',
      aggregateId: moduleDoc._id,
      payload: { moduleId: String(moduleDoc._id) },
      session,
    });

    return moduleDoc;
  });
}

export async function listTenants({ query, secret }) {
  return listModelPage({
    model: Tenant,
    baseFilter: {},
    query,
    secret,
    scopeKey: 'platform:tenants',
    allowedSorts: ['-createdAt', 'name', 'createdAt'],
    allowedFilters: ['status'],
    mapItem: publicTenant,
  });
}

export async function onboardTenant({ config, logger, body, actor, requestId, idempotencyKey }) {
  const businessType = await BusinessType.findById(body.businessTypeId);
  if (!businessType || businessType.status !== 'active') {
    throw notFoundError('Business type not found');
  }

  const code = body.code.toLowerCase();
  const slug = body.slug.toLowerCase();
  const moduleIds = body.moduleIds?.length ? body.moduleIds : businessType.defaultModuleIds;
  const modules = await Module.find({ _id: { $in: moduleIds }, status: 'active' });
  if (modules.length !== moduleIds.length) {
    throw notFoundError('One or more modules were not found');
  }

  let welcomeEmail = null;

  const result = await runIdempotentCommand({
    scope: platformScope(),
    operation: 'platform.tenants.onboard',
    key: idempotencyKey,
    body,
    statusCode: 201,
    async work(session) {
      if (await Tenant.findOne({ $or: [{ code }, { slug }] }).session(session)) {
        throw conflictError('Tenant code or slug already exists');
      }

      const email = normalizeEmail(body.owner.email);
      let owner = await User.findOne({ emailNormalized: email }).select('+passwordHash').session(session);
      let temporaryPassword = null;
      let existingAccount = false;

      if (owner?.status === USER_STATUS.SUSPENDED) {
        throw conflictError('The owner account is suspended');
      }

      if (!owner) {
        temporaryPassword = createTemporaryPassword();
        owner = (
          await User.create(
            [
              {
                name: body.owner.name,
                emailNormalized: email,
                phone: body.owner.phone,
                passwordHash: await hashPassword(temporaryPassword),
                status: USER_STATUS.ACTIVE,
              },
            ],
            { session },
          )
        )[0];
      } else if (!owner.passwordHash || owner.status !== USER_STATUS.ACTIVE) {
        temporaryPassword = createTemporaryPassword();
        owner.name = body.owner.name || owner.name;
        owner.phone = body.owner.phone || owner.phone;
        owner.passwordHash = await hashPassword(temporaryPassword);
        owner.status = USER_STATUS.ACTIVE;
        await owner.save({ session });
      } else {
        existingAccount = true;
      }

      const tenant = (
        await Tenant.create(
          [
            {
              name: body.name,
              code,
              slug,
              businessTypeId: businessType._id,
              ownerId: owner._id,
              status: TENANT_STATUS.ACTIVE,
            },
          ],
          { session },
        )
      )[0];

      const branch = (
        await Branch.create(
          [
            {
              tenantId: tenant._id,
              name: body.branch?.name || 'Main Branch',
              code: (body.branch?.code || 'main').toLowerCase(),
            },
          ],
          { session },
        )
      )[0];

      await TenantSettings.create([{ tenantId: tenant._id }], { session });

      const ownerRole = (
        await Role.create(
          [
            {
              tenantId: tenant._id,
              name: 'Owner',
              code: 'owner',
              permissions: [...OWNER_PERMISSIONS],
              isSystemRole: true,
            },
          ],
          { session },
        )
      )[0];

      await Role.create(
        [
          {
            tenantId: tenant._id,
            name: 'Cashier',
            code: 'cashier',
            permissions: [...CASHIER_PERMISSIONS],
            isSystemRole: true,
          },
        ],
        { session },
      );

      await TenantMembership.create(
        [
          {
            tenantId: tenant._id,
            userId: owner._id,
            roleId: ownerRole._id,
            allBranches: true,
            status: MEMBERSHIP_STATUS.ACTIVE,
          },
        ],
        { session },
      );

      if (modules.length) {
        await TenantModule.create(
          modules.map((moduleDoc) => ({
            tenantId: tenant._id,
            moduleId: moduleDoc._id,
            enabled: true,
          })),
          { session, ordered: true },
        );
      }

      await allocateSequence({
        tenantId: tenant._id,
        scope: 'tenant.onboard',
        session,
      });

      const response = {
        tenant: {
          id: String(tenant._id),
          name: tenant.name,
          code: tenant.code,
          slug: tenant.slug,
          status: tenant.status,
        },
        branch: {
          id: String(branch._id),
          name: branch.name,
          code: branch.code,
        },
        owner: {
          id: String(owner._id),
          email: owner.emailNormalized,
          name: owner.name,
        },
        credentialsEmailed: false,
      };

      welcomeEmail = {
        to: owner.emailNormalized,
        ownerName: owner.name,
        ownerEmail: owner.emailNormalized,
        ownerPhone: owner.phone || body.owner.phone || null,
        temporaryPassword,
        existingAccount,
        tenantName: tenant.name,
        tenantCode: tenant.code,
        tenantSlug: tenant.slug,
        tenantStatus: tenant.status,
        businessTypeName: businessType.name,
        branchName: branch.name,
        branchCode: branch.code,
        moduleNames: modules.map((moduleDoc) => moduleDoc.name),
        loginUrl: config.PUBLIC_APP_URL,
      };

      await writeAudit({
        scope: platformScope(),
        actorId: actor?.userId,
        actorType: 'platformAdmin',
        action: 'platform.tenants.onboard',
        resourceType: 'Tenant',
        resourceId: tenant._id,
        requestId,
        after: response,
        session,
      });

      await enqueueOutboxEvent({
        scope: tenantScope(tenant._id),
        eventType: 'tenant.onboarded',
        aggregateType: 'Tenant',
        aggregateId: tenant._id,
        payload: { tenantId: String(tenant._id), branchId: String(branch._id) },
        session,
      });

      return response;
    },
  });

  if (result.replay || !welcomeEmail?.to) {
    return result;
  }

  let delivered = false;
  try {
    const delivery = await sendTenantWelcomeEmail({
      config,
      logger,
      ...welcomeEmail,
    });
    delivered = delivery.delivered;
  } catch (error) {
    logger?.error(
      { event: 'platform.tenants.welcome_failed', to: welcomeEmail.to, err: { message: error.message } },
      'tenant welcome email failed',
    );
    if (config.isProduction) {
      throw error;
    }
  }

  result.data.credentialsEmailed = delivered;
  if (!config.isProduction && welcomeEmail.temporaryPassword && !delivered) {
    result.data.temporaryPassword = welcomeEmail.temporaryPassword;
  }

  return result;
}

export async function updateTenant({ tenantId, body, actor, requestId }) {
  return withTransaction(async (session) => {
    const tenant = await Tenant.findById(tenantId).session(session);
    if (!tenant) {
      throw notFoundError('Resource not found');
    }

    const before = publicTenant(tenant);
    if (body.slug) {
      const slug = body.slug.toLowerCase();
      const existing = await Tenant.findOne({ slug, _id: { $ne: tenant._id } }).session(session);
      if (existing) {
        throw conflictError('Tenant slug already exists');
      }
      tenant.slug = slug;
    }

    if (body.name) tenant.name = body.name;
    if (body.status) tenant.status = body.status;
    await tenant.save({ session });

    const after = publicTenant(tenant);
    await writeAudit({
      scope: platformScope(),
      actorId: actor?.userId,
      actorType: 'platformAdmin',
      action: 'platform.tenants.update',
      resourceType: 'Tenant',
      resourceId: tenant._id,
      requestId,
      before,
      after,
      session,
    });

    await enqueueOutboxEvent({
      scope: tenantScope(tenant._id),
      eventType: 'tenant.updated',
      aggregateType: 'Tenant',
      aggregateId: tenant._id,
      payload: { tenantId: String(tenant._id) },
      session,
    });

    return tenant;
  });
}

export async function suspendTenant({ tenantId, actor, requestId }) {
  return withTransaction(async (session) => {
    const tenant = await Tenant.findById(tenantId).session(session);
    if (!tenant) {
      throw notFoundError('Resource not found');
    }

    const before = { status: tenant.status };
    tenant.status = TENANT_STATUS.SUSPENDED;
    await tenant.save({ session });

    await writeAudit({
      scope: platformScope(),
      actorId: actor?.userId,
      actorType: 'platformAdmin',
      action: 'platform.tenants.suspend',
      resourceType: 'Tenant',
      resourceId: tenant._id,
      requestId,
      before,
      after: { status: tenant.status },
      session,
    });

    await enqueueOutboxEvent({
      scope: tenantScope(tenant._id),
      eventType: 'tenant.suspended',
      aggregateType: 'Tenant',
      aggregateId: tenant._id,
      payload: { tenantId: String(tenant._id) },
      session,
    });

    return tenant;
  });
}

function publicPlatformAdmin(user, platformAdmin) {
  return {
    id: String(platformAdmin._id),
    userId: String(user._id),
    name: user.name,
    email: user.emailNormalized,
    status: platformAdmin.status,
  };
}

export async function createPlatformAdmin({ body, actor, requestId }) {
  const emailNormalized = normalizeEmail(body.email);

  return withTransaction(async (session) => {
    const existingUser = await User.findOne({ emailNormalized }).session(session);
    if (existingUser) {
      const existingAdmin = await PlatformAdmin.findOne({ userId: existingUser._id }).session(session);
      if (existingAdmin) {
        throw conflictError('Platform admin already exists');
      }
      throw conflictError('A user with this email already exists');
    }

    const [user] = await User.create(
      [
        {
          name: body.name || 'Platform Admin',
          emailNormalized,
          passwordHash: await hashPassword(body.password),
          status: USER_STATUS.ACTIVE,
        },
      ],
      { session },
    );

    const [platformAdmin] = await PlatformAdmin.create(
      [
        {
          userId: user._id,
          permissions: [...PLATFORM_PERMISSIONS],
          status: 'active',
          mfaRequired: true,
        },
      ],
      { session },
    );

    await writeAudit({
      scope: platformScope(),
      actorId: actor?.userId,
      actorType: 'platformAdmin',
      action: 'platform.admins.create',
      resourceType: 'PlatformAdmin',
      resourceId: platformAdmin._id,
      requestId,
      after: { email: emailNormalized, userId: String(user._id) },
      session,
    });

    return publicPlatformAdmin(user, platformAdmin);
  });
}

export async function seedPlatformAdmin({ email, password, name }) {
  const emailNormalized = normalizeEmail(email);
  let user = await User.findOne({ emailNormalized }).select('+passwordHash');

  if (!user) {
    user = await User.create({
      name: name || 'Platform Admin',
      emailNormalized,
      passwordHash: await hashPassword(password),
      status: USER_STATUS.ACTIVE,
    });
  }

  const existing = await PlatformAdmin.findOne({ userId: user._id });
  if (existing) {
    return { user, platformAdmin: existing, created: false };
  }

  const platformAdmin = await PlatformAdmin.create({
    userId: user._id,
    permissions: [...PLATFORM_PERMISSIONS],
    status: 'active',
    mfaRequired: true,
  });

  return { user, platformAdmin, created: true };
}

export { publicBusinessType, publicModule, publicTenant };
