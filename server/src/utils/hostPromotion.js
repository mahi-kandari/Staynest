// Role promotion for the Become a Host flow.
//
// A guest becomes a host only when their first listing is actually
// created — never on signup, never on a failed upload. The promotion
// runs inside the same DB transaction as the listing insert, so the
// two either both land or neither does. Hosts and admins keep their
// role untouched, and host_verified is never set here: verification
// is a separate, honest signal.

export const roleAfterListingCreation = (role) => (role === 'guest' ? 'host' : role);

const USER_COLUMNS = 'id, name, email, role, avatar, phone, bio, host_verified, created_at';

// Promote a guest to host within an open transaction. Returns the
// current user row either way, plus whether this call promoted them.
export const promoteGuestToHost = async (client, userId) => {
  const { rows } = await client.query(
    `UPDATE users SET role = 'host', updated_at = NOW()
     WHERE id = $1 AND role = 'guest'
     RETURNING ${USER_COLUMNS}`,
    [userId]
  );
  if (rows[0]) return { user: rows[0], promoted: true };

  const { rows: current } = await client.query(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
    [userId]
  );
  return { user: current[0] ?? null, promoted: false };
};

// Insert the listing first, promote second — if the insert throws,
// the promotion never runs and the transaction rolls back.
export const createListingAndPromoteHost = async (client, { userId, insertListing }) => {
  const listing = await insertListing(client);
  const { user, promoted } = await promoteGuestToHost(client, userId);
  return { listing, user, promoted };
};
