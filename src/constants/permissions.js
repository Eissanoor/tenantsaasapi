export const PLATFORM_PERMISSIONS = Object.freeze([
  'platform.tenants.read',
  'platform.tenants.create',
  'platform.tenants.update',
  'platform.tenants.suspend',
  'platform.modules.manage',
  'platform.plans.manage',
  'platform.billing.read',
  'platform.support.reply',
  'platform.security.revoke',
]);

export const TENANT_PERMISSIONS = Object.freeze([
  'products.read',
  'products.create',
  'products.update',
  'inventory.read',
  'inventory.transfer',
  'inventory.adjust',
  'sales.read',
  'sales.create',
  'sales.post',
  'sales.return',
  'accounts.read',
  'journals.post',
  'reports.export',
  'users.invite',
  'roles.manage',
  'settings.update',
  'branches.manage',
  'memberships.manage',
]);

export const OWNER_PERMISSIONS = Object.freeze([...TENANT_PERMISSIONS]);

export const CASHIER_PERMISSIONS = Object.freeze([
  'products.read',
  'sales.read',
  'sales.create',
]);

export const ALL_PERMISSIONS = Object.freeze([...PLATFORM_PERMISSIONS, ...TENANT_PERMISSIONS]);

export function isAllowedPermission(code) {
  return ALL_PERMISSIONS.includes(code);
}
