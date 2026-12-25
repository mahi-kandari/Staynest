import { createNotificationSafe } from './notifications.js';
import { checkInReminderContent, shouldSendCheckInReminder } from './bookingLock.js';

// Once-per-booking check-in reminder, ensured lazily on authenticated
// fetches (bookings / notifications / active-stay) instead of a cron:
// the first fetch on/after the check-in date claims the booking by
// stamping checkin_reminder_sent_at (only where still NULL, so
// concurrent fetches cannot double-send), then creates the bell
// notification. Best-effort: never fails the triggering request.
export const ensureCheckInReminders = async (pool, userId) => {
  try {
    const { rows } = await pool.query(
      `SELECT b.id, b.status, b.check_in, b.check_out,
              b.checkin_reminder_sent_at, l.title AS listing_title
       FROM bookings b
       JOIN listings l ON l.id = b.listing_id
       WHERE b.user_id = $1 AND b.status = 'confirmed'
         AND b.checkin_reminder_sent_at IS NULL
         AND (b.check_in AT TIME ZONE 'Asia/Kolkata')::date
             <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date
         AND (b.check_out AT TIME ZONE 'Asia/Kolkata')::date
             > (NOW() AT TIME ZONE 'Asia/Kolkata')::date`,
      [userId],
    );
    for (const booking of rows.filter((row) => shouldSendCheckInReminder(row))) {
      // Claim first: only the fetch that stamps the flag sends.
      // eslint-disable-next-line no-await-in-loop
      const { rowCount } = await pool.query(
        `UPDATE bookings SET checkin_reminder_sent_at = NOW()
         WHERE id = $1 AND checkin_reminder_sent_at IS NULL`,
        [booking.id],
      );
      if (rowCount === 1) {
        // eslint-disable-next-line no-await-in-loop
        await createNotificationSafe(pool, {
          userId,
          ...checkInReminderContent(booking),
        });
      }
    }
  } catch (error) {
    console.warn('Check-in reminder could not be ensured:', error.message);
  }
};
