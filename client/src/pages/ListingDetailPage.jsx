import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  Star,
  Heart,
  MapPin,
  ShieldCheck,
  Calendar,
  Users,
  Award,
  Sparkles,
  Wifi,
  Tv,
  Car,
  CookingPot,
  Wind,
  Waves,
  CheckCircle,
  AlertCircle,
  Utensils,
  Dumbbell,
  BellRing,
  BriefcaseBusiness,
  Mountain,
  TreePine,
  Flame,
  Sofa,
  Heater,
  Gamepad2,
  Coffee,
  Footprints,
  Building2,
  ParkingCircle,
  WashingMachine,
  LockKeyhole,
  Bike,
  Fish,
  Martini,
  ShipWheel,
} from 'lucide-react';
import { differenceInDays, format, addDays } from 'date-fns';
import { formatINR } from '../utils/currency';
import TripFitBreakdown from '../components/listings/TripFitBreakdown';
import ListingReviews from '../components/listings/ListingReviews';
import { tripNeedsFromSearchParams } from '../utils/tripFit';

const AMENITY_ICONS = {
  Wifi: Wifi,
  'Wi-Fi': Wifi,
  Kitchen: CookingPot,
  'Free parking': Car,
  'Air conditioning': Wind,
  'Infinity Pool': Waves,
  'Private Pool': Waves,
  Restaurant: Utensils,
  Gym: Dumbbell,
  'Room service': BellRing,
  'Business centre': BriefcaseBusiness,
  'Co-working space': BriefcaseBusiness,
  'Meeting rooms': BriefcaseBusiness,
  Elevator: Building2,
  'Step-free entrance': Footprints,
  'Ground-floor bedroom': Building2,
  'Wheelchair accessible': Footprints,
  'Accessible bathroom': Footprints,
  'Grab bars': Building2,
  'Shower chair': Sofa,
  'Family room': Sofa,
  'Family suite': Sofa,
  Crib: Sofa,
  'High chair': Sofa,
  'Child safety gate': LockKeyhole,
  'Quiet room': Sofa,
  'Quiet garden': TreePine,
  'Soundproof windows': Building2,
  'Blackout curtains': Sofa,
  'First-aid kit': ShieldCheck,
  'Fire extinguisher': ShieldCheck,
  'Smoke alarm': ShieldCheck,
  'Mountain view': Mountain,
  'Garden': TreePine,
  'Bonfire area': Flame,
  'Outdoor seating': Sofa,
  Heating: Heater,
  'Board games': Gamepad2,
  Deck: Sofa,
  'Private deck': Sofa,
  Kitchenette: CookingPot,
  'Nature trails': Footprints,
  'Hiking trails': Footprints,
  'River views': Waves,
  'River-view terrace': Waves,
  'Coffee plantation views': TreePine,
  Fireplace: Flame,
  Balcony: Building2,
  Breakfast: Coffee,
  'Complimentary breakfast': Coffee,
  'High-speed Wi-Fi': Wifi,
  'Free parking': ParkingCircle,
  'Smart TV': Tv,
  'Washing machine': WashingMachine,
  'Outdoor dining': Utensils,
  'Digital keypad': LockKeyhole,
  'Smart door lock': LockKeyhole,
  'Keypad entry': LockKeyhole,
  'Key lockbox': LockKeyhole,
  'Lockbox': LockKeyhole,
  'Bicycle rental': Bike,
  Fishing: Fish,
  'Fishing arrangements': Fish,
  Bar: Martini,
  'Boat tours': ShipWheel,
  'Backwater cruises': ShipWheel,
  'Water sports': Waves,
  'Gym access': Dumbbell,
  Gym: Dumbbell,
};

const TIME_OPTIONS = [
  '00:00','00:30','01:00','01:30','02:00','02:30','03:00','03:30','04:00','04:30',
  '05:00','05:30','06:00','06:30','07:00','07:30','08:00','08:30','09:00','09:30',
  '10:00','10:30','11:00','11:30','12:00','12:30','13:00','13:30','14:00','14:30',
  '15:00','15:30','16:00','16:30','17:00','17:30','18:00','18:30','19:00','19:30',
  '20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30',
];

const formatTime = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour = hours % 12 || 12;
  return `${hour}:${String(minutes).padStart(2, '0')} ${suffix}`;
};

const timeToMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const ListingDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tripNeeds = tripNeedsFromSearchParams(searchParams);
  const { user, openAuthModal, updateUser } = useAuth();

  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Booking widget states
  const [checkIn, setCheckIn] = useState(format(addDays(new Date(), 2), 'yyyy-MM-dd'));
  const [checkOut, setCheckOut] = useState(format(addDays(new Date(), 6), 'yyyy-MM-dd'));
  const [checkInTime, setCheckInTime] = useState('14:00');
  const [checkOutTime, setCheckOutTime] = useState('11:00');
  const [guestsCount, setGuestsCount] = useState(1);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const isGuestPreview = searchParams.get('preview') === 'guest';
  const isOwner = Boolean(user && listing?.host?._id?.toString() === user._id?.toString());

  const availableCheckInTimes = TIME_OPTIONS.filter(
    (time) => !listing || timeToMinutes(time) >= timeToMinutes(listing.checkInTime || '14:00')
  );
  const minimumCheckOutMinutes =
    checkIn === checkOut
      ? Math.max(timeToMinutes(listing?.checkOutTime || '11:00'), timeToMinutes(checkInTime) + 30)
      : timeToMinutes(listing?.checkOutTime || '11:00');
  const availableCheckOutTimes = TIME_OPTIONS.filter(
    (time) => timeToMinutes(time) >= minimumCheckOutMinutes
  );

  useEffect(() => {
    const fetchListing = async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/listings/${id}`);
        if (data.success) {
          setListing(data.data);
          setIsSaved(Boolean(user?.favoriteListings?.some((favoriteId) => favoriteId.toString() === id)));
          setCheckInTime(data.data.checkInTime || '14:00');
          setCheckOutTime(data.data.checkOutTime || '11:00');
        }
      } catch (err) {
        setError('Failed to load property details.');
      } finally {
        setLoading(false);
      }
    };

    fetchListing();
  }, [id]);

  const toggleSaved = async () => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    try {
      const { data } = await api.post(`/auth/favorites/${id}`);
      setIsSaved(data.data.isFavorite);
      updateUser({ favoriteListings: data.data.favoriteListings });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update saved listing.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 animate-pulse space-y-6">
        <div className="h-8 bg-slate-200 rounded w-1/2" />
        <div className="h-4 bg-slate-200 rounded w-1/4" />
        <div className="aspect-video bg-slate-200 rounded-3xl w-full" />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <p className="text-rose-500 font-semibold mb-4">{error || 'Property not found'}</p>
        <button
          onClick={() => navigate('/')}
          className="px-6 py-2.5 bg-slate-900 text-white rounded-full text-sm font-semibold"
        >
          Back to Explore
        </button>
      </div>
    );
  }

  // Calculate pricing breakdown
  const date1 = new Date(checkIn);
  const date2 = new Date(checkOut);
  const totalNights = Math.max(1, differenceInDays(date2, date1));
  const subtotal = totalNights * listing.price;
  const cleaningFee = listing.cleaningFee ?? 0;
  const serviceFee = listing.serviceFee ?? 0;
  const grandTotal = subtotal + cleaningFee + serviceFee;

  const handleBooking = async (e) => {
    e.preventDefault();
    setBookingError('');

    if (!user) {
      openAuthModal('login');
      return;
    }

    const checkInDateTime = new Date(`${checkIn}T${checkInTime}:00`);
    const checkOutDateTime = new Date(`${checkOut}T${checkOutTime}:00`);
    if (checkInDateTime >= checkOutDateTime) {
      setBookingError('Check-out must be after check-in');
      return;
    }

    setBookingLoading(true);
    try {
      const { data } = await api.post('/bookings', {
        listingId: listing._id,
        checkIn: `${checkIn}T${checkInTime}:00`,
        checkOut: `${checkOut}T${checkOutTime}:00`,
        guestsCount: Number(guestsCount),
      });

      if (data.success) {
        setBookingSuccess(true);
        setTimeout(() => {
          navigate('/dashboard');
        }, 2000);
      }
    } catch (err) {
      setBookingError(err.response?.data?.message || 'Failed to complete booking. Please try different dates.');
    } finally {
      setBookingLoading(false);
    }
  };

  const images = listing.images || [];
  const galleryImages = [...new Set(images)].slice(0, 6);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Title & Actions */}
      <div className="mb-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          {listing.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center justify-between text-sm text-slate-600 gap-2">
          <div className="flex items-center space-x-3">
            <span className="flex items-center space-x-1 font-semibold text-slate-900">
              <Star className="w-4 h-4 fill-current text-slate-900" />
              <span>{listing.rating ?? 0}</span>
            </span>
            <span>·</span>
            <span className="underline font-medium">{listing.reviewCount ?? 0} reviews</span>
            <span>·</span>
            <span className="flex items-center space-x-1">
              <Award className="w-4 h-4 text-rose-500" />
              <span>Superhost</span>
            </span>
            <span>·</span>
            <span className="flex items-center space-x-1 underline font-medium">
              <MapPin className="w-4 h-4 text-slate-500" />
              <span>
                {listing.location?.city}, {listing.location?.country}
              </span>
            </span>
          </div>

          <div className="flex items-center space-x-4">
            {isOwner && !isGuestPreview && (
              <>
                <Link to={`/listings/${id}/edit`} className="rounded-lg px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-100">
                  Edit listing
                </Link>
                <Link to={`/listings/${id}?preview=guest`} className="rounded-lg px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-100">
                  Preview as guest
                </Link>
              </>
            )}
            <button onClick={toggleSaved} className="flex items-center space-x-1.5 rounded-lg px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-100">
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Photo Gallery Grid */}
      <div className="grid auto-rows-[150px] grid-cols-2 gap-2 overflow-hidden rounded-3xl md:auto-rows-[220px] md:grid-cols-4">
        {galleryImages.map((image, index) => (
          <div
            key={`${image}-${index}`}
            className={`overflow-hidden ${index === 0 ? 'col-span-2 row-span-2' : 'col-span-1 row-span-1'}`}
          >
            <img
              src={image}
              alt={`${listing.title} ${index + 1}`}
              className="h-full w-full cursor-pointer object-cover transition duration-300 hover:scale-105"
            />
          </div>
        ))}
      </div>

      {/* Details & Booking Layout */}
      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        {/* Left Column: Description, Amenities, Host info */}
        <div className="min-w-0 space-y-8">
          {/* Host info & Room highlights */}
          <div className="flex items-start justify-between gap-4 pb-6 border-b border-slate-200">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-slate-900">
                {listing.propertyType} hosted by {listing.host?.name || 'Superhost Elena'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {listing.guests} guests · {listing.bedrooms} bedrooms · {listing.beds} beds ·{' '}
                {listing.bathrooms} baths
              </p>
            </div>
            <img
              src={
                listing.host?.avatar ||
                `https://api.dicebear.com/7.x/avataaars/svg?seed=${listing.host?.name || 'host'}`
              }
              alt="Host"
              className="h-14 w-14 shrink-0 rounded-full object-cover border border-slate-200 shadow-sm"
            />
          </div>

          {/* Highlights */}
          <div className="space-y-4 pb-6 border-b border-slate-200">
            <div className="flex items-start space-x-4">
              <Sparkles className="w-6 h-6 text-rose-500 mt-0.5" />
              <div>
                <h4 className="font-semibold text-slate-900 text-sm">Self check-in</h4>
                <p className="text-xs text-slate-500">Check yourself in with the digital keypad.</p>
              </div>
            </div>
            <div className="flex items-start space-x-4">
              <Award className="w-6 h-6 text-rose-500 mt-0.5" />
              <div>
                <h4 className="font-semibold text-slate-900 text-sm">Experienced Superhost</h4>
                <p className="text-xs text-slate-500">
                  {listing.reviewCount > 0
                    ? `${listing.host?.name || 'This host'} has hosted stays reviewed by guests.`
                    : `${listing.host?.name || 'This host'} has just added this stay.`}
                </p>
              </div>
            </div>
            <div className="flex items-start space-x-4">
              <ShieldCheck className="w-6 h-6 text-rose-500 mt-0.5" />
              <div>
                <h4 className="font-semibold text-slate-900 text-sm">AirCover Protection</h4>
                <p className="text-xs text-slate-500">
                  Every booking includes free protection from Host cancellations and listing inaccuracies.
                </p>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="pb-6 border-b border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900 mb-3">About this space</h3>
            <p className="text-slate-700 leading-relaxed whitespace-pre-line text-sm sm:text-base">
              {listing.description}
            </p>
          </div>

          {/* Amenities checklist */}
          <div className="pb-6 border-b border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">What this place offers</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {listing.amenities?.map((amenity, idx) => {
                const IconComponent = AMENITY_ICONS[amenity] || CheckCircle;
                return (
                  <div key={idx} className="flex items-center space-x-3 text-slate-700 text-sm">
                    <IconComponent className="w-5 h-5 text-slate-600" />
                    <span>{amenity}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <ListingReviews
            key={`${id}-${user?._id || 'anonymous'}`}
            listingId={id}
          />
        </div>

        {/* Right Column: Sticky Booking Widget */}
        <div className="w-full">
          <div className="sticky top-28 bg-white border border-slate-200 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex justify-between items-baseline">
              <div>
                <span className="text-2xl font-bold text-slate-900">{formatINR(listing.price)}</span>
                <span className="text-slate-500 text-sm font-normal"> / night</span>
              </div>
              <div className="flex items-center space-x-1 text-xs font-semibold text-slate-800">
                <Star className="w-3.5 h-3.5 fill-current text-slate-900" />
                <span>{listing.rating ?? 0}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500">{listing.reviewCount ?? 0} reviews</span>
              </div>
            </div>

            <TripFitBreakdown listing={listing} needs={tripNeeds} />

            {bookingSuccess ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-center space-y-2">
                <CheckCircle className="w-8 h-8 text-emerald-600 mx-auto" />
                <h4 className="font-bold">Reservation Confirmed!</h4>
                <p className="text-xs text-emerald-700">
                  Redirecting you to your trips dashboard...
                </p>
              </div>
            ) : (
              <form onSubmit={handleBooking} className="space-y-4">
                {/* Date Selection Box */}
                <div className="border border-slate-300 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-slate-900">
                  <div className="grid grid-cols-2 divide-x divide-slate-300 border-b border-slate-300">
                    <div className="p-2.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700">
                        Check-in
                      </label>
                      <input
                        type="date"
                        value={checkIn}
                        min={format(new Date(), 'yyyy-MM-dd')}
                        onChange={(e) => setCheckIn(e.target.value)}
                        required
                        className="w-full text-xs font-medium text-slate-800 bg-transparent outline-none cursor-pointer"
                      />
                      <select
                        value={checkInTime}
                        onChange={(e) => setCheckInTime(e.target.value)}
                        className="mt-1 w-full rounded-md bg-slate-50 px-1 py-0.5 text-xs font-medium text-slate-800 outline-none cursor-pointer"
                        aria-label="Check-in time"
                      >
                        {availableCheckInTimes.map((time) => (
                          <option key={time} value={time}>{formatTime(time)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="p-2.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700">
                        Checkout
                      </label>
                      <input
                        type="date"
                        value={checkOut}
                        min={checkIn}
                        onChange={(e) => setCheckOut(e.target.value)}
                        required
                        className="w-full text-xs font-medium text-slate-800 bg-transparent outline-none cursor-pointer"
                      />
                      <select
                        value={checkOutTime}
                        onChange={(e) => setCheckOutTime(e.target.value)}
                        className="mt-1 w-full rounded-md bg-slate-50 px-1 py-0.5 text-xs font-medium text-slate-800 outline-none cursor-pointer"
                        aria-label="Check-out time"
                      >
                        {availableCheckOutTimes.map((time) => (
                          <option key={time} value={time}>{formatTime(time)}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="p-2.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700">
                      Guests
                    </label>
                    <select
                      value={guestsCount}
                      onChange={(e) => setGuestsCount(e.target.value)}
                      className="w-full text-xs font-medium text-slate-800 bg-transparent outline-none cursor-pointer"
                    >
                      {[...Array(listing.guests || 4)].map((_, i) => (
                        <option key={i + 1} value={i + 1}>
                          {i + 1} guest{i > 0 ? 's' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {bookingError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs flex items-center space-x-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{bookingError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={bookingLoading}
                  className="w-full py-3.5 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-semibold rounded-2xl shadow-lg shadow-rose-500/25 transition duration-200 cursor-pointer disabled:opacity-50 text-sm"
                >
                  {bookingLoading ? 'Reserving...' : user ? 'Reserve now' : 'Log in to Reserve'}
                </button>

                <p className="text-center text-xs text-slate-400">You won't be charged yet</p>

                {/* Price Breakdown */}
                <div className="space-y-2 pt-4 border-t border-slate-100 text-sm text-slate-600">
                  <div className="flex justify-between">
                    <span className="underline">
                      {formatINR(listing.price)} x {totalNights} nights
                    </span>
                    <span>{formatINR(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="underline">Cleaning fee</span>
                    <span>{formatINR(cleaningFee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="underline">Staynest service fee</span>
                    <span>{formatINR(serviceFee)}</span>
                  </div>
                  <div className="pt-3 border-t border-slate-200 flex justify-between font-bold text-slate-900 text-base">
                    <span>Total before taxes</span>
                    <span>{formatINR(grandTotal)}</span>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ListingDetailPage;
