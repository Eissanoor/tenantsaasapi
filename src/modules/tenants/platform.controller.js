import { sendSuccess } from '../../core/response/apiResponse.js';
import {
  createBusinessType,
  createModule,
  listBusinessTypes,
  listModules,
  listTenants,
  onboardTenant,
  suspendTenant,
} from './platform.service.js';

function publicBusinessType(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    code: doc.code,
    description: doc.description || null,
    defaultModuleIds: (doc.defaultModuleIds || []).map(String),
    status: doc.status,
  };
}

function publicModule(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    code: doc.code,
    permissions: doc.permissions,
    dependencyIds: (doc.dependencyIds || []).map(String),
    status: doc.status,
  };
}

function publicTenant(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    code: doc.code,
    slug: doc.slug,
    status: doc.status,
    businessTypeId: String(doc.businessTypeId),
    ownerId: String(doc.ownerId),
  };
}

export function createPlatformController({ config }) {
  return {
    async listBusinessTypes(_req, res) {
      const items = await listBusinessTypes();
      sendSuccess(res, { data: items.map(publicBusinessType) });
    },

    async createBusinessType(req, res) {
      const created = await createBusinessType(req.body);
      sendSuccess(res, { data: publicBusinessType(created), statusCode: 201 });
    },

    async listModules(_req, res) {
      const items = await listModules();
      sendSuccess(res, { data: items.map(publicModule) });
    },

    async createModule(req, res) {
      const created = await createModule(req.body);
      sendSuccess(res, { data: publicModule(created), statusCode: 201 });
    },

    async listTenants(_req, res) {
      const items = await listTenants();
      sendSuccess(res, { data: items.map(publicTenant) });
    },

    async onboardTenant(req, res) {
      const data = await onboardTenant({ config, body: req.body });
      sendSuccess(res, { data, statusCode: 201 });
    },

    async suspendTenant(req, res) {
      const tenant = await suspendTenant(req.params.tenantId);
      sendSuccess(res, { data: publicTenant(tenant) });
    },
  };
}
