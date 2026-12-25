import mongoose from 'mongoose';
import { applyBaseFields } from '../../infrastructure/database/plugins.js';

const platformAdminSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    permissions: { type: [String], default: [] },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    mfaRequired: { type: Boolean, default: true },
  },
  { collection: 'platform_admins' },
);

applyBaseFields(platformAdminSchema);

export const PlatformAdmin =
  mongoose.models.PlatformAdmin || mongoose.model('PlatformAdmin', platformAdminSchema);
