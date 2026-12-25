import mongoose from 'mongoose';
import { applyTenantScope } from '../../infrastructure/database/plugins.js';

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, lowercase: true, trim: true },
    permissions: { type: [String], default: [] },
    isSystemRole: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
  },
  { collection: 'roles' },
);

applyTenantScope(roleSchema);
roleSchema.index({ tenantId: 1, code: 1 }, { unique: true });

export const Role = mongoose.models.Role || mongoose.model('Role', roleSchema);
