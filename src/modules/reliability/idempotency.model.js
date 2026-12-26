import mongoose from 'mongoose';
import { applyMixedScope } from '../../infrastructure/database/plugins.js';
import { IDEMPOTENCY_STATE } from '../../constants/reliability.js';

const idempotencySchema = new mongoose.Schema(
  {
    operation: { type: String, required: true },
    key: { type: String, required: true },
    requestHash: { type: String, required: true },
    responseRef: { type: mongoose.Schema.Types.Mixed },
    statusCode: { type: Number },
    state: {
      type: String,
      enum: Object.values(IDEMPOTENCY_STATE),
      default: IDEMPOTENCY_STATE.STARTED,
    },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'idempotency_records' },
);

applyMixedScope(idempotencySchema);
idempotencySchema.index({ scopeType: 1, scopeKey: 1, operation: 1, key: 1 }, { unique: true });
idempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const IdempotencyRecord =
  mongoose.models.IdempotencyRecord || mongoose.model('IdempotencyRecord', idempotencySchema);
