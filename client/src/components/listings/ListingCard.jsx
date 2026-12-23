import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, Heart, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatINR } from '../../utils/currency';
import { tripFitHref } from '../../utils/tripFit';
import TripFitBreakdown from './TripFitBreakdown';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';

const ListingCard = ({ listing, tripNeeds = null }) => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const { user, openAuthModal, updateUser } = useAuth();

  React.useEffect(() => {
    setIsLiked(Boolean(user?.favoriteListings?.some((id) => id.toString() === listing._id)));
  }, [user, listing._id]);

  const images = listing.images && listing.images.length > 0
    ? listing.images
    : ['https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=800'];
  const listingHref = tripNeeds ? tripFitHref(listing._id, tripNeeds) : `/listings/${listing._id}`;

  const nextImage = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentImageIndex((prev) => (prev + 1) % images.length);
  };

  const prevImage = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const toggleLike = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuthModal('login');
      return;
    }
    api.post(`/auth/favorites/${listing._id}`)
      .then(({ data }) => {
        setIsLiked(data.data.isFavorite);
        updateUser({ favoriteListings: data.data.favoriteListings });
      })
      .catch((error) => console.error('Failed to update favorite:', error));
  };

  return (
    <Link to={listingHref} className="group flex flex-col cursor-pointer block">
      {/* Image Container with aspect ratio */}
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-slate-100 mb-3">
        <img
          src={images[currentImageIndex]}
          alt={listing.title}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          loading="lazy"
        />

        {/* Favorite Heart Button */}
        <button
          onClick={toggleLike}
          className="absolute top-3 right-3 p-2 rounded-full hover:scale-115 transition bg-transparent"
          aria-label="Save to favorites"
        >
          <Heart
            className={`w-6 h-6 drop-shadow-md transition ${
              isLiked ? 'fill-rose-500 text-rose-500' : 'text-white fill-black/30'
            }`}
          />
        </button>

        {/* Image Carousel Controls if multiple images */}
        {images.length > 1 && (
          <>
            <button
              onClick={prevImage}
              className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-white/80 hover:bg-white text-slate-800 shadow opacity-0 group-hover:opacity-100 transition duration-200"
              aria-label="Previous image"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={nextImage}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-white/80 hover:bg-white text-slate-800 shadow opacity-0 group-hover:opacity-100 transition duration-200"
              aria-label="Next image"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Dots */}
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex space-x-1.5">
              {images.slice(0, 5).map((_, idx) => (
                <div
                  key={idx}
                  className={`w-1.5 h-1.5 rounded-full transition-all ${
                    idx === currentImageIndex ? 'bg-white scale-125' : 'bg-white/60'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Content Info */}
      <div className="flex justify-between items-start">
        <div className="flex-1 min-w-0 pr-2">
          <h3 className="font-semibold text-slate-900 truncate text-sm">{listing.title}</h3>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            {listing.location?.city}, {listing.location?.country}
          </p>
          <p className="text-xs text-slate-400 mt-0.5 capitalize">{listing.propertyType} · {listing.category}</p>
        </div>

        <div className="flex items-center space-x-1 text-sm font-medium text-slate-900 shrink-0">
          <Star className="w-3.5 h-3.5 fill-current text-slate-900" />
          <span>{listing.rating ? listing.rating.toFixed(2) : 'New'}</span>
        </div>
      </div>

      {/* Price */}
      <div className="mt-2 text-sm text-slate-900">
        <span className="font-bold text-base">{formatINR(listing.price)}</span>{' '}
        <span className="text-slate-600 font-normal">night</span>
      </div>
      <TripFitBreakdown listing={listing} needs={tripNeeds} compact />
    </Link>
  );
};

export default ListingCard;
