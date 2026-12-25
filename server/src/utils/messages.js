import { sanitiseBrandText } from './brandText.js';

// Pure validation for listing messages, kept separate from the
// controller so the rules are unit-testable without a database.
// A host sending with an explicit recipient is a thread reply, not
// "messaging their own listing"; resolveMessageRecipient below
// applies the stricter participant rules for that case.
export const validateMessageInput = ({ listingId, body, senderId, hostId, recipientId } = {}) => {
  if (!listingId || typeof listingId !== 'string') {
    return { error: 'Please choose a listing to message about.' };
  }
  const text = typeof body === 'string' ? sanitiseBrandText(body.trim()) : '';
  if (!text) return { error: 'Write a message before sending.' };
  if (text.length > 2000) return { error: 'Messages can be up to 2,000 characters.' };
  if (hostId && senderId && String(hostId) === String(senderId) && !recipientId) {
    return { error: 'You cannot message your own listing.' };
  }
  return { value: { listingId, body: text } };
};

// A thread is one guest talking to the listing's host about one
// listing. Exactly one side of the conversation must be the host:
// guests write to the host, and the host may only reply to a guest
// who already started that thread (hasExistingThread).
export const resolveMessageRecipient = ({
  senderId,
  hostId,
  recipientId,
  hasExistingThread = false,
} = {}) => {
  if (!senderId || !hostId) return { error: 'Message participants are required.' };
  const sender = String(senderId);
  const host = String(hostId);
  const requested = recipientId ? String(recipientId) : null;

  if (requested && requested === sender) {
    return { error: 'You cannot message yourself.' };
  }

  if (sender !== host) {
    if (requested && requested !== host) {
      return { error: 'Guests can only message the host of this listing.' };
    }
    return { value: { recipientId: host, guestId: sender, isHostReply: false } };
  }

  if (!requested) {
    return { error: 'Choose a guest to reply to.' };
  }
  if (!hasExistingThread) {
    return { error: 'You can reply once a guest has messaged you about this listing.' };
  }
  return { value: { recipientId: requested, guestId: requested, isHostReply: true } };
};

// Whether two users form a valid thread pair for a listing: one of
// them is the host, the other is not, and they are different people.
export const isThreadParticipantPair = ({ userId, otherUserId, hostId } = {}) => {
  if (!userId || !otherUserId || !hostId) return false;
  const user = String(userId);
  const other = String(otherUserId);
  const host = String(hostId);
  if (user === other) return false;
  return (user === host) !== (other === host);
};

export const countUnreadMessages = (messages = [], userId) => messages.filter((message) => {
  const recipientId = message?.recipient_id
    ?? message?.recipientId
    ?? message?.recipient?._id
    ?? message?.recipient;
  const readAt = message?.read_at ?? message?.readAt;
  return String(recipientId) === String(userId) && !readAt;
}).length;
