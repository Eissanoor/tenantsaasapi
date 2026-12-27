import { sendSuccess } from '../../core/response/apiResponse.js';
import { listAuditLogs } from '../reliability/audit.service.js';
import { platformScope } from '../reliability/scope.js';
import {
  createBusinessType,
  createModule,
  createPlatformAdmin,
  listBusinessTypes,
  listModules,
  listTenants,
  onboardTenant,
  publicBusinessType,
  publicModule,
  publicTenant,
  suspendTenant,
} from './platform.service.js';

function actorFrom(req) {
  return { userId: req.auth.user._id };
}

export function createPlatformController({ config }) {
  const secret = config.ACCESS_TOKEN_SECRET;

  return {
    async listBusinessTypes(req, res) {
      const page = await listBusinessTypes({ query: req.query, secret });
      sendSuccess(res, { data: page.items, meta: page.meta });
    },

    async createBusinessType(req, res) {
      const created = await createBusinessType(req.body);
      sendSuccess(res, { data: publicBusinessType(created), statusCode: 201 });
    },

    async listModules(req, res) {
      const page = await listModules({ query: req.query, secret });
      sendSuccess(res, { data: page.items, meta: page.meta });
    },

    async createModule(req, res) {
      const created = await createModule(req.body);
      sendSuccess(res, { data: publicModule(created), statusCode: 201 });
    },

    async listTenants(req, res) {
      const page = await listTenants({ query: req.query, secret });
      sendSuccess(res, { data: page.items, meta: page.meta });
    },

    async onboardTenant(req, res) {
      const result = await onboardTenant({
        config,
        body: req.body,
        actor: actorFrom(req),
        requestId: req.requestId,
        idempotencyKey: req.idempotencyKey,
      });
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async suspendTenant(req, res) {
      const tenant = await suspendTenant({
        tenantId: req.params.tenantId,
        actor: actorFrom(req),
        requestId: req.requestId,
      });
      sendSuccess(res, { data: publicTenant(tenant) });
    },

    async createPlatformAdmin(req, res) {
      const created = await createPlatformAdmin({
        body: req.body,
        actor: actorFrom(req),
        requestId: req.requestId,
      });
      sendSuccess(res, { data: created, statusCode: 201 });
    },

    async listAuditLogs(req, res) {
      const page = await listAuditLogs({
        scope: platformScope(),
        query: req.query,
        secret,
      });
      sendSuccess(res, { data: page.items, meta: page.meta });
    },
  };
}
