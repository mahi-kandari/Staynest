import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  Home as HomeIcon,
  PlusCircle,
  Trash2,
  ExternalLink,
  Users,
  DollarSign,
  AlertCircle,
  CalendarCheck,
  Pencil,
} from 'lucide-react';
import { formatINR } from '../utils/currency';

const ManageListingsPage = () => {
  const { user } = useAuth();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteLoadingId, setDeleteLoadingId] = useState(null);

  const fetchMyListings = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/listings/user/my-listings');
      if (data.success) {
        setListings(data.data);
      }
    } catch (err) {
      setError('Could not retrieve your listings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyListings();
  }, []);

  const handleDeleteListing = async (id) => {
    if (
      !window.confirm(
        'Are you sure you want to permanently delete this listing? All active bookings will also be cancelled.'
      )
    ) {
      return;
    }

    setDeleteLoadingId(id);
    try {
      const { data } = await api.delete(`/listings/${id}`);
      if (data.success) {
        setListings((prev) => prev.filter((l) => l._id !== id));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete listing.');
    } finally {
      setDeleteLoadingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-8 border-b border-slate-200 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            Host Dashboard & Listings
          </h1>
          <p className="mt-1.5 text-sm text-slate-700">
            Manage your properties, inspect booking counts, and add new spaces.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            to="/host-reservations"
            className="inline-flex items-center justify-center gap-2 h-10 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            <CalendarCheck className="h-4 w-4" />
            <span>View reservations</span>
          </Link>
          <Link
            to="/become-a-host"
            className="inline-flex items-center justify-center gap-2 h-10 rounded-full bg-rose-500 px-4 text-sm font-semibold text-white shadow-md shadow-rose-200 transition hover:bg-rose-600"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create new listing</span>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="py-16 space-y-4 animate-pulse">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 bg-slate-100 rounded-3xl w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="py-16 text-center text-sm text-rose-600 font-medium">{error}</div>
      ) : listings.length === 0 ? (
        <div className="py-24 text-center max-w-md mx-auto">
          <div className="w-16 h-16 bg-slate-100 text-slate-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <HomeIcon className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-2">You have no active listings yet</h3>
          <p className="mb-6 text-sm text-slate-700">
            Earn income by sharing your extra room, villa, or vacation home with our community.
          </p>
          <Link
            to="/become-a-host"
            className="inline-flex h-10 items-center px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-semibold text-sm transition"
          >
            List your space
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5">
          {listings.map((listing) => (
            <div
              key={listing._id}
              className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md lg:flex-row lg:items-center"
            >
              <div className="h-40 w-full shrink-0 overflow-hidden rounded-2xl sm:h-36 lg:h-32 lg:w-48">
                <img
                  src={
                    listing.images?.[0] ||
                    'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=800'
                  }
                  alt={listing.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                    {listing.category}
                  </span>
                  <span aria-hidden="true" className="text-xs text-slate-500">·</span>
                  <span className="text-sm font-medium text-slate-700">{listing.propertyType}</span>
                </div>

                <h3 className="truncate text-lg font-semibold leading-snug text-slate-900">{listing.title}</h3>
                <p className="text-sm text-slate-700">
                  {listing.location?.city}, {listing.location?.country}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1 text-sm font-medium text-slate-800">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-700">
                    <CalendarCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>
                      {listing.bookingsCount || 0} active reservation{listing.bookingsCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span>{formatINR(listing.price)} / night</span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span>Max {listing.guests} guests</span>
                  <Link
                    to={`/host-reservations?listingId=${encodeURIComponent(listing._id)}`}
                    className="-my-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 py-1.5 font-semibold text-rose-600 underline-offset-4 transition hover:text-rose-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <CalendarCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                    View guest details
                  </Link>
                </div>
              </div>

              <div className="flex w-full shrink-0 flex-col gap-2.5 sm:flex-row lg:w-44 lg:flex-col">
                <Link
                  to={`/listings/${listing._id}?preview=guest`}
                  className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 px-3 text-center text-sm font-semibold text-slate-800 transition hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 lg:w-full lg:flex-none"
                >
                  <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>View Public Page</span>
                </Link>
                <Link
                  to={`/listings/${listing._id}/edit`}
                  className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-500 px-3 text-center text-sm font-semibold text-white transition hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 lg:w-full lg:flex-none"
                >
                  <Pencil aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Edit listing
                </Link>
                <button
                  onClick={() => handleDeleteListing(listing._id)}
                  disabled={deleteLoadingId === listing._id}
                  className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-300 px-3 text-center text-sm font-semibold text-rose-600 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50 lg:w-full lg:flex-none"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{deleteLoadingId === listing._id ? 'Deleting...' : 'Delete'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ManageListingsPage;
