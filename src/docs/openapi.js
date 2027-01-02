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
    meta: z
      .object({
        limit: z.number(),
        hasNextPage: z.boolean(),
        nextCursor: z.string().nullable(),
      })
      .optional(),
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
    'Paste `data.accessToken` from a completed login. Scalar sends it as `Authorization: Bearer <token>`.',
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

The superadmin manages the whole platform: catalogue modules, business types, and tenant onboarding. All platform actions use one endpoint: \`POST /api/v1/platform\` with a \`method\` field.

### Create the first superadmin

1. Set \`PLATFORM_ADMIN_EMAIL\` and \`PLATFORM_ADMIN_PASSWORD\` in \`.env\`.
2. Run \`npm run seed:platform-admin\`.
3. Use that same email and password in Scalar. There is no default production password.

### Superadmin login

1. Open **Auth → POST /api/v1/auth/login**.
2. Send \`PLATFORM_ADMIN_EMAIL\` and \`PLATFORM_ADMIN_PASSWORD\` from \`.env\`.
3. A successful login returns \`accessToken\`, \`csrfToken\`, and \`platformAdmin: true\`.
4. Copy \`data.accessToken\`. In Scalar, open **Authentication**, choose **Bearer**, and paste the token.
5. Call **POST /api/v1/platform** with \`{ "method": "listTenants" }\`. Superadmin actions need the Bearer token only.

### Create another superadmin

1. Complete superadmin login and paste the Bearer token.
2. Call **POST /api/v1/platform** with \`{ "method": "createAdmin", "name": "...", "email": "...", "password": "..." }\`.
3. The new superadmin logs in with **POST /api/v1/auth/login** using that email and password.

## Business admin login (tenant owner)

The business admin manages one business: branches, roles, staff, and settings. All tenant actions use one endpoint: \`POST /api/v1/tenant\` with a \`method\` field, \`Authorization: Bearer <accessToken>\`, and header \`x-tenant-id\`.

A business admin account is created by the superadmin. When the owner email is filled, \`onboardTenant\` creates a random password and emails the login details with the business information.

### Create the business admin

1. Complete superadmin login and paste the superadmin \`accessToken\` into Scalar Authentication.
2. \`POST /api/v1/platform\` with \`{ "method": "listModules" }\` if you need catalogue ids.
3. \`POST /api/v1/platform\` with \`{ "method": "createBusinessType", ... }\` and copy the returned business type \`id\`.
4. \`POST /api/v1/platform\` with \`{ "method": "onboardTenant", ... }\`, the business name, and the owner name/email. Send \`Idempotency-Key\`.
5. The owner receives an email with the temporary password, business name, code, slug, branch, and modules. In local development without SMTP, the onboard response includes \`temporaryPassword\`.

### Sign in as business admin

1. Open **POST /api/v1/auth/login** with the owner email and the temporary password from the email, or from \`temporaryPassword\` in local development.
2. Business admin login returns \`accessToken\` immediately. Paste that token into Scalar Authentication.
3. Call **GET /api/v1/session/bootstrap**. Copy \`data.activeTenant.id\` or \`data.workspaces[0].id\`.
4. For tenant actions such as \`{ "method": "listBranches" }\`, call **POST /api/v1/tenant** and add header \`x-tenant-id: <tenant id>\`. \`x-branch-id\` is optional.
5. Ask the owner to change the temporary password after the first login.

Staff are invited with **POST /api/v1/tenant** and \`method: "inviteMembership"\`. The invited member receives an email with username, temporary password, role, and branch details, then signs in with **POST /api/v1/auth/login**. In local development without SMTP, the invite response includes \`temporaryPassword\`. A business admin token can call tenant routes for that business. Platform routes require a superadmin token.

## Password reset

1. Open **POST /api/v1/auth/password/reset** and send the account email.
2. The API checks that the email exists, then sends a 6-digit OTP.
3. Open **POST /api/v1/auth/password/reset/confirm** with \`email\`, \`otp\`, and the new \`password\`.
4. Sign in with the new password.

## Using the token in Scalar

After login, copy \`data.accessToken\`. Open the Authentication panel, select Bearer, paste the token, then Test Request on a protected route.

Access tokens expire (default 10 minutes). Call **POST /api/v1/auth/refresh** with the \`refresh_token\` cookie and header \`x-csrf-token\` set to \`data.csrfToken\` from the completed login.

## Headers

- \`Authorization: Bearer <accessToken>\` — every protected route
- \`x-tenant-id\` — every POST /api/v1/tenant call
- \`x-branch-id\` — optional branch scope
- \`x-csrf-token\` — refresh and logout
- \`Idempotency-Key\` — required when \`method\` is \`onboardTenant\`, \`createBranch\`, \`createRole\`, or \`inviteMembership\`
- \`x-cache\` — response header on cached reads: \`HIT\`, \`MISS\`, \`WAIT\`, \`FALLBACK\`, or \`BYPASS\`

After repeated failed logins, send \`turnstileToken: "dev-pass"\` in local development.
`.trim();

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV31(registry.definitions);

  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'tenantSaaS Backend API',
      version: '0.4.0',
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
          'Superadmin and business admin both start at POST /api/v1/auth/login. Superadmin login returns an access token from email and password. Business admin accepts an invitation first, then logs in with email and password.',
      },
      {
        name: 'Session',
        description:
          'After login, call bootstrap to read the current user, workspaces, and tenant id. Business admin tenant calls need x-tenant-id from this response.',
      },
      {
        name: 'Platform',
        description:
          'Superadmin actions. Login, paste the Bearer token, then POST /api/v1/platform with a method field. Business admin tokens cannot use this group.',
      },
      {
        name: 'Tenant',
        description:
          'Business admin actions. Login as the tenant owner, paste the Bearer token, send x-tenant-id, then POST /api/v1/tenant with a method field.',
      },
      {
        name: 'Reliability',
        description:
          'Audit history is read with method listAuditLogs on POST /api/v1/platform or POST /api/v1/tenant. Create methods require Idempotency-Key.',
      },
    ],
  });
}
