import { AppError, notFoundError } from '../core/errors/AppError.js';
import { ERROR_CODES } from '../core/errors/errorCodes.js';
import { errorResponse } from '../core/response/apiResponse.js';
import { HTTP_STATUS } from '../constants/http.js';

export function notFoundHandler(req, _res, next) {
  next(notFoundError(`Route ${req.method} ${req.path} was not found`));
}

export function errorHandler(logger) {
  return (err, req, res, _next) => {
    const requestId = req.requestId;
    const isAppError = err instanceof AppError;
    const statusCode = isAppError ? err.statusCode : HTTP_STATUS.INTERNAL_ERROR;
    const expose = isAppError ? err.expose : false;

    logger.error(
      {
        err: {
          name: err.name,
          message: err.message,
          code: err.code,
          statusCode,
        },
        requestId,
        method: req.method,
        path: req.originalUrl,
      },
      'request failed',
    );

    if (res.headersSent) {
      return;
    }

    if (isAppError && err.headers) {
      for (const [name, value] of Object.entries(err.headers)) {
        res.setHeader(name, value);
      }
    }

    res.status(statusCode).json(
      errorResponse({
        code: isAppError ? err.code : ERROR_CODES.INTERNAL_ERROR,
        message: expose ? err.message : 'An unexpected error occurred',
        details: expose ? err.details : undefined,
        requestId,
      }),
    );
  };
}
