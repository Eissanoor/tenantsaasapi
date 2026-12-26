import mongoose from 'mongoose';
import { SCOPE_TYPE } from '../../constants/reliability.js';

export function applyBaseFields(schema) {
  schema.add({
    schemaVersion: { type: Number, default: 1 },
  });
  schema.set('timestamps', true);
}

export function applyTenantScope(schema) {
  applyBaseFields(schema);
  schema.add({
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },
  });
}

export function applyMixedScope(schema) {
  applyBaseFields(schema);
  schema.add({
    scopeType: {
      type: String,
      enum: Object.values(SCOPE_TYPE),
      required: true,
      immutable: true,
    },
    scopeKey: {
      type: String,
      required: true,
      immutable: true,
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      immutable: true,
      required() {
        return this.scopeType === SCOPE_TYPE.TENANT;
      },
    },
  });
}
