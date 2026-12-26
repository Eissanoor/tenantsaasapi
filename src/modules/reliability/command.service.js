import { withTransaction } from '../../core/transaction/transactionManager.js';
import { beginIdempotentCommand, completeIdempotentCommand } from './idempotency.service.js';

export async function runIdempotentCommand({
  scope,
  operation,
  key,
  body,
  statusCode = 201,
  work,
}) {
  return withTransaction(async (session) => {
    const started = await beginIdempotentCommand({
      scope,
      operation,
      key,
      body,
      session,
    });

    if (started.replay) {
      return {
        replay: true,
        statusCode: started.record.statusCode || statusCode,
        data: started.record.responseRef,
      };
    }

    const data = await work(session);
    await completeIdempotentCommand({
      record: started.record,
      responseRef: data,
      statusCode,
      session,
    });

    return { replay: false, statusCode, data };
  });
}
