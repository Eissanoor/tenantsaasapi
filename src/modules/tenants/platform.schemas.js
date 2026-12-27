import { z } from 'zod';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid id');

export const businessTypeCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).optional(),
  defaultModuleIds: z.array(objectId).max(50).optional(),
});

export const businessTypeUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  defaultModuleIds: z.array(objectId).max(50).optional(),
  status: z.enum(['active', 'disabled']).optional(),
});

export const moduleCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(60),
  permissions: z.array(z.string().min(1)).max(100).optional(),
  dependencyIds: z.array(objectId).max(50).optional(),
});

export const moduleUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  permissions: z.array(z.string().min(1)).max(100).optional(),
  dependencyIds: z.array(objectId).max(50).optional(),
  status: z.enum(['active', 'disabled']).optional(),
});

export const tenantUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9-]+$/i)
    .optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

export const tenantOnboardSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(60),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9-]+$/i),
  businessTypeId: objectId,
  moduleIds: z.array(objectId).max(50).optional(),
  owner: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email(),
    phone: z.string().trim().max(40).optional(),
  }),
  branch: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      code: z.string().trim().min(1).max(40).optional(),
    })
    .optional(),
});

export const tenantIdParamSchema = z.object({
  tenantId: objectId,
});

export const platformAdminCreateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email(),
  password: z.string().min(10).max(128),
});
