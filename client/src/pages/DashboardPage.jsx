import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  Calendar,
  MapPin,
  Clock,
  CheckCircle,
  XCircle,
  ChevronRight,
  Sparkles,
  Luggage,
} from 'lucide-react';
import { format } from 'date-fns';
import { formatINR } from '../utils/currency';
import ReviewSubmissionForm from '../components/listings/ReviewSubmissionForm';

const DashboardPage = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelLoadingId, setCancelLoadingId] = useState(null);
  const [reviewOpenId, setReviewOpenId] = useState(null);
  const [reviewSubmittedIds, setReviewSubmittedIds] = useState([]);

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
          prev.map((b) => (b._id === bookingId ? { ...b, status: 'cancelled' } : b))
        );
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel booking');
    } finally {
      setCancelLoadingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-8 border-b border-slate-200 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Trips & Bookings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage your upcoming getaways, past itineraries, and reservation statuses.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center space-x-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full text-xs font-semibold shadow-sm transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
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
        <div className="py-16 text-center text-rose-500 font-medium">{error}</div>
      ) : bookings.length === 0 ? (
        <div className="py-24 text-center max-w-md mx-auto">
          <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Luggage className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-2">No trips booked... yet!</h3>
          <p className="text-sm text-slate-500 mb-6">
            Time to dust off your bags and start planning your next great adventure.
          </p>
          <Link
            to="/"
            className="px-6 py-3 bg-rose-500 hover:bg-rose-600 text-white rounded-2xl font-semibold shadow-md shadow-rose-200 text-sm transition"
          >
            Start searching
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {bookings.map((booking) => {
            const listing = booking.listing;
            if (!listing) return null;

            const isCancelled = booking.status === 'cancelled';
            const isCompleted = booking.isCompleted;
            const checkInFormatted = format(new Date(booking.checkIn), 'MMM d, yyyy · h:mm a');
            const checkOutFormatted = format(new Date(booking.checkOut), 'MMM d, yyyy · h:mm a');

            return (
              <div
                key={booking._id}
                className={`bg-white border rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:flex-wrap items-center gap-6 transition ${
                  isCancelled ? 'border-slate-200 opacity-65 bg-slate-50/50' : 'border-slate-200 hover:shadow-md'
                }`}
              >
                {/* Image */}
                <div className="w-full md:w-56 h-44 rounded-2xl overflow-hidden shrink-0">
                  <img
                    src={listing.images?.[0] || 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=800'}
                    alt={listing.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        isCancelled
                          ? 'bg-slate-200 text-slate-700'
                          : isCompleted
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {isCancelled ? 'Cancelled' : isCompleted ? 'Completed' : 'Confirmed'}
                    </span>
                    <span className="text-xs text-slate-400">
                      ID: {booking._id.slice(-6).toUpperCase()}
                    </span>
                  </div>

                  <Link
                    to={`/listings/${listing._id}`}
                    className="text-lg font-bold text-slate-900 hover:underline block truncate"
                  >
                    {listing.title}
                  </Link>

                  <div className="flex items-center space-x-1 text-xs text-slate-500">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {listing.location?.city}, {listing.location?.country}
                    </span>
                  </div>

                  <div className="flex items-center space-x-4 text-xs font-medium text-slate-700 pt-1">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {checkInFormatted} – {checkOutFormatted}
                      </span>
                    </div>
                    <span>·</span>
                    <span>{booking.totalNights} nights</span>
                    <span>·</span>
                    <span>{booking.guestsCount} guest(s)</span>
                  </div>

                  <div className="pt-2 text-sm font-bold text-slate-900">
                    Paid: {formatINR(booking.totalPrice)}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({formatINR(booking.nightlyPrice)}/night + fees)
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="w-full md:w-auto flex flex-row md:flex-col gap-2 shrink-0">
                  <Link
                    to={`/listings/${listing._id}`}
                    className="flex-1 md:flex-initial text-center px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
                  >
                    View Property
                  </Link>
                  {isCompleted && !isCancelled && (
                    booking.hasReview || reviewSubmittedIds.includes(booking._id) ? (
                      <span className="px-4 py-2 text-center text-xs font-semibold text-emerald-700">
                        Review submitted
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setReviewOpenId((current) => current === booking._id ? null : booking._id)}
                        className="flex-1 md:flex-initial px-4 py-2 border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 rounded-xl text-xs font-semibold transition"
                      >
                        Write a review
                      </button>
                    )
                  )}
                  {!isCancelled && !isCompleted && (
                    <button
                      onClick={() => handleCancelBooking(booking._id)}
                      disabled={cancelLoadingId === booking._id}
                      className="flex-1 md:flex-initial px-4 py-2 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                    >
                      {cancelLoadingId === booking._id ? 'Cancelling...' : 'Cancel Trip'}
                    </button>
                  )}
                </div>

                {isCompleted && !isCancelled && !booking.hasReview && reviewOpenId === booking._id && (
                  <div className="w-full md:basis-full">
                    <ReviewSubmissionForm
                      key={booking._id}
                      listingId={listing._id}
                      bookingId={booking._id}
                      onCancel={() => setReviewOpenId(null)}
                      onSubmitted={() => {
                        setReviewSubmittedIds((current) => [...current, booking._id]);
                        setBookings((current) => current.map((item) => (
                          item._id === booking._id ? { ...item, hasReview: true } : item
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
