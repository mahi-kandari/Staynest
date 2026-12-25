import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  MessageCircle,
  Search,
  SendHorizontal,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import UserAvatar from '../components/common/UserAvatar';
import {
  conversationKey,
  filterConversations,
  formatConversationTime,
  formatMessageTime,
  groupMessagesByDay,
  badgeLabel,
} from '../utils/messaging';

const POLL_MS = 10_000;

// Travel-doodle wallpaper for the thread pane: tiny house, map pin,
// hills and sun outlines in rose/slate at very low opacity, in the
// spirit of a chat wallpaper but drawn from Staynest's own motifs.
const threadPatternSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220' viewBox='0 0 220 220' fill='none' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>
  <g stroke='#e11d48' stroke-opacity='0.10'>
    <path d='M28 52 L46 36 L64 52'/><path d='M34 48 V68 H58 V48'/><path d='M42 68 V58 H50 V68'/>
    <path d='M150 150 c0-10 16-10 16 0 c0 8-8 14-8 14 s-8-6-8-14z'/><circle cx='158' cy='150' r='3.5'/>
  </g>
  <g stroke='#475569' stroke-opacity='0.09'>
    <path d='M8 196 q28-22 52-6 q22 14 46-2 q26-16 50 0 q24 14 56-4'/>
    <path d='M118 44 q16-14 32-4 q14 9 30-2'/>
    <circle cx='186' cy='92' r='9'/><path d='M186 74 v-6 M186 116 v-6 M168 92 h-6 M210 92 h-6 M174 80 l-4-4 M202 108 l-4-4 M198 80 l4-4 M170 108 l4-4'/>
    <path d='M36 118 c0-8 13-8 13 0 c0 6-6.5 11-6.5 11 S36 124 36 118z'/><circle cx='42.5' cy='118' r='2.8'/>
  </g>
</svg>`;
const threadWallpaper = {
  backgroundColor: '#fdf6f1',
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(threadPatternSvg)}")`,
  backgroundSize: '220px 220px',
};

const refreshBadges = () => window.dispatchEvent(new CustomEvent('staynest:badges-refresh'));

// WhatsApp-style two-pane messaging in the Staynest theme: thread
// list on the left, conversation bubbles on the right. One thread
// per (listing, guest/host pair). Polls for new messages — no
// websockets needed at this scale.
const MessagesPage = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null); // { listingId, otherUserId }
  const [thread, setThread] = useState(null); // { listing, otherUser, messages }
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const scrollRef = useRef(null);
  const selectedRef = useRef(null);
  selectedRef.current = selected;
  const initialisedRef = useRef(false);

  const loadConversations = useCallback(async () => {
    try {
      const { data } = await api.get('/messages/conversations');
      const rows = data.data || [];
      setConversations(rows);
      setListError('');
      return rows;
    } catch (err) {
      setListError(err.response?.data?.message || 'Could not load your conversations.');
      return null;
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadThread = useCallback(async (listingId, otherUserId, { silent = false } = {}) => {
    if (!silent) {
      setThreadLoading(true);
      setThreadError('');
    }
    try {
      const { data } = await api.get(`/messages/conversations/${listingId}/${otherUserId}`);
      // Ignore stale responses if the user switched threads meanwhile.
      const current = selectedRef.current;
      if (current && (current.listingId !== listingId || current.otherUserId !== otherUserId)) {
        return null;
      }
      setThread(data.data);
      setThreadError('');
      // Opening the thread marked incoming mail read on the server.
      setConversations((rows) => rows.map((row) => (
        row.listing._id === listingId && row.otherUser._id === otherUserId
          ? { ...row, unreadCount: 0 }
          : row
      )));
      refreshBadges();
      return data.data;
    } catch (err) {
      if (!silent) {
        setThread(null);
        setThreadError(err.response?.data?.message || 'Could not load this conversation.');
      }
      return null;
    } finally {
      if (!silent) setThreadLoading(false);
    }
  }, []);

  const selectConversation = useCallback((listingId, otherUserId, { updateUrl = true } = {}) => {
    setSelected({ listingId, otherUserId });
    setDraft('');
    setSendError('');
    if (updateUrl) {
      setSearchParams({ listingId, userId: otherUserId }, { replace: true });
    }
    loadThread(listingId, otherUserId);
  }, [loadThread, setSearchParams]);

  // Initial load: honour a deep link (?listingId=&userId= from a
  // notification or the message-host modal), otherwise open the
  // newest thread on desktop widths.
  useEffect(() => {
    if (initialisedRef.current) return;
    initialisedRef.current = true;
    (async () => {
      const rows = await loadConversations();
      const listingId = searchParams.get('listingId');
      const userId = searchParams.get('userId');
      if (listingId && userId) {
        selectConversation(listingId, userId, { updateUrl: false });
      } else if (rows?.length && window.innerWidth >= 768) {
        selectConversation(rows[0].listing._id, rows[0].otherUser._id);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll the list and the open thread.
  useEffect(() => {
    const timer = window.setInterval(() => {
      loadConversations();
      const current = selectedRef.current;
      if (current) loadThread(current.listingId, current.otherUserId, { silent: true });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadConversations, loadThread]);

  // Keep the newest message in view when the thread grows, unless
  // the reader has scrolled up to re-read history.
  const messageCount = thread?.messages?.length || 0;
  const lastMessageId = thread?.messages?.[messageCount - 1]?._id;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 240;
    if (nearBottom || messageCount <= 1) {
      el.scrollTop = el.scrollHeight;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMessageId]);

  const visibleConversations = useMemo(
    () => filterConversations(conversations, query),
    [conversations, query],
  );
  const groups = useMemo(
    () => groupMessagesByDay(thread?.messages || []),
    [thread],
  );

  const sendMessage = async (event) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || !selected || sending) return;
    setSending(true);
    setSendError('');
    try {
      const { data } = await api.post('/messages', {
        listingId: selected.listingId,
        recipientId: selected.otherUserId,
        body,
      });
      setDraft('');
      setThread((current) => (current
        ? { ...current, messages: [...current.messages, data.data] }
        : current));
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
      loadConversations();
      refreshBadges();
    } catch (err) {
      setSendError(err.response?.data?.message || 'Could not send your message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const onDraftKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const backToList = () => {
    setSelected(null);
    setThread(null);
    setSearchParams({}, { replace: true });
  };

  const isSelectedRow = (conversation) => selected
    && conversation.listing._id === selected.listingId
    && conversation.otherUser._id === selected.otherUserId;

  return (
    <main className="relative overflow-hidden bg-[linear-gradient(180deg,#fff1f2_0%,#fff7ed_55%,#fffbf5_100%)]">
      {/* Layered dawn hills, echoing the homepage backdrop at rest */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 w-full sm:h-72"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path d="M0 210 Q 240 120 480 185 T 960 170 T 1440 195 V320 H0 Z" fill="#fecdd3" opacity="0.35" />
        <path d="M0 255 Q 260 175 540 230 T 1080 220 T 1440 245 V320 H0 Z" fill="#fda4af" opacity="0.28" />
        <path d="M0 295 Q 300 235 620 275 T 1440 285 V320 H0 Z" fill="#fb7185" opacity="0.18" />
      </svg>
      <div className="relative mx-auto w-full max-w-6xl px-0 py-0 sm:px-6 sm:py-6">
      <div className="flex h-[calc(100dvh-5rem)] overflow-hidden bg-white sm:h-[calc(100dvh-8.5rem)] sm:rounded-3xl sm:border sm:border-rose-100 sm:shadow-xl sm:shadow-rose-900/10">
        {/* Conversation list */}
        <aside className={`${selected ? 'hidden md:flex' : 'flex'} w-full flex-col border-r border-rose-100/80 bg-[#fffaf7] md:w-[360px] md:shrink-0`}>
          <div className="border-b border-rose-100/70 px-5 pb-4 pt-5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Messages</h1>
            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search conversations"
                aria-label="Search conversations"
                className="w-full rounded-full border border-rose-100 bg-white/80 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-rose-300 focus:bg-white focus:ring-2 focus:ring-rose-500/15"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {listLoading ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3 rounded-2xl p-2">
                    <div className="h-12 w-12 animate-pulse rounded-full bg-slate-100" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-1/2 animate-pulse rounded bg-slate-100" />
                      <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : listError ? (
              <p className="m-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-600">
                {listError}
              </p>
            ) : visibleConversations.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <MessageCircle className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 font-semibold text-slate-900">
                  {query ? 'No conversations match' : 'No messages yet'}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">
                  {query
                    ? 'Try a different name, listing or city.'
                    : 'Message a host from any listing, and replies will land here.'}
                </p>
              </div>
            ) : (
              <ul>
                {visibleConversations.map((conversation) => {
                  const mine = conversation.lastMessage?.senderId === user?._id;
                  const unread = conversation.unreadCount > 0;
                  return (
                    <li key={conversationKey(conversation)}>
                      <button
                        type="button"
                        onClick={() => selectConversation(
                          conversation.listing._id,
                          conversation.otherUser._id,
                        )}
                        className={`flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-rose-50/50 ${isSelectedRow(conversation) ? 'bg-rose-50 shadow-[inset_3px_0_0_#f43f5e]' : ''}`}
                      >
                        <UserAvatar
                          name={conversation.otherUser.name}
                          avatar={conversation.otherUser.avatar}
                          seed={conversation.otherUser._id}
                          className="h-12 w-12 text-lg"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className={`truncate ${unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>
                              {conversation.otherUser.name}
                            </span>
                            <time className={`shrink-0 text-xs ${unread ? 'font-semibold text-rose-600' : 'text-slate-400'}`}>
                              {formatConversationTime(conversation.lastMessage?.createdAt)}
                            </time>
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] font-medium text-slate-500">
                            {conversation.listing.title}
                            {conversation.listing.city ? ` · ${conversation.listing.city}` : ''}
                          </span>
                          <span className="mt-0.5 flex items-center justify-between gap-2">
                            <span className={`truncate text-sm ${unread ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                              {mine ? 'You: ' : ''}{conversation.lastMessage?.body}
                            </span>
                            {unread && (
                              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                                {badgeLabel(conversation.unreadCount)}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Thread pane */}
        <section
          className={`${selected ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}
          style={threadWallpaper}
        >
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-100">
                <MessageCircle className="h-8 w-8 text-rose-500" />
              </span>
              <p className="mt-4 text-lg font-semibold text-slate-900">Your conversations</p>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">
                Pick a conversation on the left, or message a host from a listing
                to start a new one.
              </p>
            </div>
          ) : (
            <>
              <header className="flex items-center gap-3 border-b border-rose-100/80 bg-white px-4 py-3 sm:px-5">
                <button
                  type="button"
                  onClick={backToList}
                  aria-label="Back to conversations"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 md:hidden"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                {thread?.otherUser && (
                  <Link to={`/users/${thread.otherUser._id}`} className="shrink-0" aria-label={`View ${thread.otherUser.name}'s profile`}>
                    <UserAvatar
                      name={thread.otherUser.name}
                      avatar={thread.otherUser.avatar}
                      seed={thread.otherUser._id}
                      className="h-10 w-10 text-base"
                    />
                  </Link>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">
                    {thread?.otherUser?.name || 'Conversation'}
                  </p>
                  {thread?.listing && (
                    <Link
                      to={`/listings/${thread.listing._id}`}
                      className="block truncate text-[13px] font-medium text-slate-500 underline-offset-2 hover:text-rose-600 hover:underline"
                    >
                      {thread.listing.title}
                      {thread.listing.city ? ` · ${thread.listing.city}` : ''}
                    </Link>
                  )}
                </div>
                {thread?.listing?.image && (
                  <Link to={`/listings/${thread.listing._id}`} className="hidden shrink-0 sm:block">
                    <img
                      src={thread.listing.image}
                      alt={thread.listing.title}
                      className="h-11 w-16 rounded-xl object-cover"
                    />
                  </Link>
                )}
              </header>

              <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8">
                {threadLoading ? (
                  <div className="space-y-3">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className={`h-12 w-56 animate-pulse rounded-2xl bg-slate-200/70 ${i % 2 ? 'ml-auto' : ''}`}
                      />
                    ))}
                  </div>
                ) : threadError ? (
                  <p className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center text-sm font-medium text-rose-600">
                    {threadError}
                  </p>
                ) : messageCount === 0 ? (
                  <div className="py-14 text-center">
                    <p className="font-semibold text-slate-900">Say hello</p>
                    <p className="mt-1 text-sm text-slate-500">
                      No messages in this conversation yet.
                    </p>
                  </div>
                ) : (
                  groups.map((group) => (
                    <div key={group.label}>
                      <div className="my-4 flex justify-center">
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-rose-100">
                          {group.label}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {group.messages.map((message) => {
                          const mine = (message.sender?._id || message.sender) === user?._id;
                          return (
                            <div key={message._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                              <div
                                className={`max-w-[78%] px-3.5 py-2.5 shadow-sm sm:max-w-[65%] ${
                                  mine
                                    ? 'rounded-2xl rounded-br-md bg-rose-500 text-white shadow-rose-500/20'
                                    : 'rounded-2xl rounded-bl-md bg-white text-slate-800 ring-1 ring-rose-100'
                                }`}
                              >
                                <p className="whitespace-pre-line break-words text-[15px] leading-relaxed">
                                  {message.body}
                                </p>
                                <p className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${mine ? 'text-rose-100' : 'text-slate-400'}`}>
                                  {formatMessageTime(message.createdAt)}
                                  {mine && (message.readAt
                                    ? <CheckCheck className="h-3.5 w-3.5" aria-label="Read" />
                                    : <Check className="h-3.5 w-3.5" aria-label="Sent" />)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-rose-100/80 bg-white px-4 py-3 sm:px-5">
                {sendError && (
                  <p className="mb-2 text-sm font-medium text-rose-600">{sendError}</p>
                )}
                <form onSubmit={sendMessage} className="flex items-end gap-2.5">
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={onDraftKeyDown}
                    rows={1}
                    maxLength={2000}
                    placeholder="Type a message"
                    aria-label="Type a message"
                    className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl border border-rose-100 bg-[#faf5f2] px-4 py-3 text-[15px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-rose-300 focus:bg-white focus:ring-2 focus:ring-rose-500/15"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label="Send message"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white shadow-sm transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <SendHorizontal className="h-5 w-5" />
                  </button>
                </form>
                <p className="mt-1.5 hidden text-xs text-slate-400 sm:block">
                  Enter to send · Shift + Enter for a new line · Keep communication on Staynest
                </p>
              </div>
            </>
          )}
        </section>
      </div>
      </div>
    </main>
  );
};

export default MessagesPage;
