import {
  OUTBOX_LEASE_MS,
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_STATE,
  SCOPE_TYPE,
} from '../../constants/reliability.js';
import { withTransaction } from '../../core/transaction/transactionManager.js';
import { OutboxEvent } from './outboxEvent.model.js';
import { ProcessedEvent } from './processedEvent.model.js';
import { invalidateFromEvent } from '../cache/invalidation.js';

const CONSUMERS = ['reliability.projection', 'cache.invalidate'];

export function assertWorkerScope(event) {
  if (!event?.scopeType || !event?.scopeKey) {
    throw new Error('Worker jobs require an explicit scope');
  }

  if (event.scopeType === SCOPE_TYPE.TENANT && !event.tenantId) {
    throw new Error('Tenant worker jobs require tenantId');
  }
}

export async function enqueueOutboxEvent({
  scope,
  eventType,
  aggregateType,
  aggregateId,
  payload,
  session,
}) {
  const [event] = await OutboxEvent.create(
    [
      {
        ...scope,
        eventType,
        aggregateType,
        aggregateId: String(aggregateId),
        payload: payload || {},
        state: OUTBOX_STATE.PENDING,
        availableAt: new Date(),
      },
    ],
    session ? { session } : undefined,
  );

  return event;
}

function backoffMs(attempts) {
  return Math.min(60_000, 500 * 2 ** Math.max(attempts - 1, 0));
}

export async function claimOutboxBatch({ limit = 10, now = new Date() } = {}) {
  const claimed = [];

  for (let index = 0; index < limit; index += 1) {
    const event = await OutboxEvent.findOneAndUpdate(
      {
        state: { $in: [OUTBOX_STATE.PENDING, OUTBOX_STATE.FAILED, OUTBOX_STATE.PROCESSING] },
        availableAt: { $lte: now },
        $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }, { leaseUntil: { $exists: false } }],
      },
      {
        $set: {
          state: OUTBOX_STATE.PROCESSING,
          leaseUntil: new Date(now.getTime() + OUTBOX_LEASE_MS),
        },
        $inc: { attempts: 1 },
      },
      { sort: { availableAt: 1 }, returnDocument: 'after' },
    );

    if (!event) {
      break;
    }
    claimed.push(event);
  }

  return claimed;
}

async function runConsumer({ event, consumer, session, fail, cache }) {
  assertWorkerScope(event);

  if (fail) {
    throw new Error('forced consumer failure');
  }

  if (consumer === 'cache.invalidate') {
    await invalidateFromEvent(event, cache);
  }

  const existing = await ProcessedEvent.findOne({
    scopeType: event.scopeType,
    scopeKey: event.scopeKey,
    eventId: event._id,
    consumer,
  }).session(session);

  if (existing) {
    return;
  }

  await ProcessedEvent.create(
    [
      {
        scopeType: event.scopeType,
        scopeKey: event.scopeKey,
        tenantId: event.tenantId,
        eventId: event._id,
        consumer,
        processedAt: new Date(),
      },
    ],
    { session },
  );
}

export async function processClaimedEvent(event, { fail = false, cache } = {}) {
  try {
    await withTransaction(async (session) => {
      for (const consumer of CONSUMERS) {
        await runConsumer({ event, consumer, session, fail, cache });
      }

      await OutboxEvent.updateOne(
        { _id: event._id },
        {
          $set: {
            state: OUTBOX_STATE.PUBLISHED,
            leaseUntil: null,
            lastError: null,
          },
        },
        { session },
      );
    });
    return { ok: true };
  } catch (error) {
    const dead = event.attempts >= OUTBOX_MAX_ATTEMPTS;
    await OutboxEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          state: dead ? OUTBOX_STATE.DEAD : OUTBOX_STATE.FAILED,
          availableAt: new Date(Date.now() + backoffMs(event.attempts)),
          leaseUntil: null,
          lastError: error.message,
        },
      },
    );
    return { ok: false, dead, error };
  }
}

export async function processOutboxBatch(options = {}) {
  const claimed = await claimOutboxBatch(options);
  const results = [];
  for (const event of claimed) {
    results.push(await processClaimedEvent(event, options));
  }
  return { claimed: claimed.length, results };
}

export async function replayDeadLetter(eventId) {
  return OutboxEvent.findOneAndUpdate(
    { _id: eventId, state: OUTBOX_STATE.DEAD },
    {
      $set: {
        state: OUTBOX_STATE.PENDING,
        availableAt: new Date(),
        leaseUntil: null,
      },
    },
    { returnDocument: 'after' },
  );
}
