import { forbiddenError } from '../errors/AppError.js';

export function requireTenantId(tenantId) {
  if (!tenantId) {
    throw forbiddenError('Tenant context is required');
  }

  return tenantId;
}

export function tenantFilter(tenantId, extra = {}) {
  return {
    tenantId: requireTenantId(tenantId),
    ...extra,
  };
}
