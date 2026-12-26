import mongoose from 'mongoose';
import { applyMixedScope } from '../../infrastructure/database/plugins.js';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId },
    actorType: { type: String, enum: ['user', 'platformAdmin', 'system'], required: true },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String },
    branchId: { type: mongoose.Schema.Types.ObjectId },
    requestId: { type: String },
    result: { type: String, enum: ['success', 'failure'], default: 'success' },
    before: { type: mongoose.Schema.Types.Mixed },
    after: { type: mongoose.Schema.Types.Mixed },
    at: { type: Date, default: Date.now },
  },
  { collection: 'audit_logs' },
);

applyMixedScope(auditLogSchema);
auditLogSchema.index({ scopeType: 1, scopeKey: 1, at: -1, _id: -1 });
auditLogSchema.index({ scopeType: 1, scopeKey: 1, resourceType: 1, resourceId: 1, at: -1 });

function rejectMutation() {
  throw new Error('Audit logs are append-only');
}

auditLogSchema.pre('save', function rejectExistingSave() {
  if (!this.isNew) {
    rejectMutation();
  }
});
auditLogSchema.pre('updateOne', rejectMutation);
auditLogSchema.pre('updateMany', rejectMutation);
auditLogSchema.pre('findOneAndUpdate', rejectMutation);
auditLogSchema.pre('deleteOne', rejectMutation);
auditLogSchema.pre('deleteMany', rejectMutation);
auditLogSchema.pre('findOneAndDelete', rejectMutation);

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
