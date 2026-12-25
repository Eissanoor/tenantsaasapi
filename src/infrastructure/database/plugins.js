import mongoose from 'mongoose';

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
