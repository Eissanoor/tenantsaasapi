import { z } from 'zod';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid id');

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
  turnstileToken: z.string().min(1).optional(),
});

export const mfaSetupSchema = z.object({
  mfaToken: z.string().min(1),
  code: z.string().regex(/^\d{6}$/).optional(),
});

export const mfaVerifySchema = z.object({
  mfaToken: z.string().min(1),
  code: z.string().regex(/^\d{6}$/),
});

export const invitationAcceptSchema = z.object({
  token: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  password: z.string().min(10).max(128).optional(),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email(),
});

export const passwordResetConfirmSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(10).max(128),
});

export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid(),
});

export const workspaceSchema = z.object({
  tenantId: objectId,
  branchId: objectId.optional(),
});
