import mongoose from 'mongoose';
import { applyBaseFields } from '../../infrastructure/database/plugins.js';

const businessTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true },
    defaultModuleIds: [{ type: mongoose.Schema.Types.ObjectId }],
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
  },
  { collection: 'business_types' },
);

applyBaseFields(businessTypeSchema);

export const BusinessType =
  mongoose.models.BusinessType || mongoose.model('BusinessType', businessTypeSchema);
