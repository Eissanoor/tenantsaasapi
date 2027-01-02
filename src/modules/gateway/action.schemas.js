import { z } from 'zod';
import {
  businessTypeCreateSchema,
  businessTypeUpdateSchema,
  moduleCreateSchema,
  moduleUpdateSchema,
  platformAdminCreateSchema,
  tenantOnboardSchema,
  tenantUpdateSchema,
} from '../tenants/platform.schemas.js';
import {
  branchCreateSchema,
  branchUpdateSchema,
  membershipInviteSchema,
  membershipUpdateSchema,
  roleCreateSchema,
  roleUpdateSchema,
  settingsUpdateSchema,
} from '../tenants/tenant.schemas.js';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid id');

const listFields = {
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().min(1).optional(),
  search: z.string().optional(),
  sort: z.string().optional(),
  status: z.string().optional(),
};

export const platformActionSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('listBusinessTypes'), ...listFields }),
  businessTypeCreateSchema.extend({ method: z.literal('createBusinessType') }),
  businessTypeUpdateSchema.extend({ method: z.literal('updateBusinessType'), id: objectId }),
  z.object({ method: z.literal('listModules'), ...listFields }),
  moduleCreateSchema.extend({ method: z.literal('createModule') }),
  moduleUpdateSchema.extend({ method: z.literal('updateModule'), id: objectId }),
  z.object({ method: z.literal('listTenants'), ...listFields }),
  tenantOnboardSchema.extend({ method: z.literal('onboardTenant') }),
  tenantUpdateSchema.extend({ method: z.literal('updateTenant'), tenantId: objectId }),
  z.object({ method: z.literal('suspendTenant'), tenantId: objectId }),
  platformAdminCreateSchema.extend({ method: z.literal('createAdmin') }),
  z.object({ method: z.literal('listAuditLogs'), ...listFields }),
  z.object({ method: z.literal('cacheMetrics') }),
]);

export const tenantActionSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('listBranches'), ...listFields }),
  z.object({ method: z.literal('getBranch'), id: objectId }),
  branchCreateSchema.extend({ method: z.literal('createBranch') }),
  branchUpdateSchema.extend({ method: z.literal('updateBranch'), id: objectId }),
  z.object({ method: z.literal('listRoles'), ...listFields }),
  roleCreateSchema.extend({ method: z.literal('createRole') }),
  roleUpdateSchema.extend({ method: z.literal('updateRole'), id: objectId }),
  z.object({ method: z.literal('listMemberships'), ...listFields }),
  membershipInviteSchema.extend({ method: z.literal('inviteMembership') }),
  membershipUpdateSchema.extend({ method: z.literal('updateMembership'), id: objectId }),
  z.object({ method: z.literal('getSettings') }),
  settingsUpdateSchema.extend({ method: z.literal('updateSettings') }),
  z.object({ method: z.literal('listAuditLogs'), ...listFields }),
]);
