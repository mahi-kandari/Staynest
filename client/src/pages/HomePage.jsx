import React, { useState, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import api from '../api/axios';
import CategoryFilter from '../components/listings/CategoryFilter';
import ListingCard from '../components/listings/ListingCard';
import TripFitFinder from '../components/listings/TripFitFinder';
import NeedRails, { DestinationStays } from '../components/listings/NeedRails';
import PromoCards from '../components/listings/PromoCards';
import { ResultsRoutePlanner } from '../components/listings/RoutePlanner';
import ActiveStayCard from '../components/bookings/ActiveStayCard';
import CalendarPicker from '../components/listings/CalendarPicker';
import { useSearch } from '../context/SearchContext';
import { Search, SearchX, MapPin, CalendarDays, Users, RotateCcw } from 'lucide-react';
import {
  dedupeListings,
  emptyPreferenceCounts,
  filterTripFitResults,
  hasBeachfrontEvidence,
  recordCategoryPreference,
  recordTripFitPreferences,
  scoreTripNeeds,
  userPreferenceKey,
} from '../utils/tripFit';
import { buildLocationSuggestions } from '../utils/locationSuggestions';
import { capsuleEnterAction, nextCapsuleSegment } from '../utils/capsuleFlow';
import {
  hasClassicContext,
  initialUnifiedSearch,
  tripFitIsActive,
  unifiedSearchReducer,
} from '../utils/unifiedSearch';
import { useAuth } from '../context/AuthContext';
import { useLocation } from 'react-router-dom';

const POPULAR_DESTINATIONS = [
  'Jaipur', 'Candolim', 'Mumbai', 'Manali', 'Udaipur', 'Alleppey',
  'Bengaluru', 'Rishikesh', 'New Delhi', 'Darjeeling', 'Lonavala',
  'Gurugram', 'Mukteshwar', 'Morjim', 'Kumarakom', 'Madikeri', 'Shivpuri',
];

const loadPreferenceCounts = (key) => {
  try {
    const saved = window.localStorage.getItem(`staynest:rail-prefs:${key}`);
    return saved ? JSON.parse(saved) : emptyPreferenceCounts();
  } catch {
    return emptyPreferenceCounts();
  }
};

const HomePage = () => {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const {
    searchTerm,
    setSearchTerm,
    selectedCategory,
    setSelectedCategory,
    setGuestsCount,
  } = useSearch();
  // ONE search context: Trip Fit text and the classic capsule are two
  // editors of this state. `unified` is the applied search (drives the
  // listings fetch); the capsule fields below are drafts that only
  // join it on Search, so typing/picking never fires a fetch.
  const [unified, dispatchUnified] = useReducer(
    unifiedSearchReducer,
    initialUnifiedSearch,
  );
  const tripNeeds = unified.needs;
  const [locationInput, setLocationInput] = useState(searchTerm);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [searchError, setSearchError] = useState('');
  const [searchHint, setSearchHint] = useState('');
  const [guestCounts, setGuestCounts] = useState({ adults: 1, children: 0, infants: 0, pets: 0 });
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showGuestPicker, setShowGuestPicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  // Which capsule segment the sliding highlight sits on:
  // 'where' | 'checkIn' | 'checkOut' | 'who' | '' (none).
  const [activeSearchSection, setActiveSearchSection] = useState('');
  const [highlightedSuggestion, setHighlightedSuggestion] = useState(-1);
  const [capsuleHighlight, setCapsuleHighlight] = useState({
    left: 0, top: 0, width: 0, height: 0, opacity: 0,
  });
  const segmentRefs = useRef({});
  const whereInputRef = useRef(null);
  // True only when the Search button itself submitted the form, so an
  // implicit submit (Enter in Where) can never trigger a search.
  const searchIntentRef = useRef(false);
  const [allListings, setAllListings] = useState([]);
  // Route planner destination ({city, date}) once a route search
  // succeeds: need rails below give way to stays in that city.
  // Clearing/hiding the planner restores the rails.
  const [routeDestination, setRouteDestination] = useState(null);
  const location = useLocation();
  const [datePickerTarget, setDatePickerTarget] = useState('checkIn');
  const { user } = useAuth();
  const preferenceKey = userPreferenceKey(user);
  // Recommendation signals for rail selection, persisted per user.
  const [preferenceState, setPreferenceState] = useState(() => ({
    key: 'guest',
    counts: emptyPreferenceCounts(),
  }));
  const lastRecordedDescriptionRef = useRef('');
  const searchFormRef = useRef(null);
  const tripFitRef = useRef(null);
  const listingsRequestRef = useRef(0);
  const pendingScrollRef = useRef(null);
  // iOS ghost-click guard: after a tap selects a suggestion/date, the
  // popover closes and the layout shifts, so Safari's synthesized
  // click can land on whatever moved under the finger (a listing).
  // Swallow clicks for a short window after such a selection.
  const ghostClickUntilRef = useRef(0);
  const suggestionsOpenedAtRef = useRef(0);
  useEffect(() => {
    const swallowGhostClick = (event) => {
      if (Date.now() < ghostClickUntilRef.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('click', swallowGhostClick, true);
    return () => document.removeEventListener('click', swallowGhostClick, true);
  }, []);
  const armGhostClickGuard = () => {
    ghostClickUntilRef.current = Date.now() + 600;
  };

  // Applied unified context drives the fetch: category + place +
  // guests + dates (availability) filter both Best fits and All stays
  // server-side; Trip Fit needs rank whatever survives.
  const { place: appliedPlace, checkIn: appliedCheckIn, checkOut: appliedCheckOut, guests: appliedGuests } = unified;
  useEffect(() => {
    const requestId = ++listingsRequestRef.current;
    const isCurrent = () => listingsRequestRef.current === requestId;
    const fetchListings = async () => {
      setLoading(true);
      setError('');
      try {
        const params = {};
        if (selectedCategory && selectedCategory !== 'All') {
          params.category = selectedCategory;
        }
        if (appliedPlace) params.search = appliedPlace;
        if (appliedGuests > 1) params.guests = appliedGuests;
        if (appliedCheckIn && appliedCheckOut) {
          params.checkIn = appliedCheckIn;
          params.checkOut = appliedCheckOut;
        }
        const { data } = await api.get('/listings', { params });
        if (isCurrent() && data.success) {
          setListings(dedupeListings(data.data));
        }
      } catch (err) {
        if (!isCurrent()) return;
        console.error('Failed to load listings:', err);
        setError('Could not retrieve properties. Make sure the backend server is running.');
      } finally {
        if (isCurrent()) setLoading(false);
      }
    };

    fetchListings();
  }, [selectedCategory, appliedPlace, appliedCheckIn, appliedCheckOut, appliedGuests]);

  // Deferred scroll (Browse homes): scrolling while the category fetch
  // is loading lands on the dark footer once the skeleton grid shrinks
  // to the real results, so wait until loading settles.
  useEffect(() => {
    if (loading || !pendingScrollRef.current) return;
    const target = pendingScrollRef.current;
    pendingScrollRef.current = null;
    requestAnimationFrame(() => {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [loading]);

  // Keep the shared SearchContext (navbar / category strip) and the
  // unified category in step without either owning the other.
  useEffect(() => {
    if (unified.category !== selectedCategory) {
      dispatchUnified({ type: 'categorySelected', category: selectedCategory });
    }
  }, [selectedCategory, unified.category]);

  // Prefill capsule drafts when the context changes from the Trip Fit
  // side (parsed place/dates/guests, understood-card edits, clears).
  // Classic Search writes the same values back, so this is a no-op
  // then. Render-phase adjustment (same pattern as preferenceState
  // below) instead of effects.
  const [lastApplied, setLastApplied] = useState({
    place: '', checkIn: '', checkOut: '', guests: 1,
  });
  if (lastApplied.place !== appliedPlace
    || lastApplied.checkIn !== appliedCheckIn
    || lastApplied.checkOut !== appliedCheckOut
    || lastApplied.guests !== appliedGuests) {
    setLastApplied({
      place: appliedPlace,
      checkIn: appliedCheckIn,
      checkOut: appliedCheckOut,
      guests: appliedGuests,
    });
    setLocationInput(appliedPlace);
    setCheckIn(appliedCheckIn);
    setCheckOut(appliedCheckOut);
    setGuestCounts((current) => (
      current.adults + current.children === appliedGuests
        ? current
        : { ...current, adults: appliedGuests, children: 0 }
    ));
  }

  // Mirror the applied context into the shared SearchContext for the
  // navbar/category strip.
  useEffect(() => {
    setGuestsCount(appliedGuests);
    setSearchTerm(appliedPlace);
  }, [appliedGuests, appliedPlace, setGuestsCount, setSearchTerm]);

  // Unfiltered listings power the need-based rails, independent of search.
  useEffect(() => {
    let cancelled = false;
    api.get('/listings')
      .then(({ data }) => {
        if (!cancelled && data.success) setAllListings(dedupeListings(data.data));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // This user's persisted recommendation signals (guest bucket when
  // logged out); each account keeps its own, so rows differ per user.
  // Reload synchronously when the signed-in user changes.
  if (preferenceState.key !== preferenceKey) {
    setPreferenceState({ key: preferenceKey, counts: loadPreferenceCounts(preferenceKey) });
  }
  const preferenceCounts = preferenceState.counts;

  const savePreferenceCounts = (update) => {
    setPreferenceState((current) => {
      const next = update(current.counts);
      try {
        window.localStorage.setItem(
          `staynest:rail-prefs:${preferenceKey}`,
          JSON.stringify(next),
        );
      } catch { /* storage unavailable — signals just won't persist */ }
      return { key: preferenceKey, counts: next };
    });
  };

  const recordCategorySignal = (categoryId) => {
    savePreferenceCounts((current) => recordCategoryPreference(current, categoryId));
  };

  // Record each distinct Trip Fit description once (chip edits republish
  // the same description and should not inflate the counts).
  const handleNeedsChange = (needs) => {
    dispatchUnified({ type: 'needsEdited', needs });
    const description = needs?.description?.trim();
    const recordKey = description ? `${preferenceKey}:${description}` : '';
    if (needs && description && recordKey !== lastRecordedDescriptionRef.current) {
      lastRecordedDescriptionRef.current = recordKey;
      savePreferenceCounts((current) => recordTripFitPreferences(current, needs));
    }
  };

  // Navbar mini-pill links here with #trip-fit to focus the hero prompt.
  useEffect(() => {
    if (location.hash === '#trip-fit') tripFitRef.current?.focusEditor();
  }, [location.hash]);

  // Clicking outside the capsule closes every popover and clears the
  // sliding highlight.
  useEffect(() => {
    const closeSearchPopovers = (event) => {
      if (searchFormRef.current && !searchFormRef.current.contains(event.target)) {
        setShowGuestPicker(false);
        setShowDatePicker(false);
        setShowSuggestions(false);
        setHighlightedSuggestion(-1);
        setActiveSearchSection('');
      }
    };

    document.addEventListener('mousedown', closeSearchPopovers);
    return () => document.removeEventListener('mousedown', closeSearchPopovers);
  }, []);

  // Measure the active segment and slide the highlight pill to it.
  // Deliberately simple: the pill is always mounted with its
  // transform/width/height transition always enabled, so changing
  // the measured rect is all it takes for the browser to glide it
  // from segment to segment. When no segment is active it rests
  // (invisible) on Where, so its first appearance is a fade in
  // place rather than a slide in from the corner. Re-measures on
  // window resize so it stays glued at any viewport width.
  useLayoutEffect(() => {
    const measure = () => {
      const segment = segmentRefs.current[activeSearchSection || 'where'];
      if (!segment) return;
      setCapsuleHighlight({
        left: segment.offsetLeft,
        top: segment.offsetTop,
        width: segment.offsetWidth,
        height: segment.offsetHeight,
        opacity: activeSearchSection ? 1 : 0,
      });
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeSearchSection]);

  // Move the capsule highlight to a segment and open its picker.
  // activeSearchSection changes directly from the old segment to the
  // new one (never through ''), so the mounted pill glides across.
  const advanceToSegment = (next, hint = '') => {
    if (!next) return;
    setSearchHint(hint);
    setSearchError('');
    setHighlightedSuggestion(-1);
    if (next === 'where') {
      setShowDatePicker(false);
      setShowGuestPicker(false);
      setShowSuggestions(true);
    } else if (next === 'checkIn' || next === 'checkOut') {
      setShowSuggestions(false);
      setDatePickerTarget(next);
      setShowDatePicker(true);
      setShowGuestPicker(false);
    } else if (next === 'who') {
      setShowSuggestions(false);
      setShowDatePicker(false);
      setShowGuestPicker(true);
    }
    setActiveSearchSection(next);
    // Focus the segment so keyboard flow continues from the segment
    // the pill slid to (the input for Where, buttons elsewhere).
    if (window.matchMedia('(pointer: coarse)').matches) return;
    requestAnimationFrame(() => {
      if (next === 'where') {
        whereInputRef.current?.focus?.({ preventScroll: true });
      } else {
        segmentRefs.current[next]?.focus?.({ preventScroll: true });
      }
    });
  };

  // Classic search accepts any partial input: place only, dates
  // only, guests only, or any combination. Empty everything shows
  // all listings. The glide still advances segment to segment as
  // each input completes, but nothing gates the Search button.
  const submitSearch = () => {
    if (checkIn && checkOut && checkIn >= checkOut) {
      advanceToSegment('checkOut', 'Check-out must be after check-in');
      return false;
    }
    setSearchError('');
    setSearchHint('');
    setShowGuestPicker(false);
    setShowDatePicker(false);
    setShowSuggestions(false);
    setHighlightedSuggestion(-1);
    // Refines the unified search — Trip Fit needs are kept, so e.g.
    // beach needs + Jaipur place re-rank Jaipur stays by those needs.
    dispatchUnified({
      type: 'classicSubmitted',
      place: locationInput.trim(),
      checkIn,
      checkOut,
      guests: totalGuests,
    });
    setActiveSearchSection('');
    return true;
  };

  const clearClassicSearch = () => {
    dispatchUnified({ type: 'clearClassic' });
    setLocationInput('');
    setCheckIn('');
    setCheckOut('');
    setGuestCounts({ adults: 1, children: 0, infants: 0, pets: 0 });
    setSearchHint('');
    setSearchError('');
    setShowGuestPicker(false);
    setShowDatePicker(false);
    setShowSuggestions(false);
    setHighlightedSuggestion(-1);
    setActiveSearchSection('');
  };

  const clearDates = () => {
    dispatchUnified({ type: 'contextEdited', checkIn: '', checkOut: '' });
    setCheckIn('');
    setCheckOut('');
  };

  // Form submit only searches when the Search button asked for it.
  // An implicit submit (Enter in Where) confirms that segment and
  // glides to the next one instead of showing results.
  const handleSearch = (event) => {
    event.preventDefault();
    const fromSearchButton = searchIntentRef.current;
    searchIntentRef.current = false;
    if (!fromSearchButton && activeSearchSection && activeSearchSection !== 'who') {
      advanceToSegment(nextCapsuleSegment(activeSearchSection));
      return;
    }
    submitSearch();
  };

  // Autocomplete from the loaded listings: cities, areas and titles.
  const locationSuggestions = useMemo(
    () => buildLocationSuggestions(
      allListings.length ? allListings : listings,
      locationInput,
      POPULAR_DESTINATIONS,
    ),
    [allListings, listings, locationInput],
  );

  // Picking a place fills Where and slides the capsule to When.
  const selectLocationSuggestion = (suggestion) => {
    armGhostClickGuard();
    setLocationInput(suggestion.value || suggestion.label || '');
    advanceToSegment('checkIn');
  };

  // Enter in Where confirms the typed place (free text like "Jaipur"
  // included) and glides to When — it never runs the search.
  const confirmWhere = () => {
    setLocationInput(locationInput.trim());
    advanceToSegment('checkIn');
  };

  const handleWhereKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setShowSuggestions(true);
      setHighlightedSuggestion((current) => {
        if (!locationSuggestions.length) return -1;
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        return (current + delta + locationSuggestions.length) % locationSuggestions.length;
      });
    } else if (event.key === 'Enter') {
      // Always swallow Enter here: it confirms Where and glides to
      // When. Letting it submit the form searched immediately and
      // cleared the highlight before any glide could be seen.
      if (event.nativeEvent?.isComposing) return;
      event.preventDefault();
      const action = capsuleEnterAction({
        section: 'where',
        hasHighlightedSuggestion: showSuggestions && highlightedSuggestion >= 0
          && Boolean(locationSuggestions[highlightedSuggestion]),
      });
      if (action.type === 'select-suggestion') {
        selectLocationSuggestion(locationSuggestions[highlightedSuggestion]);
      } else {
        confirmWhere();
      }
    } else if (event.key === 'Escape') {
      setShowSuggestions(false);
      setHighlightedSuggestion(-1);
    }
  };

  const totalGuests = guestCounts.adults + guestCounts.children;
  const prefersReducedMotion = typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const updateGuestCount = (type, change) => {
    setSearchHint('');
    setGuestCounts((current) => {
      const minimum = type === 'adults' ? 1 : 0;
      // Adults + children cap at 16; infants and pets are counted
      // separately (capped at 5 each) and don't use guest spots.
      if (change > 0 && (type === 'adults' || type === 'children')
        && current.adults + current.children >= 16) return current;
      if (change > 0 && (type === 'infants' || type === 'pets')
        && current[type] >= 5) return current;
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

  const selectDate = (value) => {
    armGhostClickGuard();
    if (datePickerTarget === 'checkIn') {
      setCheckIn(value);
      if (checkOut && value >= checkOut) setCheckOut('');
      advanceToSegment('checkOut');
    } else if (!checkIn || value > checkIn) {
      setCheckOut(value);
      advanceToSegment('who');
    }
  };

  const rankedListings = useMemo(() => {
    // Browse homes (Beachfront category): if no listing carries that
    // exact category, fall back to stays with real beach evidence
    // (Beach Houses category, beach wording, coastal place) so the
    // grid the user scrolls to is never empty.
    const source = (!tripFitIsActive(tripNeeds)
      && selectedCategory === 'Beachfront' && listings.length === 0)
      ? allListings.filter(hasBeachfrontEvidence)
      : listings;
    if (!tripNeeds || (!tripNeeds.requirements?.length && !tripNeeds.budgetPerNight)) {
      // Place-only trip ("trip with friends in Manali"): the stays in
      // that place, best-rated first — never an empty Best fits.
      return [...source].sort((left, right) => (
        (right.rating || 0) - (left.rating || 0)
        || (right.reviewsCount || 0) - (left.reviewsCount || 0)
      ));
    }
    const originalOrder = new Map(source.map((listing, index) => [listing._id, index]));
    // 0% stays are hidden; beachfront searches hard-filter to beach evidence when available.
    return filterTripFitResults(source, tripNeeds).sort((left, right) => {
      const leftFit = scoreTripNeeds(left, tripNeeds);
      const rightFit = scoreTripNeeds(right, tripNeeds);
      return rightFit.score - leftFit.score
        || rightFit.matchedCount - leftFit.matchedCount
        || originalOrder.get(left._id) - originalOrder.get(right._id);
    });
  }, [listings, allListings, selectedCategory, tripNeeds]);

  const tripFitActive = tripFitIsActive(tripNeeds);
  // Results-first layout after any Trip Fit submission, including a
  // place-only trip with no needs to rank by.
  const resultsFirst = tripFitActive || unified.tripSubmitted;

  // All stays below the capsule/filter row — always rendered on the
  // results screen, never a blank section. With Trip Fit needs it is
  // the filtered set (including 0% matches Best fits hides). For a
  // place-only trip it broadens to every stay across India (the place
  // results already sit at the top), unless a category is picked, in
  // which case the server-filtered set drives it.
  const allStaysListings = useMemo(() => {
    if (tripFitActive) return listings.length ? listings : allListings;
    if (selectedCategory && selectedCategory !== 'All') {
      if (listings.length) return listings;
      const byCategory = allListings.filter((listing) => listing.category === selectedCategory);
      return byCategory.length ? byCategory : allListings;
    }
    return allListings.length ? allListings : listings;
  }, [tripFitActive, listings, allListings, selectedCategory]);

  // A new Trip Fit text submission replaces the previous search:
  // place/dates/guests the text did not state are cleared, and the
  // category filter resets so it cannot hide the new results.
  // Chip/capsule refinements merge via their own actions instead.
  const handleTripContext = (explicit) => {
    setSelectedCategory('All');
    dispatchUnified({
      type: 'tripFitParsed',
      place: explicit.place,
      checkIn: explicit.checkIn,
      checkOut: explicit.checkOut,
      guests: explicit.guests,
    });
  };

  const handleContextEdit = (patch) => {
    dispatchUnified({ type: 'contextEdited', ...patch });
  };

  const handleClearTripFit = () => {
    dispatchUnified({ type: 'clearTripFit' });
  };

  const handleClearAll = () => {
    dispatchUnified({ type: 'clearAll' });
    dispatchUnified({ type: 'categorySelected', category: 'All' });
    setSelectedCategory('All');
    setLocationInput('');
    setCheckIn('');
    setCheckOut('');
    setGuestCounts({ adults: 1, children: 0, infants: 0, pets: 0 });
  };

  const datesApplied = Boolean(appliedCheckIn && appliedCheckOut);
  const formatShortDate = (value) => new Date(`${value}T00:00:00`)
    .toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const datesLabel = datesApplied
    ? `${formatShortDate(appliedCheckIn)} → ${formatShortDate(appliedCheckOut)}`
    : '';

  const promoCards = (
    <PromoCards
      onBrowseAll={() => {
        // Explore every stay: clear Trip Fit + classic search and
        // reset the category to All Places, then scroll to the
        // all-stays grid (the idle results section, "Stays across
        // India"). Deferred until the refetch settles so the scroll
        // cannot land past a shrinking skeleton grid on the footer;
        // when nothing needs refetching, scroll after the layout
        // has switched back to idle.
        const willRefetch = selectedCategory !== 'All'
          || Boolean(appliedPlace) || appliedGuests > 1 || datesApplied;
        if (tripFitRef.current?.clearAll) {
          tripFitRef.current.clearAll();
        } else {
          handleClearAll();
        }
        if (loading || willRefetch) {
          pendingScrollRef.current = 'trip-results';
        } else {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              document.getElementById('trip-results')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
          });
        }
      }}
      onApplyQuery={(query) => tripFitRef.current?.applyQuery(query)}
      onRouteDestination={setRouteDestination}
    />
  );

  const classicSearch = (
    <section aria-label="Classic search and filters">
  <p className="mb-2.5 text-sm font-medium text-slate-500">
    Prefer the classic way?
  </p>
  <form
    ref={searchFormRef}
    onSubmit={handleSearch}
    className="relative z-30 rounded-3xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/5 lg:rounded-full"
  >
    <div
      className="relative grid grid-cols-1 items-center lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto]"
    >
      {/* Sliding highlight: one pill that glides between segments as
          each input completes (Where -> When -> Check out -> Who). */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-0 rounded-full bg-slate-200/80 ring-1 ring-slate-300/60"
        style={{
          transform: `translateX(${capsuleHighlight.left}px) translateY(${capsuleHighlight.top}px)`,
          width: capsuleHighlight.width,
          height: capsuleHighlight.height,
          opacity: capsuleHighlight.opacity,
          transition: prefersReducedMotion
            ? 'none'
            : 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1), '
              + 'width 600ms cubic-bezier(0.22, 1, 0.36, 1), '
              + 'height 600ms cubic-bezier(0.22, 1, 0.36, 1), '
              + 'opacity 200ms ease',
        }}
      />
      <div
        ref={(element) => { segmentRefs.current.where = element; }}
        className="relative z-30 min-w-0 lg:z-10"
      >
      <label className="relative flex cursor-text items-center gap-3 rounded-full px-5 py-3">
        <MapPin className={`h-6 w-6 shrink-0 ${activeSearchSection === 'where' ? 'text-rose-500' : 'text-slate-600'}`} />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-slate-900">Where</span>
          <input
            ref={whereInputRef}
            type="text"
            role="combobox"
            aria-expanded={showSuggestions}
            aria-controls="where-suggestions"
            aria-activedescendant={
              highlightedSuggestion >= 0
                ? `where-suggestion-${highlightedSuggestion}`
                : undefined
            }
            aria-autocomplete="list"
            autoComplete="off"
            value={locationInput}
            onChange={(event) => {
              setLocationInput(event.target.value);
              setSearchHint('');
              setShowSuggestions(true);
              setHighlightedSuggestion(-1);
              setActiveSearchSection('where');
            }}
            onFocus={() => {
              suggestionsOpenedAtRef.current = Date.now();
              setShowSuggestions(true);
              setShowDatePicker(false);
              setShowGuestPicker(false);
              setActiveSearchSection('where');
            }}
            onKeyDown={handleWhereKeyDown}
            placeholder="Where are you going?"
            className="w-full bg-transparent text-base font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-500"
          />
        </span>
        <span aria-hidden="true" className="absolute right-0 top-1/2 hidden h-8 w-px -translate-y-1/2 bg-slate-200 lg:block" />
        <span aria-hidden="true" className="absolute bottom-0 left-5 right-5 h-px bg-slate-200 lg:hidden" />
      </label>
        {showSuggestions && (
          <div
            id="where-suggestions"
            role="listbox"
            aria-label="Place suggestions"
            className="relative z-50 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl lg:absolute lg:left-0 lg:top-[calc(100%+14px)] lg:mt-0 lg:w-[min(420px,calc(100vw-2.5rem))]"
          >
            {locationSuggestions.length > 0 ? (
              locationSuggestions.map((suggestion, index) => (
                <button
                  key={suggestion.id}
                  id={`where-suggestion-${index}`}
                  role="option"
                  aria-selected={index === highlightedSuggestion}
                  type="button"
                  onMouseDown={(event) => {
                    // preventDefault keeps focus off the input and
                    // stopPropagation keeps the document outside-click
                    // handler from clearing the active segment, so
                    // the pill glides where -> when without blinking.
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    // Ignore the tap that opened the dropdown: on iOS
                    // it can land on the first suggestion as it appears
                    // under the finger, advancing to When instantly.
                    if (Date.now() - suggestionsOpenedAtRef.current < 700) return;
                    selectLocationSuggestion(suggestion);
                  }}
                  onMouseEnter={() => setHighlightedSuggestion(index)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                    index === highlightedSuggestion ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="h-4 w-4 shrink-0 text-rose-500" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-800">
                      {suggestion.label}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {suggestion.sublabel}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className="px-3 py-2.5 text-sm text-slate-500">
                No places match “{locationInput.trim()}”
              </p>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        ref={(element) => { segmentRefs.current.checkIn = element; }}
        onClick={() => {
          setDatePickerTarget('checkIn');
          setShowDatePicker(true);
          setShowGuestPicker(false);
          setShowSuggestions(false);
          setActiveSearchSection('checkIn');
        }}
        className="relative z-10 flex min-w-0 items-center gap-3 rounded-full px-5 py-3 text-left outline-none"
      >
        <CalendarDays className={`h-6 w-6 shrink-0 ${activeSearchSection === 'checkIn' ? 'text-rose-500' : 'text-slate-600'}`} />
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-slate-900">When</span>
          <span className={`block truncate text-base ${checkIn ? 'text-slate-700' : 'text-slate-500'}`}>{formatDateLabel(checkIn, 'Add dates')}</span>
        </span>
        <span aria-hidden="true" className="absolute right-0 top-1/2 hidden h-8 w-px -translate-y-1/2 bg-slate-200 lg:block" />
        <span aria-hidden="true" className="absolute bottom-0 left-5 right-5 h-px bg-slate-200 lg:hidden" />
      </button>
      <button
        type="button"
        ref={(element) => { segmentRefs.current.checkOut = element; }}
        onClick={() => {
          const target = checkIn ? 'checkOut' : 'checkIn';
          setDatePickerTarget(target);
          setShowDatePicker(true);
          setShowGuestPicker(false);
          setShowSuggestions(false);
          setActiveSearchSection(target);
        }}
        className="relative z-10 flex min-w-0 items-center gap-3 rounded-full px-5 py-3 text-left outline-none"
      >
        <CalendarDays className={`h-6 w-6 shrink-0 ${activeSearchSection === 'checkOut' ? 'text-rose-500' : 'text-slate-600'}`} />
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-slate-900">Check out</span>
          <span className={`block truncate text-base ${checkOut ? 'text-slate-700' : 'text-slate-500'}`}>{formatDateLabel(checkOut, 'Add dates')}</span>
        </span>
        <span aria-hidden="true" className="absolute right-0 top-1/2 hidden h-8 w-px -translate-y-1/2 bg-slate-200 lg:block" />
        <span aria-hidden="true" className="absolute bottom-0 left-5 right-5 h-px bg-slate-200 lg:hidden" />
      </button>
      <button
        type="button"
        ref={(element) => { segmentRefs.current.who = element; }}
        onClick={() => {
          if (showGuestPicker) {
            setSearchHint('');
            setShowGuestPicker(false);
            setActiveSearchSection('who');
          } else {
            setActiveSearchSection('who');
            setShowGuestPicker(true);
          }
          setShowDatePicker(false);
          setShowSuggestions(false);
        }}
        onKeyDown={(event) => {
          // Enter on Who searches with whatever inputs are filled
          // (partial is fine). Stop the button's own Enter-click
          // toggling the picker.
          if (event.key === 'Enter') {
            event.preventDefault();
            submitSearch();
          }
        }}
        className="relative z-10 flex min-w-0 items-center gap-3 rounded-full px-5 py-3 text-left outline-none"
      >
        <Users className={`h-6 w-6 shrink-0 ${activeSearchSection === 'who' ? 'text-rose-500' : 'text-slate-600'}`} />
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-slate-900">Who</span>
          <span className="block truncate text-base text-slate-700">{totalGuests} guest{totalGuests === 1 ? '' : 's'}</span>
        </span>
      </button>
      <button
        type="submit"
        onClick={() => { searchIntentRef.current = true; }}
        aria-describedby={searchHint ? 'capsule-search-hint' : undefined}
        className="relative z-10 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-rose-500 px-6 py-3.5 text-base font-semibold text-white transition hover:bg-rose-600 lg:mr-3 lg:w-auto lg:justify-self-start lg:rounded-full"
      >
        <Search className="w-4 h-4" />
        Search
      </button>
    </div>
    {showDatePicker && (
      <CalendarPicker
        checkIn={checkIn}
        checkOut={checkOut}
        target={datePickerTarget}
        onSelect={selectDate}
        className="relative z-50 mt-3 w-full lg:absolute lg:left-1/2 lg:top-full lg:w-[min(680px,calc(100vw-2rem))] lg:-translate-x-1/2"
      />
    )}
    {showGuestPicker && (
      <div className="relative z-40 mt-3 w-full rounded-3xl border border-slate-200 bg-white p-6 text-left shadow-2xl lg:absolute lg:right-8 lg:top-full lg:w-80">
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
                disabled={(type === 'adults' || type === 'children')
                  ? totalGuests >= 16
                  : guestCounts[type] >= 5}
                aria-label={`Add ${title.toLowerCase()}`}
                className="h-8 w-8 rounded-full border border-slate-300 text-lg text-slate-600 disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
        ))}
        <p className="pt-3 text-xs leading-relaxed text-slate-500">
          Up to 16 guests. Infants and pets don't count toward the guest
          limit — mention them to your host before booking.
        </p>
      </div>
    )}
    {searchHint && (
      <p id="capsule-search-hint" role="status" className="px-4 pt-2 text-xs font-medium text-rose-600">
        {searchHint}
      </p>
    )}
    {searchError && <p className="px-4 pt-2 text-xs font-medium text-rose-500">{searchError}</p>}
  </form>

  {/* The one and only filter row — adapts to the Trip Fit search. */}
  <CategoryFilter
    onCategorySelect={recordCategorySignal}
    tripNeeds={tripNeeds
      ? { ...tripNeeds, location: appliedPlace || null, guestCount: appliedGuests }
      : (appliedPlace ? { location: appliedPlace, requirements: [], guestCount: appliedGuests } : null)}
  />

  {hasClassicContext(unified) && (
    <div className="mt-4 flex items-center justify-between bg-slate-50 border border-slate-200 px-4 py-3 rounded-2xl">
      <span className="text-sm text-slate-700">
        Showing results for:{' '}
        <span className="font-semibold text-slate-900">
          {[
            appliedPlace ? `"${appliedPlace}"` : null,
            datesLabel || null,
            appliedGuests > 1 ? `${appliedGuests} guests` : null,
          ].filter(Boolean).join(' · ')}
        </span>
        {tripFitActive && <span className="text-slate-500"> — ranked by your Trip Fit needs</span>}
      </span>
      <button
        onClick={clearClassicSearch}
        className="flex items-center space-x-1 text-xs font-semibold text-rose-500 hover:text-rose-600 cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Clear search</span>
      </button>
    </div>
  )}
    </section>
  );

  const listingGridClass = 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-[15px] sm:grid-cols-[repeat(3,minmax(0,1fr))] md:grid-cols-[repeat(4,minmax(0,1fr))] lg:grid-cols-[repeat(5,minmax(0,1fr))] xl:grid-cols-[repeat(6,minmax(0,1fr))]';

  const resultsSection = (
    <section aria-label="Stays" className={resultsFirst ? 'pt-8 sm:pt-10' : ''}>
  <div id="trip-results" className={`${resultsFirst ? 'mb-7' : 'mb-3'} scroll-mt-28`}>
    <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
      {tripFitActive
        ? 'Best fits for your trip'
        : resultsFirst && appliedPlace
          ? `Stays in ${appliedPlace}`
          : resultsFirst
            ? 'Stays for your trip'
            : selectedCategory === 'Beachfront'
              ? 'Beachfront retreats'
              : 'Stays across India'}
    </h2>
    <p className={`${resultsFirst ? 'mt-2' : 'mt-0.5'} text-sm text-slate-500`}>
      {tripFitActive
        ? `${rankedListings.length} ${rankedListings.length === 1 ? 'stay matches' : 'stays match'} your trip${appliedPlace ? ` in ${appliedPlace}` : ''} — ranked by Trip Fit.${datesApplied ? '' : ' Dates not checked — add dates to see availability.'}`
        : resultsFirst
          ? `${rankedListings.length} ${rankedListings.length === 1 ? 'stay' : 'stays'}${appliedPlace ? ` in ${appliedPlace}` : ''}, best-rated first.${datesApplied ? ` Available for ${datesLabel}.` : ''} Add a preference above — pool, quiet, budget — and we’ll rank by Trip Fit.`
          : selectedCategory === 'Beachfront'
            ? `${rankedListings.length} beach ${rankedListings.length === 1 ? 'stay' : 'stays'} — sea, sand and slow mornings.`
            : 'Describe your trip above and we’ll rank these for you.'}
    </p>
  </div>

  {/* Loading Skeleton */}
  {loading ? (
    <div className={listingGridClass}>
      {[...Array(12)].map((_, i) => (
        <div key={i} className="min-w-0 animate-pulse">
          <div className="aspect-[20/19] bg-slate-200 rounded-[20px] w-full mb-2.5" />
          <div className={tripFitActive ? 'h-[110px]' : 'h-[60px]'}>
            <div className="h-5 bg-slate-200 rounded w-3/4" />
            <div className="mt-[7px] h-[13px] bg-slate-200 rounded w-1/2" />
          </div>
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
  ) : listings.length === 0 && rankedListings.length === 0 ? (
    <div className="py-24 text-center max-w-md mx-auto">
      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-400 mb-4">
        <SearchX className="w-8 h-8" />
      </div>
      {resultsFirst && !tripFitActive ? (
        <>
          <h3 className="text-lg font-bold text-slate-900 mb-1">
            No stays{appliedPlace ? ` in ${appliedPlace}` : ''} yet
          </h3>
          <p className="text-sm text-slate-500 mb-6">
            Try a nearby place, different dates, or describe the trip you want and we’ll rank stays across India.
          </p>
          <button
            onClick={() => tripFitRef.current?.clearAll()}
            className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-full shadow-sm transition cursor-pointer"
          >
            Show all listings
          </button>
        </>
      ) : tripFitActive && datesApplied ? (
        <>
          <h3 className="text-lg font-bold text-slate-900 mb-1">No stays available for those dates match your trip</h3>
          <p className="text-sm text-slate-500 mb-6">
            Everything that fits is booked for {datesLabel}. Try different dates, or clear them to see every match.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={clearDates}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-full shadow-sm transition cursor-pointer"
            >
              Clear dates
            </button>
            <button
              onClick={() => tripFitRef.current?.clear()}
              className="px-6 py-2.5 bg-white border border-slate-300 hover:border-slate-400 text-slate-800 text-sm font-semibold rounded-full shadow-sm transition cursor-pointer"
            >
              Clear Trip Fit
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 className="text-lg font-bold text-slate-900 mb-1">No exact matches found</h3>
          <p className="text-sm text-slate-500 mb-6">
            Try changing or clearing some of your filters or searching for another city or country.
          </p>
          <button
            onClick={clearClassicSearch}
            className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-full shadow-sm transition cursor-pointer"
          >
            Show all listings
          </button>
        </>
      )}
    </div>
  ) : rankedListings.length === 0 ? (
    <div className="py-20 text-center max-w-md mx-auto">
      <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mx-auto text-rose-400 mb-4">
        <SearchX className="w-8 h-8" />
      </div>
      <h3 className="text-lg font-bold text-slate-900 mb-1">No stays match all of that yet</h3>
      <p className="text-sm text-slate-500 mb-6">
        Try removing a chip above — a slightly wider budget or one less must-have usually opens things up.
      </p>
      <button
        onClick={() => tripFitRef.current?.clear()}
        className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-full shadow-sm transition cursor-pointer"
      >
        Clear Trip Fit
      </button>
    </div>
  ) : (
    <div className={listingGridClass}>
      {rankedListings.map((listing) => (
        <ListingCard key={listing._id} listing={listing} tripNeeds={tripFitActive ? tripNeeds : null} bookingContext={{ checkIn: appliedCheckIn, checkOut: appliedCheckOut, guests: appliedGuests }} />
      ))}
    </div>
  )}
    </section>
  );

  // Trip Fit results screen only: every stay (including ones Best fits
  // hides for a 0% match), below the classic capsule + filter row.
  // `listings` is already filtered server-side by the selected category
  // and classic search, so the filter row above drives this grid.
  const allStaysSection = (
    <section aria-label="All stays">
      <div id="all-stays" className="mb-3 scroll-mt-28">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
          All stays
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          {tripFitActive
            ? 'Every stay, unranked — use the filters above to narrow it down.'
            : 'Every stay across India, unranked — use the filters above to narrow it down.'}
        </p>
      </div>
      {loading ? (
        <div className={listingGridClass}>
          {[...Array(12)].map((_, i) => (
            <div key={i} className="min-w-0 animate-pulse">
              <div className="aspect-[20/19] bg-slate-200 rounded-[20px] w-full mb-2.5" />
              <div className="h-[110px]">
                <div className="h-5 bg-slate-200 rounded w-3/4" />
                <div className="mt-[7px] h-[13px] bg-slate-200 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm font-medium text-rose-500">{error}</p>
      ) : allStaysListings.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">
          No stays match these filters yet — try another category above.
        </p>
      ) : (
        <div className={listingGridClass}>
          {allStaysListings.map((listing) => (
            <ListingCard key={listing._id} listing={listing} tripNeeds={tripFitActive ? tripNeeds : null} bookingContext={{ checkIn: appliedCheckIn, checkOut: appliedCheckOut, guests: appliedGuests }} />
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div>
      <ActiveStayCard />
      {/* First screen (idle): navbar + hero + the 4 feature cards fill the
          viewport exactly, so the first need rail starts below the fold.
          The hero flex-grows and centres its content, distributing any
          extra height above/below the headline group instead of leaving
          dead space in one place; promo cards sit at the bottom on white.
          min-h (not fixed h) so short screens grow naturally with no
          clipping, and the sizing only applies from md up — on mobile
          the promo cards stack and may flow below the fold.
          Navbar is h-20 (5rem) + 1px border at the top of the page.
          Trip Fit active: no forced height, results follow the hero. */}
      <div className={`flex flex-col ${resultsFirst ? '' : 'md:min-h-[calc(100svh-5rem-1px)]'}`}>
        <TripFitFinder
          ref={tripFitRef}
          onNeedsChange={handleNeedsChange}
          onContextChange={handleContextEdit}
          onParsedContext={handleTripContext}
          context={{
            place: appliedPlace,
            checkIn: appliedCheckIn,
            checkOut: appliedCheckOut,
            guests: appliedGuests,
          }}
          onClearTripFit={handleClearTripFit}
          onClearAll={handleClearAll}
        />
        {!resultsFirst && (
          <div className="relative z-20 mx-auto w-full max-w-[1600px] -translate-y-[5px] px-5 pb-8 sm:px-10 xl:px-20">
            {promoCards}
          </div>
        )}
      </div>

      {/* Main Content Area — listing rows sit 15px apart everywhere:
          between need rails and as the grid's gap-y. Section blocks
          (rails / classic search / grid) keep gap-8 so headings breathe,
          with no internal margins stacking on top.
          Idle (screenshot arrangement): need rails -> classic search +
          the one filter row -> stays grid (promo cards are in the first
          screen above, nudged 5px up, pb-8 before the first rail).
          Trip Fit active: Best fits results -> route heading row
          (promo cards are fresh-main-page only; destination + check-in
          date autofilled from the trip) -> classic search + the one
          filter row -> all-stays grid. No need rails on the results
          screen. Clearing the search returns to idle and the cards. */}
      <main className="relative z-20 mx-auto flex max-w-[1600px] flex-col gap-8 px-5 pb-12 sm:px-10 xl:px-20">
        {resultsFirst ? (
          <>
            {resultsSection}
            <ResultsRoutePlanner
              key={`${appliedPlace}|${appliedCheckIn}`}
              destinationCity={appliedPlace}
              date={appliedCheckIn}
            />
            {classicSearch}
            {allStaysSection}
          </>
        ) : (
          <>
            {routeDestination ? (
              <DestinationStays
                city={routeDestination.city}
                date={routeDestination.date}
                listings={allListings}
              />
            ) : (
            <NeedRails
              listings={allListings}
              onApplyQuery={(query) => tripFitRef.current?.applyQuery(query)}
              userKey={preferenceKey}
              tripNeeds={tripNeeds ? { ...tripNeeds, location: appliedPlace || null, guestCount: appliedGuests } : null}
              preferenceCounts={preferenceCounts}
            />
            )}
            {classicSearch}
            {resultsSection}
          </>
        )}
      </main>
    </div>
  );
};

export default HomePage;
