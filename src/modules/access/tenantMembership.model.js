import mongoose from 'mongoose';
import { applyTenantScope } from '../../infrastructure/database/plugins.js';
import { MEMBERSHIP_STATUS } from '../../constants/auth.js';

const tenantMembershipSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, required: true },
    branchIds: [{ type: mongoose.Schema.Types.ObjectId }],
    allBranches: { type: Boolean, default: false },
    status: {
      type: String,
      enum: Object.values(MEMBERSHIP_STATUS),
      default: MEMBERSHIP_STATUS.INVITED,
    },
    authVersion: { type: Number, default: 1 },
    invitationTokenHash: { type: String, select: false },
    invitationExpiresAt: { type: Date, select: false },
  },
  { collection: 'tenant_memberships' },
);

applyTenantScope(tenantMembershipSchema);
tenantMembershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });
tenantMembershipSchema.index({ tenantId: 1, roleId: 1 });

export const TenantMembership =
  mongoose.models.TenantMembership || mongoose.model('TenantMembership', tenantMembershipSchema);
