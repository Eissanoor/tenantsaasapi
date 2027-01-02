import { z } from 'zod';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/);

const bodies = {
  '/api/v1/auth/login': z.object({
    email: z.string().email(),
    password: z.string(),
    turnstileToken: z.string().optional(),
  }),
  '/api/v1/auth/invitations/accept': z.object({
    token: z.string(),
    name: z.string().optional(),
    password: z.string().optional(),
  }),
  '/api/v1/auth/password/reset': z.object({
    email: z.string().email(),
  }),
  '/api/v1/auth/password/reset/confirm': z.object({
    email: z.string().email(),
    otp: z.string(),
    password: z.string(),
  }),
  '/api/v1/session/workspace': z.object({
    tenantId: objectId,
    branchId: objectId.optional(),
  }),
  '/api/v1/platform': z.object({
    method: z.enum([
      'listBusinessTypes',
      'createBusinessType',
      'updateBusinessType',
      'listModules',
      'createModule',
      'updateModule',
      'listTenants',
      'onboardTenant',
      'updateTenant',
      'suspendTenant',
      'createAdmin',
      'listAuditLogs',
      'cacheMetrics',
    ]),
    id: objectId.optional(),
    name: z.string().optional(),
    code: z.string().optional(),
    slug: z.string().optional(),
    email: z.string().email().optional(),
    password: z.string().optional(),
    description: z.string().optional(),
    businessTypeId: objectId.optional(),
    tenantId: objectId.optional(),
    defaultModuleIds: z.array(objectId).optional(),
    moduleIds: z.array(objectId).optional(),
    permissions: z.array(z.string()).optional(),
    dependencyIds: z.array(objectId).optional(),
    owner: z
      .object({
        name: z.string(),
        email: z.string().email(),
        phone: z.string().optional(),
      })
      .optional(),
    limit: z.number().optional(),
    cursor: z.string().optional(),
    search: z.string().optional(),
    sort: z.string().optional(),
    status: z.string().optional(),
  }),
  '/api/v1/tenant': z.object({
    method: z.enum([
      'listBranches',
      'getBranch',
      'createBranch',
      'updateBranch',
      'listRoles',
      'createRole',
      'updateRole',
      'listMemberships',
      'inviteMembership',
      'updateMembership',
      'getSettings',
      'updateSettings',
      'listAuditLogs',
    ]),
    id: objectId.optional(),
    name: z.string().optional(),
    code: z.string().optional(),
    address: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().email().optional(),
    roleId: objectId.optional(),
    permissions: z.array(z.string()).optional(),
    allBranches: z.boolean().optional(),
    branchIds: z.array(objectId).optional(),
    currency: z.string().optional(),
    timezone: z.string().optional(),
    language: z.string().optional(),
    version: z.number().optional(),
    status: z.string().optional(),
    limit: z.number().optional(),
    cursor: z.string().optional(),
    search: z.string().optional(),
    sort: z.string().optional(),
  }),
};

const bodyExamples = {
  '/api/v1/auth/login': {
    email: 'admin@tenantsaas.local',
    password: 'your-superadmin-or-owner-password',
  },
  '/api/v1/auth/invitations/accept': {
    token: 'invitation-token-from-onboard-response',
    name: 'Business Owner',
    password: 'OwnerPass123!',
  },
  '/api/v1/auth/password/reset': {
    email: 'admin@tenantsaas.local',
  },
  '/api/v1/auth/password/reset/confirm': {
    email: 'admin@tenantsaas.local',
    otp: '482193',
    password: 'NewOwnerPass123!',
  },
  '/api/v1/platform': {
    method: 'listTenants',
  },
  '/api/v1/tenant': {
    method: 'listBranches',
  },
};

const tenantHeader = {
  name: 'x-tenant-id',
  in: 'header',
  required: true,
  schema: { type: 'string', example: '64b0f0f0f0f0f0f0f0f0f0f0' },
  description: 'Tenant id from GET /api/v1/session/bootstrap (`data.activeTenant.id`). Required on POST /api/v1/tenant.',
};

const branchHeader = {
  name: 'x-branch-id',
  in: 'header',
  required: false,
  schema: { type: 'string' },
  description: 'Optional branch id from bootstrap. Omit it to use the tenant-wide scope allowed by the membership.',
};

const csrfHeader = {
  name: 'x-csrf-token',
  in: 'header',
  required: true,
  schema: { type: 'string' },
  description: 'Must match the `csrf_token` cookie and `data.csrfToken` from the completed login.',
};

const idempotencyHeader = {
  name: 'Idempotency-Key',
  in: 'header',
  required: false,
  schema: { type: 'string', example: 'onboard-city-battery-01' },
  description:
    'Required when method is onboardTenant, createBranch, createRole, or inviteMembership. The same key and request body replay the original result. The same key with a different body returns 409.',
};

function pathParams(path) {
  const names = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
  if (!names.length) {
    return undefined;
  }

  return names.map((name) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string' },
    description:
      name === 'sessionId' ? 'Session id from GET /api/v1/auth/sessions.' : 'Resource id.',
  }));
}

const routes = [
  {
    method: 'post',
    path: '/api/v1/auth/login',
    tag: 'Auth',
    summary: 'Login as superadmin or business admin',
    description: `
Both administrator types use this same login route.

**Superadmin**
1. Send \`PLATFORM_ADMIN_EMAIL\` and \`PLATFORM_ADMIN_PASSWORD\` from \`.env\`.
2. A successful login returns \`accessToken\`, \`csrfToken\`, and \`platformAdmin: true\`.
3. Paste \`accessToken\` into Scalar Authentication, then call POST /api/v1/platform with \`{ "method": "listTenants" }\`.

**Business admin (tenant owner)**
1. The owner must already have accepted the invitation from POST /api/v1/auth/invitations/accept.
2. Send the owner email and the password chosen during invitation accept.
3. A successful business admin login returns \`accessToken\`, \`csrfToken\`, and \`platformAdmin: false\`.
4. Paste \`accessToken\` into Scalar Authentication, then call GET /api/v1/session/bootstrap.

After repeated failures, include \`turnstileToken: "dev-pass"\` in local development.
    `.trim(),
    public: true,
    successExample: {
      success: true,
      data: {
        accessToken: 'jwt-access-token',
        expiresIn: 600,
        csrfToken: 'csrf-token',
        user: {
          id: '64b0f0f0f0f0f0f0f0f0f0f0',
          name: 'Platform Admin',
          email: 'admin@tenantsaas.local',
          status: 'active',
          mfaEnabled: false,
        },
        platformAdmin: true,
      },
      requestId: 'req-example',
    },
    extraSuccessExamples: {
      businessAdminLogin: {
        summary: 'Business admin login returns an access token',
        value: {
          success: true,
          data: {
            accessToken: 'jwt-access-token',
            expiresIn: 600,
            csrfToken: 'csrf-token',
            user: {
              id: '64b0f0f0f0f0f0f0f0f0f0f0',
              name: 'Business Owner',
              email: 'owner@example.com',
              status: 'active',
              mfaEnabled: false,
            },
            platformAdmin: false,
          },
          requestId: 'req-example',
        },
      },
    },
  },
  {
    method: 'post',
    path: '/api/v1/auth/refresh',
    tag: 'Auth',
    summary: 'Rotate the refresh token cookie',
    description:
      'Uses the HttpOnly `refresh_token` cookie. Send header `x-csrf-token` with the `csrfToken` from the completed login. Returns a new `accessToken`. Works for both superadmin and business admin sessions.',
    public: true,
    csrf: true,
  },
  {
    method: 'post',
    path: '/api/v1/auth/logout',
    tag: 'Auth',
    summary: 'Revoke the current refresh session',
    description:
      'Uses the `refresh_token` cookie and header `x-csrf-token`. Clears the auth cookies for the current superadmin or business admin session.',
    public: true,
    csrf: true,
  },
  {
    method: 'post',
    path: '/api/v1/auth/invitations/accept',
    tag: 'Auth',
    summary: 'Accept a business admin or staff invitation',
    description: `
This route is kept for older invited accounts.

New staff invites no longer need this step. \`inviteMembership\` creates a temporary password, emails the username, password, role, and branch details, and the staff member signs in with POST /api/v1/auth/login.

If an older invitation token is still pending, send the token, the staff name, and a password of at least 10 characters. If the email already has an active account, accept the invitation after signing in, and omit \`password\`.
    `.trim(),
    public: true,
  },
  {
    method: 'post',
    path: '/api/v1/auth/password/reset',
    tag: 'Auth',
    summary: 'Request a password reset OTP',
    description: `
Step 1 of password reset.

1. Send the account email.
2. The API checks that the email exists in the database.
3. If the account is active, a 6-digit OTP is created and emailed when SMTP is configured.
4. The OTP expires in 10 minutes.

Unknown emails return \`404\` with \`No account exists for this email\`.
In local development without SMTP, the response includes \`otp\` so you can finish the reset in Scalar.
    `.trim(),
    public: true,
    successExample: {
      success: true,
      data: {
        sent: true,
        email: 'admin@tenantsaas.local',
        expiresInSeconds: 600,
        message: 'A 6-digit OTP was sent to this email. It expires in 10 minutes.',
      },
      requestId: 'req-example',
    },
  },
  {
    method: 'post',
    path: '/api/v1/auth/password/reset/confirm',
    tag: 'Auth',
    summary: 'Confirm OTP and set a new password',
    description: `
Step 2 of password reset.

1. Send the same email, the 6-digit OTP, and a new password of at least 10 characters.
2. A valid OTP updates the password and signs the user out of existing sessions.
3. Sign in again with POST /api/v1/auth/login using the new password.
    `.trim(),
    public: true,
    successExample: {
      success: true,
      data: {
        reset: true,
        email: 'admin@tenantsaas.local',
        message: 'Password updated. Sign in with the new password.',
      },
      requestId: 'req-example',
    },
  },
  {
    method: 'get',
    path: '/api/v1/auth/sessions',
    tag: 'Auth',
    summary: 'List active sessions',
    description: 'Requires a completed login Bearer token. Lists refresh sessions for the current user.',
    auth: true,
  },
  {
    method: 'delete',
    path: '/api/v1/auth/sessions/{sessionId}',
    tag: 'Auth',
    summary: 'Revoke a session',
    description: 'Requires a completed login Bearer token. Revokes one session id from GET /api/v1/auth/sessions.',
    auth: true,
  },
  {
    method: 'get',
    path: '/api/v1/session/bootstrap',
    tag: 'Session',
    summary: 'Return the authorized session bootstrap',
    description: `
Call this after pasting a Bearer token.

**Superadmin:** \`platformAdmin\` is an object with platform permissions. \`workspaces\` is empty unless that user also belongs to a tenant.

**Business admin:** \`platformAdmin\` is \`null\`. Copy \`activeTenant.id\` or \`workspaces[0].id\` and send it as header \`x-tenant-id\` on POST /api/v1/tenant. Optional header \`x-tenant-id\` on this route selects a workspace when the user belongs to more than one business.
    `.trim(),
    auth: true,
    optionalTenant: true,
  },
  {
    method: 'post',
    path: '/api/v1/session/workspace',
    tag: 'Session',
    summary: 'Switch tenant and branch',
    description:
      'Business admin route. Send the Bearer token and a body with `tenantId` (and optional `branchId`) from bootstrap. Returns the same shape as GET /api/v1/session/bootstrap for the selected workspace.',
    auth: true,
  },
  {
    method: 'post',
    path: '/api/v1/platform',
    tag: 'Platform',
    summary: 'Run a superadmin action',
    description: `
Superadmin only. One endpoint for every platform action. Send the Bearer token and a JSON body with \`method\`.

**Methods**
- \`listBusinessTypes\`, \`listModules\`, \`listTenants\`, \`listAuditLogs\` — optional \`limit\`, \`cursor\`, \`search\`, \`sort\`, \`status\`
- \`cacheMetrics\` — cache hit/miss counters for this process
- \`createBusinessType\` — \`name\`, \`code\`, optional \`description\`, \`defaultModuleIds\`
- \`updateBusinessType\` — \`id\` plus fields to change
- \`createModule\` — \`name\`, \`code\`, optional \`permissions\`, \`dependencyIds\`
- \`updateModule\` — \`id\` plus fields to change
- \`onboardTenant\` — \`name\`, \`code\`, \`slug\`, \`businessTypeId\`, \`owner\`; requires \`Idempotency-Key\`. When \`owner.email\` is filled, a random password is created and emailed with the business details. Local development without SMTP returns \`temporaryPassword\`.
- \`updateTenant\` — \`tenantId\` plus \`name\`, \`slug\`, or \`status\`
- \`suspendTenant\` — \`tenantId\`
- \`createAdmin\` — \`email\`, \`password\`, optional \`name\`

Example: \`{ "method": "listTenants" }\`
    `.trim(),
    auth: true,
    gateway: true,
    idempotency: true,
  },
  {
    method: 'post',
    path: '/api/v1/tenant',
    tag: 'Tenant',
    summary: 'Run a business admin action',
    description: `
Business admin and staff use this one endpoint. Send the Bearer token, header \`x-tenant-id\`, and a JSON body with \`method\`.

**Methods**
- \`listBranches\`, \`listRoles\`, \`listMemberships\`, \`listAuditLogs\` — optional \`limit\`, \`cursor\`, \`search\`, \`sort\`, \`status\`
- \`getBranch\` — \`id\`
- \`createBranch\` — \`name\`, \`code\`; requires \`Idempotency-Key\`
- \`updateBranch\` — \`id\` plus fields to change
- \`createRole\` — \`name\`, \`code\`, \`permissions\`; requires \`Idempotency-Key\`
- \`updateRole\` — \`id\` plus fields to change
- \`inviteMembership\` — \`email\`, \`roleId\`, and \`branchIds\` or \`allBranches\`; requires \`Idempotency-Key\`. A temporary password is created and emailed with the username, role, and branch details. Local development without SMTP returns \`temporaryPassword\`.
- \`updateMembership\` — \`id\` plus fields to change
- \`getSettings\`
- \`updateSettings\` — settings fields and optional \`version\`

Example: \`{ "method": "listBranches" }\`
    `.trim(),
    auth: true,
    tenant: true,
    gateway: true,
    idempotency: true,
  },
];

export function registerPhase2Paths(registry, { successEnvelope, errorEnvelope }) {
  const json = (schema, description, example, examples) => ({
    description,
    content: {
      'application/json': {
        schema,
        ...(example ? { example } : {}),
        ...(examples ? { examples } : {}),
      },
    },
  });

  const errors = {
    400: json(errorEnvelope, 'Validation error'),
    401: json(errorEnvelope, 'Authentication required'),
    403: json(errorEnvelope, 'Forbidden'),
    404: json(errorEnvelope, 'Resource not found'),
    409: json(errorEnvelope, 'Conflict'),
    429: json(errorEnvelope, 'Too many attempts'),
  };

  for (const route of routes) {
    const bodySchema = bodies[route.path];
    const parameters = [
      ...(pathParams(route.path) || []),
      ...(route.tenant ? [tenantHeader, branchHeader] : []),
      ...(route.optionalTenant
        ? [
            { ...tenantHeader, required: false },
            branchHeader,
          ]
        : []),
      ...(route.csrf ? [csrfHeader] : []),
      ...(route.idempotency ? [idempotencyHeader] : []),
    ];

    const successStatus = route.created ? 201 : 200;

    registry.registerPath({
      method: route.method,
      path: route.path,
      tags: [route.tag],
      summary: route.summary,
      description: route.description,
      security: route.auth ? [{ bearerAuth: [] }] : undefined,
      ...(bodySchema
        ? {
            request: {
              body: {
                content: {
                  'application/json': {
                    schema: bodySchema,
                    ...(bodyExamples[route.path] ? { example: bodyExamples[route.path] } : {}),
                  },
                },
              },
            },
          }
        : {}),
      ...(parameters.length ? { parameters } : {}),
      responses: {
        [successStatus]: json(
          successEnvelope,
          route.created ? 'Created' : 'Success',
          route.successExample,
          route.extraSuccessExamples,
        ),
        ...(route.gateway ? { 201: json(successEnvelope, 'Created') } : {}),
        ...errors,
      },
    });
  }
}
