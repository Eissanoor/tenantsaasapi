import mongoose from 'mongoose';
import { applyBaseFields } from '../../infrastructure/database/plugins.js';

const moduleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    permissions: { type: [String], default: [] },
    dependencyIds: [{ type: mongoose.Schema.Types.ObjectId }],
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
  },
  { collection: 'modules' },
);

applyBaseFields(moduleSchema);

export const Module = mongoose.models.Module || mongoose.model('Module', moduleSchema);
