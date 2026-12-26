import { conflictError } from '../../core/errors/AppError.js';
import { hashRequest } from '../../utils/hash.js';
import { IDEMPOTENCY_STATE, IDEMPOTENCY_TTL_MS } from '../../constants/reliability.js';
import { IdempotencyRecord } from './idempotency.model.js';

function duplicateKey(error) {
  return error?.code === 11000;
}

export async function findIdempotencyRecord({ scope, operation, key, session }) {
  return IdempotencyRecord.findOne({
    scopeType: scope.scopeType,
    scopeKey: scope.scopeKey,
    operation,
    key,
  }).session(session || null);
}

export async function beginIdempotentCommand({ scope, operation, key, body, session }) {
  const requestHash = hashRequest(body);
  const existing = await findIdempotencyRecord({ scope, operation, key, session });

  if (existing) {
    if (existing.requestHash !== requestHash) {
      throw conflictError('Idempotency key was reused with a different request body');
    }
    if (existing.state === IDEMPOTENCY_STATE.COMPLETED) {
      return { replay: true, record: existing };
    }
    throw conflictError('The original command is still in progress');
  }

  try {
    const [record] = await IdempotencyRecord.create(
      [
        {
          ...scope,
          operation,
          key,
          requestHash,
          state: IDEMPOTENCY_STATE.STARTED,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        },
      ],
      session ? { session } : undefined,
    );

    return { replay: false, record, requestHash };
  } catch (error) {
    if (!duplicateKey(error)) {
      throw error;
    }

    const raced = await findIdempotencyRecord({ scope, operation, key });
    if (raced?.requestHash === requestHash && raced.state === IDEMPOTENCY_STATE.COMPLETED) {
      return { replay: true, record: raced };
    }
    throw conflictError('The original command is still in progress');
  }
}

export async function completeIdempotentCommand({ record, responseRef, statusCode, session }) {
  record.state = IDEMPOTENCY_STATE.COMPLETED;
  record.responseRef = responseRef;
  record.statusCode = statusCode;
  await record.save(session ? { session } : undefined);
}
