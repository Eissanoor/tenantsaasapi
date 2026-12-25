import { z } from 'zod';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid id');

export const idParamSchema = z.object({
  id: objectId,
});

export const branchCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(40),
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
});

export const branchUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
  status: z.enum(['active', 'disabled']).optional(),
});

export const roleCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(60),
  permissions: z.array(z.string().min(1)).max(100),
});

export const roleUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  permissions: z.array(z.string().min(1)).max(100).optional(),
  status: z.enum(['active', 'disabled']).optional(),
});

export const membershipInviteSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(1).max(120).optional(),
  roleId: objectId,
  allBranches: z.boolean().optional(),
  branchIds: z.array(objectId).max(50).optional(),
});

export const membershipUpdateSchema = z.object({
  roleId: objectId.optional(),
  status: z.enum(['active', 'suspended']).optional(),
  allBranches: z.boolean().optional(),
  branchIds: z.array(objectId).max(50).optional(),
});

export const settingsUpdateSchema = z.object({
  currency: z.string().trim().min(3).max(3).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  language: z.string().trim().min(2).max(10).optional(),
  invoiceSettings: z.record(z.string(), z.unknown()).optional(),
  businessSettings: z.record(z.string(), z.unknown()).optional(),
  version: z.number().int().positive().optional(),
});
