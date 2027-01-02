import { Router } from 'express';
import { sendSuccess } from '../core/response/apiResponse.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  authenticate,
  requireCsrf,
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
import { platformActionSchema, tenantActionSchema } from '../modules/gateway/action.schemas.js';
import { PLATFORM_ACTIONS } from '../modules/gateway/platform.actions.js';
import { TENANT_ACTIONS } from '../modules/gateway/tenant.actions.js';
import {
  applyActionRequest,
  assertActionPermission,
  assertIdempotencyKey,
} from '../modules/gateway/dispatch.js';
import { validationError } from '../core/errors/AppError.js';

function dispatchAction({ actions, controller, scope }) {
  return async (req, res) => {
    const action = actions[req.body.method];
    if (!action) {
      throw validationError([{ field: 'method', message: 'Unknown method' }]);
    }

    assertActionPermission(req, action.permission, scope);
    if (action.idempotency) {
      assertIdempotencyKey(req);
    }

    applyActionRequest(req);
    await controller[action.handler](req, res);
  };
}

export function createApiV1Router({ config, redisClients, logger, cache, realtime }) {
  const router = Router();
  const auth = createAuthController({ config, redisClients, logger, cache });
  const platform = createPlatformController({ config, logger, cache, realtime });
  const tenant = createTenantController({ config, logger, cache, realtime });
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
    '/platform',
    requireAuth,
    requirePlatformAdmin(),
    validate({ body: platformActionSchema }),
    asyncHandler(
      dispatchAction({
        actions: PLATFORM_ACTIONS,
        controller: platform,
        scope: 'platform',
      }),
    ),
  );

  router.post(
    '/tenant',
    requireAuth,
    requireTenantContext(),
    validate({ body: tenantActionSchema }),
    asyncHandler(
      dispatchAction({
        actions: TENANT_ACTIONS,
        controller: tenant,
        scope: 'tenant',
      }),
    ),
  );

  return router;
}
