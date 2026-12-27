import { HEADER_IDEMPOTENCY } from '../../constants/reliability.js';
import { forbiddenError, validationError } from '../../core/errors/AppError.js';

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
const LIST_KEYS = new Set(['limit', 'cursor', 'search', 'sort', 'status']);

export function applyActionRequest(req) {
  const { method, id, tenantId, ...rest } = req.body ?? {};
  const query = {};
  const body = {};
  const isListMethod = String(method || '').startsWith('list');

  for (const [key, value] of Object.entries(rest)) {
    if (isListMethod && LIST_KEYS.has(key)) {
      query[key] = value;
    } else {
      body[key] = value;
    }
  }

  req.actionMethod = method;
  req.params = {
    ...req.params,
    ...(id ? { id } : {}),
    ...(tenantId ? { tenantId } : {}),
  };
  Object.defineProperty(req, 'query', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: query,
  });
  req.body = body;
}

export function assertActionPermission(req, permission, scope) {
  if (!permission) {
    return;
  }

  const allowed =
    scope === 'platform'
      ? req.auth?.platformAdmin?.permissions?.includes(permission)
      : req.tenantContext?.permissions?.includes(permission);

  if (!allowed) {
    throw forbiddenError();
  }
}

export function assertIdempotencyKey(req) {
  const key = req.get(HEADER_IDEMPOTENCY);
  if (!key || !KEY_PATTERN.test(key)) {
    throw validationError([
      {
        field: 'Idempotency-Key',
        message: 'A valid Idempotency-Key header is required',
      },
    ]);
  }

  req.idempotencyKey = key;
}
