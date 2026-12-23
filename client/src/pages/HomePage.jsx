import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../api/axios';
import CategoryFilter from '../components/listings/CategoryFilter';
import ListingCard from '../components/listings/ListingCard';
import TripFitFinder from '../components/listings/TripFitFinder';
import { useSearch } from '../context/SearchContext';
import { Search, SearchX, MapPin, CalendarDays, Users, RotateCcw } from 'lucide-react';
import { scoreTripNeeds } from '../utils/tripFit';

const POPULAR_DESTINATIONS = [
  'Jaipur', 'Candolim', 'Mumbai', 'Manali', 'Udaipur', 'Alleppey',
  'Bengaluru', 'Rishikesh', 'New Delhi', 'Darjeeling', 'Lonavala',
  'Gurugram', 'Mukteshwar', 'Morjim', 'Kumarakom', 'Madikeri', 'Shivpuri',
];

const HomePage = () => {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const {
    searchTerm,
    setSearchTerm,
    selectedCategory,
    resetFilters,
    guestsCount,
    setGuestsCount,
  } = useSearch();
  const [locationInput, setLocationInput] = useState(searchTerm);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [searchError, setSearchError] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showGuestPicker, setShowGuestPicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tripNeeds, setTripNeeds] = useState(null);
  const hasSearched = Boolean(searchTerm);
  const [datePickerTarget, setDatePickerTarget] = useState('checkIn');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const searchFormRef = useRef(null);
  const tripFitRef = useRef(null);
  const [guestCounts, setGuestCounts] = useState({ adults: 1, children: 0, infants: 0, pets: 0 });

  useEffect(() => {
    const fetchListings = async () => {
      setLoading(true);
      setError('');
      try {
        const params = {};
        if (selectedCategory && selectedCategory !== 'All') {
          params.category = selectedCategory;
        }
        if (searchTerm) {
          params.search = searchTerm;
        }
        if (guestsCount > 1) {
          params.guests = guestsCount;
        }
        if (checkIn && checkOut) {
          params.checkIn = checkIn;
          params.checkOut = checkOut;
        }

        const { data } = await api.get('/listings', { params });
        if (data.success) {
          setListings(data.data);
        }
      } catch (err) {
        console.error('Failed to load listings:', err);
        setError('Could not retrieve properties. Make sure the backend server is running.');
      } finally {
        setLoading(false);
      }
    };

    fetchListings();
  }, [selectedCategory, searchTerm, guestsCount, checkIn, checkOut]);

  useEffect(() => {
    const closeGuestPicker = (event) => {
      if (showGuestPicker && searchFormRef.current && !searchFormRef.current.contains(event.target)) {
        setShowGuestPicker(false);
      }
    };

    document.addEventListener('mousedown', closeGuestPicker);
    return () => document.removeEventListener('mousedown', closeGuestPicker);
  }, [showGuestPicker]);

  const handleSearch = (event) => {
    event.preventDefault();
    setSearchError('');

    if ((checkIn && !checkOut) || (!checkIn && checkOut)) {
      setSearchError('Select both check-in and check-out dates.');
      return;
    }

    if (checkIn && checkOut && checkIn >= checkOut) {
      setSearchError('Check-out must be after check-in.');
      return;
    }

    setShowGuestPicker(false);
    setShowDatePicker(false);
    setSearchTerm(locationInput.trim());
    setShowSuggestions(false);
  };

  const locationSuggestions = POPULAR_DESTINATIONS.filter((destination) =>
    destination.toLowerCase().includes(locationInput.trim().toLowerCase())
  ).slice(0, 6);

  const totalGuests = guestCounts.adults + guestCounts.children;
  const activeSearchSection = showSuggestions
    ? 'where'
    : showDatePicker
      ? datePickerTarget
      : showGuestPicker
        ? 'who'
        : '';

  const updateGuestCount = (type, change) => {
    setGuestCounts((current) => {
      const minimum = type === 'adults' ? 1 : 0;
      const updated = { ...current, [type]: Math.max(minimum, current[type] + change) };
      setGuestsCount(updated.adults + updated.children);
      return updated;
    });
  };

  const formatDateLabel = (value, fallback) => {
    if (!value) return fallback;
    return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const selectDate = (date) => {
    const value = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');

    if (datePickerTarget === 'checkIn') {
      setCheckIn(value);
      if (checkOut && value >= checkOut) setCheckOut('');
      setDatePickerTarget('checkOut');
    } else {
      if (!checkIn || value > checkIn) {
        setCheckOut(value);
        setShowDatePicker(false);
        setShowGuestPicker(true);
      }
    }
  };

  const calendarDays = (() => {
    const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const start = new Date(firstDay);
    start.setDate(1 - firstDay.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  })();

  const todayValue = new Date().toISOString().slice(0, 10);
  const rankedListings = useMemo(() => {
    if (!tripNeeds || (!tripNeeds.requirements?.length && !tripNeeds.budgetPerNight)) return listings;
    const originalOrder = new Map(listings.map((listing, index) => [listing._id, index]));
    return [...listings].sort((left, right) => {
      const leftFit = scoreTripNeeds(left, tripNeeds);
      const rightFit = scoreTripNeeds(right, tripNeeds);
      return rightFit.matchedCount - leftFit.matchedCount
        || rightFit.score - leftFit.score
        || originalOrder.get(left._id) - originalOrder.get(right._id);
    });
  }, [listings, tripNeeds]);

  return (
    <div>
      {!hasSearched && (
        <section
          className="relative flex min-h-[430px] items-center justify-center overflow-hidden bg-cover bg-center px-4 pb-24 pt-16 sm:min-h-[500px]"
          style={{ backgroundImage: "url('/home-hero.png')" }}
        >
          <div className="absolute inset-0 bg-slate-950/20" />
          <div className="relative z-10 w-full max-w-4xl text-center">
            <h1 className="mb-8 text-4xl font-extrabold tracking-tight text-white drop-shadow-lg sm:text-6xl">
              Stay Somewhere Extraordinary Today.
            </h1>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-16 bg-white [clip-path:ellipse(75%_55%_at_50%_100%)]" />
        </section>
      )}

      {/* Main Content Area */}
      <main className={`relative z-20 mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8 ${hasSearched ? 'pt-6' : ''}`}>
        <form
          ref={searchFormRef}
          onSubmit={handleSearch}
          className={`relative ${hasSearched ? '' : '-mt-16'} mb-7 rounded-3xl border border-slate-200 bg-slate-100 p-2 shadow-xl shadow-slate-900/15 md:rounded-full`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-2 top-2 z-0 hidden rounded-full bg-white shadow-md ring-1 ring-slate-200 transition-[left,width] duration-500 ease-in-out md:block"
            style={{
              left: activeSearchSection === 'where'
                ? '0.5rem'
                : activeSearchSection === 'checkIn'
                  ? '29%'
                  : activeSearchSection === 'checkOut'
                    ? '50%'
                    : activeSearchSection === 'who'
                      ? '71%'
                      : '0.5rem',
              width: activeSearchSection === 'where'
                ? '28%'
                : activeSearchSection === 'who'
                  ? '16%'
                  : '20%',
            }}
          />
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] items-center">
            <label className="relative z-10 flex min-w-0 items-center gap-3 rounded-full border-b border-slate-200 bg-transparent px-5 py-3.5 md:border-b-0 md:border-r">
              <MapPin className={`h-6 w-6 shrink-0 ${activeSearchSection === 'where' ? 'text-rose-500' : 'text-slate-500'}`} />
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-800">Where</span>
                <input
                  type="text"
                  value={locationInput}
                  onChange={(event) => setLocationInput(event.target.value)}
                  onFocus={() => {
                    setShowSuggestions(true);
                    setShowDatePicker(false);
                    setShowGuestPicker(false);
                  }}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                  placeholder="Where are you going?"
                  className="w-full bg-transparent text-base text-slate-700 outline-none placeholder:text-slate-400"
                />
                {showSuggestions && locationSuggestions.length > 0 && (
                  <div className="absolute left-12 right-3 top-full z-30 mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    {locationSuggestions.map((destination) => (
                      <button
                        key={destination}
                        type="button"
                        onMouseDown={() => {
                          setLocationInput(destination);
                          setShowSuggestions(false);
                          setDatePickerTarget('checkIn');
                          setShowDatePicker(true);
                          setShowGuestPicker(false);
                        }}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <MapPin className="h-4 w-4 text-rose-500" />
                        {destination}
                      </button>
                    ))}
                  </div>
                )}
              </span>
            </label>
            <button
              type="button"
              onClick={() => {
                setDatePickerTarget('checkIn');
                setShowDatePicker(true);
                setShowGuestPicker(false);
                setShowSuggestions(false);
              }}
              className="relative z-10 flex min-w-0 items-center gap-3 rounded-full border-b border-slate-200 bg-transparent px-5 py-3.5 text-left md:border-b-0 md:border-r"
            >
              <CalendarDays className={`h-6 w-6 shrink-0 ${activeSearchSection === 'checkIn' ? 'text-rose-500' : 'text-slate-500'}`} />
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-800">When</span>
                <span className="block text-base text-slate-700">{formatDateLabel(checkIn, 'Add dates')}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDatePickerTarget(checkIn ? 'checkOut' : 'checkIn');
                setShowDatePicker(true);
                setShowGuestPicker(false);
                setShowSuggestions(false);
              }}
              className="relative z-10 flex min-w-0 items-center gap-3 rounded-full border-b border-slate-200 bg-transparent px-5 py-3.5 text-left md:border-b-0 md:border-r"
            >
              <CalendarDays className={`h-6 w-6 shrink-0 ${activeSearchSection === 'checkOut' ? 'text-rose-500' : 'text-slate-500'}`} />
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-800">Check out</span>
                <span className="block text-base text-slate-700">{formatDateLabel(checkOut, 'Add dates')}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowGuestPicker((open) => !open);
                setShowDatePicker(false);
                setShowSuggestions(false);
              }}
              className="relative z-10 flex min-w-0 items-center gap-3 rounded-full bg-transparent px-5 py-3.5 text-left"
            >
              <Users className={`h-6 w-6 shrink-0 ${activeSearchSection === 'who' ? 'text-rose-500' : 'text-slate-500'}`} />
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-800">Who</span>
                <span className="block text-base text-slate-700">{totalGuests} guest{totalGuests === 1 ? '' : 's'}</span>
              </span>
            </button>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-rose-500 px-6 py-3.5 text-base font-semibold text-white transition hover:bg-rose-600 md:mr-3 md:w-auto md:justify-self-start md:rounded-full"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
          </div>
          {showDatePicker && (
            <div className="absolute left-1/2 top-full z-40 mt-3 w-[min(680px,calc(100vw-2rem))] -translate-x-1/2 rounded-3xl border border-slate-200 bg-white p-6 text-left shadow-2xl">
              <div className="mx-auto mb-5 flex max-w-sm rounded-full bg-slate-100 p-1 text-center text-sm font-semibold">
                <span className="flex-1 rounded-full bg-white px-4 py-2 shadow-sm">Dates</span>
                <span className="flex-1 px-4 py-2 text-slate-500">Flexible</span>
              </div>
              <div className="mb-4 flex items-center justify-between">
                <button
                  type="button"
                  disabled={calendarMonth <= new Date(new Date().getFullYear(), new Date().getMonth(), 1)}
                  onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                  className="rounded-full px-3 py-1 text-xl text-slate-600 disabled:opacity-20"
                >
                  ‹
                </button>
                <h3 className="text-lg font-bold text-slate-800">
                  {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                </h3>
                <button
                  type="button"
                  onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
                  className="rounded-full px-3 py-1 text-xl text-slate-600"
                >
                  ›
                </button>
              </div>
              <div className="grid grid-cols-7 gap-y-2 text-center text-sm">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                  <span key={`${day}-${index}`} className="py-1 font-semibold text-slate-500">{day}</span>
                ))}
                {calendarDays.map((date) => {
                  const value = [
                    date.getFullYear(),
                    String(date.getMonth() + 1).padStart(2, '0'),
                    String(date.getDate()).padStart(2, '0'),
                  ].join('-');
                  const disabled = value < todayValue || (datePickerTarget === 'checkOut' && (!checkIn || value <= checkIn));
                  const selected = value === checkIn || value === checkOut;
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={disabled || date.getMonth() !== calendarMonth.getMonth()}
                      onClick={() => selectDate(date)}
                      className={`mx-auto h-10 w-10 rounded-full text-sm ${
                        selected ? 'bg-rose-500 font-bold text-white' : 'text-slate-700 hover:bg-rose-50'
                      } ${date.getMonth() !== calendarMonth.getMonth() ? 'invisible' : ''} disabled:cursor-not-allowed disabled:opacity-30`}
                    >
                      {date.getDate()}
                    </button>
                  );
                })}
              </div>
              <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {['Exact dates', '± 1 day', '± 2 days', '± 3 days', '± 7 days', '± 14 days'].map((option, index) => (
                  <span key={option} className={`rounded-full border px-3 py-2 text-xs ${index === 0 ? 'border-slate-800' : 'border-slate-200 text-slate-600'}`}>
                    {option}
                  </span>
                ))}
              </div>
            </div>
          )}
          {showGuestPicker && (
            <div className="absolute right-8 top-full z-40 mt-3 w-80 rounded-3xl border border-slate-200 bg-white p-6 text-left shadow-2xl">
              {[
                ['adults', 'Adults', 'Ages 13 or above'],
                ['children', 'Children', 'Ages 2–12'],
                ['infants', 'Infants', 'Under 2'],
                ['pets', 'Pets', 'Service animals welcome'],
              ].map(([type, title, description]) => (
                <div key={type} className="flex items-center justify-between border-b border-slate-100 py-4 last:border-0">
                  <div>
                    <p className="text-base font-semibold text-slate-900">{title}</p>
                    <p className="text-sm text-slate-500">{description}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => updateGuestCount(type, -1)}
                      disabled={guestCounts[type] === (type === 'adults' ? 1 : 0)}
                      className="h-8 w-8 rounded-full border border-slate-300 text-lg text-slate-600 disabled:opacity-40"
                    >
                      -
                    </button>
                    <span className="w-4 text-center text-sm">{guestCounts[type]}</span>
                    <button
                      type="button"
                      onClick={() => updateGuestCount(type, 1)}
                      className="h-8 w-8 rounded-full border border-slate-300 text-lg text-slate-600"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {searchError && <p className="px-4 pt-2 text-xs font-medium text-rose-500">{searchError}</p>}
        </form>

        <button
          type="button"
          onClick={() => tripFitRef.current?.openEditor()}
          className="-mt-4 mb-5 inline-flex items-center gap-1.5 px-2 py-1 text-sm font-semibold text-slate-700 transition hover:text-rose-600"
        >
          <span aria-hidden="true">✨</span>
          <span>Not sure? Describe your trip</span>
        </button>

        {/* Horizontal Category Carousel */}
        <CategoryFilter />

        {searchTerm && (
          <div className="mb-6 flex items-center justify-between bg-slate-50 border border-slate-200 px-4 py-3 rounded-2xl">
            <span className="text-sm text-slate-700">
              Showing results for: <span className="font-semibold text-slate-900">"{searchTerm}"</span>
            </span>
            <button
              onClick={resetFilters}
              className="flex items-center space-x-1 text-xs font-semibold text-rose-500 hover:text-rose-600 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear search</span>
            </button>
          </div>
        )}

        <TripFitFinder ref={tripFitRef} onNeedsChange={setTripNeeds} />

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 sm:gap-8">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="animate-pulse space-y-3">
                <div className="aspect-square bg-slate-200 rounded-2xl w-full" />
                <div className="h-4 bg-slate-200 rounded w-3/4" />
                <div className="h-3 bg-slate-200 rounded w-1/2" />
                <div className="h-4 bg-slate-200 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="py-20 text-center">
            <p className="text-rose-500 font-medium mb-3">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-slate-900 text-white text-sm font-semibold rounded-xl"
            >
              Retry
            </button>
          </div>
        ) : listings.length === 0 ? (
          <div className="py-24 text-center max-w-md mx-auto">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-400 mb-4">
              <SearchX className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">No exact matches found</h3>
            <p className="text-sm text-slate-500 mb-6">
              Try changing or clearing some of your filters or searching for another city or country.
            </p>
            <button
              onClick={resetFilters}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-full shadow-sm transition cursor-pointer"
            >
              Show all listings
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-8">
            {rankedListings.map((listing) => (
              <ListingCard key={listing._id} listing={listing} tripNeeds={tripNeeds} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default HomePage;
