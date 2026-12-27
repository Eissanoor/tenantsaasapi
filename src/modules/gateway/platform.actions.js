export const PLATFORM_ACTIONS = {
  listBusinessTypes: {
    permission: 'platform.tenants.read',
    handler: 'listBusinessTypes',
  },
  createBusinessType: {
    permission: 'platform.modules.manage',
    handler: 'createBusinessType',
  },
  listModules: {
    permission: 'platform.modules.manage',
    handler: 'listModules',
  },
  createModule: {
    permission: 'platform.modules.manage',
    handler: 'createModule',
  },
  listTenants: {
    permission: 'platform.tenants.read',
    handler: 'listTenants',
  },
  onboardTenant: {
    permission: 'platform.tenants.create',
    handler: 'onboardTenant',
    idempotency: true,
  },
  suspendTenant: {
    permission: 'platform.tenants.suspend',
    handler: 'suspendTenant',
  },
  createAdmin: {
    handler: 'createPlatformAdmin',
  },
  listAuditLogs: {
    permission: 'platform.tenants.read',
    handler: 'listAuditLogs',
  },
};
