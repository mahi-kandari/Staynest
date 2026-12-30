import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle,
  Award,
  BellRing,
  Bike,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Coffee,
  CookingPot,
  Dumbbell,
  Fish,
  Flame,
  Footprints,
  Gamepad2,
  Grid2x2,
  Heart,
  Heater,
  KeyRound,
  LockKeyhole,
  MapPin,
  Martini,
  MessageCircle,
  Moon,
  Mountain,
  ParkingCircle,
  PartyPopper,
  PawPrint,
  Share2,
  ShieldCheck,
  ShipWheel,
  Sofa,
  Sparkles,
  Star,
  TreePine,
  Tv,
  Users,
  Utensils,
  WashingMachine,
  Waves,
  Wifi,
  Wind,
  X,
  CigaretteOff,
} from 'lucide-react';
import { formatINR } from '../utils/currency';
import TripFitBreakdown from '../components/listings/TripFitBreakdown';
import ListingReviews from '../components/listings/ListingReviews';
import WaysToReach from '../components/listings/WaysToReach';
import CalendarPicker from '../components/listings/CalendarPicker';
import UserAvatar from '../components/common/UserAvatar';
import SafeImage from '../components/common/SafeImage';
import { tripNeedsFromSearchParams } from '../utils/tripFit';
import {
  bookingTotals,
  deriveHouseRules,
  galleryLayout,
  hostingDuration,
  listingCoords,
  normaliseListing,
  osmEmbedUrl,
  safetyDetails,
} from '../utils/listingDetail';
import {
  BOOKING_CONFLICT_MESSAGE,
  isBookedNight,
  normaliseBookedRanges,
  rangeCrossesBooked,
  todayInKolkata,
} from '../utils/bookingStatus';

const AMENITY_ICONS = {
  Wifi, 'Wi-Fi': Wifi, 'High-speed Wi-Fi': Wifi, Kitchen: CookingPot, Kitchenette: CookingPot,
  'Free parking': ParkingCircle, 'Air conditioning': Wind, 'Infinity Pool': Waves,
  'Private Pool': Waves, Pool: Waves, Restaurant: Utensils, Gym: Dumbbell, 'Gym access': Dumbbell,
  'Room service': BellRing, 'Business centre': BriefcaseBusiness,
  'Co-working space': BriefcaseBusiness, 'Meeting rooms': BriefcaseBusiness,
  Elevator: Building2, 'Step-free entrance': Footprints, 'Ground-floor bedroom': Building2,
  'Wheelchair accessible': Footprints, 'Accessible bathroom': Footprints,
  'Grab bars': Building2, 'Shower chair': Sofa, 'Family room': Sofa, 'Family suite': Sofa,
  Crib: Sofa, 'High chair': Sofa, 'Child safety gate': LockKeyhole, 'Quiet room': Sofa,
  'Quiet garden': TreePine, 'Soundproof windows': Building2, 'Blackout curtains': Sofa,
  'First-aid kit': ShieldCheck, 'Fire extinguisher': ShieldCheck, 'Smoke alarm': ShieldCheck,
  'Mountain view': Mountain, 'Mountain views': Mountain, Garden: TreePine,
  'Bonfire area': Flame, 'Outdoor seating': Sofa, Heating: Heater, 'Board games': Gamepad2,
  Deck: Sofa, 'Private deck': Sofa, 'Nature trails': Footprints, 'Hiking trails': Footprints,
  'River views': Waves, 'River-view terrace': Waves, 'Coffee plantation views': TreePine,
  Fireplace: Flame, Balcony: Building2, Breakfast: Coffee,
  'Complimentary breakfast': Coffee, 'Smart TV': Tv, 'Washing machine': WashingMachine,
  'Outdoor dining': Utensils, 'Digital keypad': LockKeyhole, 'Smart door lock': LockKeyhole,
  'Keypad entry': LockKeyhole, 'Key lockbox': LockKeyhole, Lockbox: LockKeyhole,
  'Bicycle rental': Bike, Fishing: Fish, 'Fishing arrangements': Fish, Bar: Martini,
  'Boat tours': ShipWheel, 'Backwater cruises': ShipWheel, 'Water sports': Waves,
};

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, '0');
  const m = i % 2 ? '30' : '00';
  return `${h}:${m}`;
});

const formatTime = (time) => {
  if (typeof time !== 'string' || !time.includes(':')) return '';
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return '';
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
};
const timeToMinutes = (time) => {
  const [hours, minutes] = String(time || '0:00').split(':').map(Number);
  return hours * 60 + minutes;
};
const formatShortDate = (iso) => (iso
  ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  : 'Add date');
const isIsoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '')
  && !Number.isNaN(new Date(`${value}T00:00:00`));

const RULE_ICONS = {
  guests: Users, pets: PawPrint, smoking: CigaretteOff, parties: PartyPopper, quiet: Moon,
};

const Modal = ({ title, onClose, children, wide = false }) => {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className={`relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl ${wide ? 'max-w-4xl' : 'max-w-2xl'}`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-full p-2 text-slate-600 transition hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

const ListingDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tripNeeds = tripNeedsFromSearchParams(searchParams);
  const { user, loading: authLoading, openAuthModal, updateUser } = useAuth();

  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const paramCheckIn = searchParams.get('checkIn');
  const paramCheckOut = searchParams.get('checkOut');
  const paramGuests = Number(searchParams.get('guests'));
  // URL params are untrusted: dates must be real, not in the past
  // (Asia/Kolkata), and check-out must follow check-in.
  const todayIST = todayInKolkata();
  const validParamCheckIn = isIsoDate(paramCheckIn) && paramCheckIn >= todayIST
    ? paramCheckIn : '';
  const [checkIn, setCheckIn] = useState(validParamCheckIn);
  const [checkOut, setCheckOut] = useState(
    validParamCheckIn && isIsoDate(paramCheckOut) && paramCheckOut > validParamCheckIn
      ? paramCheckOut : '',
  );
  const [checkInTime, setCheckInTime] = useState('14:00');
  const [checkOutTime, setCheckOutTime] = useState('11:00');
  const [guestsCount, setGuestsCount] = useState(
    Number.isInteger(paramGuests) && paramGuests >= 1 ? Math.min(paramGuests, 16) : 1,
  );
  const [calendarTarget, setCalendarTarget] = useState(null); // 'checkIn' | 'checkOut' | null
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [bookedRanges, setBookedRanges] = useState([]);
  const [occupancy, setOccupancy] = useState([]);
  const [roomsCount, setRoomsCount] = useState(1);
  const [isSaved, setIsSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [shareNote, setShareNote] = useState('');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const galleryTouchX = useRef(null);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [amenitiesOpen, setAmenitiesOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [messageBody, setMessageBody] = useState('');
  const [messageState, setMessageState] = useState('idle'); // idle|sending|sent|error
  const [messageError, setMessageError] = useState('');
  const [mapLoaded, setMapLoaded] = useState(false);
  const [messagePreviewNote, setMessagePreviewNote] = useState(false);
  const bookingBoxRef = useRef(null);

  const isGuestPreview = searchParams.get('preview') === 'guest';
  const isOwner = Boolean(user && listing?.host?._id?.toString() === user._id?.toString());

  const availableCheckInTimes = TIME_OPTIONS.filter(
    (time) => !listing || timeToMinutes(time) >= timeToMinutes(listing.checkInTime || '14:00'),
  );
  const minimumCheckOutMinutes = checkIn && checkIn === checkOut
    ? Math.max(timeToMinutes(listing?.checkOutTime || '11:00'), timeToMinutes(checkInTime) + 30)
    : timeToMinutes(listing?.checkOutTime || '11:00');
  const availableCheckOutTimes = TIME_OPTIONS.filter(
    (time) => timeToMinutes(time) >= minimumCheckOutMinutes,
  );

  useEffect(() => {
    let active = true;
    const fetchListing = async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/listings/${id}`);
        if (!active) return;
        // Normalise legacy/partial shapes (JSON-string amenities or
        // images, string location/host, numeric strings) so render
        // can never crash to a blank screen on old rows.
        const listingData = normaliseListing(data?.data);
        if (data?.success && listingData) {
          setListing(listingData);
          setIsSaved(Boolean(user?.favoriteListings?.some((favoriteId) => favoriteId?.toString() === id)));
          setCheckInTime(listingData.checkInTime || '14:00');
          setCheckOutTime(listingData.checkOutTime || '11:00');
          setGuestsCount((current) => {
            const capacity = Number(listingData.guests);
            return Number.isInteger(capacity) && capacity >= 1
              ? Math.min(Math.max(1, Math.trunc(current) || 1), capacity)
              : Math.max(1, Math.trunc(current) || 1);
          });
        } else {
          setError(data?.message || 'Property not found. It may have been removed.');
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message
            || 'Could not load this listing. Check the server is running, then refresh.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchListing();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Occupied nights for the calendar. The listing stays visible and
  // bookable for other dates; only booked nights are locked.
  const fetchAvailability = useCallback(async () => {
    try {
      const { data } = await api.get(`/listings/${id}/availability`);
      if (data?.success) {
        setBookedRanges(normaliseBookedRanges(data.data));
        setOccupancy(Array.isArray(data.occupancy) ? data.occupancy : []);
      }
    } catch { /* calendar still works; server lock is the guard */ }
  }, [id]);

  useEffect(() => { fetchAvailability(); }, [fetchAvailability]);

  const toggleSaved = async () => {
    // Saving is independent of the picked dates — a booked range in
    // the booking box must never block the heart.
    if (!user) { openAuthModal('login'); return; }
    setSaveError('');
    try {
      const { data } = await api.post(`/auth/favorites/${id}`);
      setIsSaved(data.data.isFavorite);
      updateUser({ favoriteListings: data.data.favoriteListings });
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Could not update your saved stays. Try again.');
    }
  };

  const shareListing = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: listing?.title || 'Staynest stay', url });
      } else {
        await navigator.clipboard.writeText(url);
        setShareNote('Link copied');
        setTimeout(() => setShareNote(''), 2500);
      }
    } catch { /* user dismissed the share sheet */ }
  };

  const pickDate = (value) => {
    setBookingError('');
    if (calendarTarget === 'checkIn' && isBookedNight(value, bookedRanges)) {
      setBookingError(BOOKING_CONFLICT_MESSAGE);
      return;
    }
    if (calendarTarget === 'checkOut' && checkIn
      && rangeCrossesBooked(checkIn, value, bookedRanges)) {
      setBookingError(BOOKING_CONFLICT_MESSAGE);
      return;
    }
    if (calendarTarget === 'checkIn') {
      setCheckIn(value);
      if (checkOut && (checkOut <= value || rangeCrossesBooked(value, checkOut, bookedRanges))) setCheckOut('');
      setCalendarTarget('checkOut');
    } else {
      setCheckOut(value);
      setCalendarTarget(null);
    }
  };

  const handleBooking = async (e) => {
    e.preventDefault();
    setBookingError('');
    if (!checkIn || !checkOut) {
      setCalendarTarget(checkIn ? 'checkOut' : 'checkIn');
      setBookingError('Add your dates to reserve this stay.');
      return;
    }
    if (!user) { openAuthModal('login'); return; }
    const checkInDateTime = new Date(`${checkIn}T${checkInTime}:00`);
    const checkOutDateTime = new Date(`${checkOut}T${checkOutTime}:00`);
    if (checkInDateTime >= checkOutDateTime) {
      setBookingError('Check-out must be after check-in');
      return;
    }
    if (roomsLeft !== null && roomsCount > roomsLeft) {
      setBookingError(roomsLeft === 0
        ? 'No rooms left for these dates.'
        : `Only ${roomsLeft} room${roomsLeft === 1 ? '' : 's'} left for these dates.`);
      return;
    }
    setBookingLoading(true);
    try {
      const quote = bookingTotals({
        price: listing.price, cleaningFee: listing.cleaningFee,
        serviceFee: listing.serviceFee, checkIn, checkOut, rooms: roomsCount,
      });
      const { data } = await api.post('/bookings', {
        listingId: listing._id,
        checkIn: `${checkIn}T${checkInTime}:00`,
        checkOut: `${checkOut}T${checkOutTime}:00`,
        guestsCount: Number(guestsCount),
        rooms: roomsCount,
        // The total the guest saw; the server rejects the booking if
        // its own quote no longer matches instead of charging more.
        expectedTotal: quote.total,
      });
      if (data.success) {
        setBookingSuccess(true);
        setTimeout(() => navigate('/dashboard'), 2000);
      }
    } catch (err) {
      if (err.response?.status === 409) {
        // Someone (possibly the same guest) already holds these
        // nights. Refresh the calendar locks and let them re-pick.
        setBookingError(err.response?.data?.message || BOOKING_CONFLICT_MESSAGE);
        setCheckIn('');
        setCheckOut('');
        setCalendarTarget('checkIn');
        fetchAvailability();
      } else {
        setBookingError(err.response?.data?.message || 'Failed to complete booking. Please try different dates.');
      }
    } finally {
      setBookingLoading(false);
    }
  };

  const openMessage = () => {
    if (isOwner && isGuestPreview) {
      // Previewing as a guest: show exactly what guests see, but
      // don't actually message yourself.
      setMessagePreviewNote(true);
      return;
    }
    if (!user) {
      openAuthModal('login', {
        onSuccess: () => {
          setMessageState('idle');
          setMessageError('');
          setMessageOpen(true);
        },
      });
      return;
    }
    setMessageState('idle');
    setMessageError('');
    setMessageOpen(true);
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    setMessageState('sending');
    setMessageError('');
    try {
      await api.post('/messages', { listingId: listing._id, body: messageBody });
      window.dispatchEvent(new CustomEvent('staynest:badges-refresh'));
      setMessageState('sent');
      setMessageBody('');
    } catch (err) {
      setMessageState('error');
      setMessageError(err.response?.data?.message || 'Could not send your message. Please try again.');
    }
  };

  const images = useMemo(() => [...new Set((Array.isArray(listing?.images) ? listing.images : []).filter((image) => typeof image === 'string' && image))], [listing]);
  const layout = galleryLayout(images.length);
  const totalRooms = Math.max(1, listing?.totalRooms || 1);
  const totals = listing ? bookingTotals({
    price: listing.price, cleaningFee: listing.cleaningFee,
    serviceFee: listing.serviceFee, checkIn, checkOut, rooms: roomsCount,
  }) : null;
  // Rooms left on the tightest night of the chosen range.
  const roomsLeft = (() => {
    if (!checkIn || !checkOut || totalRooms <= 1) return null;
    let maxOccupied = 0;
    for (let night = new Date(`${checkIn}T00:00:00`); night < new Date(`${checkOut}T00:00:00`); night.setDate(night.getDate() + 1)) {
      const iso = `${night.getFullYear()}-${String(night.getMonth() + 1).padStart(2, '0')}-${String(night.getDate()).padStart(2, '0')}`;
      const occupied = occupancy
        .filter((range) => iso >= range.checkIn && iso < range.checkOut)
        .reduce((sum, range) => sum + (range.roomsBooked || 1), 0);
      maxOccupied = Math.max(maxOccupied, occupied);
    }
    return Math.max(0, totalRooms - maxOccupied);
  })();

  const stepGallery = useCallback((delta) => {
    setGalleryIndex((current) => (current + delta + images.length) % images.length);
  }, [images.length]);

  // Deep link from a host's profile ("Message {host}"): open the
  // contact modal once, through the same auth flow as the button.
  const messageParamHandledRef = useRef(false);
  useEffect(() => {
    if (searchParams.get('message') !== '1' || !listing || authLoading) return;
    if (messageParamHandledRef.current || isOwner) return;
    messageParamHandledRef.current = true;
    if (!user) {
      openAuthModal('login', {
        onSuccess: () => {
          setMessageState('idle');
          setMessageError('');
          setMessageOpen(true);
        },
      });
    } else {
      setMessageState('idle');
      setMessageError('');
      setMessageOpen(true);
    }
  }, [listing, isOwner, user, authLoading, searchParams, openAuthModal]);

  useEffect(() => {
    if (!galleryOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'ArrowRight') stepGallery(1);
      if (event.key === 'ArrowLeft') stepGallery(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [galleryOpen, stepGallery]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl animate-pulse space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-8 w-1/2 rounded bg-slate-200" />
        <div className="h-4 w-1/4 rounded bg-slate-200" />
        <div className="h-[300px] w-full rounded-3xl bg-slate-200 md:h-[460px]" />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center">
        <p className="mb-4 font-semibold text-rose-500">{error || 'Property not found'}</p>
        <button type="button" onClick={() => navigate('/')} className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white">
          Back to Explore
        </button>
      </div>
    );
  }

  const host = listing.host && typeof listing.host === 'object' ? listing.host : {};
  const hostName = typeof host.name === 'string' && host.name ? host.name : 'your host';
  const hostFirstName = hostName.split(' ')[0];
  const hostProfileHref = host._id ? `/users/${host._id}` : null;
  const hostVerified = listing.hostVerified === true || host.verified === true;
  const hostingFor = hostingDuration(host.since || host.createdAt);
  const hostReviews = Number(host.reviewsCount) || 0;
  const hostRating = Number(host.rating) > 0 ? Number(host.rating) : null;
  const hostRatingIsHostReviews = host.ratingSource === 'host';
  const hostReviewList = Array.isArray(listing.hostReviews) ? listing.hostReviews : [];
  const hostSubRatings = [
    ['Communication', host.communication],
    ['Hospitality', host.hospitality],
    ['Accuracy', host.accuracy],
  ].filter(([, value]) => Number(value) > 0);
  const cancellationPolicy = listing.cancellationPolicy
    || 'Free cancellation for 48 hours after booking; 50% refund up to 5 days before check-in.';
  const amenities = (Array.isArray(listing.amenities) ? listing.amenities : []).filter((a) => typeof a === 'string');
  const selfCheckIn = amenities.some((a) => /keypad|lockbox|smart door lock|self check/i.test(a));
  const coords = listingCoords(listing);
  const houseRules = deriveHouseRules(listing);
  const safety = safetyDetails(listing);
  const locationLine = [listing.location?.city, listing.location?.state, listing.location?.country]
    .filter(Boolean).join(', ');
  const descriptionLong = (typeof listing.description === 'string' ? listing.description : '').length > 420;
  const visibleAmenities = amenitiesOpen ? amenities : amenities.slice(0, 10);
  const faqSections = [
    {
      title: 'Getting there',
      lines: [
        amenities.some((a) => /parking/i.test(a)) ? 'Free parking on the premises.' : null,
        `Check-in starts at ${formatTime(listing.checkInTime || '14:00')} and checkout is at ${formatTime(listing.checkOutTime || '11:00')}.`,
        selfCheckIn ? 'Self check-in is available.' : null,
      ].filter(Boolean),
    },
    {
      title: 'House details and rules',
      lines: houseRules.map((rule) => rule.text + (rule.subtext ? ` — ${rule.subtext}` : '')),
    },
    {
      title: 'Price and availability',
      lines: [
        totals.hasDates
          ? `${formatINR(totals.total)} for ${totals.nights} night${totals.nights === 1 ? '' : 's'} (${formatShortDate(checkIn)} → ${formatShortDate(checkOut)}), before taxes.`
          : `${formatINR(listing.price)} per night, before taxes. Add dates in the booking box to see the total.`,
        cancellationPolicy,
      ],
    },
  ];

  const messageHostButton = () => {
    if (isOwner && !isGuestPreview) {
      return (
        <span className="inline-flex flex-col items-start gap-1.5">
          <button
            type="button"
            disabled
            className={`inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-slate-100 font-semibold text-slate-400 px-5 py-3 text-sm`}
          >
            <MessageCircle className="h-4 w-4" /> Message host
          </button>
          <span className="text-xs text-slate-500">
            This is your listing — guests will see a Message host button here.
          </span>
        </span>
      );
    }
    return (
      <span className="inline-flex flex-col items-start gap-1.5">
        <button
          type="button"
          onClick={openMessage}
          className={`inline-flex items-center gap-2 rounded-xl bg-slate-900 font-semibold text-white transition hover:bg-slate-700 px-5 py-3 text-sm`}
        >
          <MessageCircle className="h-4 w-4" /> Message host
        </button>
        {isOwner && isGuestPreview && messagePreviewNote && (
          <span className="text-xs font-medium text-amber-700">
            Preview only — guests can message you from here; you can&rsquo;t message yourself.
          </span>
        )}
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Title, rating, Share / Save */}
      <div className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{listing.title}</h1>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1 font-semibold text-slate-900">
              <Star className="h-4 w-4 fill-current" />
              {listing.rating ?? 0}
            </span>
            <span>·</span>
            <span className="font-medium underline">{listing.reviewCount ?? 0} reviews</span>
            {hostVerified && (
              <>
                <span>·</span>
                <span className="flex items-center gap-1 font-medium text-emerald-700">
                  <ShieldCheck className="h-4 w-4" /> Verified host
                </span>
              </>
            )}
            <span>·</span>
            <span className="flex items-center gap-1 font-medium underline">
              <MapPin className="h-4 w-4 text-slate-500" /> {locationLine}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {isOwner && !isGuestPreview && (
              <>
                <Link to={`/listings/${id}/edit`} className="rounded-lg px-3 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100">Edit listing</Link>
                <Link to={`/listings/${id}?preview=guest`} className="rounded-lg px-3 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100">Preview as guest</Link>
              </>
            )}
            <button type="button" onClick={shareListing} className="flex items-center gap-1.5 rounded-lg px-3 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100">
              <Share2 className="h-4 w-4" /> {shareNote || 'Share'}
            </button>
            <button type="button" onClick={toggleSaved} className="flex items-center gap-1.5 rounded-lg px-3 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100">
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
              {isSaved ? 'Saved' : 'Save'}
            </button>
            {saveError && (
              <span role="alert" className="text-xs font-medium text-rose-600">{saveError}</span>
            )}
          </div>
        </div>
      </div>

      {/* Photo mosaic: 1 large + up to 4 small, Show all photos */}
      {layout.hero && (
        <div className="relative">
          {/* Mobile: single hero */}
          <button
            type="button"
            className="block w-full overflow-hidden rounded-3xl md:hidden"
            onClick={() => { setGalleryIndex(0); setGalleryOpen(true); }}
            aria-label="Show all photos"
          >
            <SafeImage src={images[0]} alt={listing.title} className="h-[300px] w-full object-cover" />
          </button>
          {/* Desktop mosaic */}
          <div className={`hidden h-[460px] gap-2 overflow-hidden rounded-3xl md:grid ${layout.small ? 'grid-cols-4 grid-rows-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={() => { setGalleryIndex(0); setGalleryOpen(true); }}
              className={`${layout.small ? 'col-span-2 row-span-2' : ''} group h-full min-h-0 overflow-hidden`}
              aria-label="Open photo gallery"
            >
              <SafeImage src={images[0]} alt={listing.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
            </button>
            {images.slice(1, 1 + layout.small).map((image, index) => (
              <button
                key={`${image}-${index}`}
                type="button"
                onClick={() => { setGalleryIndex(index + 1); setGalleryOpen(true); }}
                className={`group h-full min-h-0 overflow-hidden ${
                  layout.small === 1 ? 'col-span-2 row-span-2'
                    : layout.small === 2 ? 'col-span-2'
                      : layout.small === 3 && index === 0 ? 'row-span-2'
                        : ''
                }`}
                aria-label={`Open photo ${index + 2}`}
              >
                <SafeImage src={image} alt={`${listing.title} ${index + 2}`} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
              </button>
            ))}
          </div>
          {layout.showAll && (
            <button
              type="button"
              onClick={() => { setGalleryIndex(0); setGalleryOpen(true); }}
              className="absolute bottom-4 right-4 flex items-center gap-2 rounded-xl border border-slate-900 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50"
            >
              <Grid2x2 className="h-4 w-4" /> Show all photos
            </button>
          )}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-stretch lg:gap-14">
        {/* Left column */}
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-slate-900">
                {listing.propertyType} in {listing.location?.city}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {listing.guests} guests · {listing.bedrooms} bedrooms · {listing.beds} beds · {listing.bathrooms} baths
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-800">
                <Star className="h-4 w-4 fill-current" /> {listing.rating ?? 0}
                <span className="font-normal text-slate-500">· {listing.reviewCount ?? 0} reviews</span>
              </p>
            </div>
            <div className="relative shrink-0">
              {hostProfileHref ? (
                <Link to={hostProfileHref} aria-label={`${hostName}'s profile`} title={`${hostName}'s profile`}>
                  <UserAvatar name={hostName} avatar={host.avatar} seed={host._id} className="h-14 w-14 text-xl font-bold" />
                </Link>
              ) : (
                <UserAvatar name={hostName} avatar={host.avatar} seed={host._id} className="h-14 w-14 text-xl font-bold" />
              )}
              {hostVerified && (
                <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-rose-500 p-1 text-white ring-2 ring-white" title="Verified host">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </div>

          {/* Highlights incl. host description */}
          <div className="space-y-5 border-b border-slate-200 py-6">
            <div className="flex items-start gap-4">
              {hostProfileHref ? (
                <Link to={hostProfileHref} aria-label={`${hostName}'s profile`} className="shrink-0">
                  <UserAvatar name={hostName} avatar={host.avatar} seed={host._id} className="h-11 w-11 text-base font-bold" />
                </Link>
              ) : (
                <UserAvatar name={hostName} avatar={host.avatar} seed={host._id} className="h-11 w-11 text-base font-bold" />
              )}
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  {hostProfileHref ? (
                    <Link to={hostProfileHref} className="transition hover:text-rose-600 hover:underline">
                      Stay with {hostFirstName}
                    </Link>
                  ) : (
                    <>Stay with {hostFirstName}</>
                  )}
                </h4>
                <p className="text-sm text-slate-500">
                  {[hostingFor, hostVerified ? 'Identity verified' : null].filter(Boolean).join(' · ') || 'Your Staynest host'}
                </p>
              </div>
            </div>
            {selfCheckIn && (
              <div className="flex items-start gap-4">
                <KeyRound className="mt-0.5 h-6 w-6 text-slate-700" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Self check-in</h4>
                  <p className="text-sm text-slate-500">Check yourself in with the keypad or lockbox.</p>
                </div>
              </div>
            )}
            {hostVerified && (
              <div className="flex items-start gap-4">
                <Award className="mt-0.5 h-6 w-6 text-emerald-600" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Verified host</h4>
                  <p className="text-sm text-slate-500">Staynest has verified {hostFirstName}&rsquo;s identity.</p>
                </div>
              </div>
            )}
            <div className="flex items-start gap-4">
              <CalendarDays className="mt-0.5 h-6 w-6 text-slate-700" />
              <div>
                <h4 className="text-sm font-semibold text-slate-900">Clear cancellation terms</h4>
                <p className="text-sm text-slate-500">{cancellationPolicy}</p>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="border-b border-slate-200 py-6">
            <h3 className="mb-3 text-lg font-semibold text-slate-900">About this space</h3>
            <p className={`whitespace-pre-line text-sm leading-relaxed text-slate-700 sm:text-base ${descriptionOpen ? '' : 'line-clamp-[8]'}`}>
              {listing.description}
            </p>
            {descriptionLong && (
              <button type="button" onClick={() => setDescriptionOpen((v) => !v)} className="mt-3 rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-200">
                {descriptionOpen ? 'Show less' : 'Show more'}
              </button>
            )}
          </div>

          {/* Amenities */}
          <div className="border-b border-slate-200 py-6">
            <h3 className="mb-4 text-lg font-semibold text-slate-900">What this place offers</h3>
            {amenities.length ? (
              <>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {visibleAmenities.map((amenity) => {
                    const Icon = AMENITY_ICONS[amenity] || CheckCircle;
                    return (
                      <div key={amenity} className="flex items-center gap-3 text-sm text-slate-700">
                        <Icon className="h-5 w-5 text-slate-600" /> {amenity}
                      </div>
                    );
                  })}
                </div>
                {amenities.length > 10 && (
                  <button type="button" onClick={() => setAmenitiesOpen((v) => !v)} className="mt-5 rounded-xl border border-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50">
                    {amenitiesOpen ? 'Show fewer amenities' : `Show all ${amenities.length} amenities`}
                  </button>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500">The host hasn&rsquo;t listed amenities yet — message them to ask.</p>
            )}
          </div>

        </div>

        {/* Right: clean sticky booking box */}
        <div className="relative w-full lg:h-full" ref={bookingBoxRef}>
          <div className="z-30 rounded-3xl lg:sticky lg:top-24 border border-slate-200 bg-white p-6 shadow-[0_6px_24px_rgba(0,0,0,0.12)]">
            <div className="flex items-baseline justify-between gap-3">
              {totals.hasDates ? (
                <p className="text-slate-900">
                  <span className="text-2xl font-bold underline">{formatINR(totals.total)}</span>
                  <span className="text-sm text-slate-700"> for {totals.nights} night{totals.nights === 1 ? '' : 's'}</span>
                </p>
              ) : (
                <p className="text-slate-900">
                  <span className="text-2xl font-bold">{formatINR(listing.price)}</span>
                  <span className="text-sm text-slate-500"> / night</span>
                </p>
              )}
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-800">
                <Star className="h-3.5 w-3.5 fill-current" /> {listing.rating ?? 0}
                <span className="font-normal text-slate-500">· {listing.reviewCount ?? 0} reviews</span>
              </span>
            </div>

            <div className="mt-4">
              <TripFitBreakdown listing={listing} needs={tripNeeds} />
            </div>

            {isOwner && !isGuestPreview ? (
              <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
                <p className="font-semibold text-slate-900">This is your listing</p>
                <p className="text-sm text-slate-500">
                  Guests see the reservation form here. Manage pricing,
                  photos and availability from your host dashboard.
                </p>
                <Link
                  to="/manage-listings"
                  className="inline-flex rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
                >
                  Manage listing
                </Link>
              </div>
            ) : bookingSuccess ? (
              <div className="mt-4 space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center text-emerald-800">
                <CheckCircle className="mx-auto h-8 w-8 text-emerald-600" />
                <h4 className="font-bold">Reservation confirmed!</h4>
                <p className="text-xs text-emerald-700">Redirecting you to your trips dashboard…</p>
              </div>
            ) : (
              <form onSubmit={handleBooking} className="mt-4">
                <div className="overflow-hidden rounded-2xl border border-slate-400">
                  <div className="grid grid-cols-2 divide-x divide-slate-400 border-b border-slate-400">
                    <button type="button" onClick={() => setCalendarTarget('checkIn')} className="p-3 text-left transition hover:bg-slate-50">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-800">Check-in</span>
                      <span className={`block text-sm ${checkIn ? 'text-slate-900' : 'text-slate-500'}`}>{formatShortDate(checkIn)}</span>
                    </button>
                    <button type="button" onClick={() => setCalendarTarget('checkOut')} className="p-3 text-left transition hover:bg-slate-50">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-800">Checkout</span>
                      <span className={`block text-sm ${checkOut ? 'text-slate-900' : 'text-slate-500'}`}>{formatShortDate(checkOut)}</span>
                    </button>
                  </div>
                  <label className="block p-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-800">Guests</span>
                    <select
                      value={guestsCount}
                      onChange={(e) => setGuestsCount(Number(e.target.value))}
                      className="w-full cursor-pointer bg-transparent text-sm text-slate-900 outline-none"
                      aria-label="Guests"
                    >
                      {Array.from({ length: (listing.guests || 4) * roomsCount }, (_, i) => (
                        <option key={i + 1} value={i + 1}>{i + 1} guest{i > 0 ? 's' : ''}</option>
                      ))}
                    </select>
                  </label>
                  {totalRooms > 1 && (
                    <label className="block border-t border-slate-400 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-800">Rooms</span>
                      <select
                        value={roomsCount}
                        onChange={(e) => setRoomsCount(Number(e.target.value))}
                        className="w-full cursor-pointer bg-transparent text-sm text-slate-900 outline-none"
                        aria-label="Rooms"
                      >
                        {Array.from({ length: roomsLeft === null ? totalRooms : Math.max(roomsLeft, 0) }, (_, i) => (
                          <option key={i + 1} value={i + 1}>{i + 1} room{i > 0 ? 's' : ''}</option>
                        ))}
                      </select>
                      {roomsLeft !== null && (
                        <span className={`mt-1 block text-xs ${roomsLeft === 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                          {roomsLeft === 0 ? 'No rooms left for these dates' : `${roomsLeft} of ${totalRooms} rooms left for these dates`}
                        </span>
                      )}
                    </label>
                  )}
                </div>

                {calendarTarget && (
                  <div className="mt-3">
                    <CalendarPicker
                      checkIn={checkIn}
                      checkOut={checkOut}
                      target={calendarTarget}
                      onSelect={pickDate}
                      bookedRanges={bookedRanges}
                      className="p-4 shadow-none"
                    />
                    {bookedRanges.length > 0 && (
                      <p className="mt-2 text-xs text-slate-500">
                        Greyed, struck-through dates are already booked — every other date is still open.
                      </p>
                    )}
                    <div className="mt-2 flex justify-between text-sm">
                      <button type="button" className="font-semibold underline" onClick={() => { setCheckIn(''); setCheckOut(''); setCalendarTarget('checkIn'); }}>Clear dates</button>
                      <button type="button" className="font-semibold underline" onClick={() => setCalendarTarget(null)}>Close</button>
                    </div>
                  </div>
                )}

                {checkIn && checkOut && (
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-600">
                    <label>
                      Arrival time
                      <select value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} className="mt-1 w-full rounded-lg bg-slate-50 px-2 py-1.5 text-slate-800 outline-none" aria-label="Check-in time">
                        {availableCheckInTimes.map((time) => <option key={time} value={time}>{formatTime(time)}</option>)}
                      </select>
                    </label>
                    <label>
                      Departure time
                      <select value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} className="mt-1 w-full rounded-lg bg-slate-50 px-2 py-1.5 text-slate-800 outline-none" aria-label="Check-out time">
                        {availableCheckOutTimes.map((time) => <option key={time} value={time}>{formatTime(time)}</option>)}
                      </select>
                    </label>
                  </div>
                )}

                {bookingError && (
                  <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-600">
                    <AlertCircle className="h-4 w-4 shrink-0" /> {bookingError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={bookingLoading || (roomsLeft !== null && roomsCount > roomsLeft)}
                  className="mt-4 w-full rounded-2xl bg-rose-500 py-3.5 text-base font-semibold text-white transition hover:bg-rose-600 disabled:opacity-50"
                >
                  {bookingLoading ? 'Reserving…' : user ? 'Reserve' : 'Log in to reserve'}
                </button>
                <p className="mt-3 text-center text-sm text-slate-500">You won&rsquo;t be charged yet</p>

                {totals.hasDates && (
                  <div className="mt-5 space-y-2.5 text-sm text-slate-700">
                    <div className="flex justify-between">
                      <span>{totals.nights} night{totals.nights === 1 ? '' : 's'} × {formatINR(listing.price)}{roomsCount > 1 ? ` × ${roomsCount} rooms` : ''}</span>
                      <span>{formatINR(totals.subtotal)}</span>
                    </div>
                    {totals.cleaningFee > 0 && (
                      <div className="flex justify-between"><span>Cleaning fee</span><span>{formatINR(totals.cleaningFee)}</span></div>
                    )}
                    {totals.serviceFee > 0 && (
                      <div className="flex justify-between"><span>Staynest service fee</span><span>{formatINR(totals.serviceFee)}</span></div>
                    )}
                    <div className="flex justify-between border-t border-slate-200 pt-3 font-bold text-slate-900">
                      <span>Total before taxes</span><span>{formatINR(totals.total)}</span>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      </div>

      <ListingReviews key={`${id}-${user?._id || 'anonymous'}`} listingId={id} />

      {/* Where you'll be */}
      <section className="border-t border-slate-200 py-8" aria-label="Location">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Where you&rsquo;ll be</h2>
        <p className="mt-2 text-slate-700">{locationLine}</p>
        {coords ? (
          <div className="relative mt-5 overflow-hidden rounded-3xl border border-slate-200 bg-slate-100">
            {!mapLoaded && (
              <div className="flex h-[420px] items-center justify-center text-sm text-slate-500">
                Loading map of {listing.location?.city}…
              </div>
            )}
            <iframe
              title={`Map of ${locationLine}`}
              src={osmEmbedUrl(coords)}
              loading="lazy"
              onLoad={() => setMapLoaded(true)}
              className={`h-[420px] w-full border-0 ${mapLoaded ? '' : 'absolute inset-0 opacity-0'}`}
            />
          </div>
        ) : (
          <div className="mt-5 rounded-3xl bg-slate-50 p-6 text-sm text-slate-600">
            <MapPin className="mb-2 h-6 w-6 text-rose-500" />
            {locationLine}. The host hasn&rsquo;t added map coordinates yet.
          </div>
        )}
        <p className="mt-3 text-sm text-slate-500">
          Map shows the approximate area. Exact location is provided after booking.
        </p>
      </section>

      {/* Meet your host */}
      <section className="border-t border-slate-200 py-8" aria-label="Meet your host">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Meet your host</h2>
        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          <div className="flex items-center justify-between gap-6 rounded-[32px] bg-white p-8 shadow-[0_6px_24px_rgba(0,0,0,0.12)]">
            <div className="text-center">
              <div className="relative mx-auto w-fit">
                {hostProfileHref ? (
                  <Link to={hostProfileHref} aria-label={`${hostName}'s profile`} title={`${hostName}'s profile`}>
                    <UserAvatar name={hostName} avatar={host.avatar} seed={host._id} className="h-28 w-28 text-5xl font-bold" />
                  </Link>
                ) : (
                  <UserAvatar name={hostName} avatar={host.avatar} seed={host._id} className="h-28 w-28 text-5xl font-bold" />
                )}
                {hostVerified && (
                  <span className="absolute bottom-1 right-1 rounded-full bg-rose-500 p-1.5 text-white ring-2 ring-white" title="Verified host">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                )}
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {hostProfileHref ? (
                  <Link to={hostProfileHref} className="transition hover:text-rose-600 hover:underline">
                    {hostFirstName}
                  </Link>
                ) : (
                  hostFirstName
                )}
              </p>
              <p className="text-sm text-slate-500">Host{hostVerified ? ' · Verified' : ''}</p>
            </div>
            <dl className="min-w-[120px] space-y-3">
              <div className="border-b border-slate-200 pb-3">
                <dt className="sr-only">Reviews</dt>
                <dd className="text-xl font-bold text-slate-900">{hostReviews}</dd>
                <dd className="text-xs text-slate-500">{hostRatingIsHostReviews ? 'Host review' : 'Stay review'}{hostReviews === 1 ? '' : 's'}</dd>
              </div>
              {hostRating !== null && (
                <div className="border-b border-slate-200 pb-3">
                  <dt className="sr-only">Rating</dt>
                  <dd className="flex items-center gap-1 text-xl font-bold text-slate-900">
                    {hostRating.toFixed(1)} <Star className="h-4 w-4 fill-current" />
                  </dd>
                  <dd className="text-xs text-slate-500">{hostRatingIsHostReviews ? 'Host rating' : 'Stay rating'}</dd>
                </div>
              )}
              {hostingFor && (
                <div>
                  <dt className="sr-only">Hosting duration</dt>
                  <dd className="text-xl font-bold text-slate-900">{hostingFor.replace(' hosting', '')}</dd>
                  <dd className="text-xs text-slate-500">{hostingFor === 'New host' ? 'Hosting' : 'Hosting'}</dd>
                </div>
              )}
            </dl>
          </div>

          <div>
            <h3 className="text-lg font-semibold text-slate-900">Host details</h3>
            {host.bio ? (
              <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-700">{host.bio}</p>
            ) : (
              <p className="mt-3 leading-relaxed text-slate-700">
                Message {hostFirstName} with any questions about this stay — the neighbourhood,
                check-in, or whether it fits your trip.
              </p>
            )}
            {hostSubRatings.length > 0 && (
              <dl className="mt-5 space-y-2">
                {hostSubRatings.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4 text-sm">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="flex items-center gap-1 font-semibold text-slate-900">
                      {Number(value).toFixed(1)} <Star className="h-3.5 w-3.5 fill-current" />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-5">{messageHostButton()}</div>
            <div className="mt-8 flex items-start gap-3 border-t border-slate-200 pt-5 text-sm text-slate-600">
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-rose-500" />
              <p>To help protect your payment, always book and communicate through Staynest.</p>
            </div>
          </div>
        </div>

        {hostReviewList.length > 0 && (
          <div className="mt-10">
            <h3 className="text-lg font-semibold text-slate-900">
              Reviews for {hostFirstName}
              <span className="ml-2 text-sm font-normal text-slate-500">
                ({hostReviewList.length} from completed stays)
              </span>
            </h3>
            <div className="mt-5 grid gap-6 md:grid-cols-2">
              {hostReviewList.map((review) => (
                <article key={review._id} className="min-w-0 rounded-3xl border border-slate-200 p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
                      {(review.guest?.name || 'G').slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{review.guest?.name || 'Guest'}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        {review.listingTitle ? ` · ${review.listingTitle}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-1" aria-label={`${review.rating} out of 5 stars for the host`}>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star key={value} className={`h-4 w-4 text-amber-500 ${value <= review.rating ? 'fill-current' : ''}`} />
                    ))}
                  </div>
                  {(review.communication || review.hospitality || review.accuracy) && (
                    <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-slate-500">
                      {review.communication ? <span>Communication {Number(review.communication).toFixed(1)}</span> : null}
                      {review.hospitality ? <span>Hospitality {Number(review.hospitality).toFixed(1)}</span> : null}
                      {review.accuracy ? <span>Accuracy {Number(review.accuracy).toFixed(1)}</span> : null}
                    </p>
                  )}
                  {review.comment && (
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{review.comment}</p>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      <WaysToReach destinationCity={listing.location?.city} checkIn={checkIn} />

      {/* Things to know */}
      <section className="border-t border-slate-200 py-8" aria-label="Things to know">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Things to know</h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <CalendarDays className="h-7 w-7 text-slate-700" />
            <h3 className="mt-3 font-semibold text-slate-900">Check-in &amp; checkout</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Check in after {formatTime(listing.checkInTime || '14:00')}
              <br />
              Checkout before {formatTime(listing.checkOutTime || '11:00')}
              {selfCheckIn ? <><br />Self check-in available</> : null}
            </p>
          </div>
          <div>
            <Sparkles className="h-7 w-7 text-slate-700" />
            <h3 className="mt-3 font-semibold text-slate-900">House rules</h3>
            <ul className="mt-1 space-y-1 text-sm text-slate-600">
              {houseRules.slice(0, 3).map((rule) => <li key={rule.text}>{rule.text}</li>)}
            </ul>
            <button type="button" onClick={() => setRulesOpen(true)} className="mt-2 text-sm font-semibold underline">
              Show more
            </button>
          </div>
          <div>
            <ShieldCheck className="h-7 w-7 text-slate-700" />
            <h3 className="mt-3 font-semibold text-slate-900">Safety &amp; property</h3>
            {safety.length ? (
              <ul className="mt-1 space-y-1 text-sm text-slate-600">
                {safety.map((item) => <li key={item}>{item}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-600">Safety details not provided by the host yet.</p>
            )}
          </div>
          <div>
            <CalendarDays className="h-7 w-7 text-slate-700" />
            <h3 className="mt-3 font-semibold text-slate-900">Cancellation policy</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{cancellationPolicy}</p>
            <p className="mt-2 text-xs text-slate-500">
              Any refund is calculated under the cancellation policy above and processed once the cancellation is confirmed.
            </p>
          </div>
        </div>
      </section>

      {/* Gallery modal */}
      {galleryOpen && images.length > 0 && (
        <Modal title="All photos" onClose={() => setGalleryOpen(false)} wide>
          <div
            className="relative touch-pan-y overflow-hidden rounded-3xl bg-slate-100"
            onTouchStart={(e) => { galleryTouchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              if (galleryTouchX.current === null) return;
              const dx = e.changedTouches[0].clientX - galleryTouchX.current;
              galleryTouchX.current = null;
              if (Math.abs(dx) >= 40) stepGallery(dx < 0 ? 1 : -1);
            }}
          >
            <SafeImage src={images[galleryIndex]} alt={`${listing.title} ${galleryIndex + 1}`} className="max-h-[65vh] min-h-[240px] w-full object-contain" />
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => stepGallery(-1)} aria-label="Previous photo" className="absolute left-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white p-2 shadow transition hover:scale-105 lg:block">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button type="button" onClick={() => stepGallery(1)} aria-label="Next photo" className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white p-2 shadow transition hover:scale-105 lg:block">
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
            <span className="absolute bottom-3 right-3 rounded-full bg-slate-900/70 px-3 py-1 text-xs font-semibold text-white">
              {galleryIndex + 1} / {images.length}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {images.map((image, index) => (
              <button
                key={`${image}-${index}`}
                type="button"
                onClick={() => setGalleryIndex(index)}
                aria-label={`Show photo ${index + 1}`}
                className={`overflow-hidden rounded-xl ring-offset-2 ${index === galleryIndex ? 'ring-2 ring-rose-500' : ''}`}
              >
                <SafeImage src={image} alt="" className="aspect-[4/3] w-full object-cover" />
              </button>
            ))}
          </div>
        </Modal>
      )}

      {/* House rules modal */}
      {rulesOpen && (
        <Modal title="House rules" onClose={() => setRulesOpen(false)}>
          <p className="text-slate-600">
            You&rsquo;ll be staying in someone&rsquo;s home, so please treat it with care and
            respect. Guests are expected to honour these rules.
          </p>
          <h3 className="mt-6 text-lg font-bold text-slate-900">Standard house rules</h3>
          <ul className="mt-4 space-y-4">
            {houseRules.map((rule) => {
              const Icon = RULE_ICONS[rule.icon] || CheckCircle;
              return (
                <li key={rule.text} className="flex items-start gap-4">
                  <span className="rounded-xl bg-slate-100 p-2.5"><Icon className="h-5 w-5 text-slate-700" /></span>
                  <span>
                    <span className="block font-medium text-slate-900">{rule.text}</span>
                    {rule.subtext && <span className="block text-sm text-slate-500">{rule.subtext}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {listing.houseRules && (
            <>
              <h3 className="mt-8 text-lg font-bold text-slate-900">Additional rules from the host</h3>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-700">{listing.houseRules}</p>
            </>
          )}
          <div className="mt-8 border-t border-slate-200 pt-5 text-sm text-slate-600">
            <p><strong className="text-slate-900">Check-in</strong> after {formatTime(listing.checkInTime || '14:00')} · <strong className="text-slate-900">Checkout</strong> before {formatTime(listing.checkOutTime || '11:00')}</p>
            <p className="mt-2"><strong className="text-slate-900">Cancellation policy:</strong> {cancellationPolicy}</p>
          </div>
        </Modal>
      )}

      {/* Message host modal */}
      {messageOpen && (
        <Modal title={`Contact ${hostFirstName}`} onClose={() => setMessageOpen(false)} wide>
          {messageState === 'sent' ? (
            <div className="py-8 text-center">
              <CheckCircle className="mx-auto h-12 w-12 text-emerald-600" />
              <h3 className="mt-3 text-xl font-bold text-slate-900">Message sent</h3>
              <p className="mt-1 text-sm text-slate-500">
                {hostFirstName} will see it in their Staynest inbox.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMessageOpen(false);
                    navigate(`/messages?listingId=${listing._id}&userId=${listing.host?._id}`);
                  }}
                  className="rounded-full bg-rose-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-rose-600"
                >
                  View conversation
                </button>
                <button type="button" onClick={() => setMessageOpen(false)} className="rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white">
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Most travellers ask about</h3>
                <div className="mt-4 space-y-5">
                  {faqSections.map((section) => (
                    <div key={section.title}>
                      <h4 className="font-semibold text-slate-900">{section.title}</h4>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-600">
                        {section.lines.map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
                <form onSubmit={sendMessage} className="mt-8 border-t border-slate-200 pt-6">
                  <h3 className="text-lg font-bold text-slate-900">Still have questions? Message the host</h3>
                  <textarea
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    rows={5}
                    maxLength={2000}
                    required
                    placeholder={`Hi ${hostFirstName}! I'll be visiting…`}
                    className="mt-3 w-full rounded-2xl border border-slate-300 p-4 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                  />
                  <div className="mt-1 flex justify-between text-xs text-slate-400">
                    <span>Keep communication on Staynest to help protect your payment.</span>
                    <span>{messageBody.length}/2000</span>
                  </div>
                  {messageError && <p className="mt-3 text-sm font-medium text-rose-600">{messageError}</p>}
                  <button
                    type="submit"
                    disabled={messageState === 'sending' || !messageBody.trim()}
                    className="mt-4 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    {messageState === 'sending' ? 'Sending…' : 'Send message'}
                  </button>
                </form>
              </div>
              <aside className="h-fit rounded-3xl border border-slate-200 p-5 shadow-sm">
                {images[0] && <SafeImage src={images[0]} alt={listing.title} className="aspect-[4/3] w-full rounded-2xl object-cover" />}
                <p className="mt-4 font-semibold text-slate-900">{listing.title}</p>
                <p className="text-sm text-slate-500">{listing.propertyType} · {locationLine}</p>
                <p className="mt-3 text-slate-900">
                  {totals.hasDates ? (
                    <><span className="text-xl font-bold underline">{formatINR(totals.total)}</span> for {totals.nights} nights</>
                  ) : (
                    <><span className="text-xl font-bold">{formatINR(listing.price)}</span> / night</>
                  )}
                </p>
                {checkIn && checkOut && (
                  <p className="mt-1 text-sm text-slate-500">{formatShortDate(checkIn)} → {formatShortDate(checkOut)} · {guestsCount} guest{guestsCount === 1 ? '' : 's'}</p>
                )}
                <button
                  type="button"
                  onClick={() => { setMessageOpen(false); bookingBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}
                  className="mt-4 w-full rounded-2xl bg-rose-500 py-3 font-semibold text-white transition hover:bg-rose-600"
                >
                  Reserve
                </button>
                <p className="mt-2 text-center text-xs text-slate-400">You won&rsquo;t be charged yet</p>
              </aside>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};

export default ListingDetailPage;
