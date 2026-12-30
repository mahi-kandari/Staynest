// Promote an existing Staynest account to admin (founder/team access).
// Registration can never self-assign admin; this script is the only
// bootstrap path, and it needs direct database access via server/.env.
//
// Usage (from the server folder):
//   npm run make-admin -- you@example.com
// or:
//   node scripts/make-admin.js you@example.com
import 'dotenv/config';
import { pool } from '../src/config/db.js';

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Usage: node scripts/make-admin.js <email>');
  process.exit(1);
}

try {
  const { rows } = await pool.query(
    `UPDATE users
     SET role = 'admin', suspended_at = NULL, updated_at = NOW()
     WHERE email = $1
     RETURNING id, name, email, role`,
    [email],
  );
  if (!rows[0]) {
    console.error(`No Staynest account found for ${email}. Sign up in the app first, then re-run.`);
    process.exitCode = 1;
  } else {
    console.log(`${rows[0].name} <${rows[0].email}> is now an admin. Log out and back in to refresh your session.`);
  }
} catch (error) {
  console.error('Failed to promote admin:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
