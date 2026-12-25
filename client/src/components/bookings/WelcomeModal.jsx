import React from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { MessageCircle, X } from 'lucide-react';

// Shown right after a successful check-in, wherever it was tapped
// (Trips page or the homepage stay card).
const WelcomeModal = ({ booking, userName, onClose }) => {
  if (!booking) return null;
  const listing = booking.listing || {};
  const firstName = (userName || '').trim().split(' ')[0];
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to your stay"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">
            Thank you{firstName ? `, ${firstName}` : ''}! Welcome to {listing.title || 'your stay'} 🎉
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          You're checked in — settle in and enjoy your stay.
          {booking.checkOut && (
            <>
              {' '}Checkout is{' '}
              <span className="font-semibold text-slate-900">
                {format(new Date(booking.checkOut), 'EEE, MMM d')}
                {booking.checkOutTime ? ` by ${booking.checkOutTime}` : ''}
              </span>
              .
            </>
          )}
        </p>
        <div className="mt-5 flex gap-2.5">
          {listing._id && (
            <Link
              to={`/listings/${listing._id}?message=1`}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 text-sm font-semibold text-white transition hover:bg-rose-600"
            >
              <MessageCircle className="h-4 w-4" />
              Message host
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 flex-1 items-center justify-center rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-200"
          >
            Start my stay
          </button>
        </div>
      </div>
    </div>
  );
};

export default WelcomeModal;
