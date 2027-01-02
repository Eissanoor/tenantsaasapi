import { HEADER_BRANCH, HEADER_TENANT, MEMBERSHIP_STATUS, TENANT_STATUS, USER_STATUS } from '../../constants/auth.js';
import { forbiddenError, notFoundError, unauthorizedError } from '../../core/errors/AppError.js';
import { User } from './user.model.js';
import { PlatformAdmin } from './platformAdmin.model.js';
import { Tenant } from '../tenants/tenant.model.js';
import { Branch } from '../tenants/branch.model.js';
import { TenantMembership } from '../access/tenantMembership.model.js';
import { Role } from '../access/role.model.js';
import { TenantSettings } from '../tenants/tenantSettings.model.js';
import { listEnabledModules } from '../saas/entitlement.service.js';
import { hasActiveSession } from './token.service.js';

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.emailNormalized,
    status: user.status,
    mfaEnabled: Boolean(user.mfaEnabled),
  };
}

export async function loadAuthContext({ config, payload }) {
  const user = await User.findById(payload.sub);
  if (!user || user.status !== USER_STATUS.ACTIVE || user.authVersion !== payload.pav) {
    throw unauthorizedError('Session is no longer valid');
  }

  const sessionActive = await hasActiveSession({ userId: user._id, sessionId: payload.sid });
  if (!sessionActive) {
    throw unauthorizedError('Session is no longer valid');
  }

  const platformAdmin = await PlatformAdmin.findOne({ userId: user._id, status: 'active' });

  return {
    user,
    platformAdmin,
    sessionId: payload.sid,
    isPlatformAdmin: Boolean(platformAdmin),
    config,
  };
}

export async function resolveTenantContext({ auth, tenantId, branchId }) {
  if (!tenantId) {
    throw forbiddenError('Tenant selection is required');
  }

  const tenant = await Tenant.findById(tenantId);
  if (!tenant || tenant.status !== TENANT_STATUS.ACTIVE) {
    throw notFoundError('Resource not found');
  }

  const membership = await TenantMembership.findOne({
    tenantId: tenant._id,
    userId: auth.user._id,
  });

  if (!membership || membership.status !== MEMBERSHIP_STATUS.ACTIVE) {
    throw notFoundError('Resource not found');
  }

  const role = await Role.findOne({ _id: membership.roleId, tenantId: tenant._id, status: 'active' });
  if (!role) {
    throw forbiddenError('Role is not available');
  }

  let branch = null;
  if (branchId) {
    branch = await Branch.findOne({ _id: branchId, tenantId: tenant._id, status: 'active' });
    const allowed =
      membership.allBranches || membership.branchIds.some((id) => String(id) === String(branchId));
    if (!branch || !allowed) {
      throw notFoundError('Resource not found');
    }
  }

  return {
    tenant,
    membership,
    role,
    branch,
    permissions: role.permissions,
  };
}

export async function resolveBootstrapScope({ auth, tenantId, branchId }) {
  if (tenantId) {
    const tenantContext = await resolveTenantContext({ auth, tenantId, branchId });
    return {
      tenantContext,
      tenantId: String(tenantContext.tenant._id),
      branchId: branchId || null,
    };
  }

  const memberships = await TenantMembership.find({
    userId: auth.user._id,
    status: MEMBERSHIP_STATUS.ACTIVE,
  }).lean();

  const tenants = await Tenant.find({
    _id: { $in: memberships.map((item) => item.tenantId) },
    status: TENANT_STATUS.ACTIVE,
  }).lean();

  if (!tenants[0]) {
    return { tenantContext: null, tenantId: null, branchId: branchId || null };
  }

  const tenantContext = await resolveTenantContext({
    auth,
    tenantId: tenants[0]._id,
    branchId,
  });

  return {
    tenantContext,
    tenantId: String(tenantContext.tenant._id),
    branchId: branchId || null,
  };
}

export async function getBootstrap({ auth, tenantId, branchId }) {
  const memberships = await TenantMembership.find({
    userId: auth.user._id,
    status: MEMBERSHIP_STATUS.ACTIVE,
  }).lean();

  const tenants = await Tenant.find({
    _id: { $in: memberships.map((item) => item.tenantId) },
    status: TENANT_STATUS.ACTIVE,
  }).lean();

  const workspaces = tenants.map((tenant) => ({
    id: String(tenant._id),
    name: tenant.name,
    slug: tenant.slug,
  }));

  const selectedTenantId = tenantId || (workspaces[0] && workspaces[0].id);
  let tenantContext = null;
  let branches = [];
  let modules = [];
  let settings = null;

  if (selectedTenantId) {
    tenantContext = await resolveTenantContext({
      auth,
      tenantId: selectedTenantId,
      branchId,
    });

    const branchQuery = { tenantId: tenantContext.tenant._id, status: 'active' };
    if (!tenantContext.membership.allBranches) {
      branchQuery._id = { $in: tenantContext.membership.branchIds };
    }
    branches = (await Branch.find(branchQuery).lean()).map((branch) => ({
      id: String(branch._id),
      name: branch.name,
      code: branch.code,
    }));
    modules = await listEnabledModules(tenantContext.tenant._id);
    settings = await TenantSettings.findOne({ tenantId: tenantContext.tenant._id }).lean();
  }

  return {
    user: publicUser(auth.user),
    platformAdmin: auth.isPlatformAdmin
      ? { permissions: auth.platformAdmin.permissions, mfaRequired: auth.platformAdmin.mfaRequired }
      : null,
    workspaces,
    activeTenant: tenantContext
      ? {
          id: String(tenantContext.tenant._id),
          name: tenantContext.tenant.name,
          slug: tenantContext.tenant.slug,
        }
      : null,
    activeBranch: tenantContext?.branch
      ? {
          id: String(tenantContext.branch._id),
          name: tenantContext.branch.name,
          code: tenantContext.branch.code,
        }
      : null,
    branches,
    permissions: tenantContext?.permissions || [],
    modules,
    settings: settings
      ? {
          currency: settings.currency,
          timezone: settings.timezone,
          language: settings.language,
          version: settings.version,
        }
      : null,
    subscription: {
      status: 'dev-policy',
      enforced: false,
    },
    featureFlags: [],
    versions: {
      auth: auth.user.authVersion,
      membership: tenantContext?.membership.authVersion || null,
      settings: settings?.version || null,
    },
  };
}

export function readScopeHeaders(req) {
  return {
    tenantId: req.get(HEADER_TENANT) || req.body?.tenantId || req.query?.tenantId,
    branchId: req.get(HEADER_BRANCH) || req.body?.branchId || req.query?.branchId,
  };
}
