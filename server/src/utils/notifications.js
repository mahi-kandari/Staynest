import { randomUUID } from 'node:crypto';
import { sanitiseBrandText } from './brandText.js';

export const NOTIFICATION_TYPES = new Set([
  'message',
  'booking',
  'booking_confirmation',
  'booking_cancelled',
  'booking_check_in',
  'check_in_reminder',
  'welcome',
  'review',
  'host_review',
  'listing_published',
  'host_promoted',
]);

const cleanText = (value, maxLength) => (
  typeof value === 'string' ? sanitiseBrandText(value.trim()).slice(0, maxLength) : ''
);

// Pure builder/validator so notification payloads are testable without
// a database. Links are internal app paths only — a notification must
// never send a user to an arbitrary external URL.
export const buildNotification = ({ userId, type, title, body = '', link = '' } = {}) => {
  if (!userId || typeof userId !== 'string') return { error: 'Notification recipient is required.' };
  const safeType = NOTIFICATION_TYPES.has(type) ? type : 'message';
  const safeTitle = cleanText(title, 160);
  if (!safeTitle) return { error: 'Notification title is required.' };
  const safeLink = typeof link === 'string' && link.startsWith('/') && !link.startsWith('//')
    ? link.slice(0, 500)
    : '';
  return {
    value: {
      id: randomUUID(),
      userId,
      type: safeType,
      title: safeTitle,
      body: cleanText(body, 500),
      link: safeLink,
    },
  };
};

export const serializeNotification = (row) => {
  if (!row) return null;
  return {
    _id: row.id ?? row._id,
    type: row.type || 'message',
    title: row.title || '',
    body: row.body || '',
    link: row.link || '',
    isRead: Boolean(row.is_read ?? row.isRead),
    createdAt: row.created_at ?? row.createdAt,
  };
};

// Insert through any pg pool/client. Deliberately separate from the
// safe wrapper below so tests can assert the exact write.
export const createNotification = async (queryable, payload) => {
  const { error, value } = buildNotification(payload);
  if (error) throw new Error(error);
  const { rows } = await queryable.query(
    `INSERT INTO notifications (id, user_id, type, title, body, link)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING *`,
    [value.id, value.userId, value.type, value.title, value.body, value.link],
  );
  return serializeNotification(rows[0]);
};

// Notifications are a side effect: a failure here (for example, an
// older database that has not restarted for the migration yet) must
// never fail the booking/message/review that triggered it.
export const createNotificationSafe = async (queryable, payload) => {
  try {
    return await createNotification(queryable, payload);
  } catch (error) {
    console.warn('Notification could not be created:', error.message);
    return null;
  }
};

export const countUnreadNotifications = (notifications = []) => (
  notifications.filter((notification) => !notification?.isRead && !notification?.is_read).length
);
