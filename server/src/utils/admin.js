// Pure helpers for the admin panel, kept separate so they can be
// unit-tested without a database.

export const ADMIN_ROLES = ['guest', 'host', 'admin'];

export const SUSPENDED_MESSAGE =
  'Your account has been suspended. Please contact Staynest support.';

export const isSuspended = (user) => Boolean(user?.suspended_at ?? user?.suspendedAt);

export const parsePagination = (query = {}) => {
  const page = Math.max(1, Math.round(Number(query.page) || 1));
  const limit = Math.min(50, Math.max(1, Math.round(Number(query.limit) || 20)));
  return { page, limit, offset: (page - 1) * limit };
};

// Validate a PATCH /admin/users/:id body. Returns { error } or
// { updates } where updates may carry role and/or suspended.
export const validateAdminUserPatch = (body = {}, { actorId, targetId } = {}) => {
  const updates = {};
  if (body.role !== undefined) {
    if (!ADMIN_ROLES.includes(body.role)) {
      return { error: 'Role must be guest, host or admin' };
    }
    updates.role = body.role;
  }
  if (body.suspended !== undefined) {
    if (typeof body.suspended !== 'boolean') {
      return { error: 'suspended must be true or false' };
    }
    updates.suspended = body.suspended;
  }
  if (!Object.keys(updates).length) {
    return { error: 'Nothing to update: send role and/or suspended' };
  }
  // An admin must never lock themselves (or the last admin path) out.
  if (actorId && targetId && actorId === targetId) {
    if (updates.suspended) return { error: 'You cannot suspend your own account' };
    if (updates.role && updates.role !== 'admin') {
      return { error: 'You cannot demote your own account' };
    }
  }
  return { updates };
};

export const clampTotalRooms = (value) => {
  const rooms = Math.round(Number(value));
  if (!Number.isFinite(rooms)) return null;
  return Math.min(100, Math.max(1, rooms));
};
