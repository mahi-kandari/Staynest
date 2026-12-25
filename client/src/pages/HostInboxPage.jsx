import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Inbox, MessageCircle } from 'lucide-react';
import api from '../api/axios';

const formatDate = (value) => new Date(value).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric',
});

const HostInboxPage = () => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/messages/inbox')
      .then(({ data }) => { if (active) setMessages(data.data || []); })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Could not load your inbox.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight text-slate-900">
        <Inbox className="h-7 w-7 text-rose-500" /> Host inbox
      </h1>
      <p className="mt-1 text-slate-500">Messages guests sent about your listings.</p>

      {loading ? (
        <div className="mt-8 space-y-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-slate-100" />)}
        </div>
      ) : error ? (
        <p className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-600">{error}</p>
      ) : messages.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-slate-300 p-10 text-center">
          <MessageCircle className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-semibold text-slate-900">No messages yet</p>
          <p className="mt-1 text-sm text-slate-500">
            When a guest messages you about a listing, it will appear here.
          </p>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {messages.map((message) => (
            <li key={message._id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  {message.sender?.name || 'Guest'}
                  <span className="font-normal text-slate-500"> about </span>
                  {message.listing?._id ? (
                    <Link to={`/listings/${message.listing._id}`} className="underline">
                      {message.listing.title}
                    </Link>
                  ) : 'your listing'}
                  {message.listing?.city && (
                    <span className="font-normal text-slate-500"> · {message.listing.city}</span>
                  )}
                </p>
                <time className="text-xs text-slate-400">{formatDate(message.createdAt)}</time>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{message.body}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
};

export default HostInboxPage;
