import mongoose from 'mongoose';
import { applyBaseFields } from '../../infrastructure/database/plugins.js';
import { TENANT_STATUS } from '../../constants/auth.js';

const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    businessTypeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    status: {
      type: String,
      enum: Object.values(TENANT_STATUS),
      default: TENANT_STATUS.ACTIVE,
    },
    operations: { type: [String], default: [] },
    settingsVersion: { type: Number, default: 1 },
  },
  { collection: 'tenants' },
);

applyBaseFields(tenantSchema);

export const Tenant = mongoose.models.Tenant || mongoose.model('Tenant', tenantSchema);
