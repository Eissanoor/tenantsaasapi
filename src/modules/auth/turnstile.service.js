import { forbiddenError, unavailableError } from '../../core/errors/AppError.js';

export async function verifyTurnstile({ config, token, ip }) {
  if (!token) {
    throw forbiddenError('CAPTCHA verification is required');
  }

  if (config.isTest) {
    if (token !== 'test-pass') {
      throw forbiddenError('CAPTCHA verification failed');
    }
    return;
  }

  if (!config.isProduction && config.TURNSTILE_SECRET_KEY.startsWith('local-dev')) {
    if (token !== 'dev-pass') {
      throw forbiddenError('CAPTCHA verification failed');
    }
    return;
  }

  try {
    const body = new URLSearchParams({
      secret: config.TURNSTILE_SECRET_KEY,
      response: token,
    });

    if (ip) {
      body.set('remoteip', ip);
    }

    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    });

    if (!response.ok) {
      throw unavailableError('CAPTCHA verification is unavailable');
    }

    const result = await response.json();
    if (!result.success) {
      throw forbiddenError('CAPTCHA verification failed');
    }
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw unavailableError('CAPTCHA verification is unavailable');
  }
}
