import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  Home,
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
          <p className="text-sm text-slate-500 mt-1">
            Manage your properties, inspect booking counts, and add new spaces.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            to="/host-reservations"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <CalendarCheck className="h-4 w-4" />
            <span>View reservations</span>
          </Link>
          <Link
            to="/create-listing"
            className="inline-flex items-center justify-center space-x-2 rounded-full bg-rose-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-rose-200 transition hover:bg-rose-600"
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
        <div className="py-16 text-center text-rose-500 font-medium">{error}</div>
      ) : listings.length === 0 ? (
        <div className="py-24 text-center max-w-md mx-auto">
          <div className="w-16 h-16 bg-slate-100 text-slate-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Home className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-2">You have no active listings yet</h3>
          <p className="text-sm text-slate-500 mb-6">
            Earn income by sharing your extra room, villa, or vacation home with our community.
          </p>
          <Link
            to="/create-listing"
            className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-semibold text-sm transition"
          >
            List your space
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6">
          {listings.map((listing) => (
            <div
              key={listing._id}
              className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm hover:shadow-md transition flex flex-col md:flex-row items-center gap-6"
            >
              <div className="w-full md:w-48 h-36 rounded-2xl overflow-hidden shrink-0">
                <img
                  src={
                    listing.images?.[0] ||
                    'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=800'
                  }
                  alt={listing.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800">
                    {listing.category}
                  </span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs text-slate-600 font-medium">{listing.propertyType}</span>
                </div>

                <h3 className="text-lg font-bold text-slate-900 truncate">{listing.title}</h3>
                <p className="text-xs text-slate-500">
                  {listing.location?.city}, {listing.location?.country}
                </p>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs font-medium text-slate-700">
                  <div className="flex items-center space-x-1 text-emerald-600 font-semibold">
                    <CalendarCheck className="w-3.5 h-3.5" />
                    <span>
                      {listing.bookingsCount || 0} active reservation{listing.bookingsCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  <span>·</span>
                  <span>{formatINR(listing.price)} / night</span>
                  <span>·</span>
                  <span>Max {listing.guests} guests</span>
                  <Link
                    to={`/host-reservations?listingId=${encodeURIComponent(listing._id)}`}
                    className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-700"
                  >
                    <CalendarCheck aria-hidden="true" className="h-3.5 w-3.5" />
                    View guest details
                  </Link>
                </div>
              </div>

              <div className="w-full md:w-auto flex flex-row md:flex-col gap-2 shrink-0">
                <Link
                  to={`/listings/${listing._id}?preview=guest`}
                  className="flex-1 md:flex-initial text-center px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Public Page</span>
                </Link>
                <Link
                  to={`/listings/${listing._id}/edit`}
                  className="flex-1 md:flex-initial rounded-xl bg-rose-500 px-4 py-2 text-center text-xs font-semibold text-white transition hover:bg-rose-600"
                >
                  <Pencil className="mr-1 inline-block h-3.5 w-3.5" />
                  Edit listing
                </Link>
                <button
                  onClick={() => handleDeleteListing(listing._id)}
                  disabled={deleteLoadingId === listing._id}
                  className="flex-1 md:flex-initial px-4 py-2 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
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
