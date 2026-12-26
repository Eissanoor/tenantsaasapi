import { TenantRepository } from '../../core/repository/baseRepository.js';
import { Branch } from '../tenants/branch.model.js';
import { Role } from '../access/role.model.js';
import { TenantMembership } from '../access/tenantMembership.model.js';
import { TenantSettings } from '../tenants/tenantSettings.model.js';
import { TenantModule } from '../tenants/tenantModule.model.js';
import { Counter } from './counter.model.js';

export const branchRepository = new TenantRepository(Branch, {
  allowedFilters: ['status', 'code'],
  allowedSorts: ['name', 'createdAt'],
  allowedProjections: ['name', 'code', 'address', 'phone', 'status', 'createdAt', 'updatedAt'],
});

export const roleRepository = new TenantRepository(Role, {
  allowedFilters: ['status', 'code'],
  allowedSorts: ['name', 'createdAt'],
  allowedProjections: ['name', 'code', 'permissions', 'isSystemRole', 'status', 'createdAt'],
});

export const membershipRepository = new TenantRepository(TenantMembership, {
  allowedFilters: ['status', 'roleId'],
  allowedSorts: ['createdAt'],
  allowedProjections: ['userId', 'roleId', 'branchIds', 'allBranches', 'status', 'authVersion', 'createdAt'],
});

export const settingsRepository = new TenantRepository(TenantSettings, {
  allowedFilters: [],
  allowedSorts: ['createdAt'],
  allowedProjections: [
    'currency',
    'timezone',
    'language',
    'invoiceSettings',
    'businessSettings',
    'version',
  ],
});

export const tenantModuleRepository = new TenantRepository(TenantModule, {
  allowedFilters: ['enabled', 'moduleId'],
  allowedSorts: ['createdAt'],
  allowedProjections: ['moduleId', 'enabled', 'configuration', 'version'],
});

export const counterRepository = new TenantRepository(Counter, {
  allowedFilters: ['scope', 'periodKey'],
  allowedSorts: ['createdAt'],
  allowedProjections: ['scope', 'periodKey', 'value'],
});
