import { sendSuccess } from '../../core/response/apiResponse.js';
import { sendCached } from '../../core/cache/respond.js';
import { invalidateAfterCommit } from '../cache/invalidation.js';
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
  updateBusinessType,
  updateModule,
  updateTenant,
} from './platform.service.js';

function actorFrom(req) {
  return { userId: req.auth.user._id };
}

export function createPlatformController({ config, logger, cache, realtime }) {
  const secret = config.ACCESS_TOKEN_SECRET;

  return {
    async listBusinessTypes(req, res) {
      await sendCached(req, res, cache, {
        domain: 'businessTypes',
        namespace: 'platform:businessTypes',
        query: req.query,
        loader: () => listBusinessTypes({ query: req.query, secret }),
        metaFrom: 'page',
      });
    },

    async createBusinessType(req, res) {
      const created = await createBusinessType(req.body);
      await invalidateAfterCommit(cache, ['platform:businessTypes'], realtime, {
        userId: req.auth.user._id,
      });
      sendSuccess(res, { data: publicBusinessType(created), statusCode: 201 });
    },

    async updateBusinessType(req, res) {
      const updated = await updateBusinessType({
        id: req.params.id,
        body: req.body,
        actor: actorFrom(req),
        requestId: req.requestId,
      });
      await invalidateAfterCommit(cache, ['platform:businessTypes'], realtime, {
        userId: req.auth.user._id,
      });
      sendSuccess(res, { data: publicBusinessType(updated) });
    },

    async listModules(req, res) {
      await sendCached(req, res, cache, {
        domain: 'modules',
        namespace: 'platform:modules',
        query: req.query,
        loader: () => listModules({ query: req.query, secret }),
        metaFrom: 'page',
      });
    },

    async createModule(req, res) {
      const created = await createModule(req.body);
      await invalidateAfterCommit(cache, ['platform:modules'], realtime, {
        userId: req.auth.user._id,
      });
      sendSuccess(res, { data: publicModule(created), statusCode: 201 });
    },

    async updateModule(req, res) {
      const updated = await updateModule({
        id: req.params.id,
        body: req.body,
        actor: actorFrom(req),
        requestId: req.requestId,
      });
      await invalidateAfterCommit(cache, ['platform:modules'], realtime, {
        userId: req.auth.user._id,
      });
      sendSuccess(res, { data: publicModule(updated) });
    },

    async listTenants(req, res) {
      await sendCached(req, res, cache, {
        domain: 'tenants',
        namespace: 'platform:tenants',
        query: req.query,
        loader: () => listTenants({ query: req.query, secret }),
        metaFrom: 'page',
      });
    },

    async onboardTenant(req, res) {
      const result = await onboardTenant({
        config,
        logger,
        body: req.body,
        actor: actorFrom(req),
        requestId: req.requestId,
        idempotencyKey: req.idempotencyKey,
      });
      await invalidateAfterCommit(
        cache,
        ['platform:tenants', `tenant:${result.data.tenant.id}:bootstrap`],
        realtime,
        { tenantId: result.data.tenant.id },
      );
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async updateTenant(req, res) {
      const tenant = await updateTenant({
        tenantId: req.params.tenantId,
        body: req.body,
        actor: actorFrom(req),
        requestId: req.requestId,
      });
      await invalidateAfterCommit(
        cache,
        ['platform:tenants', `tenant:${req.params.tenantId}:bootstrap`],
        realtime,
        { tenantId: req.params.tenantId },
      );
      sendSuccess(res, { data: publicTenant(tenant) });
    },

    async suspendTenant(req, res) {
      const tenant = await suspendTenant({
        tenantId: req.params.tenantId,
        actor: actorFrom(req),
        requestId: req.requestId,
      });
      await invalidateAfterCommit(
        cache,
        ['platform:tenants', `tenant:${req.params.tenantId}:bootstrap`],
        realtime,
        { tenantId: req.params.tenantId },
      );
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

    async cacheMetrics(_req, res) {
      sendSuccess(res, { data: cache.metrics() });
    },
  };
}
