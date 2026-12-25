// Pure helpers for the messages page and notification bell, kept
// separate from components so they are unit-testable.

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const isSameDay = (a, b) => {
  const left = new Date(a);
  const right = new Date(b);
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
};

// WhatsApp-style list timestamp: time today, "Yesterday", weekday
// this week, otherwise a short date.
export const formatConversationTime = (value, now = new Date()) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDiff <= 0) {
    return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  }
  if (dayDiff === 1) return 'Yesterday';
  if (dayDiff < 7) return date.toLocaleDateString('en-IN', { weekday: 'short' });
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatMessageTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
};

export const formatDaySeparator = (value, now = new Date()) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDiff <= 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  return date.toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
};

// Group thread messages under day separators, preserving order.
export const groupMessagesByDay = (messages = [], now = new Date()) => {
  const groups = [];
  for (const message of messages) {
    const label = formatDaySeparator(message.createdAt, now);
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.messages.push(message);
    } else {
      groups.push({ label, messages: [message] });
    }
  }
  return groups;
};

export const totalUnread = (conversations = []) => (
  conversations.reduce((sum, conversation) => sum + (Number(conversation?.unreadCount) || 0), 0)
);

export const filterConversations = (conversations = [], query = '') => {
  const needle = query.trim().toLowerCase();
  if (!needle) return conversations;
  return conversations.filter((conversation) => [
    conversation.otherUser?.name,
    conversation.listing?.title,
    conversation.listing?.city,
    conversation.lastMessage?.body,
  ].some((field) => field?.toLowerCase().includes(needle)));
};

export const conversationKey = (conversation) => (
  conversation ? `${conversation.listing?._id}:${conversation.otherUser?._id}` : ''
);

// "5 min ago" style timestamps for the notification dropdown.
export const formatRelativeTime = (value, now = new Date()) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.max(0, Math.floor((now - date) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? '1 day ago' : `${days} days ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const badgeLabel = (count) => (count > 99 ? '99+' : String(count));
