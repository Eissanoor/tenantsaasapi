import { AuditLog } from './auditLog.model.js';
import { listModelPage } from '../../core/query/listPage.js';

const REDACT_KEYS = new Set([
  'password',
  'temporaryPassword',
  'passwordHash',
  'token',
  'invitationToken',
  'invitationTokenHash',
  'refreshToken',
  'accessToken',
  'csrfToken',
  'mfaToken',
  'secret',
  'mfaSecretEncrypted',
  'resetToken',
  'otp',
]);

export function redactAuditValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => redactAuditValue(item));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const output = {};
  for (const [key, nested] of Object.entries(value)) {
    output[key] = REDACT_KEYS.has(key) ? '[Redacted]' : redactAuditValue(nested);
  }
  return output;
}

export async function writeAudit({
  scope,
  actorId,
  actorType,
  action,
  resourceType,
  resourceId,
  branchId,
  requestId,
  result = 'success',
  before,
  after,
  session,
}) {
  const [entry] = await AuditLog.create(
    [
      {
        ...scope,
        actorId,
        actorType,
        action,
        resourceType,
        resourceId: resourceId ? String(resourceId) : undefined,
        branchId,
        requestId,
        result,
        before: redactAuditValue(before),
        after: redactAuditValue(after),
        at: new Date(),
      },
    ],
    session ? { session } : undefined,
  );

  return entry;
}

export function publicAudit(entry) {
  return {
    id: String(entry._id),
    actorId: entry.actorId ? String(entry.actorId) : null,
    actorType: entry.actorType,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId || null,
    branchId: entry.branchId ? String(entry.branchId) : null,
    requestId: entry.requestId || null,
    result: entry.result,
    at: entry.at,
  };
}

export async function listAuditLogs({ scope, query, secret }) {
  return listModelPage({
    model: AuditLog,
    baseFilter: {
      scopeType: scope.scopeType,
      scopeKey: scope.scopeKey,
    },
    query,
    secret,
    scopeKey: `${scope.scopeType}:${scope.scopeKey}:audit`,
    allowedSorts: ['at', '-at'],
    allowedFilters: ['action', 'resourceType', 'result'],
    searchFields: ['action', 'resourceType'],
    mapItem: publicAudit,
  });
}
