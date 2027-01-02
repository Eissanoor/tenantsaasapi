import { hashRequest } from '../../utils/hash.js';

export function permissionFingerprint(permissions = []) {
  return hashRequest([...permissions].map(String).sort()).slice(0, 16);
}

export function visibilityFingerprint({
  userId,
  permissions = [],
  allBranches = false,
  branchIds = [],
  membershipVersion = 0,
  roleId = '',
} = {}) {
  return hashRequest({
    userId: userId ? String(userId) : 'anonymous',
    permissions: [...permissions].map(String).sort(),
    allBranches: Boolean(allBranches),
    branchIds: [...branchIds].map(String).sort(),
    membershipVersion: membershipVersion || 0,
    roleId: roleId ? String(roleId) : '',
  }).slice(0, 20);
}

export function requestVisibility(req) {
  if (req.tenantContext) {
    return visibilityFingerprint({
      userId: req.auth?.user?._id,
      permissions: req.tenantContext.permissions,
      allBranches: req.tenantContext.membership?.allBranches,
      branchIds: req.tenantContext.membership?.branchIds,
      membershipVersion: req.tenantContext.membership?.authVersion,
      roleId: req.tenantContext.role?._id,
    });
  }

  return visibilityFingerprint({
    userId: req.auth?.user?._id,
    permissions: req.auth?.platformAdmin?.permissions || [],
  });
}
