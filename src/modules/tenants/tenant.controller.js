import { sendSuccess } from '../../core/response/apiResponse.js';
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

export function createTenantController({ config }) {
  return {
    async listBranches(req, res) {
      sendSuccess(res, { data: await listBranches(req.tenantContext) });
    },

    async getBranch(req, res) {
      sendSuccess(res, { data: await getBranch(req.tenantContext, req.params.id) });
    },

    async createBranch(req, res) {
      sendSuccess(res, { data: await createBranch(req.tenantContext, req.body), statusCode: 201 });
    },

    async updateBranch(req, res) {
      sendSuccess(res, { data: await updateBranch(req.tenantContext, req.params.id, req.body) });
    },

    async listRoles(req, res) {
      sendSuccess(res, { data: await listRoles(req.tenantContext) });
    },

    async createRole(req, res) {
      sendSuccess(res, { data: await createRole(req.tenantContext, req.body), statusCode: 201 });
    },

    async updateRole(req, res) {
      sendSuccess(res, { data: await updateRole(req.tenantContext, req.params.id, req.body) });
    },

    async listMemberships(req, res) {
      sendSuccess(res, { data: await listMemberships(req.tenantContext) });
    },

    async inviteMembership(req, res) {
      sendSuccess(res, {
        data: await inviteMembership({ config, tenantContext: req.tenantContext, body: req.body }),
        statusCode: 201,
      });
    },

    async updateMembership(req, res) {
      sendSuccess(res, {
        data: await updateMembership(req.tenantContext, req.params.id, req.body),
      });
    },

    async getSettings(req, res) {
      sendSuccess(res, { data: await getSettings(req.tenantContext) });
    },

    async updateSettings(req, res) {
      sendSuccess(res, { data: await updateSettings(req.tenantContext, req.body) });
    },
  };
}
