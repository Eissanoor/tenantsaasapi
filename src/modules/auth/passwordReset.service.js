import { createHash } from 'node:crypto';
import { USER_STATUS } from '../../constants/auth.js';
import {
  conflictError,
  forbiddenError,
  notFoundError,
  rateLimitedError,
  unauthorizedError,
} from '../../core/errors/AppError.js';
import {
  createOtpCode,
  hashPassword,
  hashToken,
  normalizeEmail,
} from '../../utils/crypto.js';
import { sendPasswordResetOtp } from './mail.service.js';
import { revokeAllUserSessions } from './token.service.js';
import { User } from './user.model.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_TTL_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;
const REQUEST_WINDOW_SECONDS = 15 * 60;
const MAX_REQUESTS_PER_WINDOW = 5;

function emailKey(email) {
  return createHash('sha256').update(email).digest('hex');
}

async function assertResetRequestAllowed(redis, email) {
  const key = `sec:reset:req:${emailKey(email)}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, REQUEST_WINDOW_SECONDS);
  }

  if (count > MAX_REQUESTS_PER_WINDOW) {
    const ttl = await redis.ttl(key);
    throw rateLimitedError({
      retryAfterSeconds: ttl > 0 ? ttl : REQUEST_WINDOW_SECONDS,
    });
  }
}

export async function requestPasswordReset({ config, redis, email, logger }) {
  const emailNormalized = normalizeEmail(email);
  await assertResetRequestAllowed(redis, emailNormalized);

  const user = await User.findOne({ emailNormalized }).select(
    '+passwordResetTokenHash +passwordResetExpiresAt +passwordResetAttempts',
  );

  if (!user) {
    throw notFoundError('No account exists for this email');
  }

  if (user.status === USER_STATUS.SUSPENDED) {
    throw forbiddenError('This account is suspended');
  }

  if (user.status !== USER_STATUS.ACTIVE) {
    throw conflictError('This account is not active yet. Accept the invitation first.');
  }

  const otp = createOtpCode();
  user.passwordResetTokenHash = hashToken(otp, config.REFRESH_TOKEN_PEPPER);
  user.passwordResetExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  user.passwordResetAttempts = 0;
  await user.save();

  const delivery = await sendPasswordResetOtp({
    config,
    logger,
    to: user.emailNormalized,
    name: user.name,
    otp,
    expiresInMinutes: OTP_TTL_MINUTES,
  });

  const response = {
    sent: true,
    email: user.emailNormalized,
    expiresInSeconds: OTP_TTL_MS / 1000,
    message: delivery.delivered
      ? 'A 6-digit OTP was sent to this email. It expires in 10 minutes.'
      : 'A 6-digit OTP was created. Email delivery is not configured in this environment.',
  };

  if (!config.isProduction && !delivery.delivered) {
    response.otp = otp;
  }

  return response;
}

export async function confirmPasswordReset({ config, email, otp, password }) {
  const emailNormalized = normalizeEmail(email);
  const user = await User.findOne({ emailNormalized }).select(
    '+passwordHash +passwordResetTokenHash +passwordResetExpiresAt +passwordResetAttempts',
  );

  if (
    !user ||
    user.status !== USER_STATUS.ACTIVE ||
    !user.passwordResetTokenHash ||
    !user.passwordResetExpiresAt ||
    user.passwordResetExpiresAt.getTime() < Date.now()
  ) {
    throw unauthorizedError('Invalid or expired OTP');
  }

  if ((user.passwordResetAttempts || 0) >= MAX_OTP_ATTEMPTS) {
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.passwordResetAttempts = 0;
    await user.save();
    throw unauthorizedError('Invalid or expired OTP');
  }

  const otpHash = hashToken(String(otp), config.REFRESH_TOKEN_PEPPER);
  if (otpHash !== user.passwordResetTokenHash) {
    user.passwordResetAttempts = (user.passwordResetAttempts || 0) + 1;
    await user.save();
    throw unauthorizedError('Invalid or expired OTP');
  }

  user.passwordHash = await hashPassword(password);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.passwordResetAttempts = 0;
  user.authVersion += 1;
  await user.save();
  await revokeAllUserSessions(user._id);

  return {
    reset: true,
    email: user.emailNormalized,
    message: 'Password updated. Sign in with the new password.',
  };
}
