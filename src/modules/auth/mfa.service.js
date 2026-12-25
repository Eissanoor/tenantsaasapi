import * as OTPAuth from 'otpauth';
import { unauthorizedError, validationError } from '../../core/errors/AppError.js';
import { decryptSecret, encryptSecret } from '../../utils/crypto.js';
import { User } from './user.model.js';

export function isPlatformMfaEnforced(config) {
  return config?.NODE_ENV !== 'development';
}

export function createTotp(secret, email) {
  return new OTPAuth.TOTP({
    issuer: 'tenantSaaS',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

export async function beginMfaSetup({ user, config }) {
  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  user.mfaSecretEncrypted = encryptSecret(secret, config.REFRESH_TOKEN_PEPPER);
  user.mfaEnabled = false;
  await user.save();

  const totp = createTotp(secret, user.emailNormalized);
  return {
    secret,
    otpauthUrl: totp.toString(),
  };
}

export async function confirmMfaSetup({ user, code, config }) {
  if (!user.mfaSecretEncrypted) {
    throw validationError([{ field: 'code', message: 'MFA setup has not started' }]);
  }

  const secret = decryptSecret(user.mfaSecretEncrypted, config.REFRESH_TOKEN_PEPPER);
  const totp = createTotp(secret, user.emailNormalized);
  const delta = totp.validate({ token: String(code), window: 1 });

  if (delta === null) {
    throw unauthorizedError('Invalid MFA code');
  }

  user.mfaEnabled = true;
  await user.save();
}

export async function verifyMfaCode({ user, code, config }) {
  const fresh = await User.findById(user._id).select('+mfaSecretEncrypted');
  if (!fresh?.mfaEnabled || !fresh.mfaSecretEncrypted) {
    throw unauthorizedError('MFA is not enabled');
  }

  const secret = decryptSecret(fresh.mfaSecretEncrypted, config.REFRESH_TOKEN_PEPPER);
  const totp = createTotp(secret, fresh.emailNormalized);
  const delta = totp.validate({ token: String(code), window: 1 });

  if (delta === null) {
    throw unauthorizedError('Invalid MFA code');
  }
}
