import { SignJWT, jwtVerify } from 'jose';
import { COOKIE_CSRF, COOKIE_REFRESH } from '../../constants/auth.js';
import { unauthorizedError } from '../../core/errors/AppError.js';
import { createOpaqueToken, hashToken, parseTtlToSeconds } from '../../utils/crypto.js';
import { RefreshToken } from './refreshToken.model.js';
import { randomUUID } from 'node:crypto';

function accessSecret(config) {
  return new TextEncoder().encode(config.ACCESS_TOKEN_SECRET);
}

export async function signAccessToken(config, payload) {
  const expiresIn = parseTtlToSeconds(config.ACCESS_TOKEN_TTL);
  const { sub, ...claims } = payload;
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(sub))
    .setIssuer('tenantsaas')
    .setAudience('tenantsaas-api')
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(accessSecret(config));

  return { token, expiresIn };
}

export async function verifyAccessToken(config, token) {
  try {
    const { payload } = await jwtVerify(token, accessSecret(config), {
      issuer: 'tenantsaas',
      audience: 'tenantsaas-api',
      algorithms: ['HS256'],
    });
    return payload;
  } catch {
    throw unauthorizedError('Invalid or expired access token');
  }
}

export async function createRefreshSession({ userId, config }) {
  const sessionId = randomUUID();
  const familyId = randomUUID();
  const rawToken = createOpaqueToken();
  const tokenHash = hashToken(rawToken, config.REFRESH_TOKEN_PEPPER);
  const expiresAt = new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    userId,
    sessionId,
    tokenHash,
    familyId,
    expiresAt,
  });

  return { rawToken, sessionId, familyId, expiresAt };
}

export async function rotateRefreshToken({ rawToken, config }) {
  const tokenHash = hashToken(rawToken, config.REFRESH_TOKEN_PEPPER);
  const existing = await RefreshToken.findOne({ tokenHash });

  if (!existing) {
    throw unauthorizedError('Invalid refresh token');
  }

  if (existing.revokedAt || existing.expiresAt.getTime() <= Date.now()) {
    await RefreshToken.updateMany(
      { familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    throw unauthorizedError('Refresh token reuse detected');
  }

  const nextRaw = createOpaqueToken();
  const nextHash = hashToken(nextRaw, config.REFRESH_TOKEN_PEPPER);
  existing.revokedAt = new Date();
  existing.replacedByHash = nextHash;
  await existing.save();

  await RefreshToken.create({
    userId: existing.userId,
    sessionId: existing.sessionId,
    tokenHash: nextHash,
    familyId: existing.familyId,
    expiresAt: existing.expiresAt,
  });

  return {
    rawToken: nextRaw,
    userId: existing.userId,
    sessionId: existing.sessionId,
    expiresAt: existing.expiresAt,
  };
}

export async function revokeSession({ rawToken, config, userId, sessionId }) {
  if (rawToken) {
    const tokenHash = hashToken(rawToken, config.REFRESH_TOKEN_PEPPER);
    const existing = await RefreshToken.findOne({ tokenHash });
    if (existing) {
      await RefreshToken.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
    }
    return;
  }

  if (userId && sessionId) {
    await RefreshToken.updateMany(
      { userId, sessionId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }
}

export async function revokeAllUserSessions(userId) {
  await RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

export async function hasActiveSession({ userId, sessionId }) {
  const active = await RefreshToken.findOne({
    userId,
    sessionId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).lean();

  return Boolean(active);
}

export async function listActiveSessions(userId) {
  const tokens = await RefreshToken.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .lean();

  const seen = new Set();
  return tokens
    .filter((token) => {
      if (seen.has(token.sessionId)) {
        return false;
      }
      seen.add(token.sessionId);
      return true;
    })
    .map((token) => ({
      sessionId: token.sessionId,
      createdAt: token.createdAt,
      expiresAt: token.expiresAt,
    }));
}

export async function revokeSessionById({ userId, sessionId }) {
  const result = await RefreshToken.updateMany(
    { userId, sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );

  return result.modifiedCount > 0;
}

export function setAuthCookies(res, config, { refreshToken, csrfToken, expiresAt }) {
  const maxAge = Math.max(expiresAt.getTime() - Date.now(), 0);
  const base = {
    secure: config.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    maxAge,
  };

  res.cookie(COOKIE_REFRESH, refreshToken, { ...base, httpOnly: true });
  res.cookie(COOKIE_CSRF, csrfToken, { ...base, httpOnly: false });
}

export function clearAuthCookies(res, config) {
  const base = {
    secure: config.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
  };
  res.clearCookie(COOKIE_REFRESH, { ...base, httpOnly: true });
  res.clearCookie(COOKIE_CSRF, { ...base, httpOnly: false });
}
