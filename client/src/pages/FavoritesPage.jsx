import React, { useEffect, useState } from 'react';
import ListingCard from '../components/listings/ListingCard';
import api from '../api/axios';

const FavoritesPage = () => {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/auth/favorites')
      .then(({ data }) => setListings(data.data))
      .catch((error) => console.error('Failed to load favourites:', error))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-2 text-3xl font-bold text-slate-900">Saved / Favourites</h1>
      <p className="mb-8 text-slate-500">Your saved stays in one place.</p>
      {loading ? (
        <p className="text-slate-500">Loading your favourites...</p>
      ) : listings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          You have not saved any listings yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {listings.map((listing) => <ListingCard key={listing._id} listing={listing} />)}
        </div>
      )}
    </main>
  );
};

export default FavoritesPage;
