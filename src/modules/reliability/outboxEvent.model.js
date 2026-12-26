import mongoose from 'mongoose';
import { applyMixedScope } from '../../infrastructure/database/plugins.js';
import { OUTBOX_STATE } from '../../constants/reliability.js';

const outboxEventSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true },
    aggregateType: { type: String, required: true },
    aggregateId: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    state: {
      type: String,
      enum: Object.values(OUTBOX_STATE),
      default: OUTBOX_STATE.PENDING,
    },
    attempts: { type: Number, default: 0 },
    availableAt: { type: Date, default: Date.now },
    leaseUntil: { type: Date },
    lastError: { type: String },
  },
  { collection: 'outbox_events' },
);

applyMixedScope(outboxEventSchema);
outboxEventSchema.index({ state: 1, availableAt: 1 });
outboxEventSchema.index({ scopeType: 1, scopeKey: 1, aggregateType: 1, aggregateId: 1 });

export const OutboxEvent =
  mongoose.models.OutboxEvent || mongoose.model('OutboxEvent', outboxEventSchema);
