import mongoose from 'mongoose';
import { applyTenantScope } from '../../infrastructure/database/plugins.js';

const branchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, lowercase: true, trim: true },
    address: { type: String, trim: true },
    phone: { type: String, trim: true },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
  },
  { collection: 'branches' },
);

applyTenantScope(branchSchema);
branchSchema.index({ tenantId: 1, code: 1 }, { unique: true });
branchSchema.index({ tenantId: 1, status: 1 });

export const Branch = mongoose.models.Branch || mongoose.model('Branch', branchSchema);
