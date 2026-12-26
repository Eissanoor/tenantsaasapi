import mongoose from 'mongoose';
import { applyTenantScope } from '../../infrastructure/database/plugins.js';

const counterSchema = new mongoose.Schema(
  {
    scope: { type: String, required: true },
    periodKey: { type: String, required: true },
    value: { type: Number, required: true, default: 0 },
  },
  { collection: 'counters' },
);

applyTenantScope(counterSchema);
counterSchema.index({ tenantId: 1, scope: 1, periodKey: 1 }, { unique: true });

export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);
