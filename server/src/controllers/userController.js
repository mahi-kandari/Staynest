import { pool } from '../config/db.js';
import {
  serializeHostReview,
  serializeListing,
  serializePublicProfile,
  serializeReview,
} from '../utils/serializers.js';
import { HOST_STATS_COLUMNS, hostStatsJoins } from '../utils/hostStats.js';

// Public profile for any user (host or guest): who they are, the
// listings they host, and the reviews guests left for them / their
// stays. Private fields (email, phone) only go to the owner — see
// serializePublicProfile. optionalProtect sets req.user when a valid
// token is present; anonymous viewers get the same page minus those.
export const getPublicProfile = async (req, res) => {
  try {
    const userId = req.params.id;
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.avatar, u.phone, u.bio,
              u.location, u.languages, u.work, u.host_verified, u.created_at,
              (SELECT COUNT(*) FROM listings WHERE host_id = u.id) AS listings_count,
              ${HOST_STATS_COLUMNS}
       FROM users u
       ${hostStatsJoins('u.id')}
       WHERE u.id = $1`,
      [userId]
    );
    if (!rows[0]) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const isSelf = Boolean(req.user && req.user.id === userId);

    const [listingRows, hostReviewRows, stayReviewRows] = await Promise.all([
      pool.query(
        `SELECT l.*, u.name AS host_name, u.email AS host_email, u.avatar AS host_avatar,
                u.host_verified AS host_verified, u.created_at AS host_created_at,
                u.phone AS host_phone, u.bio AS host_bio,
                ${HOST_STATS_COLUMNS}
         FROM listings l JOIN users u ON u.id = l.host_id
         ${hostStatsJoins()}
         WHERE l.host_id = $1
         ORDER BY l.created_at DESC`,
        [userId]
      ).then((result) => result.rows),
      pool.query(
        `SELECT hr.*, u.name AS guest_name, u.avatar AS guest_avatar,
                l.title AS listing_title
         FROM host_reviews hr
         JOIN users u ON u.id = hr.guest_id
         LEFT JOIN listings l ON l.id = hr.listing_id
         WHERE hr.host_id = $1
         ORDER BY hr.created_at DESC
         LIMIT 20`,
        [userId]
      ).then((result) => result.rows),
      pool.query(
        `SELECT r.*, u.name AS guest_name, u.avatar AS guest_avatar,
                l.title AS listing_title
         FROM reviews r
         JOIN listings l ON l.id = r.listing_id
         JOIN users u ON u.id = r.user_id
         WHERE l.host_id = $1
         ORDER BY r.created_at DESC
         LIMIT 20`,
        [userId]
      ).then((result) => result.rows),
    ]);

    res.json({
      success: true,
      data: {
        profile: serializePublicProfile(rows[0], { isSelf }),
        listings: listingRows.map(serializeListing),
        hostReviews: hostReviewRows.map(serializeHostReview),
        stayReviews: stayReviewRows.map(serializeReview),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
