/**
 * Connection abstraction for future Socket.IO events.
 * Phase 4 records targeted user/tenant notices only. It never broadcasts globally.
 */
export function createRealtimeHub() {
  const users = new Map();
  const tenants = new Map();
  const events = [];

  function add(map, key, connectionId) {
    const set = map.get(key) || new Set();
    set.add(connectionId);
    map.set(key, set);
  }

  function remove(map, key, connectionId) {
    const set = map.get(key);
    if (!set) {
      return;
    }
    set.delete(connectionId);
    if (set.size === 0) {
      map.delete(key);
    }
  }

  return {
    joinUser(userId, connectionId) {
      add(users, String(userId), connectionId);
    },
    joinTenant(tenantId, connectionId) {
      add(tenants, String(tenantId), connectionId);
    },
    leaveUser(userId, connectionId) {
      remove(users, String(userId), connectionId);
    },
    leaveTenant(tenantId, connectionId) {
      remove(tenants, String(tenantId), connectionId);
    },
    emitToUser(userId, event, payload = {}) {
      const notice = {
        scope: 'user',
        targetId: String(userId),
        event,
        payload,
        recipients: [...(users.get(String(userId)) || [])],
      };
      events.push(notice);
      return notice;
    },
    emitToTenant(tenantId, event, payload = {}) {
      const notice = {
        scope: 'tenant',
        targetId: String(tenantId),
        event,
        payload,
        recipients: [...(tenants.get(String(tenantId)) || [])],
      };
      events.push(notice);
      return notice;
    },
    disconnectUser(userId) {
      users.delete(String(userId));
    },
    recentEvents() {
      return [...events];
    },
  };
}
