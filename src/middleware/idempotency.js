import { HEADER_IDEMPOTENCY } from '../constants/reliability.js';
import { validationError } from '../core/errors/AppError.js';

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

export function requireIdempotencyKey(req, _res, next) {
  const key = req.get(HEADER_IDEMPOTENCY);
  if (!key || !KEY_PATTERN.test(key)) {
    next(
      validationError([
        {
          field: 'Idempotency-Key',
          message: 'A valid Idempotency-Key header is required',
        },
      ]),
    );
    return;
  }

  req.idempotencyKey = key;
  next();
}
