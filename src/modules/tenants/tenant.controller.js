import { sendSuccess } from '../../core/response/apiResponse.js';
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

export function createTenantController({ config, logger }) {
  const secret = config.ACCESS_TOKEN_SECRET;

  return {
    async listBranches(req, res) {
      const page = await listBranches(req.tenantContext, req.query, secret);
      sendSuccess(res, { data: page.items, meta: page.meta });
    },

    async getBranch(req, res) {
      sendSuccess(res, { data: await getBranch(req.tenantContext, req.params.id) });
    },

    async createBranch(req, res) {
      const result = await createBranch({
        tenantContext: req.tenantContext,
        body: req.body,
        requestId: req.requestId,
        idempotencyKey: req.idempotencyKey,
      });
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async updateBranch(req, res) {
      sendSuccess(res, {
        data: await updateBranch({
          tenantContext: req.tenantContext,
          branchId: req.params.id,
          body: req.body,
          requestId: req.requestId,
        }),
      });
    },

    async listRoles(req, res) {
      const page = await listRoles(req.tenantContext, req.query, secret);
      sendSuccess(res, { data: page.items, meta: page.meta });
    },

    async createRole(req, res) {
      const result = await createRole({
        tenantContext: req.tenantContext,
        body: req.body,
        requestId: req.requestId,
        idempotencyKey: req.idempotencyKey,
      });
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async updateRole(req, res) {
      sendSuccess(res, {
        data: await updateRole({
          tenantContext: req.tenantContext,
          roleId: req.params.id,
          body: req.body,
          requestId: req.requestId,
        }),
      });
    },

    async listMemberships(req, res) {
      const page = await listMemberships(req.tenantContext, req.query, secret);
      sendSuccess(res, { data: page.items, meta: page.meta });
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
      sendSuccess(res, { data: result.data, statusCode: result.statusCode });
    },

    async updateMembership(req, res) {
      sendSuccess(res, {
        data: await updateMembership({
          tenantContext: req.tenantContext,
          membershipId: req.params.id,
          body: req.body,
          requestId: req.requestId,
        }),
      });
    },

    async getSettings(req, res) {
      sendSuccess(res, { data: await getSettings(req.tenantContext) });
    },

    async updateSettings(req, res) {
      sendSuccess(res, {
        data: await updateSettings({
          tenantContext: req.tenantContext,
          body: req.body,
          requestId: req.requestId,
        }),
      });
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
