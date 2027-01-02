export function namespacesForEvent(event) {
  const tenantId = event?.tenantId ? String(event.tenantId) : event?.payload?.tenantId;
  const tenantNamespaces = tenantId
    ? [
        `tenant:${tenantId}:bootstrap`,
        `tenant:${tenantId}:branches`,
        `tenant:${tenantId}:roles`,
        `tenant:${tenantId}:memberships`,
        `tenant:${tenantId}:settings`,
        `tenant:${tenantId}:modules`,
      ]
    : [];

  switch (event?.eventType) {
    case 'businessType.created':
    case 'businessType.updated':
      return ['platform:businessTypes'];
    case 'module.created':
    case 'module.updated':
      return ['platform:modules'];
    case 'tenant.onboarded':
    case 'tenant.updated':
    case 'tenant.suspended':
      return ['platform:tenants', ...tenantNamespaces];
    case 'branch.created':
    case 'branch.updated':
      return tenantId ? [`tenant:${tenantId}:branches`, `tenant:${tenantId}:bootstrap`] : [];
    case 'role.created':
    case 'role.updated':
      return tenantId ? [`tenant:${tenantId}:roles`, `tenant:${tenantId}:bootstrap`] : [];
    case 'membership.invited':
    case 'membership.updated':
      return tenantId
        ? [
            `tenant:${tenantId}:memberships`,
            `tenant:${tenantId}:bootstrap`,
            event?.payload?.userId ? `user:${event.payload.userId}:bootstrap` : null,
          ].filter(Boolean)
        : [];
    case 'settings.updated':
      return tenantId ? [`tenant:${tenantId}:settings`, `tenant:${tenantId}:bootstrap`] : [];
    default:
      return tenantNamespaces;
  }
}

export async function invalidateNamespaces(cache, namespaces) {
  if (!cache || !namespaces?.length) {
    return [];
  }

  return cache.bumpVersions(namespaces);
}

export async function invalidateFromEvent(event, cache) {
  return invalidateNamespaces(cache, namespacesForEvent(event));
}

export async function invalidateAfterCommit(cache, namespaces, realtime, notice) {
  await invalidateNamespaces(cache, namespaces);
  if (realtime && notice?.userId) {
    realtime.emitToUser(notice.userId, 'bootstrap.reload', notice);
  } else if (realtime && notice?.tenantId) {
    realtime.emitToTenant(notice.tenantId, 'bootstrap.reload', notice);
  }
}
