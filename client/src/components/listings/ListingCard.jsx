import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, Heart, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { formatINR } from '../../utils/currency';
import {
  scoreTripNeeds,
  tripFitExplanation,
  tripFitHref,
  tripFitPercent,
} from '../../utils/tripFit';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import SafeImage from '../common/SafeImage';
import { listingCardTitle } from '../../utils/listingTitle';

const ListingCard = ({ listing, tripNeeds = null, bookingContext = null, onToggle = null }) => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const { user, openAuthModal, updateUser } = useAuth();

  React.useEffect(() => {
    setIsLiked(Boolean(user?.favoriteListings?.some((id) => id.toString() === listing._id)));
  }, [user, listing._id]);

  const images = listing.images && listing.images.length > 0
    ? listing.images
    : ['https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=800'];
  const listingHref = tripFitHref(listing._id, tripNeeds, bookingContext || {});
  const fit = tripNeeds ? scoreTripNeeds(listing, tripNeeds) : null;
  const fitActive = Boolean(fit && fit.totalCount > 0);
  const rating = Number(listing.rating) || 0;
  // "Villa in Manali" style; full host title lives on the detail page.
  const cardTitle = listingCardTitle(listing);
  const fitPercent = fitActive && fit.score > 0 ? tripFitPercent(fit.score) : null;
  const explanationLines = fitActive ? tripFitExplanation(fit) : [];
  // Only ever shown when the API says the host is verified — never
  // inferred from ratings or review counts.
  const hostVerified = listing.hostVerified === true
    || listing.host?.verified === true
    || listing.host?.hostVerified === true;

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

  // Swipe on the thumbnail (mobile/tablet have no arrows): a horizontal
  // swipe steps the photo and must not open the listing.
  const touchStart = useRef(null);
  const swipedRef = useRef(false);
  const onTouchStart = (e) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
    swipedRef.current = false;
  };
  const onTouchEnd = (e) => {
    if (!touchStart.current || images.length < 2) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.current.x;
    const dy = t.clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swipedRef.current = true;
    setCurrentImageIndex((prev) => dx < 0
      ? (prev + 1) % images.length
      : (prev - 1 + images.length) % images.length);
  };
  const onCardClick = (e) => {
    if (swipedRef.current) {
      e.preventDefault();
      swipedRef.current = false;
    }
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
        onToggle?.(listing._id, data.data.isFavorite);
      })
      .catch((error) => console.error('Failed to update favorite:', error));
  };

  return (
    <Link
      to={listingHref}
      onClick={onCardClick}
      className="group flex h-full w-full min-w-0 max-w-full cursor-pointer flex-col"
    >
      {/* Image Container with aspect ratio. Fixed aspect + absolutely
          positioned img so intrinsic image size can never stretch the
          card; min-w-0/max-w-full stop long titles widening it either. */}
      <div className="relative mb-2.5 aspect-[20/19] w-full shrink-0 touch-pan-y overflow-hidden rounded-[20px] bg-slate-100" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <SafeImage
          src={images[currentImageIndex]}
          alt={listing.title}
          className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
          loading="lazy"
        />

        {/* Trip Fit percentage / Guest favourite badge. The checklist
            below explains which needs produced the score. */}
        {fitPercent !== null ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2 py-1 text-[11px] leading-none font-semibold text-rose-600 shadow-sm">
            {fitPercent}% Trip Fit
          </span>
        ) : rating >= 4.8 && !fitActive ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2 py-1 text-[11px] leading-none font-semibold text-slate-800 shadow-sm">
            Guest favourite
          </span>
        ) : null}

        {/* Verified host — overlay so card size never changes. */}
        {hostVerified && (
          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[11px] leading-none font-semibold text-emerald-700 shadow-sm">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified host
          </span>
        )}

        {/* Favorite Heart Button */}
        <button
          onClick={toggleLike}
          className="absolute top-2 right-2 p-1.5 rounded-full hover:scale-115 transition bg-transparent"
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
              className="absolute left-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 opacity-0 shadow transition duration-200 hover:bg-white lg:flex lg:group-hover:opacity-100"
              aria-label="Previous image"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={nextImage}
              className="absolute right-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 opacity-0 shadow transition duration-200 hover:bg-white lg:flex lg:group-hover:opacity-100"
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

      {/* Fixed-height text block so every card in a section is identical
          in size. Trip Fit cards reserve room for the explanation
          checklist (up to 3 need lines + "+N more"); idle/rail cards
          keep the compact height. */}
      <div className={`${fitActive ? 'h-[110px]' : 'h-[60px]'} w-full min-w-0 shrink-0 overflow-hidden`}>
        <h3 className="max-w-full truncate text-[15px] font-semibold leading-5 text-slate-900" title={listing.title}>
          {cardTitle}
        </h3>
        <p className="mt-0.5 flex min-w-0 items-center justify-between gap-2 overflow-hidden whitespace-nowrap text-[13px] leading-5 text-slate-500">
          <span className="min-w-0 truncate">
            <span className="font-semibold text-slate-800">{formatINR(Number(listing.price))}</span>
            <span className="text-slate-500">/night</span>
          </span>
          {rating > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-0.5">
              <Star className="h-3.5 w-3.5 fill-current text-slate-700" />
              {Number(rating.toFixed(2))}
            </span>
          ) : (
            <span className="shrink-0">New</span>
          )}
        </p>
        {fitActive ? (
          <ul aria-label="Why this stay fits" className="mt-1 space-y-0">
            {explanationLines.map((line) => (
              <li
                key={line.text}
                className={`h-4 max-w-full truncate text-xs leading-4 ${
                  line.type === 'matched'
                    ? 'text-emerald-700'
                    : line.type === 'unavailable'
                      ? 'text-slate-400'
                      : 'text-slate-500'
                }`}
              >
                {line.text}
              </li>
            ))}
          </ul>
        ) : (
          <p aria-hidden="true" className="mt-0.5 h-4 text-xs leading-4">&nbsp;</p>
        )}
      </div>
    </Link>
  );
};

export default ListingCard;
