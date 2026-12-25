import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { startTestRuntime } from '../fixtures/runtime.js';

describe('replica-set transactions', () => {
  let runtime;
  const collectionName = 'phase1_tx_fixture';

  beforeAll(async () => {
    runtime = await startTestRuntime();
  });

  afterAll(async () => {
    if (mongoose.connection.db) {
      await mongoose.connection.db.collection(collectionName).drop().catch(() => {});
    }
    await runtime?.stop();
  });

  it('commits a multi-document transaction on a replica set', async () => {
    const collection = mongoose.connection.db.collection(collectionName);
    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        await collection.insertMany(
          [
            { fixture: 'phase1', step: 1 },
            { fixture: 'phase1', step: 2 },
          ],
          { session },
        );
      });
    } finally {
      await session.endSession();
    }

    const count = await collection.countDocuments({ fixture: 'phase1' });
    expect(count).toBe(2);
  });

  it('rolls back a failed multi-document transaction', async () => {
    const collection = mongoose.connection.db.collection(collectionName);
    const session = await mongoose.startSession();

    await expect(
      session.withTransaction(async () => {
        await collection.insertOne({ fixture: 'rollback', step: 1 }, { session });
        throw new Error('forced rollback');
      }),
    ).rejects.toThrow(/forced rollback/);

    await session.endSession();

    const count = await collection.countDocuments({ fixture: 'rollback' });
    expect(count).toBe(0);
  });
});
