import { sendSuccess } from '../../core/response/apiResponse.js';
import { unauthorizedError } from '../../core/errors/AppError.js';
import {
  acceptInvitation,
  completeMfaLogin,
  confirmPasswordReset,
  login,
  logout,
  refreshSession,
  requestPasswordReset,
} from './auth.service.js';
import { getBootstrap, readScopeHeaders } from './session.service.js';
import {
  clearAuthCookies,
  listActiveSessions,
  revokeSessionById,
  setAuthCookies,
} from './token.service.js';
import { readRefreshCookie } from '../../middleware/auth.js';

function cookieHelpers(res, config) {
  return {
    setCookies(payload) {
      setAuthCookies(res, config, payload);
    },
    clearCookies() {
      clearAuthCookies(res, config);
    },
  };
}

export function createAuthController({ config, redisClients, logger }) {
  return {
    async login(req, res) {
      const data = await login({
        config,
        redis: redisClients.security,
        body: req.body,
        ip: req.ip,
        resHelpers: cookieHelpers(res, config),
        logger,
      });
      sendSuccess(res, { data });
    },

    async refresh(req, res) {
      const rawToken = readRefreshCookie(req);
      if (!rawToken) {
        throw unauthorizedError('Invalid refresh token');
      }

      const data = await refreshSession({
        config,
        rawToken,
        resHelpers: cookieHelpers(res, config),
      });
      sendSuccess(res, { data });
    },

    async logout(req, res) {
      await logout({
        config,
        rawToken: readRefreshCookie(req),
        userId: req.auth?.user?._id,
        sessionId: req.auth?.sessionId,
        resHelpers: cookieHelpers(res, config),
      });
      sendSuccess(res, { data: { loggedOut: true } });
    },

    async acceptInvitation(req, res) {
      const data = await acceptInvitation({ config, body: req.body });
      sendSuccess(res, { data });
    },

    async requestPasswordReset(req, res) {
      const data = await requestPasswordReset({
        config,
        redis: redisClients.security,
        email: req.body.email,
        logger,
      });
      sendSuccess(res, { data });
    },

    async confirmPasswordReset(req, res) {
      const data = await confirmPasswordReset({
        config,
        email: req.body.email,
        otp: req.body.otp,
        password: req.body.password,
      });
      sendSuccess(res, { data });
    },

    async setupMfa(req, res) {
      const data = await completeMfaLogin({
        config,
        body: { ...req.body, setup: true },
        resHelpers: cookieHelpers(res, config),
      });
      sendSuccess(res, { data });
    },

    async verifyMfa(req, res) {
      const data = await completeMfaLogin({
        config,
        body: { ...req.body, setup: false },
        resHelpers: cookieHelpers(res, config),
      });
      sendSuccess(res, { data });
    },

    async listSessions(req, res) {
      const sessions = await listActiveSessions(req.auth.user._id);
      sendSuccess(res, {
        data: sessions.map((session) => ({
          ...session,
          current: session.sessionId === req.auth.sessionId,
        })),
      });
    },

    async revokeSession(req, res) {
      const revoked = await revokeSessionById({
        userId: req.auth.user._id,
        sessionId: req.params.sessionId,
      });
      sendSuccess(res, { data: { revoked } });
    },

    async bootstrap(req, res) {
      const scope = readScopeHeaders(req);
      const data = await getBootstrap({
        auth: req.auth,
        tenantId: scope.tenantId,
        branchId: scope.branchId,
      });
      sendSuccess(res, { data });
    },

    async switchWorkspace(req, res) {
      const data = await getBootstrap({
        auth: req.auth,
        tenantId: req.body.tenantId,
        branchId: req.body.branchId,
      });
      sendSuccess(res, { data });
    },
  };
}
