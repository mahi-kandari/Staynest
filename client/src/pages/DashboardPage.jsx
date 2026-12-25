import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  Calendar,
  MapPin,
  Luggage,
} from 'lucide-react';
import { format } from 'date-fns';
import { formatINR } from '../utils/currency';
import ReviewSubmissionForm from '../components/listings/ReviewSubmissionForm';
import { STATUS_PILLS, bookingDisplayStatus, canCheckIn } from '../utils/bookingStatus';
import SafeImage from '../components/common/SafeImage';
import WelcomeModal from '../components/bookings/WelcomeModal';
import { GettingThereStrip } from '../components/listings/RoutePlanner';

const DashboardPage = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelLoadingId, setCancelLoadingId] = useState(null);
  const [reviewOpenId, setReviewOpenId] = useState(null);
  const [reviewSubmittedIds, setReviewSubmittedIds] = useState([]);
  const [checkInLoadingId, setCheckInLoadingId] = useState(null);
  const [toast, setToast] = useState('');
  const [welcomeBooking, setWelcomeBooking] = useState(null);

  const fetchBookings = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/bookings/my-bookings');
      if (data.success) {
        setBookings(data.data);
      }
    } catch (err) {
      setError('Could not retrieve your trips and reservations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const handleCancelBooking = async (bookingId) => {
    if (!window.confirm('Are you sure you want to cancel this reservation?')) {
      return;
    }

    setCancelLoadingId(bookingId);
    try {
      const { data } = await api.put(`/bookings/${bookingId}/cancel`);
      if (data.success) {
        setBookings((prev) =>
          prev.map((b) => (b._id === bookingId ? { ...b, status: 'cancelled', displayStatus: 'cancelled' } : b))
        );
      }
    } catch (err) {
      setToast(err.response?.data?.message || 'Failed to cancel booking');
    } finally {
      setCancelLoadingId(null);
    }
  };

  const handleCheckIn = async (bookingId) => {
    setCheckInLoadingId(bookingId);
    setToast('');
    try {
      const { data } = await api.post(`/bookings/${bookingId}/check-in`);
      if (data.success) {
        setBookings((prev) => prev.map((b) => (b._id === bookingId ? data.data : b)));
        setWelcomeBooking(data.data);
      }
    } catch (err) {
      setToast(err.response?.data?.message || 'Could not check in right now.');
    } finally {
      setCheckInLoadingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {toast && (
        <div role="status" className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {toast}
        </div>
      )}
      {welcomeBooking && (
        <WelcomeModal
          booking={welcomeBooking}
          userName={user?.name}
          onClose={() => setWelcomeBooking(null)}
        />
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-8 border-b border-slate-200 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Trips & Bookings</h1>
          <p className="mt-1.5 text-sm text-slate-700">
            Manage your upcoming getaways, past itineraries, and reservation statuses.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-full text-sm font-semibold shadow-sm transition"
        >
          <span>Explore more stays</span>
        </Link>
      </div>

      {loading ? (
        <div className="py-16 space-y-4 animate-pulse">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-36 bg-slate-100 rounded-3xl w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="py-16 text-center text-sm text-rose-600 font-medium">{error}</div>
      ) : bookings.length === 0 ? (
        <div className="py-24 text-center max-w-md mx-auto">
          <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Luggage className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-2">No trips booked... yet!</h3>
          <p className="mb-6 text-sm text-slate-700">
            Time to dust off your bags and start planning your next great adventure.
          </p>
          <Link
            to="/"
            className="inline-flex h-10 items-center px-4 bg-rose-500 hover:bg-rose-600 text-white rounded-2xl font-semibold shadow-md shadow-rose-200 text-sm transition"
          >
            Start searching
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-5">
          {bookings.map((booking) => {
            const listing = booking.listing;
            if (!listing) return null;

            const displayStatus = bookingDisplayStatus(booking);
            const isCancelled = displayStatus === 'cancelled';
            const isCompleted = displayStatus === 'completed';
            const isCheckedIn = displayStatus === 'checked_in';
            // Reviews require a recorded check-in: a confirmed stay
            // past checkout without check-in is a no-show, not a
            // reviewable completed stay.
            const canReview = isCompleted
              && ['checked_in', 'completed'].includes(booking.status);
            const pill = STATUS_PILLS[displayStatus] || STATUS_PILLS.confirmed;
            const checkInFormatted = format(new Date(booking.checkIn), 'MMM d, yyyy · h:mm a');
            const checkOutFormatted = format(new Date(booking.checkOut), 'MMM d, yyyy · h:mm a');

            return (
              <div
                key={booking._id}
                className={`bg-white border rounded-3xl p-5 shadow-sm flex flex-col md:flex-row md:flex-wrap items-center gap-5 transition ${
                  isCancelled ? 'border-slate-200 opacity-65 bg-slate-50/50' : 'border-slate-200 hover:shadow-md'
                }`}
              >
                {/* Image */}
                <div className="w-full md:w-52 h-40 rounded-2xl overflow-hidden shrink-0">
                  <SafeImage
                    src={listing.images?.[0]}
                    alt={listing.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${pill.className}`}
                    >
                      {pill.label}
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      ID: {booking._id.slice(-6).toUpperCase()}
                    </span>
                  </div>

                  <Link
                    to={`/listings/${listing._id}`}
                    className="block truncate text-lg font-semibold leading-snug text-slate-900 hover:underline"
                  >
                    {listing.title}
                  </Link>

                  <div className="flex items-center gap-1.5 text-sm text-slate-700">
                    <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>
                      {listing.location?.city}, {listing.location?.country}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1 text-sm font-medium text-slate-800">
                    <div className="flex items-center space-x-1">
                      <Calendar aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-600" />
                      <span>
                        {checkInFormatted} – {checkOutFormatted}
                      </span>
                    </div>
                    <span>·</span>
                    <span>{booking.totalNights} nights</span>
                    <span>·</span>
                    <span>{booking.guestsCount} guest(s)</span>
                  </div>

                  {isCheckedIn && (
                    <p className="pt-1 text-sm font-semibold text-rose-700">
                      Checked in ✓ · Currently staying until {format(new Date(booking.checkOut), 'MMM d, yyyy')}
                    </p>
                  )}
                  <div className="pt-1.5 text-sm font-bold text-slate-900">
                    Total: {formatINR(booking.totalPrice)}{' '}
                    <span className="text-sm font-normal text-slate-700">
                      ({formatINR(booking.nightlyPrice)}/night + fees)
                    </span>{' '}
                    <span className="text-sm font-normal text-slate-500">
                      {booking.paymentStatus === 'paid'
                        ? '· Paid'
                        : '· Payment pending — you have not been charged yet'}
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex w-full shrink-0 flex-col gap-2.5 sm:flex-row lg:w-44 lg:flex-col">
                  <Link
                    to={`/listings/${listing._id}`}
                    className="flex h-10 flex-1 items-center justify-center rounded-xl bg-slate-100 px-3 text-center text-sm font-semibold text-slate-800 transition hover:bg-slate-200 lg:w-full lg:flex-none"
                  >
                    View Property
                  </Link>
                  {canReview && !isCancelled && (
                    (booking.hasReview && booking.hasHostReview)
                      || reviewSubmittedIds.includes(booking._id) ? (
                      <span className="flex h-10 items-center justify-center px-3 text-center text-sm font-semibold text-emerald-700">
                        Reviews submitted
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setReviewOpenId((current) => current === booking._id ? null : booking._id)}
                        className="flex h-10 flex-1 items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-3 text-center text-sm font-semibold text-amber-900 transition hover:bg-amber-100 lg:w-full lg:flex-none"
                      >
                        {booking.hasReview ? 'Review your host' : 'Review your stay & host'}
                      </button>
                    )
                  )}
                  {canCheckIn(booking) && (
                    <>
                    <button
                      type="button"
                      onClick={() => handleCheckIn(booking._id)}
                      disabled={checkInLoadingId === booking._id}
                      className="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-xl bg-rose-500 px-3 text-center text-sm font-semibold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50 lg:w-full lg:flex-none"
                    >
                      {checkInLoadingId === booking._id ? 'Checking in…' : 'Check in'}
                    </button>
                    <p className="text-center text-xs text-slate-600">
                      Running late? You can still check in until checkout.
                    </p>
                    </>
                  )}
                  {!isCancelled && !isCompleted && !isCheckedIn && (
                    <button
                      onClick={() => handleCancelBooking(booking._id)}
                      disabled={cancelLoadingId === booking._id}
                      className="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-xl border border-rose-300 px-3 text-center text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 lg:w-full lg:flex-none"
                    >
                      {cancelLoadingId === booking._id ? 'Cancelling...' : 'Cancel Trip'}
                    </button>
                  )}
                </div>

                {/* Upcoming trip: how to actually get there, tickets
                    expand inline; check-in date drives live bus fares. */}
                {displayStatus === 'confirmed' && listing.location?.city && (
                  <div className="w-full md:basis-full">
                    <GettingThereStrip
                      destinationCity={listing.location.city}
                      date={String(booking.checkIn).slice(0, 10)}
                      className=""
                    />
                  </div>
                )}

                {canReview && !isCancelled && !(booking.hasReview && booking.hasHostReview) && reviewOpenId === booking._id && (
                  <div className="w-full md:basis-full">
                    <ReviewSubmissionForm
                      key={booking._id}
                      listingId={listing._id}
                      bookingId={booking._id}
                      hostName={listing.host?.name || 'your host'}
                      mode={booking.hasReview ? 'host' : 'both'}
                      onCancel={() => setReviewOpenId(null)}
                      onSubmitted={() => {
                        setReviewSubmittedIds((current) => [...current, booking._id]);
                        setBookings((current) => current.map((item) => (
                          item._id === booking._id
                            ? { ...item, hasReview: true, hasHostReview: true }
                            : item
                        )));
                        setReviewOpenId(null);
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DashboardPage;
