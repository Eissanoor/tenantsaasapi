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
    token: z.string(),
    password: z.string(),
  }),
  '/api/v1/auth/mfa/setup': z.object({
    mfaToken: z.string(),
    code: z.string().optional(),
  }),
  '/api/v1/auth/mfa/verify': z.object({
    mfaToken: z.string(),
    code: z.string(),
  }),
  '/api/v1/session/workspace': z.object({
    tenantId: objectId,
    branchId: objectId.optional(),
  }),
  '/api/v1/platform/business-types': z.object({
    name: z.string(),
    code: z.string(),
    description: z.string().optional(),
    defaultModuleIds: z.array(objectId).optional(),
  }),
  '/api/v1/platform/modules': z.object({
    name: z.string(),
    code: z.string(),
    permissions: z.array(z.string()).optional(),
    dependencyIds: z.array(objectId).optional(),
  }),
  '/api/v1/platform/tenants': z.object({
    name: z.string(),
    code: z.string(),
    slug: z.string(),
    businessTypeId: objectId,
    moduleIds: z.array(objectId).optional(),
    owner: z.object({
      name: z.string(),
      email: z.string().email(),
      phone: z.string().optional(),
    }),
  }),
  '/api/v1/branches': z.object({
    name: z.string(),
    code: z.string(),
    address: z.string().optional(),
    phone: z.string().optional(),
  }),
  '/api/v1/roles': z.object({
    name: z.string(),
    code: z.string(),
    permissions: z.array(z.string()),
  }),
  '/api/v1/memberships': z.object({
    email: z.string().email(),
    name: z.string().optional(),
    roleId: objectId,
    allBranches: z.boolean().optional(),
    branchIds: z.array(objectId).optional(),
  }),
  '/api/v1/settings': z.object({
    currency: z.string().optional(),
    timezone: z.string().optional(),
    language: z.string().optional(),
    version: z.number().optional(),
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
  '/api/v1/auth/mfa/setup': {
    mfaToken: 'mfa-token-from-login',
  },
  '/api/v1/auth/mfa/verify': {
    mfaToken: 'mfa-token-from-login',
    code: '123456',
  },
  '/api/v1/platform/tenants': {
    name: 'City Battery Shop',
    code: 'city-battery',
    slug: 'city-battery',
    businessTypeId: '64b0f0f0f0f0f0f0f0f0f0f0',
    owner: {
      name: 'Business Owner',
      email: 'owner@example.com',
    },
  },
};

const tenantHeader = {
  name: 'x-tenant-id',
  in: 'header',
  required: true,
  schema: { type: 'string', example: '64b0f0f0f0f0f0f0f0f0f0f0' },
  description: 'Tenant id from GET /api/v1/session/bootstrap (`data.activeTenant.id`). Required on every Tenant route.',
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
      name === 'sessionId'
        ? 'Session id from GET /api/v1/auth/sessions.'
        : name === 'tenantId'
          ? 'Tenant id from GET /api/v1/platform/tenants.'
          : 'Resource id.',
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
2. First login returns \`mfaSetupRequired: true\` and \`mfaToken\`. Continue at POST /api/v1/auth/mfa/setup.
3. Later logins return \`mfaRequired: true\` and \`mfaToken\`. Continue at POST /api/v1/auth/mfa/verify.
4. Superadmin login does not return \`accessToken\` until MFA succeeds.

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
        mfaSetupRequired: true,
        mfaToken: 'mfa-token-from-login',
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
      superadminLaterLogin: {
        summary: 'Later superadmin login asks for an MFA code',
        value: {
          success: true,
          data: {
            mfaRequired: true,
            mfaToken: 'mfa-token-from-login',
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
Business admin first-time setup.

1. Superadmin onboards a tenant with POST /api/v1/platform/tenants.
2. In development, copy \`invitationToken\` from that response.
3. Send the token, the owner name, and a password of at least 10 characters.
4. Then login with POST /api/v1/auth/login using the owner email and that password.

If the email already has an active account, accept the invitation after signing in, and omit \`password\`.
    `.trim(),
    public: true,
  },
  {
    method: 'post',
    path: '/api/v1/auth/password/reset',
    tag: 'Auth',
    summary: 'Request a password reset',
    description:
      'Starts a password reset for a superadmin or business admin email. In development the response may include `resetToken`. Production never returns the token.',
    public: true,
  },
  {
    method: 'post',
    path: '/api/v1/auth/password/reset/confirm',
    tag: 'Auth',
    summary: 'Confirm a password reset',
    description: 'Sets a new password of at least 10 characters and revokes existing sessions.',
    public: true,
  },
  {
    method: 'post',
    path: '/api/v1/auth/mfa/setup',
    tag: 'Auth',
    summary: 'Start or confirm superadmin MFA setup',
    description: `
First superadmin login only.

1. Login returns \`mfaSetupRequired\` and \`mfaToken\`.
2. Call this route with \`mfaToken\` and no \`code\` to receive \`secret\` and \`otpauthUrl\`.
3. Add \`secret\` to an authenticator app.
4. Call this route again with \`mfaToken\` and the 6-digit \`code\`.
5. Copy \`data.accessToken\` into Scalar Authentication. \`platformAdmin\` is \`true\`.

The MFA token expires after 10 minutes. If it expires, login again.
    `.trim(),
    public: true,
    successExample: {
      success: true,
      data: {
        secret: 'BASE32SECRET',
        otpauthUrl: 'otpauth://totp/tenantSaaS:admin@tenantsaas.local?secret=BASE32SECRET&issuer=tenantSaaS',
      },
      requestId: 'req-example',
    },
  },
  {
    method: 'post',
    path: '/api/v1/auth/mfa/verify',
    tag: 'Auth',
    summary: 'Verify a superadmin MFA code',
    description: `
Later superadmin logins.

1. Login returns \`mfaRequired\` and \`mfaToken\`.
2. Send \`mfaToken\` and the current 6-digit authenticator \`code\`.
3. Copy \`data.accessToken\` into Scalar Authentication.
4. Call Platform routes such as GET /api/v1/platform/tenants.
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
          mfaEnabled: true,
        },
        platformAdmin: true,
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

**Business admin:** \`platformAdmin\` is \`null\`. Copy \`activeTenant.id\` or \`workspaces[0].id\` and send it as header \`x-tenant-id\` on Tenant routes. Optional header \`x-tenant-id\` on this route selects a workspace when the user belongs to more than one business.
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
    method: 'get',
    path: '/api/v1/platform/business-types',
    tag: 'Platform',
    summary: 'List business types',
    description: 'Superadmin only. Complete MFA login and paste the Bearer token. Copy a business type `id` for tenant onboarding.',
    auth: true,
  },
  {
    method: 'post',
    path: '/api/v1/platform/business-types',
    tag: 'Platform',
    summary: 'Create a business type',
    description: 'Superadmin only. Create this after catalogue modules exist if you want `defaultModuleIds`.',
    auth: true,
    created: true,
  },
  {
    method: 'get',
    path: '/api/v1/platform/modules',
    tag: 'Platform',
    summary: 'List catalogue modules',
    description: 'Superadmin only. Use module ids when creating a business type or onboarding a tenant.',
    auth: true,
  },
  {
    method: 'post',
    path: '/api/v1/platform/modules',
    tag: 'Platform',
    summary: 'Create a catalogue module',
    description: 'Superadmin only. `npm run db:seed` already creates Sales, Inventory, and Accounts for local development.',
    auth: true,
    created: true,
  },
  {
    method: 'get',
    path: '/api/v1/platform/tenants',
    tag: 'Platform',
    summary: 'List tenants',
    description: 'Superadmin only. Use this after MFA login to confirm the Bearer token works.',
    auth: true,
  },
  {
    method: 'post',
    path: '/api/v1/platform/tenants',
    tag: 'Platform',
    summary: 'Onboard a tenant and invite the business admin',
    description: `
Superadmin only.

1. Paste the superadmin Bearer token.
2. Send the business name, code, slug, \`businessTypeId\`, and owner name/email.
3. In development, copy \`invitationToken\` from the response.
4. The owner accepts that token at POST /api/v1/auth/invitations/accept, then logs in as business admin.
    `.trim(),
    auth: true,
    created: true,
    successExample: {
      success: true,
      data: {
        tenant: {
          id: '64b0f0f0f0f0f0f0f0f0f0f0',
          name: 'City Battery Shop',
          code: 'city-battery',
          slug: 'city-battery',
          status: 'active',
        },
        branch: {
          id: '64b0f0f0f0f0f0f0f0f0f0f1',
          name: 'Main Branch',
          code: 'main',
        },
        owner: {
          id: '64b0f0f0f0f0f0f0f0f0f0f2',
          email: 'owner@example.com',
        },
        invitationToken: 'invitation-token-from-onboard-response',
      },
      requestId: 'req-example',
    },
  },
  {
    method: 'post',
    path: '/api/v1/platform/tenants/{tenantId}/suspend',
    tag: 'Platform',
    summary: 'Suspend a tenant',
    description: 'Superadmin only. Suspended tenants cannot be used by the business admin.',
    auth: true,
  },
  {
    method: 'get',
    path: '/api/v1/branches',
    tag: 'Tenant',
    summary: 'List authorized branches',
    description: 'Business admin. Send Bearer token and `x-tenant-id` from bootstrap.',
    auth: true,
    tenant: true,
  },
  {
    method: 'get',
    path: '/api/v1/branches/{id}',
    tag: 'Tenant',
    summary: 'Get an authorized branch',
    description: 'Business admin. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
  },
  {
    method: 'post',
    path: '/api/v1/branches',
    tag: 'Tenant',
    summary: 'Create a branch',
    description: 'Business admin with `branches.manage`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
    created: true,
  },
  {
    method: 'patch',
    path: '/api/v1/branches/{id}',
    tag: 'Tenant',
    summary: 'Update a branch',
    description: 'Business admin with `branches.manage`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
  },
  {
    method: 'get',
    path: '/api/v1/roles',
    tag: 'Tenant',
    summary: 'List tenant roles',
    description: 'Business admin with `roles.manage`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
  },
  {
    method: 'post',
    path: '/api/v1/roles',
    tag: 'Tenant',
    summary: 'Create a tenant role',
    description: 'Business admin with `roles.manage`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
    created: true,
  },
  {
    method: 'patch',
    path: '/api/v1/roles/{id}',
    tag: 'Tenant',
    summary: 'Update a tenant role',
    description: 'Business admin with `roles.manage`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
  },
  {
    method: 'get',
    path: '/api/v1/memberships',
    tag: 'Tenant',
    summary: 'List tenant memberships',
    description: 'Business admin with `memberships.manage`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
  },
  {
    method: 'post',
    path: '/api/v1/memberships',
    tag: 'Tenant',
    summary: 'Invite a tenant member',
    description:
      'Business admin with `users.invite`. Send Bearer token and `x-tenant-id`. In development the response may include an invitation token for the new member.',
    auth: true,
    tenant: true,
    created: true,
  },
  {
    method: 'patch',
    path: '/api/v1/memberships/{id}',
    tag: 'Tenant',
    summary: 'Update a tenant membership',
    description: 'Business admin with `memberships.manage`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
  },
  {
    method: 'get',
    path: '/api/v1/settings',
    tag: 'Tenant',
    summary: 'Get tenant settings',
    description: 'Business admin. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
  },
  {
    method: 'patch',
    path: '/api/v1/settings',
    tag: 'Tenant',
    summary: 'Update tenant settings',
    description: 'Business admin with `settings.update`. Send Bearer token and `x-tenant-id`.',
    auth: true,
    tenant: true,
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
        ...errors,
      },
    });
  }
}
