export const TENANT_ACTIONS = {
  listBranches: {
    handler: 'listBranches',
  },
  getBranch: {
    handler: 'getBranch',
  },
  createBranch: {
    permission: 'branches.manage',
    handler: 'createBranch',
    idempotency: true,
  },
  updateBranch: {
    permission: 'branches.manage',
    handler: 'updateBranch',
  },
  listRoles: {
    permission: 'roles.manage',
    handler: 'listRoles',
  },
  createRole: {
    permission: 'roles.manage',
    handler: 'createRole',
    idempotency: true,
  },
  updateRole: {
    permission: 'roles.manage',
    handler: 'updateRole',
  },
  listMemberships: {
    permission: 'memberships.manage',
    handler: 'listMemberships',
  },
  inviteMembership: {
    permission: 'users.invite',
    handler: 'inviteMembership',
    idempotency: true,
  },
  updateMembership: {
    permission: 'memberships.manage',
    handler: 'updateMembership',
  },
  getSettings: {
    handler: 'getSettings',
  },
  updateSettings: {
    permission: 'settings.update',
    handler: 'updateSettings',
  },
  listAuditLogs: {
    permission: 'settings.update',
    handler: 'listAuditLogs',
  },
};
