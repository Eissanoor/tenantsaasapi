import { PLATFORM_SCOPE_KEY, SCOPE_TYPE } from '../../constants/reliability.js';

export function platformScope() {
  return {
    scopeType: SCOPE_TYPE.PLATFORM,
    scopeKey: PLATFORM_SCOPE_KEY,
    tenantId: undefined,
  };
}

export function tenantScope(tenantId) {
  return {
    scopeType: SCOPE_TYPE.TENANT,
    scopeKey: String(tenantId),
    tenantId,
  };
}
