export const PLATFORM_ACTIONS = {
  listBusinessTypes: {
    permission: 'platform.tenants.read',
    handler: 'listBusinessTypes',
  },
  createBusinessType: {
    permission: 'platform.modules.manage',
    handler: 'createBusinessType',
  },
  updateBusinessType: {
    permission: 'platform.modules.manage',
    handler: 'updateBusinessType',
  },
  listModules: {
    permission: 'platform.modules.manage',
    handler: 'listModules',
  },
  createModule: {
    permission: 'platform.modules.manage',
    handler: 'createModule',
  },
  updateModule: {
    permission: 'platform.modules.manage',
    handler: 'updateModule',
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
  updateTenant: {
    permission: 'platform.tenants.update',
    handler: 'updateTenant',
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
  cacheMetrics: {
    permission: 'platform.tenants.read',
    handler: 'cacheMetrics',
  },
};
