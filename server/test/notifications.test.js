import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotification,
  countUnreadNotifications,
  createNotification,
  createNotificationSafe,
  serializeNotification,
} from '../src/utils/notifications.js';
import {
  countUnreadMessages,
  isThreadParticipantPair,
  resolveMessageRecipient,
} from '../src/utils/messages.js';
import { serializeConversation } from '../src/utils/serializers.js';

test('guest messages always go to the listing host', () => {
  assert.deepEqual(
    resolveMessageRecipient({ senderId: 'guest-1', hostId: 'host-1' }).value,
    { recipientId: 'host-1', guestId: 'guest-1', isHostReply: false },
  );
  assert.match(
    resolveMessageRecipient({ senderId: 'guest-1', hostId: 'host-1', recipientId: 'someone-else' }).error,
    /only message the host/,
  );
});

test('host can reply only inside an existing guest thread', () => {
  assert.match(
    resolveMessageRecipient({ senderId: 'host-1', hostId: 'host-1', recipientId: 'guest-1' }).error,
    /once a guest has messaged/,
  );
  assert.deepEqual(
    resolveMessageRecipient({
      senderId: 'host-1', hostId: 'host-1', recipientId: 'guest-1', hasExistingThread: true,
    }).value,
    { recipientId: 'guest-1', guestId: 'guest-1', isHostReply: true },
  );
  assert.match(
    resolveMessageRecipient({ senderId: 'host-1', hostId: 'host-1' }).error,
    /Choose a guest/,
  );
  assert.match(
    resolveMessageRecipient({ senderId: 'guest-1', hostId: 'host-1', recipientId: 'guest-1' }).error,
    /message yourself/,
  );
});

test('thread pairs require exactly one host side', () => {
  assert.equal(isThreadParticipantPair({ userId: 'g', otherUserId: 'h', hostId: 'h' }), true);
  assert.equal(isThreadParticipantPair({ userId: 'h', otherUserId: 'g', hostId: 'h' }), true);
  assert.equal(isThreadParticipantPair({ userId: 'g1', otherUserId: 'g2', hostId: 'h' }), false);
  assert.equal(isThreadParticipantPair({ userId: 'h', otherUserId: 'h', hostId: 'h' }), false);
  assert.equal(isThreadParticipantPair({ userId: 'g', otherUserId: 'g', hostId: 'h' }), false);
});

test('unread message counting only counts incoming unread mail', () => {
  const messages = [
    { recipient_id: 'me', read_at: null },
    { recipient_id: 'me', read_at: '2026-12-25T00:00:00Z' },
    { recipient_id: 'them', read_at: null },
    { recipient: { _id: 'me' }, readAt: null },
  ];
  assert.equal(countUnreadMessages(messages, 'me'), 2);
});

test('notification builder validates recipient, title and internal links', () => {
  assert.match(buildNotification({ type: 'booking', title: 'Hi' }).error, /recipient/);
  assert.match(buildNotification({ userId: 'u1', type: 'booking', title: ' ' }).error, /title/);
  const { value } = buildNotification({
    userId: 'u1', type: 'booking', title: 'New booking', body: 'Details', link: '/host-reservations',
  });
  assert.equal(value.type, 'booking');
  assert.equal(value.link, '/host-reservations');
  // External links are dropped, unknown types fall back safely.
  const external = buildNotification({
    userId: 'u1', type: 'nope', title: 'Hi', link: 'https://example.com',
  }).value;
  assert.equal(external.link, '');
  assert.equal(external.type, 'message');
});

test('createNotification writes one row and serializes it', async () => {
  const calls = [];
  const fakeDb = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      return {
        rows: [{
          id: params[0], user_id: params[1], type: params[2], title: params[3],
          body: params[4], link: params[5], is_read: false,
          created_at: '2026-12-25T00:00:00Z',
        }],
      };
    },
  };
  const created = await createNotification(fakeDb, {
    userId: 'host-1', type: 'message', title: 'New message', body: 'Hello', link: '/messages',
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /INSERT INTO notifications/);
  assert.equal(created.title, 'New message');
  assert.equal(created.isRead, false);
});

test('createNotificationSafe never throws into the main action', async () => {
  const brokenDb = { query: async () => { throw new Error('table missing'); } };
  const result = await createNotificationSafe(brokenDb, {
    userId: 'u1', type: 'booking', title: 'New booking',
  });
  assert.equal(result, null);
});

test('notification serializer and unread counting', () => {
  const rows = [
    { id: 'n1', type: 'booking', title: 'A', body: '', link: '/dashboard', is_read: false, created_at: 'x' },
    { id: 'n2', type: 'message', title: 'B', body: '', link: '/messages', is_read: true, created_at: 'y' },
  ];
  const serialized = rows.map(serializeNotification);
  assert.equal(serialized[0]._id, 'n1');
  assert.equal(countUnreadNotifications(serialized), 1);
  assert.equal(countUnreadNotifications(rows), 1);
});

test('conversation serializer shapes list rows', () => {
  const conversation = serializeConversation({
    listing_id: 'l1', listing_title: 'Little Riyasat', listing_city: 'Haldwani',
    listing_image: 'https://example.com/a.jpg',
    other_user_id: 'g1', other_user_name: 'kir', other_user_avatar: '',
    last_message_id: 'm9', last_message_body: 'checkin timing?',
    last_message_sender_id: 'g1', last_message_read_at: null,
    last_message_at: '2026-12-25T00:00:00Z', unread_count: '2',
  });
  assert.equal(conversation.otherUser.name, 'kir');
  assert.equal(conversation.listing.title, 'Little Riyasat');
  assert.equal(conversation.unreadCount, 2);
  assert.equal(conversation.lastMessage.body, 'checkin timing?');
});
