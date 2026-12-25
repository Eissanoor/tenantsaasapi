import { SignJWT, jwtVerify } from 'jose';
import {
  GENERIC_AUTH_ERROR,
  MEMBERSHIP_STATUS,
  USER_STATUS,
} from '../../constants/auth.js';
import {
  conflictError,
  rateLimitedError,
  unauthorizedError,
  validationError,
} from '../../core/errors/AppError.js';
import {
  createOpaqueToken,
  hashPassword,
  hashToken,
  normalizeEmail,
  verifyPassword,
} from '../../utils/crypto.js';
import { User } from './user.model.js';
import { PlatformAdmin } from './platformAdmin.model.js';
import { TenantMembership } from '../access/tenantMembership.model.js';
import {
  assertLoginAllowed,
  clearLoginFailures,
  recordLoginFailure,
} from './throttle.service.js';
import { verifyTurnstile } from './turnstile.service.js';
import { confirmMfaSetup, beginMfaSetup, isPlatformMfaEnforced, verifyMfaCode } from './mfa.service.js';
import {
  createRefreshSession,
  revokeAllUserSessions,
  revokeSession,
  rotateRefreshToken,
  signAccessToken,
} from './token.service.js';

function mfaSecret(config) {
  return new TextEncoder().encode(config.ACCESS_TOKEN_SECRET);
}

async function signMfaToken(config, userId, purpose) {
  return new SignJWT({ purpose })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(userId))
    .setIssuer('tenantsaas')
    .setAudience('tenantsaas-mfa')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(mfaSecret(config));
}

async function readMfaToken(config, token, purpose) {
  try {
    const { payload } = await jwtVerify(token, mfaSecret(config), {
      issuer: 'tenantsaas',
      audience: 'tenantsaas-mfa',
      algorithms: ['HS256'],
    });
    if (payload.purpose !== purpose) {
      throw new Error('purpose');
    }
    return payload.sub;
  } catch {
    throw unauthorizedError('Invalid or expired MFA token');
  }
}

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.emailNormalized,
    status: user.status,
    mfaEnabled: Boolean(user.mfaEnabled),
  };
}

async function issueLoginResult({ user, config, resHelpers }) {
  const platformAdmin = await PlatformAdmin.findOne({ userId: user._id, status: 'active' });
  const session = await createRefreshSession({ userId: user._id, config });
  const access = await signAccessToken(config, {
    sub: user._id,
    sid: session.sessionId,
    pav: user.authVersion,
    padm: Boolean(platformAdmin),
  });
  const csrfToken = createOpaqueToken();

  user.lastLoginAt = new Date();
  await user.save();

  resHelpers.setCookies({
    refreshToken: session.rawToken,
    csrfToken,
    expiresAt: session.expiresAt,
  });

  return {
    accessToken: access.token,
    expiresIn: access.expiresIn,
    csrfToken,
    user: publicUser(user),
    platformAdmin: Boolean(platformAdmin),
  };
}

export async function login({ config, redis, body, ip, resHelpers, logger }) {
  const email = normalizeEmail(body.email);
  const throttle = await assertLoginAllowed({ redis, email, ip });

  if (throttle.captchaRequired) {
    await verifyTurnstile({ config, token: body.turnstileToken, ip });
  }

  const user = await User.findOne({ emailNormalized: email }).select('+passwordHash');
  const passwordOk = await verifyPassword(user?.passwordHash, body.password);

  if (!user || !passwordOk || user.status !== USER_STATUS.ACTIVE) {
    const failure = await recordLoginFailure({ redis, email, ip });
    logger.info({ event: 'auth.login.failed', ip }, 'login failed');
    if (failure.retryAfterSeconds) {
      throw rateLimitedError({
        retryAfterSeconds: failure.retryAfterSeconds,
        captchaRequired: failure.captchaRequired,
      });
    }
    throw unauthorizedError(GENERIC_AUTH_ERROR);
  }

  await clearLoginFailures({ redis, email, ip });

  const platformAdmin = await PlatformAdmin.findOne({ userId: user._id, status: 'active' });
  if (platformAdmin?.mfaRequired && isPlatformMfaEnforced(config)) {
    if (!user.mfaEnabled) {
      return {
        mfaSetupRequired: true,
        mfaToken: await signMfaToken(config, user._id, 'mfa-setup'),
      };
    }

    return {
      mfaRequired: true,
      mfaToken: await signMfaToken(config, user._id, 'mfa-verify'),
    };
  }

  logger.info({ event: 'auth.login.succeeded', userId: String(user._id) }, 'login succeeded');
  return issueLoginResult({ user, config, resHelpers });
}

export async function completeMfaLogin({ config, body, resHelpers }) {
  const purpose = body.setup ? 'mfa-setup' : 'mfa-verify';
  const userId = await readMfaToken(config, body.mfaToken, purpose);
  const user = await User.findById(userId).select('+mfaSecretEncrypted');

  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw unauthorizedError(GENERIC_AUTH_ERROR);
  }

  if (body.setup) {
    if (!body.code) {
      return beginMfaSetup({ user, config });
    }
    await confirmMfaSetup({ user, code: body.code, config });
  } else {
    await verifyMfaCode({ user, code: body.code, config });
  }

  return issueLoginResult({ user, config, resHelpers });
}

export async function refreshSession({ config, rawToken, resHelpers }) {
  const rotated = await rotateRefreshToken({ rawToken, config });
  const user = await User.findById(rotated.userId);
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw unauthorizedError('Invalid refresh token');
  }

  const platformAdmin = await PlatformAdmin.findOne({ userId: user._id, status: 'active' });
  const access = await signAccessToken(config, {
    sub: user._id,
    sid: rotated.sessionId,
    pav: user.authVersion,
    padm: Boolean(platformAdmin),
  });
  const csrfToken = createOpaqueToken();

  resHelpers.setCookies({
    refreshToken: rotated.rawToken,
    csrfToken,
    expiresAt: rotated.expiresAt,
  });

  return {
    accessToken: access.token,
    expiresIn: access.expiresIn,
    csrfToken,
    user: publicUser(user),
  };
}

export async function logout({ config, rawToken, userId, sessionId, resHelpers }) {
  await revokeSession({ rawToken, config, userId, sessionId });
  resHelpers.clearCookies();
}

export async function requestPasswordReset({ config, email }) {
  const user = await User.findOne({ emailNormalized: normalizeEmail(email) }).select(
    '+passwordResetTokenHash +passwordResetExpiresAt',
  );

  const response = { accepted: true };
  if (!user || user.status === USER_STATUS.SUSPENDED) {
    return response;
  }

  const rawToken = createOpaqueToken();
  user.passwordResetTokenHash = hashToken(rawToken, config.REFRESH_TOKEN_PEPPER);
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  if (!config.isProduction) {
    response.resetToken = rawToken;
  }

  return response;
}

export async function confirmPasswordReset({ config, token, password }) {
  const tokenHash = hashToken(token, config.REFRESH_TOKEN_PEPPER);
  const user = await User.findOne({ passwordResetTokenHash: tokenHash }).select(
    '+passwordHash +passwordResetTokenHash +passwordResetExpiresAt',
  );

  if (!user || !user.passwordResetExpiresAt || user.passwordResetExpiresAt.getTime() < Date.now()) {
    throw unauthorizedError('Invalid or expired reset token');
  }

  user.passwordHash = await hashPassword(password);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.status = USER_STATUS.ACTIVE;
  user.authVersion += 1;
  await user.save();
  await revokeAllUserSessions(user._id);
}

export async function acceptInvitation({ config, body }) {
  const tokenHash = hashToken(body.token, config.REFRESH_TOKEN_PEPPER);
  const membership = await TenantMembership.findOne({ invitationTokenHash: tokenHash }).select(
    '+invitationTokenHash +invitationExpiresAt',
  );

  if (
    !membership ||
    !membership.invitationExpiresAt ||
    membership.invitationExpiresAt.getTime() < Date.now()
  ) {
    throw unauthorizedError('Invalid or expired invitation');
  }

  const user = await User.findById(membership.userId).select('+passwordHash');
  if (!user) {
    throw unauthorizedError('Invalid or expired invitation');
  }

  if (user.status !== USER_STATUS.ACTIVE) {
    if (!body.password || !body.name) {
      throw validationError([
        { field: 'password', message: 'Name and password are required for a new account' },
      ]);
    }
    user.name = body.name;
    user.passwordHash = await hashPassword(body.password);
    user.status = USER_STATUS.ACTIVE;
  } else if (body.password) {
    throw conflictError('This account already exists. Sign in to accept the invitation.');
  }

  membership.status = MEMBERSHIP_STATUS.ACTIVE;
  membership.invitationTokenHash = undefined;
  membership.invitationExpiresAt = undefined;
  membership.authVersion += 1;
  await user.save();
  await membership.save();

  return { user: publicUser(user), tenantId: String(membership.tenantId) };
}

export async function createInvitationToken(config) {
  const rawToken = createOpaqueToken();
  return {
    rawToken,
    tokenHash: hashToken(rawToken, config.REFRESH_TOKEN_PEPPER),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  };
}
