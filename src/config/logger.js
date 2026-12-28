import pino from 'pino';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["set-cookie"]',
  'password',
  'temporaryPassword',
  'passwordHash',
  'token',
  'refreshToken',
  'accessToken',
  'secret',
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_PEPPER',
  'TURNSTILE_SECRET_KEY',
  'csrfToken',
  'mfaToken',
  'invitationToken',
  'resetToken',
  'otp',
  'SMTP_PASS',
  'PLATFORM_ADMIN_PASSWORD',
];

export function createLogger(config) {
  return pino({
    level: config.LOG_LEVEL,
    redact: {
      paths: REDACT_PATHS,
      censor: '[Redacted]',
    },
    base: {
      service: 'tenantsaas-backend',
      env: config.NODE_ENV,
    },
  });
}
