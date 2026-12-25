import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { CalendarCheck, X } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { todayInKolkata } from '../../utils/bookingStatus';
import SafeImage from '../common/SafeImage';
import WelcomeModal from './WelcomeModal';

// Dedicated homepage corner for today's stay: checking in today (tap
// to check in, late is fine) or currently staying. Inline on mobile,
// fixed bottom-right card on desktop. Dismissible per booking per day.
const ActiveStayCard = () => {
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [message, setMessage] = useState('');
  const [welcome, setWelcome] = useState(null);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    api.get('/bookings/active-stay')
      .then(({ data }) => {
        if (cancelled || !data.success || !data.data) return;
        const key = `staynest:stay-card:${data.data._id}:${todayInKolkata()}`;
        try {
          if (window.localStorage.getItem(key)) return;
        } catch { /* storage unavailable: still show */ }
        setBooking(data.data);
      })
      .catch(() => { /* prompt is best-effort, never break the homepage */ });
    return () => { cancelled = true; };
  }, [user]);

  if (!user || !booking || dismissed) return welcome
    ? <WelcomeModal booking={welcome} userName={user?.name} onClose={() => setWelcome(null)} />
    : null;

  const listing = booking.listing || {};
  const isCheckedIn = booking.status === 'checked_in';

  const dismiss = () => {
    try {
      window.localStorage.setItem(
        `staynest:stay-card:${booking._id}:${todayInKolkata()}`, '1',
      );
    } catch { /* ignore */ }
    setDismissed(true);
  };

  const handleCheckIn = async () => {
    setCheckingIn(true);
    setMessage('');
    try {
      const { data } = await api.post(`/bookings/${booking._id}/check-in`);
      if (data.success) {
        setBooking(data.data);
        setWelcome(data.data);
      }
    } catch (err) {
      setMessage(err.response?.data?.message || 'Could not check in right now.');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <>
      <aside
        aria-label="Your stay today"
        className="mx-4 mb-4 rounded-3xl border border-rose-100 bg-white p-4 shadow-lg shadow-rose-100/60 sm:fixed sm:bottom-6 sm:right-6 sm:z-40 sm:mx-0 sm:mb-0 sm:w-96"
      >
        <div className="flex gap-3.5">
          <Link to={`/listings/${listing._id}`} className="h-20 w-24 shrink-0 overflow-hidden rounded-2xl">
            <SafeImage src={listing.images?.[0]} alt={listing.title || ''} className="h-full w-full object-cover" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-rose-600">
              <CalendarCheck className="h-3.5 w-3.5" />
              {isCheckedIn ? 'Currently staying' : 'Check in today'}
            </p>
            <Link
              to={`/listings/${listing._id}`}
              className="mt-0.5 block truncate text-[15px] font-semibold text-slate-900 hover:underline"
            >
              {listing.title}
            </Link>
            <p className="text-sm text-slate-700">
              {format(new Date(booking.checkIn), 'MMM d')} – {format(new Date(booking.checkOut), 'MMM d, yyyy')}
              {listing.location?.city ? ` · ${listing.location.city}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss for today"
            className="h-fit rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {isCheckedIn ? (
          <p className="mt-3 text-sm font-semibold text-rose-700">
            Checked in ✓ · Enjoy your stay until {format(new Date(booking.checkOut), 'MMM d')}
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={handleCheckIn}
              disabled={checkingIn}
              className="mt-3 flex h-11 w-full items-center justify-center rounded-xl bg-rose-500 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {checkingIn ? 'Checking in…' : "I've arrived — check in"}
            </button>
            <p className="mt-2 text-center text-xs text-slate-600">
              Running late? You can still check in until checkout.
            </p>
          </>
        )}
        {message && <p className="mt-2 text-sm font-medium text-rose-600">{message}</p>}
      </aside>
      {welcome && (
        <WelcomeModal booking={welcome} userName={user?.name} onClose={() => setWelcome(null)} />
      )}
    </>
  );
};

export default ActiveStayCard;
