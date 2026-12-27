import { Router } from 'express';
import { sendSuccess } from '../core/response/apiResponse.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireIdempotencyKey } from '../middleware/idempotency.js';
import {
  authenticate,
  requireCsrf,
  requirePermission,
  requirePlatformAdmin,
  requireTenantContext,
} from '../middleware/auth.js';
import { createAuthController } from '../modules/auth/auth.controller.js';
import { createPlatformController } from '../modules/tenants/platform.controller.js';
import { createTenantController } from '../modules/tenants/tenant.controller.js';
import {
  invitationAcceptSchema,
  loginSchema,
  mfaSetupSchema,
  mfaVerifySchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  sessionIdParamSchema,
  workspaceSchema,
} from '../modules/auth/auth.schemas.js';
import {
  businessTypeCreateSchema,
  moduleCreateSchema,
  platformAdminCreateSchema,
  tenantIdParamSchema,
  tenantOnboardSchema,
} from '../modules/tenants/platform.schemas.js';
import {
  branchCreateSchema,
  branchUpdateSchema,
  idParamSchema,
  membershipInviteSchema,
  membershipUpdateSchema,
  roleCreateSchema,
  roleUpdateSchema,
  settingsUpdateSchema,
} from '../modules/tenants/tenant.schemas.js';

export function createApiV1Router({ config, redisClients, logger }) {
  const router = Router();
  const auth = createAuthController({ config, redisClients, logger });
  const platform = createPlatformController({ config });
  const tenant = createTenantController({ config });
  const requireAuth = authenticate(config);

  router.get('/', (_req, res) => {
    sendSuccess(res, {
      data: {
        name: 'tenantSaaS',
        version: 'v1',
        prefix: config.API_PREFIX,
      },
    });
  });

  router.post('/auth/login', validate({ body: loginSchema }), asyncHandler(auth.login));
  router.post('/auth/refresh', requireCsrf, asyncHandler(auth.refresh));
  router.post('/auth/logout', requireCsrf, asyncHandler(auth.logout));
  router.post(
    '/auth/invitations/accept',
    validate({ body: invitationAcceptSchema }),
    asyncHandler(auth.acceptInvitation),
  );
  router.post(
    '/auth/password/reset',
    validate({ body: passwordResetRequestSchema }),
    asyncHandler(auth.requestPasswordReset),
  );
  router.post(
    '/auth/password/reset/confirm',
    validate({ body: passwordResetConfirmSchema }),
    asyncHandler(auth.confirmPasswordReset),
  );
  router.post('/auth/mfa/setup', validate({ body: mfaSetupSchema }), asyncHandler(auth.setupMfa));
  router.post('/auth/mfa/verify', validate({ body: mfaVerifySchema }), asyncHandler(auth.verifyMfa));
  router.get('/auth/sessions', requireAuth, asyncHandler(auth.listSessions));
  router.delete(
    '/auth/sessions/:sessionId',
    requireAuth,
    validate({ params: sessionIdParamSchema }),
    asyncHandler(auth.revokeSession),
  );

  router.get('/session/bootstrap', requireAuth, asyncHandler(auth.bootstrap));
  router.post(
    '/session/workspace',
    requireAuth,
    validate({ body: workspaceSchema }),
    asyncHandler(auth.switchWorkspace),
  );

  router.post(
    '/platform/admins',
    requireAuth,
    requirePlatformAdmin(),
    validate({ body: platformAdminCreateSchema }),
    asyncHandler(platform.createPlatformAdmin),
  );

  router.get(
    '/platform/business-types',
    requireAuth,
    requirePlatformAdmin('platform.tenants.read'),
    asyncHandler(platform.listBusinessTypes),
  );
  router.post(
    '/platform/business-types',
    requireAuth,
    requirePlatformAdmin('platform.modules.manage'),
    validate({ body: businessTypeCreateSchema }),
    asyncHandler(platform.createBusinessType),
  );
  router.get(
    '/platform/modules',
    requireAuth,
    requirePlatformAdmin('platform.modules.manage'),
    asyncHandler(platform.listModules),
  );
  router.post(
    '/platform/modules',
    requireAuth,
    requirePlatformAdmin('platform.modules.manage'),
    validate({ body: moduleCreateSchema }),
    asyncHandler(platform.createModule),
  );
  router.get(
    '/platform/tenants',
    requireAuth,
    requirePlatformAdmin('platform.tenants.read'),
    asyncHandler(platform.listTenants),
  );
  router.post(
    '/platform/tenants',
    requireAuth,
    requirePlatformAdmin('platform.tenants.create'),
    requireIdempotencyKey,
    validate({ body: tenantOnboardSchema }),
    asyncHandler(platform.onboardTenant),
  );
  router.post(
    '/platform/tenants/:tenantId/suspend',
    requireAuth,
    requirePlatformAdmin('platform.tenants.suspend'),
    validate({ params: tenantIdParamSchema }),
    asyncHandler(platform.suspendTenant),
  );
  router.get(
    '/platform/audit-logs',
    requireAuth,
    requirePlatformAdmin('platform.tenants.read'),
    asyncHandler(platform.listAuditLogs),
  );

  const tenantScope = [requireAuth, requireTenantContext()];

  router.get('/branches', ...tenantScope, asyncHandler(tenant.listBranches));
  router.get(
    '/branches/:id',
    ...tenantScope,
    validate({ params: idParamSchema }),
    asyncHandler(tenant.getBranch),
  );
  router.post(
    '/branches',
    ...tenantScope,
    requirePermission('branches.manage'),
    requireIdempotencyKey,
    validate({ body: branchCreateSchema }),
    asyncHandler(tenant.createBranch),
  );
  router.patch(
    '/branches/:id',
    ...tenantScope,
    requirePermission('branches.manage'),
    validate({ params: idParamSchema, body: branchUpdateSchema }),
    asyncHandler(tenant.updateBranch),
  );

  router.get('/roles', ...tenantScope, requirePermission('roles.manage'), asyncHandler(tenant.listRoles));
  router.post(
    '/roles',
    ...tenantScope,
    requirePermission('roles.manage'),
    requireIdempotencyKey,
    validate({ body: roleCreateSchema }),
    asyncHandler(tenant.createRole),
  );
  router.patch(
    '/roles/:id',
    ...tenantScope,
    requirePermission('roles.manage'),
    validate({ params: idParamSchema, body: roleUpdateSchema }),
    asyncHandler(tenant.updateRole),
  );

  router.get(
    '/memberships',
    ...tenantScope,
    requirePermission('memberships.manage'),
    asyncHandler(tenant.listMemberships),
  );
  router.post(
    '/memberships',
    ...tenantScope,
    requirePermission('users.invite'),
    requireIdempotencyKey,
    validate({ body: membershipInviteSchema }),
    asyncHandler(tenant.inviteMembership),
  );
  router.patch(
    '/memberships/:id',
    ...tenantScope,
    requirePermission('memberships.manage'),
    validate({ params: idParamSchema, body: membershipUpdateSchema }),
    asyncHandler(tenant.updateMembership),
  );

  router.get(
    '/audit-logs',
    ...tenantScope,
    requirePermission('settings.update'),
    asyncHandler(tenant.listAuditLogs),
  );

  router.get('/settings', ...tenantScope, asyncHandler(tenant.getSettings));
  router.patch(
    '/settings',
    ...tenantScope,
    requirePermission('settings.update'),
    validate({ body: settingsUpdateSchema }),
    asyncHandler(tenant.updateSettings),
  );

  return router;
}
