import { pool } from '../config/db.js';
import { serializeNotification } from '../utils/notifications.js';
import { sendServerError } from '../middleware/errorHandler.js';
import { parseNotificationReadBody } from '../middleware/requestValidation.js';
import { ensureCheckInReminders } from '../utils/checkInReminders.js';

// GET /api/notifications — latest 50 plus total unread count.
export const getNotifications = async (req, res) => {
  try {
    await ensureCheckInReminders(pool, req.user.id);
    const { rows } = await pool.query(
      `SELECT * FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id],
    );
    const { rows: countRows } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS unread_count FROM notifications
       WHERE user_id = $1 AND is_read = FALSE`,
      [req.user.id],
    );
    return res.json({
      success: true,
      count: rows.length,
      unreadCount: countRows[0].unread_count,
      data: rows.map(serializeNotification),
    });
  } catch (error) {
    return sendServerError(res, error, 'getNotifications');
  }
};

// POST /api/notifications/read — { ids: [...] } marks those (max
// 200); { all: true } explicitly marks everything read. An empty or
// malformed body is a 400, never an implicit mark-all.
export const markNotificationsRead = async (req, res) => {
  try {
    const { value, error } = parseNotificationReadBody(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    const { rowCount } = value.mode === 'ids'
      ? await pool.query(
        `UPDATE notifications SET is_read = TRUE
         WHERE user_id = $1 AND id = ANY($2::text[]) AND is_read = FALSE`,
        [req.user.id, value.ids],
      )
      : await pool.query(
        `UPDATE notifications SET is_read = TRUE
         WHERE user_id = $1 AND is_read = FALSE`,
        [req.user.id],
      );
    const { rows: countRows } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS unread_count FROM notifications
       WHERE user_id = $1 AND is_read = FALSE`,
      [req.user.id],
    );
    return res.json({
      success: true,
      data: { updated: rowCount, unreadCount: countRows[0].unread_count },
    });
  } catch (error) {
    return sendServerError(res, error, 'markNotificationsRead');
  }
};

// POST /api/notifications/:id/read — single notification.
export const markNotificationRead = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `UPDATE notifications SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [req.params.id, req.user.id],
    );
    if (!rows[0]) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }
    return res.json({ success: true, data: serializeNotification(rows[0]) });
  } catch (error) {
    return sendServerError(res, error, 'markNotificationRead');
  }
};
