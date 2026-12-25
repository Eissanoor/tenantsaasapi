export const COOKIE_REFRESH = 'refresh_token';
export const COOKIE_CSRF = 'csrf_token';
export const HEADER_CSRF = 'x-csrf-token';
export const HEADER_TENANT = 'x-tenant-id';
export const HEADER_BRANCH = 'x-branch-id';

export const USER_STATUS = Object.freeze({
  INVITED: 'invited',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
});

export const TENANT_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
});

export const MEMBERSHIP_STATUS = Object.freeze({
  INVITED: 'invited',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
});

export const GENERIC_AUTH_ERROR = 'Invalid email or password';
