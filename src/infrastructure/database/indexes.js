import { User } from '../../modules/auth/user.model.js';
import { RefreshToken } from '../../modules/auth/refreshToken.model.js';
import { PlatformAdmin } from '../../modules/auth/platformAdmin.model.js';
import { BusinessType } from '../../modules/tenants/businessType.model.js';
import { Module } from '../../modules/tenants/module.model.js';
import { Tenant } from '../../modules/tenants/tenant.model.js';
import { Branch } from '../../modules/tenants/branch.model.js';
import { Role } from '../../modules/access/role.model.js';
import { TenantMembership } from '../../modules/access/tenantMembership.model.js';
import { TenantModule } from '../../modules/tenants/tenantModule.model.js';
import { TenantSettings } from '../../modules/tenants/tenantSettings.model.js';
import { IdempotencyRecord } from '../../modules/reliability/idempotency.model.js';
import { Counter } from '../../modules/reliability/counter.model.js';
import { AuditLog } from '../../modules/reliability/auditLog.model.js';
import { OutboxEvent } from '../../modules/reliability/outboxEvent.model.js';
import { ProcessedEvent } from '../../modules/reliability/processedEvent.model.js';

const MODELS = [
  User,
  RefreshToken,
  PlatformAdmin,
  BusinessType,
  Module,
  Tenant,
  Branch,
  Role,
  TenantMembership,
  TenantModule,
  TenantSettings,
  IdempotencyRecord,
  Counter,
  AuditLog,
  OutboxEvent,
  ProcessedEvent,
];

export async function ensureIndexes() {
  await Promise.all(MODELS.map((model) => model.createIndexes()));
}
