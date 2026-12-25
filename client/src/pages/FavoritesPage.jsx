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
        // minmax(0,1fr) columns so long card titles can't widen a column
        <div className="grid grid-cols-[repeat(1,minmax(0,1fr))] gap-x-6 gap-y-[15px] sm:grid-cols-[repeat(2,minmax(0,1fr))] md:grid-cols-[repeat(3,minmax(0,1fr))] lg:grid-cols-[repeat(4,minmax(0,1fr))]">
          {listings.map((listing) => <ListingCard key={listing._id} listing={listing} />)}
        </div>
      )}
    </main>
  );
};

export default FavoritesPage;
