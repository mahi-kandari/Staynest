import { randomUUID } from 'node:crypto';
import { pool } from '../config/db.js';
import { serializeConversation, serializeMessage } from '../utils/serializers.js';
import {
  isThreadParticipantPair,
  resolveMessageRecipient,
  validateMessageInput,
} from '../utils/messages.js';
import { createNotificationSafe } from '../utils/notifications.js';

const messageSelect = `
  SELECT m.*, l.title AS listing_title, l.city AS listing_city,
         l.images->>0 AS listing_image,
         s.name AS sender_name, s.avatar AS sender_avatar,
         r.name AS recipient_name, r.avatar AS recipient_avatar
  FROM messages m
  JOIN listings l ON l.id = m.listing_id
  JOIN users s ON s.id = m.sender_id
  LEFT JOIN users r ON r.id = COALESCE(m.recipient_id, m.host_id)
`;

const preview = (body) => (body.length > 120 ? `${body.slice(0, 117)}…` : body);

// POST /api/messages and POST /api/messages/reply (same handler).
// Guests message the listing host; the host replies to a guest who
// already started a thread on that listing.
export const createMessage = async (req, res) => {
  try {
    const listingId = req.body?.listingId;
    const recipientId = req.body?.recipientId || null;
    const { rows } = listingId
      ? await pool.query('SELECT id, host_id, title FROM listings WHERE id = $1', [listingId])
      : { rows: [] };
    const listing = rows[0];
    if (listingId && !listing) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }
    const { error, value } = validateMessageInput({
      listingId,
      body: req.body?.body,
      senderId: req.user.id,
      hostId: listing?.host_id,
      recipientId,
    });
    if (error) return res.status(400).json({ success: false, message: error });

    let hasExistingThread = false;
    if (String(req.user.id) === String(listing.host_id) && recipientId) {
      const { rows: threadRows } = await pool.query(
        `SELECT 1 FROM messages
         WHERE listing_id = $1
           AND ((sender_id = $2 AND COALESCE(recipient_id, host_id) = $3)
             OR (sender_id = $3 AND COALESCE(recipient_id, host_id) = $2))
         LIMIT 1`,
        [listing.id, req.user.id, recipientId],
      );
      hasExistingThread = Boolean(threadRows[0]);
    }

    const resolved = resolveMessageRecipient({
      senderId: req.user.id,
      hostId: listing.host_id,
      recipientId,
      hasExistingThread,
    });
    if (resolved.error) {
      return res.status(403).json({ success: false, message: resolved.error });
    }
    const { recipientId: finalRecipientId } = resolved.value;

    const { rows: recipientRows } = await pool.query(
      'SELECT id FROM users WHERE id = $1',
      [finalRecipientId],
    );
    if (!recipientRows[0]) {
      return res.status(404).json({ success: false, message: 'Recipient not found' });
    }

    const { rows: inserted } = await pool.query(
      `INSERT INTO messages (id, listing_id, sender_id, host_id, recipient_id, body)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [randomUUID(), value.listingId, req.user.id, listing.host_id, finalRecipientId, value.body],
    );
    const { rows: hydrated } = await pool.query(`${messageSelect} WHERE m.id = $1`, [inserted[0].id]);

    await createNotificationSafe(pool, {
      userId: finalRecipientId,
      type: 'message',
      title: `New message from ${req.user.name}`,
      body: `${listing.title}: ${preview(value.body)}`,
      link: `/messages?listingId=${encodeURIComponent(listing.id)}&userId=${encodeURIComponent(req.user.id)}`,
    });

    return res.status(201).json({ success: true, data: serializeMessage(hydrated[0]) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Legacy host inbox: messages addressed to me, newest first.
export const getInbox = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `${messageSelect}
       WHERE COALESCE(m.recipient_id, m.host_id) = $1
       ORDER BY m.created_at DESC LIMIT 100`,
      [req.user.id],
    );
    return res.json({ success: true, count: rows.length, data: rows.map(serializeMessage) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getUnreadCount = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::INTEGER AS unread_count FROM messages
       WHERE COALESCE(recipient_id, host_id) = $1 AND read_at IS NULL`,
      [req.user.id],
    );
    return res.json({ success: true, data: { unreadCount: rows[0].unread_count } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/messages/conversations — one row per (listing, other
// participant) thread with last message and unread count.
export const getConversations = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `WITH mine AS (
         SELECT m.*,
                CASE WHEN m.sender_id = $1
                     THEN COALESCE(m.recipient_id, m.host_id)
                     ELSE m.sender_id END AS other_user_id
         FROM messages m
         WHERE m.sender_id = $1 OR COALESCE(m.recipient_id, m.host_id) = $1
       ),
       latest AS (
         SELECT DISTINCT ON (listing_id, other_user_id) *
         FROM mine
         ORDER BY listing_id, other_user_id, created_at DESC, id DESC
       )
       SELECT latest.listing_id,
              l.title AS listing_title, l.city AS listing_city,
              l.images->>0 AS listing_image,
              latest.other_user_id,
              u.name AS other_user_name, u.avatar AS other_user_avatar,
              latest.id AS last_message_id,
              latest.body AS last_message_body,
              latest.sender_id AS last_message_sender_id,
              latest.read_at AS last_message_read_at,
              latest.created_at AS last_message_at,
              (SELECT COUNT(*)::INTEGER FROM mine unread
                WHERE unread.listing_id = latest.listing_id
                  AND unread.other_user_id = latest.other_user_id
                  AND unread.sender_id = latest.other_user_id
                  AND COALESCE(unread.recipient_id, unread.host_id) = $1
                  AND unread.read_at IS NULL) AS unread_count
       FROM latest
       JOIN listings l ON l.id = latest.listing_id
       JOIN users u ON u.id = latest.other_user_id
       ORDER BY latest.created_at DESC`,
      [req.user.id],
    );
    const data = rows.map(serializeConversation);
    return res.json({
      success: true,
      count: data.length,
      unreadCount: data.reduce((sum, conversation) => sum + conversation.unreadCount, 0),
      data,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/messages/conversations/:listingId/:otherUserId
// Full thread, oldest first; opening it marks incoming mail read.
export const getConversationThread = async (req, res) => {
  try {
    const { listingId, otherUserId } = req.params;
    const { rows: listingRows } = await pool.query(
      `SELECT l.id, l.host_id, l.title, l.city, l.images->>0 AS image
       FROM listings l WHERE l.id = $1`,
      [listingId],
    );
    const listing = listingRows[0];
    if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });

    const { rows: otherRows } = await pool.query(
      'SELECT id, name, avatar, role FROM users WHERE id = $1',
      [otherUserId],
    );
    const otherUser = otherRows[0];
    if (!otherUser) return res.status(404).json({ success: false, message: 'User not found' });

    if (!isThreadParticipantPair({
      userId: req.user.id,
      otherUserId,
      hostId: listing.host_id,
    })) {
      return res.status(403).json({
        success: false,
        message: 'This conversation is between the guest and the host of this listing.',
      });
    }

    // A host can only open a thread a guest already started; a guest
    // may open (and start) their thread with the host.
    if (String(req.user.id) === String(listing.host_id)) {
      const { rows: existing } = await pool.query(
        `SELECT 1 FROM messages
         WHERE listing_id = $1
           AND ((sender_id = $2 AND COALESCE(recipient_id, host_id) = $3)
             OR (sender_id = $3 AND COALESCE(recipient_id, host_id) = $2))
         LIMIT 1`,
        [listingId, req.user.id, otherUserId],
      );
      if (!existing[0]) {
        return res.status(404).json({ success: false, message: 'No conversation with this guest yet.' });
      }
    }

    await pool.query(
      `UPDATE messages
       SET recipient_id = COALESCE(recipient_id, host_id), read_at = NOW()
       WHERE listing_id = $1 AND sender_id = $2
         AND COALESCE(recipient_id, host_id) = $3 AND read_at IS NULL`,
      [listingId, otherUserId, req.user.id],
    );

    const { rows } = await pool.query(
      `${messageSelect}
       WHERE m.listing_id = $1
         AND ((m.sender_id = $2 AND COALESCE(m.recipient_id, m.host_id) = $3)
           OR (m.sender_id = $3 AND COALESCE(m.recipient_id, m.host_id) = $2))
       ORDER BY m.created_at ASC, m.id ASC
       LIMIT 500`,
      [listingId, req.user.id, otherUserId],
    );

    return res.json({
      success: true,
      data: {
        listing: {
          _id: listing.id,
          title: listing.title,
          city: listing.city,
          image: listing.image ?? null,
          hostId: listing.host_id,
        },
        otherUser: {
          _id: otherUser.id,
          name: otherUser.name,
          avatar: otherUser.avatar ?? '',
          role: otherUser.role,
        },
        messages: rows.map(serializeMessage),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
