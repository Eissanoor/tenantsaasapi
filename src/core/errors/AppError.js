import { ERROR_CODES } from './errorCodes.js';
import { HTTP_STATUS } from '../../constants/http.js';

export class AppError extends Error {
  constructor({
    code = ERROR_CODES.INTERNAL_ERROR,
    message = 'An unexpected error occurred',
    statusCode = HTTP_STATUS.INTERNAL_ERROR,
    details,
    headers,
    expose = statusCode < 500,
  } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.headers = headers;
    this.expose = expose;
  }
}

export function notFoundError(message = 'Resource not found') {
  return new AppError({
    code: ERROR_CODES.NOT_FOUND,
    message,
    statusCode: HTTP_STATUS.NOT_FOUND,
  });
}

export function validationError(details, message = 'Check the submitted fields') {
  return new AppError({
    code: ERROR_CODES.VALIDATION_ERROR,
    message,
    statusCode: HTTP_STATUS.BAD_REQUEST,
    details,
  });
}

export function unavailableError(message = 'A required dependency is unavailable') {
  return new AppError({
    code: ERROR_CODES.SERVICE_UNAVAILABLE,
    message,
    statusCode: HTTP_STATUS.SERVICE_UNAVAILABLE,
    expose: true,
  });
}

export function unauthorizedError(message = 'Authentication required') {
  return new AppError({
    code: ERROR_CODES.UNAUTHORIZED,
    message,
    statusCode: HTTP_STATUS.UNAUTHORIZED,
  });
}

export function forbiddenError(message = 'You do not have access to this resource') {
  return new AppError({
    code: ERROR_CODES.FORBIDDEN,
    message,
    statusCode: HTTP_STATUS.FORBIDDEN,
  });
}

export function conflictError(message = 'The request conflicts with the current state') {
  return new AppError({
    code: ERROR_CODES.CONFLICT,
    message,
    statusCode: HTTP_STATUS.CONFLICT,
  });
}

export function rateLimitedError({ retryAfterSeconds, captchaRequired = false }) {
  return new AppError({
    code: ERROR_CODES.RATE_LIMITED,
    message: 'Too many attempts. Try again later.',
    statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
    details: { retryAfterSeconds, captchaRequired },
    headers: { 'Retry-After': String(retryAfterSeconds) },
  });
}
