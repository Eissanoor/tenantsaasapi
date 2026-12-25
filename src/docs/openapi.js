import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { registerPhase2Paths } from './phase2.paths.js';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

const requestIdSchema = z.string().openapi({ example: 'req-example' });

const successEnvelope = z
  .object({
    success: z.literal(true),
    data: z.unknown(),
    requestId: requestIdSchema,
  })
  .openapi('SuccessResponse');

const errorEnvelope = z
  .object({
    success: z.literal(false),
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z
        .array(
          z.object({
            field: z.string(),
            message: z.string(),
          }),
        )
        .optional(),
    }),
    requestId: requestIdSchema,
  })
  .openapi('ErrorResponse');

registry.register('SuccessResponse', successEnvelope);
registry.register('ErrorResponse', errorEnvelope);
registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description:
    'Paste `data.accessToken` from a completed login or MFA response. Scalar sends it as `Authorization: Bearer <token>`.',
});

registry.registerPath({
  method: 'get',
  path: '/health/live',
  tags: ['System'],
  summary: 'Liveness probe',
  description: 'Returns 200 when the process is running. Does not check dependencies or expose secrets.',
  responses: {
    200: {
      description: 'Process is live',
      content: {
        'application/json': {
          schema: successEnvelope,
          example: {
            success: true,
            data: { status: 'live' },
            requestId: 'req-example',
          },
        },
      },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/health/ready',
  tags: ['System'],
  summary: 'Readiness probe',
  description:
    'Returns 200 only when MongoDB replica set and all Redis clients are reachable. Returns 503 when a required dependency is unavailable.',
  responses: {
    200: {
      description: 'Dependencies are ready',
      content: {
        'application/json': {
          schema: successEnvelope,
          example: {
            success: true,
            data: {
              status: 'ready',
              checks: {
                mongodb: 'up',
                replicaSet: 'up',
                redisCache: 'up',
                redisQueue: 'up',
                redisSecurity: 'up',
              },
            },
            requestId: 'req-example',
          },
        },
      },
    },
    503: {
      description: 'A required dependency is unavailable',
      content: {
        'application/json': {
          schema: errorEnvelope,
        },
      },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1',
  tags: ['System'],
  summary: 'API root',
  description: 'Confirms the versioned API prefix is mounted.',
  responses: {
    200: {
      description: 'API is available',
      content: {
        'application/json': {
          schema: successEnvelope,
        },
      },
    },
  },
});

registerPhase2Paths(registry, { successEnvelope, errorEnvelope });

const API_DESCRIPTION = `
Open this page at \`/docs\` to try every route.

There is **no public signup**. Superadmin and business admin both start at \`POST /api/v1/auth/login\`. The account type decides the next step.

## Superadmin login (platform admin)

The superadmin manages the whole platform: catalogue modules, business types, and tenant onboarding. Platform routes live under \`/api/v1/platform/*\`.

### Create the first superadmin

1. Set \`PLATFORM_ADMIN_EMAIL\` and \`PLATFORM_ADMIN_PASSWORD\` in \`.env\`.
2. Run \`npm run seed:platform-admin\`.
3. Use that same email and password in Scalar. There is no default production password.

### First superadmin login (MFA setup)

1. Open **Auth → POST /api/v1/auth/login**.
2. Send the superadmin email and password.
3. A correct password returns \`mfaSetupRequired: true\` and \`mfaToken\`. Copy \`mfaToken\`. This response does **not** include \`accessToken\` yet.
4. Open **POST /api/v1/auth/mfa/setup** and send \`{ "mfaToken": "<mfaToken>" }\` with no \`code\`.
5. Copy \`data.secret\` into an authenticator app (Google Authenticator, Authy, or similar). You can also open \`data.otpauthUrl\`.
6. Call **POST /api/v1/auth/mfa/setup** again with \`{ "mfaToken": "<mfaToken>", "code": "<6-digit code>" }\`.
7. Copy \`data.accessToken\`. In Scalar, open **Authentication**, choose **Bearer**, and paste the token.
8. Call **GET /api/v1/platform/tenants**. Superadmin routes need the Bearer token only.

### Later superadmin logins

1. \`POST /api/v1/auth/login\` with the superadmin email and password.
2. The response is \`mfaRequired: true\` plus \`mfaToken\`.
3. \`POST /api/v1/auth/mfa/verify\` with \`{ "mfaToken": "<mfaToken>", "code": "<6-digit code>" }\`.
4. Paste the new \`data.accessToken\` into Scalar Authentication.

## Business admin login (tenant owner)

The business admin manages one business: branches, roles, staff, and settings. Tenant routes need \`Authorization: Bearer <accessToken>\` and header \`x-tenant-id\`.

A business admin account is created by the superadmin. The owner then accepts the invitation and signs in.

### Create the business admin

1. Complete superadmin login and paste the superadmin \`accessToken\` into Scalar Authentication.
2. \`POST /api/v1/platform/modules\` if the catalogue is empty.
3. \`POST /api/v1/platform/business-types\` and copy the returned business type \`id\`.
4. \`POST /api/v1/platform/tenants\` with the business name and the owner name/email.
5. In development, the onboard response includes \`invitationToken\`. Copy it.

### Activate and sign in as business admin

1. Open **POST /api/v1/auth/invitations/accept**.
2. Send \`{ "token": "<invitationToken>", "name": "<owner name>", "password": "<at least 10 characters>" }\`.
3. Open **POST /api/v1/auth/login** with the owner email and the password you just set.
4. Business admin login returns \`accessToken\` immediately. Paste that token into Scalar Authentication.
5. Call **GET /api/v1/session/bootstrap**. Copy \`data.activeTenant.id\` or \`data.workspaces[0].id\`.
6. For tenant routes such as **GET /api/v1/branches**, add header \`x-tenant-id: <tenant id>\`. \`x-branch-id\` is optional.

A business admin token can call tenant routes for that business. Platform routes require a superadmin token.

## Using the token in Scalar

After login or MFA, copy \`data.accessToken\`. Open the Authentication panel, select Bearer, paste the token, then Test Request on a protected route.

Access tokens expire (default 10 minutes). Call **POST /api/v1/auth/refresh** with the \`refresh_token\` cookie and header \`x-csrf-token\` set to \`data.csrfToken\` from the completed login.

## Headers

- \`Authorization: Bearer <accessToken>\` — every protected route
- \`x-tenant-id\` — every Tenant route
- \`x-branch-id\` — optional branch scope
- \`x-csrf-token\` — refresh and logout

After repeated failed logins, send \`turnstileToken: "dev-pass"\` in local development.
`.trim();

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV31(registry.definitions);

  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'tenantSaaS Backend API',
      version: '0.2.0',
      description: API_DESCRIPTION,
    },
    servers: [{ url: '/' }],
    tags: [
      {
        name: 'System',
        description: 'Health checks and API root. These routes are public.',
      },
      {
        name: 'Auth',
        description:
          'Superadmin and business admin both start at POST /api/v1/auth/login. Superadmin then completes MFA. Business admin accepts an invitation first, then logs in with email and password.',
      },
      {
        name: 'Session',
        description:
          'After login, call bootstrap to read the current user, workspaces, and tenant id. Business admin tenant calls need x-tenant-id from this response.',
      },
      {
        name: 'Platform',
        description:
          'Superadmin routes. Complete MFA login, paste the Bearer token, then call these endpoints. Business admin tokens cannot use this group.',
      },
      {
        name: 'Tenant',
        description:
          'Business admin routes. Login as the tenant owner, paste the Bearer token, then send x-tenant-id from GET /api/v1/session/bootstrap.',
      },
    ],
  });
}
