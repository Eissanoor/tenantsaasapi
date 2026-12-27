import mongoose from 'mongoose';
import { applyBaseFields } from '../../infrastructure/database/plugins.js';
import { USER_STATUS } from '../../constants/auth.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    emailNormalized: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, select: false },
    status: {
      type: String,
      enum: Object.values(USER_STATUS),
      default: USER_STATUS.INVITED,
      index: true,
    },
    lastLoginAt: { type: Date },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    passwordResetAttempts: { type: Number, default: 0, select: false },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecretEncrypted: { type: String, select: false },
    authVersion: { type: Number, default: 1 },
  },
  { collection: 'users' },
);

applyBaseFields(userSchema);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
