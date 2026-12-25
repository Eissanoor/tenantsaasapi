import { MEMBERSHIP_STATUS, USER_STATUS } from '../../constants/auth.js';
import { isAllowedPermission, TENANT_PERMISSIONS } from '../../constants/permissions.js';
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '../../core/errors/AppError.js';
import { tenantFilter } from '../../core/repository/scopedQuery.js';
import { normalizeEmail } from '../../utils/crypto.js';
import { User } from '../auth/user.model.js';
import { createInvitationToken } from '../auth/auth.service.js';
import { Branch } from './branch.model.js';
import { TenantSettings } from './tenantSettings.model.js';
import { Tenant } from './tenant.model.js';
import { Role } from '../access/role.model.js';
import { TenantMembership } from '../access/tenantMembership.model.js';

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

  return TenantMembership.countDocuments({
    tenantId,
    roleId: ownerRole._id,
    status: MEMBERSHIP_STATUS.ACTIVE,
  });
}

async function assertBranchIdsBelongToTenant(tenantId, branchIds) {
  if (!branchIds.length) {
    return;
  }

  const count = await Branch.countDocuments({
    tenantId,
    _id: { $in: branchIds },
    status: 'active',
  });

  if (count !== branchIds.length) {
    throw notFoundError('Resource not found');
  }
}

export async function listBranches(tenantContext) {
  const filter = tenantFilter(tenantContext.tenant._id, { status: 'active' });
  if (!tenantContext.membership.allBranches) {
    filter._id = { $in: tenantContext.membership.branchIds };
  }

  const branches = await Branch.find(filter).sort({ name: 1 }).limit(100).lean();
  return branches.map(publicBranch);
}

export async function getBranch(tenantContext, branchId) {
  const branch = await Branch.findOne(tenantFilter(tenantContext.tenant._id, { _id: branchId }));
  if (!branch) {
    throw notFoundError('Resource not found');
  }

  const allowed =
    tenantContext.membership.allBranches ||
    tenantContext.membership.branchIds.some((id) => String(id) === String(branchId));

  if (!allowed) {
    throw notFoundError('Resource not found');
  }

  return publicBranch(branch);
}

export async function createBranch(tenantContext, body) {
  const existing = await Branch.findOne(
    tenantFilter(tenantContext.tenant._id, { code: body.code.toLowerCase() }),
  );
  if (existing) {
    throw conflictError('Branch code already exists');
  }

  const branch = await Branch.create({
    tenantId: tenantContext.tenant._id,
    name: body.name,
    code: body.code.toLowerCase(),
    address: body.address,
    phone: body.phone,
  });

  return publicBranch(branch);
}

export async function updateBranch(tenantContext, branchId, body) {
  const branch = await Branch.findOne(tenantFilter(tenantContext.tenant._id, { _id: branchId }));
  if (!branch) {
    throw notFoundError('Resource not found');
  }

  if (body.name) branch.name = body.name;
  if (body.address !== undefined) branch.address = body.address;
  if (body.phone !== undefined) branch.phone = body.phone;
  if (body.status) branch.status = body.status;
  await branch.save();
  return publicBranch(branch);
}

export async function listRoles(tenantContext) {
  const roles = await Role.find(tenantFilter(tenantContext.tenant._id)).sort({ name: 1 }).limit(100).lean();
  return roles.map(publicRole);
}

export async function createRole(tenantContext, body) {
  const permissions = assertGrantablePermissions(tenantContext.permissions, body.permissions || []);
  const existing = await Role.findOne(
    tenantFilter(tenantContext.tenant._id, { code: body.code.toLowerCase() }),
  );
  if (existing) {
    throw conflictError('Role code already exists');
  }

  const role = await Role.create({
    tenantId: tenantContext.tenant._id,
    name: body.name,
    code: body.code.toLowerCase(),
    permissions,
    isSystemRole: false,
  });

  return publicRole(role);
}

export async function updateRole(tenantContext, roleId, body) {
  const role = await Role.findOne(tenantFilter(tenantContext.tenant._id, { _id: roleId }));
  if (!role) {
    throw notFoundError('Resource not found');
  }

  if (String(role._id) === String(tenantContext.membership.roleId)) {
    throw forbiddenError('You cannot change your own role');
  }

  if (role.isSystemRole && role.code === 'owner') {
    throw forbiddenError('The owner role cannot be modified');
  }

  if (body.permissions) {
    role.permissions = assertGrantablePermissions(tenantContext.permissions, body.permissions);
  }
  if (body.name) role.name = body.name;
  if (body.status) role.status = body.status;
  await role.save();
  return publicRole(role);
}

export async function listMemberships(tenantContext) {
  const memberships = await TenantMembership.find(tenantFilter(tenantContext.tenant._id))
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } }).lean();
  const roles = await Role.find(
    tenantFilter(tenantContext.tenant._id, { _id: { $in: memberships.map((item) => item.roleId) } }),
  ).lean();
  const userMap = new Map(users.map((user) => [String(user._id), user]));
  const roleMap = new Map(roles.map((role) => [String(role._id), role]));

  return memberships.map((membership) => ({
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
    role: roleMap.get(String(membership.roleId))
      ? publicRole(roleMap.get(String(membership.roleId)))
      : null,
  }));
}

export async function inviteMembership({ config, tenantContext, body }) {
  const role = await Role.findOne(
    tenantFilter(tenantContext.tenant._id, { _id: body.roleId, status: 'active' }),
  );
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
  let user = await User.findOne({ emailNormalized: email });
  if (!user) {
    user = await User.create({
      name: body.name || email,
      emailNormalized: email,
      status: USER_STATUS.INVITED,
    });
  }

  const existing = await TenantMembership.findOne(
    tenantFilter(tenantContext.tenant._id, { userId: user._id }),
  );
  if (existing) {
    throw conflictError('This user already has a membership in the tenant');
  }

  const invitation = await createInvitationToken(config);
  const membership = await TenantMembership.create({
    tenantId: tenantContext.tenant._id,
    userId: user._id,
    roleId: role._id,
    allBranches,
    branchIds,
    status: MEMBERSHIP_STATUS.INVITED,
    invitationTokenHash: invitation.tokenHash,
    invitationExpiresAt: invitation.expiresAt,
  });

  return {
    membership: {
      id: String(membership._id),
      status: membership.status,
      userId: String(user._id),
      email,
    },
    invitationToken: config.isProduction ? undefined : invitation.rawToken,
  };
}

export async function updateMembership(tenantContext, membershipId, body) {
  const membership = await TenantMembership.findOne(
    tenantFilter(tenantContext.tenant._id, { _id: membershipId }),
  );
  if (!membership) {
    throw notFoundError('Resource not found');
  }

  if (String(membership.userId) === String(tenantContext.membership.userId)) {
    throw forbiddenError('You cannot change your own membership');
  }

  const currentRole = await Role.findOne(
    tenantFilter(tenantContext.tenant._id, { _id: membership.roleId }),
  );

  if (body.roleId) {
    const nextRole = await Role.findOne(
      tenantFilter(tenantContext.tenant._id, { _id: body.roleId, status: 'active' }),
    );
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
  await membership.save();

  return { id: String(membership._id), status: membership.status, authVersion: membership.authVersion };
}

export async function getSettings(tenantContext) {
  const settings = await TenantSettings.findOne(tenantFilter(tenantContext.tenant._id)).lean();
  if (!settings) {
    throw notFoundError('Resource not found');
  }

  return {
    currency: settings.currency,
    timezone: settings.timezone,
    language: settings.language,
    invoiceSettings: settings.invoiceSettings,
    businessSettings: settings.businessSettings,
    version: settings.version,
  };
}

export async function updateSettings(tenantContext, body) {
  const settings = await TenantSettings.findOne(tenantFilter(tenantContext.tenant._id));
  if (!settings) {
    throw notFoundError('Resource not found');
  }

  if (body.version !== undefined && body.version !== settings.version) {
    throw conflictError('Settings were updated by another request');
  }

  if (body.currency) settings.currency = body.currency;
  if (body.timezone) settings.timezone = body.timezone;
  if (body.language) settings.language = body.language;
  if (body.invoiceSettings) settings.invoiceSettings = body.invoiceSettings;
  if (body.businessSettings) settings.businessSettings = body.businessSettings;
  settings.version += 1;
  await settings.save();

  await Tenant.updateOne({ _id: tenantContext.tenant._id }, { $inc: { settingsVersion: 1 } });

  return getSettings(tenantContext);
}
