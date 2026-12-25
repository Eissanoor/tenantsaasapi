import mongoose from 'mongoose';
import { COOKIE_CSRF, COOKIE_REFRESH, HEADER_CSRF } from '../constants/auth.js';
import { forbiddenError, notFoundError, unauthorizedError } from '../core/errors/AppError.js';
import { verifyAccessToken } from '../modules/auth/token.service.js';
import { loadAuthContext, readScopeHeaders, resolveTenantContext } from '../modules/auth/session.service.js';
import { assertModuleEntitled } from '../modules/saas/entitlement.service.js';
import { isPlatformMfaEnforced } from '../modules/auth/mfa.service.js';

function isObjectId(value) {
  return typeof value === 'string' && /^[a-fA-F0-9]{24}$/.test(value) && mongoose.isValidObjectId(value);
}

export function authenticate(config) {
  return async (req, _res, next) => {
    try {
      const header = req.get('authorization') || '';
      const [, token] = header.split(' ');
      if (!token) {
        throw unauthorizedError();
      }

      const payload = await verifyAccessToken(config, token);
      req.auth = await loadAuthContext({ config, payload });
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireCsrf(req, _res, next) {
  const cookieToken = req.cookies?.[COOKIE_CSRF];
  const headerToken = req.get(HEADER_CSRF);

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    next(forbiddenError('CSRF token is missing or invalid'));
    return;
  }

  next();
}

export function requirePlatformAdmin(permission) {
  return (req, _res, next) => {
    if (!req.auth?.isPlatformAdmin) {
      next(forbiddenError('Platform access is required'));
      return;
    }

    if (
      isPlatformMfaEnforced(req.auth.config) &&
      req.auth.platformAdmin.mfaRequired &&
      !req.auth.user.mfaEnabled
    ) {
      next(forbiddenError('Platform MFA is required'));
      return;
    }

    if (permission && !req.auth.platformAdmin.permissions.includes(permission)) {
      next(forbiddenError());
      return;
    }

    next();
  };
}

export function requireTenantContext({ branchRequired = false } = {}) {
  return async (req, _res, next) => {
    try {
      const scope = readScopeHeaders(req);
      if (!scope.tenantId || !isObjectId(scope.tenantId)) {
        throw notFoundError('Resource not found');
      }

      if (scope.branchId && !isObjectId(scope.branchId)) {
        throw notFoundError('Resource not found');
      }

      if (branchRequired && !scope.branchId) {
        throw forbiddenError('Branch selection is required');
      }

      req.tenantContext = await resolveTenantContext({
        auth: req.auth,
        tenantId: scope.tenantId,
        branchId: scope.branchId,
      });
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requirePermission(permission) {
  return (req, _res, next) => {
    if (!req.tenantContext?.permissions?.includes(permission)) {
      next(forbiddenError());
      return;
    }

    next();
  };
}

export function requireModule(moduleCode) {
  return async (req, _res, next) => {
    try {
      await assertModuleEntitled({
        config: req.auth.config,
        tenantId: req.tenantContext.tenant._id,
        moduleCode,
      });
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireSubscription(req, _res, next) {
  if (req.auth.config.isProduction) {
    next(forbiddenError('Subscription entitlement is required'));
    return;
  }

  next();
}

export function readRefreshCookie(req) {
  return req.cookies?.[COOKIE_REFRESH];
}
