import mongoose from 'mongoose';

const TRANSIENT_CODES = new Set([112, 251, 11600, 11602, 13435, 13436]);

function isTransient(error) {
  return (
    TRANSIENT_CODES.has(error?.code) ||
    error?.errorLabels?.includes('TransientTransactionError') ||
    error?.errorLabels?.includes('UnknownTransactionCommitResult')
  );
}

export async function withTransaction(work, { retries = 3 } = {}) {
  let lastError;

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } catch (error) {
      lastError = error;
      if (!isTransient(error) || attempt === retries) {
        throw error;
      }
    } finally {
      await session.endSession();
    }
  }

  throw lastError;
}
