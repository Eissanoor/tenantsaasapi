import mongoose from 'mongoose';
import {
  CASHIER_PERMISSIONS,
  OWNER_PERMISSIONS,
  PLATFORM_PERMISSIONS,
} from '../../constants/permissions.js';
import { MEMBERSHIP_STATUS, TENANT_STATUS, USER_STATUS } from '../../constants/auth.js';
import { conflictError, notFoundError } from '../../core/errors/AppError.js';
import { hashPassword, normalizeEmail } from '../../utils/crypto.js';
import { User } from '../auth/user.model.js';
import { PlatformAdmin } from '../auth/platformAdmin.model.js';
import { createInvitationToken } from '../auth/auth.service.js';
import { BusinessType } from './businessType.model.js';
import { Module } from './module.model.js';
import { Tenant } from './tenant.model.js';
import { Branch } from './branch.model.js';
import { TenantSettings } from './tenantSettings.model.js';
import { TenantModule } from './tenantModule.model.js';
import { Role } from '../access/role.model.js';
import { TenantMembership } from '../access/tenantMembership.model.js';

function exposeInvitation(config, token) {
  return config.isProduction ? undefined : token;
}

export async function createBusinessType(body) {
  const existing = await BusinessType.findOne({ code: body.code.toLowerCase() });
  if (existing) {
    throw conflictError('Business type code already exists');
  }

  return BusinessType.create({
    name: body.name,
    code: body.code.toLowerCase(),
    description: body.description,
    defaultModuleIds: body.defaultModuleIds || [],
  });
}

export async function listBusinessTypes() {
  return BusinessType.find({}).sort({ name: 1 }).lean();
}

export async function createModule(body) {
  const existing = await Module.findOne({ code: body.code.toLowerCase() });
  if (existing) {
    throw conflictError('Module code already exists');
  }

  return Module.create({
    name: body.name,
    code: body.code.toLowerCase(),
    permissions: body.permissions || [],
    dependencyIds: body.dependencyIds || [],
  });
}

export async function listModules() {
  return Module.find({}).sort({ name: 1 }).lean();
}

export async function listTenants() {
  return Tenant.find({}).sort({ createdAt: -1 }).lean();
}

export async function onboardTenant({ config, body }) {
  const businessType = await BusinessType.findById(body.businessTypeId);
  if (!businessType || businessType.status !== 'active') {
    throw notFoundError('Business type not found');
  }

  const code = body.code.toLowerCase();
  const slug = body.slug.toLowerCase();
  if (await Tenant.findOne({ $or: [{ code }, { slug }] })) {
    throw conflictError('Tenant code or slug already exists');
  }

  const moduleIds = body.moduleIds?.length ? body.moduleIds : businessType.defaultModuleIds;
  const modules = await Module.find({ _id: { $in: moduleIds }, status: 'active' });
  if (modules.length !== moduleIds.length) {
    throw notFoundError('One or more modules were not found');
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const email = normalizeEmail(body.owner.email);
      let owner = await User.findOne({ emailNormalized: email }).session(session);
      if (!owner) {
        owner = (
          await User.create(
            [
              {
                name: body.owner.name,
                emailNormalized: email,
                phone: body.owner.phone,
                status: USER_STATUS.INVITED,
              },
            ],
            { session },
          )
        )[0];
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

      const invitation = await createInvitationToken(config);
      await TenantMembership.create(
        [
          {
            tenantId: tenant._id,
            userId: owner._id,
            roleId: ownerRole._id,
            allBranches: true,
            status: MEMBERSHIP_STATUS.INVITED,
            invitationTokenHash: invitation.tokenHash,
            invitationExpiresAt: invitation.expiresAt,
          },
        ],
        { session },
      );

      await TenantModule.create(
        modules.map((moduleDoc) => ({
          tenantId: tenant._id,
          moduleId: moduleDoc._id,
          enabled: true,
        })),
        { session },
      );

      result = {
        tenant,
        branch,
        owner,
        invitationToken: exposeInvitation(config, invitation.rawToken),
      };
    });
  } finally {
    await session.endSession();
  }

  return {
    tenant: {
      id: String(result.tenant._id),
      name: result.tenant.name,
      code: result.tenant.code,
      slug: result.tenant.slug,
      status: result.tenant.status,
    },
    branch: {
      id: String(result.branch._id),
      name: result.branch.name,
      code: result.branch.code,
    },
    owner: {
      id: String(result.owner._id),
      email: result.owner.emailNormalized,
    },
    invitationToken: result.invitationToken,
  };
}

export async function suspendTenant(tenantId) {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) {
    throw notFoundError('Resource not found');
  }
  tenant.status = TENANT_STATUS.SUSPENDED;
  await tenant.save();
  return tenant;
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
