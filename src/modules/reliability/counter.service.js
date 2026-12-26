import { requireTenantId } from '../../core/repository/scopedQuery.js';
import { Counter } from './counter.model.js';

export async function allocateSequence({ tenantId, scope, periodKey = 'default', session }) {
  const counter = await Counter.findOneAndUpdate(
    {
      tenantId: requireTenantId(tenantId),
      scope,
      periodKey,
    },
    { $inc: { value: 1 }, $setOnInsert: { tenantId, scope, periodKey } },
    { upsert: true, returnDocument: 'after', session },
  );

  return counter.value;
}
