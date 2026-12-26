import mongoose from 'mongoose';
import { applyMixedScope } from '../../infrastructure/database/plugins.js';

const processedEventSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, required: true },
    consumer: { type: String, required: true },
    processedAt: { type: Date, default: Date.now },
  },
  { collection: 'processed_events' },
);

applyMixedScope(processedEventSchema);
processedEventSchema.index({ scopeType: 1, scopeKey: 1, eventId: 1, consumer: 1 }, { unique: true });

export const ProcessedEvent =
  mongoose.models.ProcessedEvent || mongoose.model('ProcessedEvent', processedEventSchema);
