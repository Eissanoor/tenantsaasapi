import { MEMBERSHIP_STATUS, USER_STATUS } from '../../constants/auth.js';
import { isAllowedPermission, TENANT_PERMISSIONS } from '../../constants/permissions.js';
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '../../core/errors/AppError.js';
import { listModelPage } from '../../core/query/listPage.js';
import { withTransaction } from '../../core/transaction/transactionManager.js';
import { tenantFilter } from '../../core/repository/scopedQuery.js';
import { createTemporaryPassword, hashPassword, normalizeEmail } from '../../utils/crypto.js';
import { User } from '../auth/user.model.js';
import { sendMemberInviteEmail } from '../auth/mail.service.js';
import { Branch } from './branch.model.js';
import { TenantSettings } from './tenantSettings.model.js';
import { Tenant } from './tenant.model.js';
import { Role } from '../access/role.model.js';
import { TenantMembership } from '../access/tenantMembership.model.js';
import {
  branchRepository,
  membershipRepository,
  roleRepository,
  settingsRepository,
} from '../reliability/repositories.js';
import { runIdempotentCommand } from '../reliability/command.service.js';
import { writeAudit } from '../reliability/audit.service.js';
import { allocateSequence } from '../reliability/counter.service.js';
import { enqueueOutboxEvent } from '../reliability/outbox.service.js';
import { tenantScope } from '../reliability/scope.js';

function publicBranch(branch) {
  return {
    id: String(branch._id),
    name: branch.name,
    code: branch.code,
    address: branch.address || null,
    phone: branch.phone || null,
    status: branch.status,
  };
}

function publicRole(role) {
  return {
    id: String(role._id),
    name: role.name,
    code: role.code,
    permissions: role.permissions,
    isSystemRole: role.isSystemRole,
    status: role.status,
  };
}

function actorFrom(tenantContext) {
  return {
    userId: tenantContext.membership.userId,
    actorType: 'user',
  };
}

function assertGrantablePermissions(actorPermissions, requested) {
  const unique = [...new Set(requested)];
  for (const code of unique) {
    if (!isAllowedPermission(code) || !TENANT_PERMISSIONS.includes(code)) {
      throw validationError([{ field: 'permissions', message: `Unknown permission ${code}` }]);
    }
    if (!actorPermissions.includes(code)) {
      throw forbiddenError('You cannot grant a permission you do not have');
    }
  }
  return unique;
}

async function countActiveOwners(tenantId) {
  const ownerRole = await Role.findOne({ tenantId, code: 'owner', status: 'active' });
  if (!ownerRole) {
    return 0;
  }

  return membershipRepository.count(tenantId, {
    roleId: ownerRole._id,
    status: MEMBERSHIP_STATUS.ACTIVE,
  });
}

async function assertBranchIdsBelongToTenant(tenantId, branchIds) {
  if (!branchIds.length) {
    return;
  }

  const count = await branchRepository.count(tenantId, {
    _id: { $in: branchIds },
    status: 'active',
  });

  if (count !== branchIds.length) {
    throw notFoundError('Resource not found');
  }
}

export async function listBranches(tenantContext, query, secret) {
  const extra = { status: 'active' };
  if (!tenantContext.membership.allBranches) {
    extra._id = { $in: tenantContext.membership.branchIds };
  }

  return listModelPage({
    model: Branch,
    baseFilter: tenantFilter(tenantContext.tenant._id, extra),
    query,
    secret,
    scopeKey: `${tenantContext.tenant._id}:branches`,
    allowedSorts: ['name', 'createdAt'],
    allowedFilters: ['status'],
    mapItem: publicBranch,
  });
}

export async function getBranch(tenantContext, branchId) {
  const branch = await branchRepository.findById(tenantContext.tenant._id, branchId);
  const allowed =
    tenantContext.membership.allBranches ||
    tenantContext.membership.branchIds.some((id) => String(id) === String(branchId));

  if (!allowed) {
    throw notFoundError('Resource not found');
  }

  return publicBranch(branch);
}

export async function createBranch({ tenantContext, body, requestId, idempotencyKey }) {
  return runIdempotentCommand({
    scope: tenantScope(tenantContext.tenant._id),
    operation: 'tenant.branches.create',
    key: idempotencyKey,
    body,
    async work(session) {
      const existing = await Branch.findOne(
        tenantFilter(tenantContext.tenant._id, { code: body.code.toLowerCase() }),
      ).session(session);
      if (existing) {
        throw conflictError('Branch code already exists');
      }

      const branch = await branchRepository.create(
        tenantContext.tenant._id,
        {
          name: body.name,
          code: body.code.toLowerCase(),
          address: body.address,
          phone: body.phone,
        },
        session,
      );

      await allocateSequence({
        tenantId: tenantContext.tenant._id,
        scope: 'branch',
        session,
      });

      const response = publicBranch(branch);
      await writeAudit({
        scope: tenantScope(tenantContext.tenant._id),
        actorId: actorFrom(tenantContext).userId,
        actorType: 'user',
        action: 'tenant.branches.create',
        resourceType: 'Branch',
        resourceId: branch._id,
        branchId: branch._id,
        requestId,
        after: response,
        session,
      });
      await enqueueOutboxEvent({
        scope: tenantScope(tenantContext.tenant._id),
        eventType: 'branch.created',
        aggregateType: 'Branch',
        aggregateId: branch._id,
        payload: { branchId: String(branch._id) },
        session,
      });
      return response;
    },
  });
}

export async function updateBranch({ tenantContext, branchId, body, requestId }) {
  return withTransaction(async (session) => {
    const current = await branchRepository.findById(tenantContext.tenant._id, branchId, { session });
    const updated = await branchRepository.updateById(
      tenantContext.tenant._id,
      branchId,
      {
        ...(body.name ? { name: body.name } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.status ? { status: body.status } : {}),
      },
      session,
    );

    const response = publicBranch(updated);
    await writeAudit({
      scope: tenantScope(tenantContext.tenant._id),
      actorId: actorFrom(tenantContext).userId,
      actorType: 'user',
      action: 'tenant.branches.update',
      resourceType: 'Branch',
      resourceId: branchId,
      branchId,
      requestId,
      before: publicBranch(current),
      after: response,
      session,
    });
    await enqueueOutboxEvent({
      scope: tenantScope(tenantContext.tenant._id),
      eventType: 'branch.updated',
      aggregateType: 'Branch',
      aggregateId: branchId,
      payload: { tenantId: String(tenantContext.tenant._id), branchId: String(branchId) },
      session,
    });
    return response;
  });
}

export async function listRoles(tenantContext, query, secret) {
  return listModelPage({
    model: Role,
    baseFilter: tenantFilter(tenantContext.tenant._id),
    query,
    secret,
    scopeKey: `${tenantContext.tenant._id}:roles`,
    allowedSorts: ['name', 'createdAt'],
    allowedFilters: ['status'],
    mapItem: publicRole,
  });
}

export async function createRole({ tenantContext, body, requestId, idempotencyKey }) {
  const permissions = assertGrantablePermissions(tenantContext.permissions, body.permissions || []);

  return runIdempotentCommand({
    scope: tenantScope(tenantContext.tenant._id),
    operation: 'tenant.roles.create',
    key: idempotencyKey,
    body,
    async work(session) {
      const existing = await Role.findOne(
        tenantFilter(tenantContext.tenant._id, { code: body.code.toLowerCase() }),
      ).session(session);
      if (existing) {
        throw conflictError('Role code already exists');
      }

      const role = await roleRepository.create(
        tenantContext.tenant._id,
        {
          name: body.name,
          code: body.code.toLowerCase(),
          permissions,
          isSystemRole: false,
        },
        session,
      );

      const response = publicRole(role);
      await writeAudit({
        scope: tenantScope(tenantContext.tenant._id),
        actorId: actorFrom(tenantContext).userId,
        actorType: 'user',
        action: 'tenant.roles.create',
        resourceType: 'Role',
        resourceId: role._id,
        requestId,
        after: response,
        session,
      });
      await enqueueOutboxEvent({
        scope: tenantScope(tenantContext.tenant._id),
        eventType: 'role.created',
        aggregateType: 'Role',
        aggregateId: role._id,
        payload: { roleId: String(role._id) },
        session,
      });
      return response;
    },
  });
}

export async function updateRole({ tenantContext, roleId, body, requestId }) {
  return withTransaction(async (session) => {
    const role = await Role.findOne(tenantFilter(tenantContext.tenant._id, { _id: roleId })).session(session);
    if (!role) {
      throw notFoundError('Resource not found');
    }

    if (String(role._id) === String(tenantContext.membership.roleId)) {
      throw forbiddenError('You cannot change your own role');
    }

    if (role.isSystemRole && role.code === 'owner') {
      throw forbiddenError('The owner role cannot be modified');
    }

    const before = publicRole(role);
    if (body.permissions) {
      role.permissions = assertGrantablePermissions(tenantContext.permissions, body.permissions);
    }
    if (body.name) role.name = body.name;
    if (body.status) role.status = body.status;
    await role.save({ session });

    const response = publicRole(role);
    await writeAudit({
      scope: tenantScope(tenantContext.tenant._id),
      actorId: actorFrom(tenantContext).userId,
      actorType: 'user',
      action: 'tenant.roles.update',
      resourceType: 'Role',
      resourceId: role._id,
      requestId,
      before,
      after: response,
      session,
    });
    await enqueueOutboxEvent({
      scope: tenantScope(tenantContext.tenant._id),
      eventType: 'role.updated',
      aggregateType: 'Role',
      aggregateId: role._id,
      payload: { tenantId: String(tenantContext.tenant._id), roleId: String(role._id) },
      session,
    });
    return response;
  });
}

export async function listMemberships(tenantContext, query, secret) {
  const page = await listModelPage({
    model: TenantMembership,
    baseFilter: tenantFilter(tenantContext.tenant._id),
    query,
    secret,
    scopeKey: `${tenantContext.tenant._id}:memberships`,
    allowedSorts: ['-createdAt', 'createdAt'],
    allowedFilters: ['status'],
    searchFields: ['status'],
  });

  const memberships = page.items;
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } }).lean();
  const roles = await membershipRepository.populateScoped(tenantContext.tenant._id, memberships, {
    path: 'roleId',
    model: Role,
    select: 'name code permissions isSystemRole status',
  });
  const userMap = new Map(users.map((user) => [String(user._id), user]));

  return {
    items: memberships.map((membership, index) => ({
      id: String(membership._id),
      status: membership.status,
      allBranches: membership.allBranches,
      branchIds: membership.branchIds.map(String),
      user: userMap.get(String(membership.userId))
        ? {
            id: String(membership.userId),
            name: userMap.get(String(membership.userId)).name,
            email: userMap.get(String(membership.userId)).emailNormalized,
          }
        : null,
      role: roles[index].roleId ? publicRole(roles[index].roleId) : null,
    })),
    meta: page.meta,
  };
}

export async function inviteMembership({
  config,
  logger,
  tenantContext,
  body,
  requestId,
  idempotencyKey,
}) {
  let inviteEmail = null;

  const result = await runIdempotentCommand({
    scope: tenantScope(tenantContext.tenant._id),
    operation: 'tenant.memberships.invite',
    key: idempotencyKey,
    body,
    async work(session) {
      const role = await Role.findOne(
        tenantFilter(tenantContext.tenant._id, { _id: body.roleId, status: 'active' }),
      ).session(session);
      if (!role) {
        throw notFoundError('Resource not found');
      }

      assertGrantablePermissions(tenantContext.permissions, role.permissions);

      if (role.code === 'owner' && tenantContext.role.code !== 'owner') {
        throw forbiddenError('Only an owner can invite another owner');
      }

      const allBranches = Boolean(body.allBranches);
      const branchIds = allBranches ? [] : body.branchIds || [];
      if (!allBranches && branchIds.length === 0) {
        throw validationError([{ field: 'branchIds', message: 'Select at least one branch' }]);
      }
      await assertBranchIdsBelongToTenant(tenantContext.tenant._id, branchIds);

      const email = normalizeEmail(body.email);
      let user = await User.findOne({ emailNormalized: email }).select('+passwordHash').session(session);
      let temporaryPassword = null;
      let existingAccount = false;

      if (user?.status === USER_STATUS.SUSPENDED) {
        throw conflictError('This account is suspended');
      }

      if (!user) {
        temporaryPassword = createTemporaryPassword();
        user = (
          await User.create(
            [
              {
                name: body.name || email,
                emailNormalized: email,
                passwordHash: await hashPassword(temporaryPassword),
                status: USER_STATUS.ACTIVE,
              },
            ],
            { session },
          )
        )[0];
      } else if (!user.passwordHash || user.status !== USER_STATUS.ACTIVE) {
        temporaryPassword = createTemporaryPassword();
        user.name = body.name || user.name;
        user.passwordHash = await hashPassword(temporaryPassword);
        user.status = USER_STATUS.ACTIVE;
        await user.save({ session });
      } else {
        existingAccount = true;
      }

      const existing = await TenantMembership.findOne(
        tenantFilter(tenantContext.tenant._id, { userId: user._id }),
      ).session(session);
      if (existing) {
        throw conflictError('This user already has a membership in the tenant');
      }

      const membership = (
        await TenantMembership.create(
          [
            {
              tenantId: tenantContext.tenant._id,
              userId: user._id,
              roleId: role._id,
              allBranches,
              branchIds,
              status: MEMBERSHIP_STATUS.ACTIVE,
            },
          ],
          { session },
        )
      )[0];

      const branchDocs = allBranches
        ? await Branch.find(tenantFilter(tenantContext.tenant._id, { status: 'active' })).session(session)
        : await Branch.find(
            tenantFilter(tenantContext.tenant._id, { _id: { $in: branchIds }, status: 'active' }),
          ).session(session);

      const response = {
        membership: {
          id: String(membership._id),
          status: membership.status,
          userId: String(user._id),
          email,
          name: user.name,
          role: {
            id: String(role._id),
            name: role.name,
            code: role.code,
          },
          allBranches,
          branches: branchDocs.map((branch) => ({
            id: String(branch._id),
            name: branch.name,
            code: branch.code,
          })),
        },
        credentialsEmailed: false,
      };

      inviteEmail = {
        to: email,
        memberName: user.name,
        memberEmail: email,
        temporaryPassword,
        existingAccount,
        tenantName: tenantContext.tenant.name,
        tenantCode: tenantContext.tenant.code,
        roleName: role.name,
        roleCode: role.code,
        allBranches,
        branchNames: branchDocs.map((branch) => `${branch.name} (${branch.code})`),
        loginUrl: config.PUBLIC_APP_URL,
      };

      await writeAudit({
        scope: tenantScope(tenantContext.tenant._id),
        actorId: actorFrom(tenantContext).userId,
        actorType: 'user',
        action: 'tenant.memberships.invite',
        resourceType: 'TenantMembership',
        resourceId: membership._id,
        requestId,
        after: response,
        session,
      });
      await enqueueOutboxEvent({
        scope: tenantScope(tenantContext.tenant._id),
        eventType: 'membership.invited',
        aggregateType: 'TenantMembership',
        aggregateId: membership._id,
        payload: { membershipId: String(membership._id), userId: String(user._id) },
        session,
      });

      return response;
    },
  });

  if (result.replay || !inviteEmail?.to) {
    return result;
  }

  let delivered = false;
  try {
    const delivery = await sendMemberInviteEmail({
      config,
      logger,
      ...inviteEmail,
    });
    delivered = delivery.delivered;
  } catch (error) {
    logger?.error(
      { event: 'tenant.memberships.invite_failed', to: inviteEmail.to, err: { message: error.message } },
      'member invitation email failed',
    );
    if (config.isProduction) {
      throw error;
    }
  }

  result.data.credentialsEmailed = delivered;
  if (!config.isProduction && inviteEmail.temporaryPassword && !delivered) {
    result.data.temporaryPassword = inviteEmail.temporaryPassword;
  }

  return result;
}

export async function updateMembership({ tenantContext, membershipId, body, requestId }) {
  return withTransaction(async (session) => {
    const membership = await TenantMembership.findOne(
      tenantFilter(tenantContext.tenant._id, { _id: membershipId }),
    ).session(session);
    if (!membership) {
      throw notFoundError('Resource not found');
    }

    if (String(membership.userId) === String(tenantContext.membership.userId)) {
      throw forbiddenError('You cannot change your own membership');
    }

    const currentRole = await Role.findOne(
      tenantFilter(tenantContext.tenant._id, { _id: membership.roleId }),
    ).session(session);

    if (body.roleId) {
      const nextRole = await Role.findOne(
        tenantFilter(tenantContext.tenant._id, { _id: body.roleId, status: 'active' }),
      ).session(session);
      if (!nextRole) {
        throw notFoundError('Resource not found');
      }
      assertGrantablePermissions(tenantContext.permissions, nextRole.permissions);
      if (nextRole.code === 'owner' && tenantContext.role.code !== 'owner') {
        throw forbiddenError('Only an owner can assign the owner role');
      }
      if (currentRole?.code === 'owner' && nextRole.code !== 'owner') {
        const owners = await countActiveOwners(tenantContext.tenant._id);
        if (owners <= 1 && membership.status === MEMBERSHIP_STATUS.ACTIVE) {
          throw conflictError('The last owner cannot be removed');
        }
      }
      membership.roleId = nextRole._id;
    }

    if (body.status === MEMBERSHIP_STATUS.SUSPENDED) {
      if (currentRole?.code === 'owner') {
        const owners = await countActiveOwners(tenantContext.tenant._id);
        if (owners <= 1 && membership.status === MEMBERSHIP_STATUS.ACTIVE) {
          throw conflictError('The last owner cannot be suspended');
        }
      }
      membership.status = MEMBERSHIP_STATUS.SUSPENDED;
    }

    if (body.status === MEMBERSHIP_STATUS.ACTIVE && membership.status === MEMBERSHIP_STATUS.SUSPENDED) {
      membership.status = MEMBERSHIP_STATUS.ACTIVE;
    }

    if (body.allBranches !== undefined) {
      membership.allBranches = Boolean(body.allBranches);
    }

    if (body.branchIds) {
      await assertBranchIdsBelongToTenant(tenantContext.tenant._id, body.branchIds);
      membership.branchIds = body.branchIds;
    }

    membership.authVersion += 1;
    await membership.save({ session });

    const response = {
      id: String(membership._id),
      status: membership.status,
      authVersion: membership.authVersion,
    };

    await writeAudit({
      scope: tenantScope(tenantContext.tenant._id),
      actorId: actorFrom(tenantContext).userId,
      actorType: 'user',
      action: 'tenant.memberships.update',
      resourceType: 'TenantMembership',
      resourceId: membership._id,
      requestId,
      after: response,
      session,
    });

    await enqueueOutboxEvent({
      scope: tenantScope(tenantContext.tenant._id),
      eventType: 'membership.updated',
      aggregateType: 'TenantMembership',
      aggregateId: membership._id,
      payload: {
        tenantId: String(tenantContext.tenant._id),
        membershipId: String(membership._id),
        userId: String(membership.userId),
      },
      session,
    });

    return response;
  });
}

export async function getSettings(tenantContext) {
  const settings = await settingsRepository.find(tenantContext.tenant._id, { limit: 1 });
  if (!settings[0]) {
    throw notFoundError('Resource not found');
  }

  return {
    currency: settings[0].currency,
    timezone: settings[0].timezone,
    language: settings[0].language,
    invoiceSettings: settings[0].invoiceSettings,
    businessSettings: settings[0].businessSettings,
    version: settings[0].version,
  };
}

export async function updateSettings({ tenantContext, body, requestId }) {
  return withTransaction(async (session) => {
    const settings = await TenantSettings.findOne(tenantFilter(tenantContext.tenant._id)).session(session);
    if (!settings) {
      throw notFoundError('Resource not found');
    }

    if (body.version !== undefined && body.version !== settings.version) {
      throw conflictError('Settings were updated by another request');
    }

    const before = {
      currency: settings.currency,
      timezone: settings.timezone,
      language: settings.language,
      version: settings.version,
    };

    if (body.currency) settings.currency = body.currency;
    if (body.timezone) settings.timezone = body.timezone;
    if (body.language) settings.language = body.language;
    if (body.invoiceSettings) settings.invoiceSettings = body.invoiceSettings;
    if (body.businessSettings) settings.businessSettings = body.businessSettings;
    settings.version += 1;
    await settings.save({ session });

    await Tenant.updateOne({ _id: tenantContext.tenant._id }, { $inc: { settingsVersion: 1 } }, { session });

    const response = {
      currency: settings.currency,
      timezone: settings.timezone,
      language: settings.language,
      invoiceSettings: settings.invoiceSettings,
      businessSettings: settings.businessSettings,
      version: settings.version,
    };
    await writeAudit({
      scope: tenantScope(tenantContext.tenant._id),
      actorId: actorFrom(tenantContext).userId,
      actorType: 'user',
      action: 'tenant.settings.update',
      resourceType: 'TenantSettings',
      resourceId: settings._id,
      requestId,
      before,
      after: { version: settings.version },
      session,
    });
    await enqueueOutboxEvent({
      scope: tenantScope(tenantContext.tenant._id),
      eventType: 'settings.updated',
      aggregateType: 'TenantSettings',
      aggregateId: settings._id,
      payload: { version: settings.version },
      session,
    });

    return response;
  });
}
