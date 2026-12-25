import mongoose from 'mongoose';
import { applyTenantScope } from '../../infrastructure/database/plugins.js';

const tenantSettingsSchema = new mongoose.Schema(
  {
    currency: { type: String, default: 'PKR' },
    timezone: { type: String, default: 'Asia/Karachi' },
    language: { type: String, default: 'en' },
    invoiceSettings: { type: mongoose.Schema.Types.Mixed, default: {} },
    businessSettings: { type: mongoose.Schema.Types.Mixed, default: {} },
    version: { type: Number, default: 1 },
  },
  { collection: 'tenant_settings' },
);

applyTenantScope(tenantSettingsSchema);
tenantSettingsSchema.index({ tenantId: 1 }, { unique: true });

export const TenantSettings =
  mongoose.models.TenantSettings || mongoose.model('TenantSettings', tenantSettingsSchema);
