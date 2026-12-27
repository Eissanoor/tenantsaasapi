# 0002 — Phase 2 identity storage and local auth policy

## Status

Accepted for Phase 2.

## Decisions

- Catalogue models implemented: User, Tenant, BusinessType, TenantMembership, Branch, Role, Module, TenantModule, RefreshToken, TenantSettings, plus early PlatformAdmin.
- Invitation and password-reset tokens use bounded fields on `TenantMembership` and `User` instead of new collections. Tokens are stored hashed, single-use, and expire.
- MFA secrets are stored encrypted on `User`. Platform administrators must complete MFA in test and production. Local `NODE_ENV=development` login returns an access token from email and password so Scalar can be used without authenticator setup.
- Development and test environments may return invitation tokens in API responses so flows can be verified without an email provider. Production responses never include those tokens.
- Password reset checks that the email exists, then issues a hashed 6-digit OTP. SMTP delivers the OTP when configured. Local development without SMTP may return the OTP in the API response. Production requires SMTP and never returns the OTP.
- Until Phase 12, entitlements fail closed except for an explicit development/test policy: a tenant may use a module only when `TenantModule.enabled` is true.
- The first platform administrator is created only by `npm run seed:platform-admin`, using environment credentials. There is no public signup and no default production password.

## Consequences

Phase 3 added durable audit records. Phase 2 writes structured authentication logs with secrets redacted.
