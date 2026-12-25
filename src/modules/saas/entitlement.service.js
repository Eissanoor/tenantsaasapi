import { forbiddenError } from '../../core/errors/AppError.js';
import { Module } from '../tenants/module.model.js';
import { TenantModule } from '../tenants/tenantModule.model.js';

export async function assertModuleEntitled({ config, tenantId, moduleCode }) {
  const moduleDoc = await Module.findOne({ code: moduleCode, status: 'active' });
  if (!moduleDoc) {
    throw forbiddenError('Module is not available');
  }

  const tenantModule = await TenantModule.findOne({
    tenantId,
    moduleId: moduleDoc._id,
    enabled: true,
  });

  if (!tenantModule) {
    throw forbiddenError('Module is not enabled for this tenant');
  }

  const devPolicyAllowed = !config.isProduction;
  if (!devPolicyAllowed) {
    throw forbiddenError('Subscription entitlement is required');
  }

  return { module: moduleDoc, tenantModule, policy: 'dev-explicit-tenant-module' };
}

export async function listEnabledModules(tenantId) {
  const links = await TenantModule.find({ tenantId, enabled: true }).lean();
  const modules = await Module.find({
    _id: { $in: links.map((link) => link.moduleId) },
    status: 'active',
  }).lean();

  return modules.map((moduleDoc) => ({
    id: String(moduleDoc._id),
    code: moduleDoc.code,
    name: moduleDoc.name,
  }));
}
