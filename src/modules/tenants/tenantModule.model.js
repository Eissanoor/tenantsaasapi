import mongoose from 'mongoose';
import { applyTenantScope } from '../../infrastructure/database/plugins.js';

const tenantModuleSchema = new mongoose.Schema(
  {
    moduleId: { type: mongoose.Schema.Types.ObjectId, required: true },
    enabled: { type: Boolean, default: true },
    configuration: { type: mongoose.Schema.Types.Mixed, default: {} },
    version: { type: Number, default: 1 },
  },
  { collection: 'tenant_modules' },
);

applyTenantScope(tenantModuleSchema);
tenantModuleSchema.index({ tenantId: 1, moduleId: 1 }, { unique: true });

export const TenantModule =
  mongoose.models.TenantModule || mongoose.model('TenantModule', tenantModuleSchema);
