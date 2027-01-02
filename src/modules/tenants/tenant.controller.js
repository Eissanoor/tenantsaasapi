import { sendSuccess } from '../../core/response/apiResponse.js';
import { sendCached } from '../../core/cache/respond.js';
import { invalidateAfterCommit } from '../cache/invalidation.js';
import { listAuditLogs } from '../reliability/audit.service.js';
import { tenantScope } from '../reliability/scope.js';
import {
  createBranch,
  createRole,
  getBranch,
  getSettings,
  inviteMembership,
  listBranches,
  listMemberships,
  listRoles,
  updateBranch,
  updateMembership,
  updateRole,
  updateSettings,
} from './tenant.service.js';

function tenantNamespaces(req, domain) {
  const tenantId = String(req.tenantContext.tenant._id);
  return [`tenant:${tenantId}:${domain}`, `tenant:${tenantId}:bootstrap`];
}

export function createTenantController({ config, logger, cache, realtime }) {
  const secret = config.ACCESS_TOKEN_SECRET;

  return {
    async listBranches(req, res) {
      const tenantId = String(req.tenantContext.tenant._id);
      await sendCached(req, res, cache, {
        domain: 'branches',
        namespace: `tenant:${tenantId}:branches`,
        query: { ...req.query, branchId: req.tenantContext.branch?._id || null },
        loader: () => listBranches(req.tenantContext, req.query, secret),
        metaFrom: 'page',
      });
    },

    async getBranch(req, res) {
      const tenantId = String(req.tenantContext.tenant._id);
      await sendCached(req, res, cache, {
        domain: 'branches',
        namespace: `tenant:${tenantId}:branches`,
        query: { id: req.params.id },
        loader: () => getBranch(req.tenantContext, req.params.id),
      });
    },

    async createBranch(req, res) {
      const result = await createBranch({
        tenantContext: req.tenantContext,
        body: req.body,
        requestId: req.requestId,
        idempotencyKey: req.idempotencyKey,
      });
      await invalidateAfterCommit(cache, tenantNamespaces(req, 'branches'), realtime, {
        tenantId: req.tenantContext.tenant._id,
      });
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async updateBranch(req, res) {
      const data = await updateBranch({
        tenantContext: req.tenantContext,
        branchId: req.params.id,
        body: req.body,
        requestId: req.requestId,
      });
      await invalidateAfterCommit(cache, tenantNamespaces(req, 'branches'), realtime, {
        tenantId: req.tenantContext.tenant._id,
      });
      sendSuccess(res, { data });
    },

    async listRoles(req, res) {
      const tenantId = String(req.tenantContext.tenant._id);
      await sendCached(req, res, cache, {
        domain: 'roles',
        namespace: `tenant:${tenantId}:roles`,
        query: req.query,
        loader: () => listRoles(req.tenantContext, req.query, secret),
        metaFrom: 'page',
      });
    },

    async createRole(req, res) {
      const result = await createRole({
        tenantContext: req.tenantContext,
        body: req.body,
        requestId: req.requestId,
        idempotencyKey: req.idempotencyKey,
      });
      await invalidateAfterCommit(cache, tenantNamespaces(req, 'roles'), realtime, {
        tenantId: req.tenantContext.tenant._id,
      });
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async updateRole(req, res) {
      const data = await updateRole({
        tenantContext: req.tenantContext,
        roleId: req.params.id,
        body: req.body,
        requestId: req.requestId,
      });
      await invalidateAfterCommit(cache, tenantNamespaces(req, 'roles'), realtime, {
        tenantId: req.tenantContext.tenant._id,
      });
      sendSuccess(res, { data });
    },

    async listMemberships(req, res) {
      const tenantId = String(req.tenantContext.tenant._id);
      await sendCached(req, res, cache, {
        domain: 'memberships',
        namespace: `tenant:${tenantId}:memberships`,
        query: req.query,
        loader: () => listMemberships(req.tenantContext, req.query, secret),
        metaFrom: 'page',
      });
    },

    async inviteMembership(req, res) {
      const result = await inviteMembership({
        config,
        logger,
        tenantContext: req.tenantContext,
        body: req.body,
        requestId: req.requestId,
        idempotencyKey: req.idempotencyKey,
      });
      await invalidateAfterCommit(cache, tenantNamespaces(req, 'memberships'), realtime, {
        tenantId: req.tenantContext.tenant._id,
      });
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async updateMembership(req, res) {
      const data = await updateMembership({
        tenantContext: req.tenantContext,
        membershipId: req.params.id,
        body: req.body,
        requestId: req.requestId,
      });
      await invalidateAfterCommit(cache, tenantNamespaces(req, 'memberships'), realtime, {
        tenantId: req.tenantContext.tenant._id,
      });
      sendSuccess(res, { data });
    },

    async getSettings(req, res) {
      const tenantId = String(req.tenantContext.tenant._id);
      await sendCached(req, res, cache, {
        domain: 'settings',
        namespace: `tenant:${tenantId}:settings`,
        query: {},
        loader: () => getSettings(req.tenantContext),
      });
    },

    async updateSettings(req, res) {
      const data = await updateSettings({
        tenantContext: req.tenantContext,
        body: req.body,
        requestId: req.requestId,
      });
      await invalidateAfterCommit(cache, tenantNamespaces(req, 'settings'), realtime, {
        tenantId: req.tenantContext.tenant._id,
      });
      sendSuccess(res, { data });
    },

    async listAuditLogs(req, res) {
      const page = await listAuditLogs({
        scope: tenantScope(req.tenantContext.tenant._id),
        query: req.query,
        secret,
      });
      sendSuccess(res, { data: page.items, meta: page.meta });
    },
  };
}
