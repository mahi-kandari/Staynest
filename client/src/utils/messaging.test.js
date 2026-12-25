import test from 'node:test';
import assert from 'node:assert/strict';
import {
  badgeLabel,
  filterConversations,
  formatConversationTime,
  formatDaySeparator,
  formatRelativeTime,
  groupMessagesByDay,
  totalUnread,
} from './messaging.js';

const now = new Date('2026-12-25T20:00:00');

test('conversation timestamps follow today/yesterday/week/date', () => {
  assert.match(formatConversationTime('2026-12-25T19:30:00', now), /7:30/);
  assert.equal(formatConversationTime('2026-12-24T10:00:00', now), 'Yesterday');
  assert.equal(formatConversationTime('2026-12-22T10:00:00', now), 'Tue');
  assert.match(formatConversationTime('2026-11-02T10:00:00', now), /2 Nov 2026/);
  assert.equal(formatConversationTime('', now), '');
});

test('day separators label today and yesterday', () => {
  assert.equal(formatDaySeparator('2026-12-25T08:00:00', now), 'Today');
  assert.equal(formatDaySeparator('2026-12-24T08:00:00', now), 'Yesterday');
  assert.match(formatDaySeparator('2026-12-20T08:00:00', now), /20 December 2026/);
});

test('messages group under day separators in order', () => {
  const groups = groupMessagesByDay([
    { _id: '1', createdAt: '2026-12-24T09:00:00' },
    { _id: '2', createdAt: '2026-12-24T10:00:00' },
    { _id: '3', createdAt: '2026-12-25T09:00:00' },
  ], now);
  assert.deepEqual(groups.map((group) => group.label), ['Yesterday', 'Today']);
  assert.equal(groups[0].messages.length, 2);
});

test('unread totals and conversation search', () => {
  const conversations = [
    {
      otherUser: { name: 'kir' },
      listing: { title: 'Little Riyasat', city: 'Haldwani' },
      lastMessage: { body: 'checkin timing?' },
      unreadCount: 2,
    },
    {
      otherUser: { name: 'Sarah' },
      listing: { title: 'Casa Solana', city: 'Morjim' },
      lastMessage: { body: 'See you soon' },
      unreadCount: 0,
    },
  ];
  assert.equal(totalUnread(conversations), 2);
  assert.equal(filterConversations(conversations, 'riyasat').length, 1);
  assert.equal(filterConversations(conversations, 'MORJIM').length, 1);
  assert.equal(filterConversations(conversations, '').length, 2);
  assert.equal(filterConversations(conversations, 'zzz').length, 0);
});

test('relative times for notifications', () => {
  assert.equal(formatRelativeTime('2026-12-25T19:59:40', now), 'Just now');
  assert.equal(formatRelativeTime('2026-12-25T19:45:00', now), '15 min ago');
  assert.equal(formatRelativeTime('2026-12-25T17:00:00', now), '3 hr ago');
  assert.equal(formatRelativeTime('2026-12-24T20:00:00', now), '1 day ago');
  assert.equal(badgeLabel(3), '3');
  assert.equal(badgeLabel(150), '99+');
});
