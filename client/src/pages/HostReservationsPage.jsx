import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle,
  Clock3,
  ExternalLink,
  Mail,
  Users,
} from 'lucide-react';
import { format } from 'date-fns';
import api from '../api/axios';
import { formatINR } from '../utils/currency';
import { STATUS_PILLS, bookingDisplayStatus, canCheckIn } from '../utils/bookingStatus';

const FILTERS = [
  { id: 'all', label: 'All reservations' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'checked_in', label: 'Checked in' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const getReservationState = (booking) => {
  const displayStatus = bookingDisplayStatus(booking);
  return displayStatus === 'confirmed' ? 'upcoming' : displayStatus;
};

const formatDate = (date) => format(new Date(date), 'EEE, MMM d, yyyy');

const HostReservationsPage = () => {
  const [searchParams] = useSearchParams();
  const listingId = searchParams.get('listingId');
  const [reservations, setReservations] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [checkInLoadingId, setCheckInLoadingId] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    let active = true;

    api.get('/bookings/host-reservations')
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.data)) {
          throw new Error(data.message || 'Could not load reservations.');
        }
        if (active) setReservations(data.data);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message
              || requestError.message
              || 'Could not load reservations.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retry]);

  const listingReservations = useMemo(
    () => reservations.filter((booking) => !listingId || booking.listing?._id === listingId),
    [listingId, reservations]
  );
  const visibleReservations = useMemo(
    () => listingReservations.filter((booking) => (
      statusFilter === 'all' || getReservationState(booking) === statusFilter
    )),
    [listingReservations, statusFilter]
  );
  const handleCheckIn = async (bookingId) => {
    setCheckInLoadingId(bookingId);
    try {
      const { data } = await api.post(`/bookings/${bookingId}/check-in`);
      if (data.success) {
        setReservations((prev) => prev.map((b) => (
          b._id === bookingId
            ? { ...b, status: 'checked_in', displayStatus: 'checked_in' }
            : b
        )));
      }
    } catch (err) {
      setToast(err.response?.data?.message || 'Could not check in right now.');
    } finally {
      setCheckInLoadingId(null);
    }
  };

  const listingTitle = listingReservations[0]?.listing?.title;
  const counts = {
    upcoming: listingReservations.filter((booking) => getReservationState(booking) === 'upcoming').length,
    checked_in: listingReservations.filter((booking) => getReservationState(booking) === 'checked_in').length,
    completed: listingReservations.filter((booking) => getReservationState(booking) === 'completed').length,
    cancelled: listingReservations.filter((booking) => getReservationState(booking) === 'cancelled').length,
  };
  const filters = FILTERS.map((filter) => ({
    ...filter,
    count: filter.id === 'all'
      ? listingReservations.length
      : counts[filter.id],
  }));

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-rose-500">Host dashboard</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
            {listingTitle || (listingId ? 'Listing reservations' : 'Reservations')}
          </h1>
          <p className="mt-2 text-sm text-slate-700">
            View guest details, stay dates, and reservation totals for your properties.
          </p>
        </div>
        <Link
          to="/manage-listings"
          className="inline-flex items-center justify-center gap-2 h-10 rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <CalendarDays className="h-4 w-4" />
          Manage listings
        </Link>
      </header>
      {toast && (
        <div role="status" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {toast}
        </div>
      )}

      <section aria-label="Reservation totals" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'Upcoming', count: counts.upcoming, icon: CalendarDays },
          { label: 'Completed', count: counts.completed, icon: CheckCircle },
          { label: 'Cancelled', count: counts.cancelled, icon: Clock3 },
        ].map(({ label, count, icon: Icon }) => (
          <div key={label} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
              <Icon aria-hidden="true" className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-medium text-slate-700">{label}</p>
              <p className="text-lg font-bold text-slate-900">{count}</p>
            </div>
          </div>
        ))}
      </section>

      <nav aria-label="Filter reservations" className="mt-6 flex gap-2 overflow-x-auto pb-2">
        {filters.map((filter) => (
          <button
            key={filter.id}
            type="button"
            aria-pressed={statusFilter === filter.id}
            onClick={() => setStatusFilter(filter.id)}
            className={`h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
              statusFilter === filter.id
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {filter.label} <span className="ml-1 opacity-75">{filter.count}</span>
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="mt-6 space-y-4" aria-label="Loading reservations">
          {[...Array(2)].map((_, index) => (
            <div key={index} className="h-52 animate-pulse rounded-3xl bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <AlertCircle aria-hidden="true" className="h-4 w-4" />
              {error}
            </p>
            <button
              type="button"
              onClick={() => {
                setError('');
                setLoading(true);
                setRetry((current) => current + 1);
              }}
              className="text-sm font-semibold underline"
            >
              Try again
            </button>
          </div>
        </div>
      ) : visibleReservations.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-slate-300 px-6 py-16 text-center">
          <CalendarDays aria-hidden="true" className="mx-auto h-10 w-10 text-slate-500" />
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {listingReservations.length === 0
              ? 'No reservations for this listing yet'
              : 'No reservations in this category'}
          </h2>
          <p className="mt-2 text-sm text-slate-700">
            Reservations and guest details will appear here when guests book your property.
          </p>
          <Link
            to="/manage-listings"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-rose-600 hover:text-rose-700"
          >
            Back to your listings
            <ExternalLink aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <section aria-label="Reservations" className="mt-6 space-y-4">
          {visibleReservations.map((booking) => {
            const listing = booking.listing;
            const guest = booking.user;
            const state = getReservationState(booking);
            const pill = STATUS_PILLS[bookingDisplayStatus(booking)] || STATUS_PILLS.confirmed;

            return (
              <article
                key={booking._id}
                className="grid gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-[minmax(0,1fr)_auto]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${pill.className}`}>
                      {pill.label}
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      Reservation #{booking._id.slice(-6).toUpperCase()}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-col gap-4 sm:flex-row">
                    {listing?.images?.[0] && (
                      <img
                        src={listing.images[0]}
                        alt=""
                        className="h-20 w-full rounded-xl object-cover sm:w-28"
                      />
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold leading-snug text-slate-900">
                        {listing?.title || 'Your property'}
                      </h2>
                      <p className="mt-1 text-sm text-slate-700">
                        {[listing?.location?.city, listing?.location?.country].filter(Boolean).join(', ')}
                      </p>
                      {listing?._id && (
                        <Link
                          to={`/listings/${listing._id}?preview=guest`}
                          className="mt-0.5 inline-flex min-h-8 items-center gap-1.5 rounded-lg py-1 text-sm font-semibold text-rose-600 underline-offset-4 transition hover:text-rose-700 hover:underline"
                        >
                          View listing
                          <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="flex items-center gap-3">
                      {guest?.avatar ? (
                        <img src={guest.avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                          {(guest?.name || 'G').slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{guest?.name || 'Guest'}</p>
                        {guest?.email ? (
                          <a
                            href={`mailto:${guest.email}`}
                            className="inline-flex max-w-full items-center gap-1.5 truncate text-sm text-slate-700 hover:text-rose-600"
                          >
                            <Mail aria-hidden="true" className="h-4 w-4 shrink-0" />
                            <span className="truncate">{guest.email}</span>
                          </a>
                        ) : (
                          <p className="text-sm text-slate-700">Guest contact not available</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-slate-800">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-600" />
                        {formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-600" />
                        {booking.guestsCount} {booking.guestsCount === 1 ? 'guest' : 'guests'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-600" />
                        {booking.totalNights} {booking.totalNights === 1 ? 'night' : 'nights'}
                      </span>
                    </div>
                  </div>
                </div>

                <aside className="flex flex-row items-center justify-between gap-4 border-t border-slate-100 pt-4 sm:justify-end lg:min-w-44 lg:flex-col lg:items-end lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                  <div className="text-left lg:text-right">
                    <p className="text-sm font-medium text-slate-700">Reservation total</p>
                    <p className="mt-1 text-lg font-bold text-slate-900">{formatINR(booking.totalPrice)}</p>
                    <p className="mt-1 text-sm capitalize text-slate-700">
                      Payment: {booking.paymentStatus}
                    </p>
                  </div>
                  <p className="text-right text-sm font-medium text-slate-700">
                    {booking.totalNights} × {formatINR(booking.nightlyPrice)} per night
                  </p>
                  {state === 'checked_in' && (
                    <p className="text-right text-sm font-semibold text-rose-700">
                      Checked in ✓ · Currently staying until {formatDate(booking.checkOut)}
                    </p>
                  )}
                  {canCheckIn(booking) && (
                    <button
                      type="button"
                      onClick={() => handleCheckIn(booking._id)}
                      disabled={checkInLoadingId === booking._id}
                      className="flex h-10 items-center justify-center rounded-xl bg-rose-500 px-4 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {checkInLoadingId === booking._id ? 'Checking in…' : 'Check in guest'}
                    </button>
                  )}
                </aside>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
};

export default HostReservationsPage;
