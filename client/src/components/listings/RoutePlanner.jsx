import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, CalendarDays, ChevronDown, ChevronUp, MapPin, Search, X } from 'lucide-react';
import api from '../../api/axios';
import RouteTickets from './RouteTickets';
import { cheapestRouteSummary } from '../../utils/routeSummary';
import CalendarPicker from './CalendarPicker';
import { todayInKolkata } from '../../utils/bookingStatus';

const ORIGIN_STORAGE_KEY = 'staynest:origin-city';
const storedOrigin = () => {
  try { return localStorage.getItem(ORIGIN_STORAGE_KEY) || ''; } catch { return ''; }
};
const sameCity = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const inputClass = 'h-11 w-full rounded-full border border-slate-300 bg-white pl-10 pr-4 text-[15px] font-medium text-slate-900 shadow-sm outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-200';
const POPULAR_CITIES = ['Chandigarh', 'Delhi', 'Jaipur', 'Udaipur', 'Manali', 'Goa', 'Mumbai', 'Bengaluru', 'Rishikesh', 'Haridwar', 'Dehradun', 'Mussoorie'];

// Custom city dropdown matching the classic search Where autocomplete:
// white rounded panel under the segment, filtered as you type,
// keyboard navigable, popular cities when empty. Replaces the
// native datalist, which rendered as an ugly full-height list.
export function CityAutocomplete({ value, onChange, cities, placeholder, ariaLabel, inputRef, inputClassName, panelOffsetX = 0, panelOffsetY = 8 }) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const wrapRef = useRef(null);
  const listRef = useRef(null);
  const [panelPos, setPanelPos] = useState(null);
  const listId = useId().replace(/:/g, '');

  const query = value.trim().toLowerCase();
  const suggestions = !query
    ? POPULAR_CITIES.filter((c) => !cities.length || cities.includes(c)).slice(0, 12)
    : cities
      .filter((c) => c.toLowerCase().includes(query))
      .sort((a, b) => Number(!a.toLowerCase().startsWith(query)) - Number(!b.toLowerCase().startsWith(query)))
      .slice(0, 12);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (!wrapRef.current?.contains(e.target) && !listRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  // The panel is portalled to <body> with fixed positioning: inside the
  // page it was trapped in ancestor stacking contexts (transforms /
  // z-index on sections and cards below), so no z-index on the panel
  // itself could lift it above the listing cards painted after it.
  const updatePanelPos = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(340, window.innerWidth - 48);
    const left = Math.max(12, Math.min(rect.left + panelOffsetX, window.innerWidth - width - 12));
    const below = window.innerHeight - rect.bottom - panelOffsetY - 12;
    if (below >= 180 || rect.top < window.innerHeight - rect.bottom) {
      setPanelPos({ left, top: rect.bottom + panelOffsetY, bottom: null, width, maxHeight: Math.min(416, Math.max(below, 120)) });
    } else {
      setPanelPos({ left, top: null, bottom: window.innerHeight - rect.top + panelOffsetY, width, maxHeight: Math.min(416, rect.top - panelOffsetY - 12) });
    }
  }, [panelOffsetX, panelOffsetY]);

  // Position is measured in the event that opens the panel (below),
  // then kept glued to the input on scroll/resize while open.
  const openPanel = () => { updatePanelPos(); setOpen(true); };

  useLayoutEffect(() => {
    if (!open) return undefined;
    window.addEventListener('scroll', updatePanelPos, true);
    window.addEventListener('resize', updatePanelPos);
    return () => {
      window.removeEventListener('scroll', updatePanelPos, true);
      window.removeEventListener('resize', updatePanelPos);
    };
  }, [open, updatePanelPos]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${highlighted}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);

  const select = (city) => { onChange(city); setOpen(false); setHighlighted(-1); };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openPanel();
      setHighlighted((h) => {
        const next = h + (e.key === 'ArrowDown' ? 1 : -1);
        return next < 0 ? suggestions.length - 1 : next % Math.max(suggestions.length, 1);
      });
    } else if (e.key === 'Enter' && open && highlighted >= 0 && suggestions[highlighted]) {
      e.preventDefault();
      select(suggestions[highlighted]);
    } else if (e.key === 'Escape') {
      setOpen(false); setHighlighted(-1);
    }
  };

  return (
    <span ref={wrapRef} className="relative block min-w-0 flex-1">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={highlighted >= 0 ? `${listId}-${highlighted}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onChange={(e) => { onChange(e.target.value); openPanel(); setHighlighted(-1); }}
        onFocus={openPanel}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={inputClassName}
      />
      {open && panelPos && createPortal(
        <div
          id={listId}
          ref={listRef}
          role="listbox"
          aria-label="City suggestions"
          style={{ left: panelPos.left, top: panelPos.top ?? undefined, bottom: panelPos.bottom ?? undefined, width: panelPos.width, maxHeight: panelPos.maxHeight }}
          className="fixed z-[9999] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
        >
          {!query && <p className="px-3 pb-1 pt-2 text-xs font-semibold text-slate-500">Popular cities</p>}
          {suggestions.length > 0 ? suggestions.map((city, index) => (
            <button
              key={city}
              id={`${listId}-${index}`}
              data-index={index}
              role="option"
              aria-selected={index === highlighted}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); select(city); }}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onMouseEnter={() => setHighlighted(index)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${index === highlighted ? 'bg-slate-100' : 'hover:bg-slate-50'}`}
            >
              <MapPin className="h-4 w-4 shrink-0 text-rose-500" />
              <span className="truncate text-sm font-medium text-slate-800">{city}</span>
            </button>
          )) : (
            <p className="px-3 py-2.5 text-sm text-slate-500">No cities match “{value.trim()}”</p>
          )}
        </div>,
        document.body,
      )}
    </span>
  );
}

function useCities() {
  const [cities, setCities] = useState([]);
  useEffect(() => {
    let cancelled = false;
    api.get('/routes/cities')
      .then(({ data }) => { if (!cancelled) setCities(data.data.cities || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return [cities, setCities];
}

// Contextual route strip: lives inside an upcoming booking on Trips.
// (Homepage results use ResultsRoutePlanner below instead.)
// Collapsed it is one slim
// row; with a remembered origin it auto-fetches just the cheapest
// summary line, tickets expand inline on demand. The listing page
// keeps its full "Ways to reach" section (WaysToReach).
export function GettingThereStrip({ destinationCity, date = '', className = 'mb-5' }) {
  const [origin, setOrigin] = useState(storedOrigin);
  const [cities, setCities] = useCities();
  const [options, setOptions] = useState(null);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  const [expanded, setExpanded] = useState(false);
  // Auto-summary runs once per destination+date+stored-origin combo.
  const autoFetchedFor = useRef('');

  const fetchRoutes = useCallback(async (fromValue, { expand = false } = {}) => {
    const value = fromValue.trim();
    if (!value || !destinationCity) return;
    if (sameCity(value, destinationCity)) {
      setOptions([]);
      setMessage(`You are already in ${destinationCity} — no route needed.`);
      if (expand) setExpanded(true);
      return;
    }
    setStatus('loading');
    setMessage('');
    try {
      const { data } = await api.get('/routes', {
        params: { from: value, to: destinationCity, ...(date ? { date } : {}) },
      });
      setCities(data.data.cities || []);
      setOptions(data.data.options || []);
      setOrigin(data.data.from);
      try { localStorage.setItem(ORIGIN_STORAGE_KEY, data.data.from); } catch { /* private mode */ }
      setStatus('done');
      if (expand) setExpanded(true);
      if (!data.data.options?.length) setMessage('No route suggestions for this pair yet.');
    } catch (err) {
      setOptions([]);
      setMessage(err.response?.data?.message || 'Could not load route suggestions right now.');
      setStatus('done');
      if (expand) setExpanded(true);
    }
  }, [destinationCity, date, setCities]);

  // On mount (parents key this by destination+date, so a new place
  // remounts fresh): fetch only the summary line when a remembered
  // origin exists — tickets stay collapsed until expanded.
  useEffect(() => {
    const remembered = storedOrigin();
    const key = `${destinationCity}|${date}|${remembered}`;
    if (remembered && destinationCity && !sameCity(remembered, destinationCity)
      && autoFetchedFor.current !== key) {
      autoFetchedFor.current = key;
      fetchRoutes(remembered);
    }
  }, [destinationCity, date, fetchRoutes]);

  if (!destinationCity) return null;

  const summary = cheapestRouteSummary(options, origin);
  const showClear = Boolean(origin || options?.length || message);

  const clear = () => {
    setOrigin('');
    setOptions(null);
    setMessage('');
    setStatus('idle');
    setExpanded(false);
    autoFetchedFor.current = '';
    try { localStorage.removeItem(ORIGIN_STORAGE_KEY); } catch { /* private mode */ }
  };

  const toggle = () => {
    if (expanded) { setExpanded(false); return; }
    if (options?.length) { setExpanded(true); return; }
    if (origin.trim()) fetchRoutes(origin, { expand: true });
    else setExpanded(true);
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900">
          We plan how you get to {destinationCity}
          {summary && (
            <span className="truncate font-normal text-slate-500">{summary}</span>
          )}
          {status === 'loading' && !summary && (
            <span className="font-normal text-slate-400">checking routes…</span>
          )}
        </p>
        <form
          className="ml-auto flex items-center gap-2"
          onSubmit={(e) => { e.preventDefault(); fetchRoutes(origin, { expand: true }); }}
        >
          <label className="relative w-44 sm:w-52">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <CityAutocomplete
              value={origin}
              onChange={setOrigin}
              cities={cities}
              placeholder="From… e.g. Goa"
              ariaLabel={`Travelling to ${destinationCity} from`}
              inputClassName={inputClass}
            />
          </label>
          <button
            type="submit"
            disabled={status === 'loading' || !origin.trim()}
            className="h-11 shrink-0 rounded-full bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {status === 'loading' ? 'Finding…' : 'Find routes'}
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            aria-label={expanded ? 'Hide route options' : 'Show route options'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <ChevronDown className={`h-5 w-5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
          {showClear && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear route search"
              title="Clear"
              className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:rotate-90 motion-safe:group-hover:scale-110" />
            </button>
          )}
        </form>
      </div>

      {expanded && (
        <>
          {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}
          {!message && !options?.length && status !== 'loading' && (
            <p className="mt-3 text-sm text-slate-500">
              Add your starting city to see cheapest, fastest and fewest-change ways to {destinationCity}.
            </p>
          )}
          <RouteTickets options={options} date={date} />
        </>
      )}
    </div>
  );
}

// Idle homepage planner: expanded inline below the feature-card row
// from the "Ways to reach your stay" card (PromoCards owns the open
// state and scrolls this panel into view). Full From/To search with
// swap, Clear and Hide; tickets render inline below the form. When
// the Trip Fit search names a place, HomePage passes it (and the
// check-in date) as prefill so To/When are ready on open, and live
// updates land here if the planner is already open.
export function IdleRoutePlanner({ onHide, onDestinationChange, prefillCity = '', prefillDate = '' }) {
  const [from, setFrom] = useState(storedOrigin);
  const [to, setTo] = useState(prefillCity);
  const [cities, setCities] = useCities();
  const [options, setOptions] = useState(null);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  // Travel date drives live bus fares + every booking link: without
  // it the server priced/booked for today, wrong for a trip on the
  // 30th. Defaults to today (Asia/Kolkata), picked in the capsule.
  const [travelDate, setTravelDate] = useState(() => prefillDate || todayInKolkata());
  const [searchedDate, setSearchedDate] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const dateWrapRef = useRef(null);
  const datePanelRef = useRef(null);
  const [datePanelPos, setDatePanelPos] = useState(null);
  const fromInputRef = useRef(null);

  // The calendar is portalled to <body> with fixed positioning, same
  // as the city dropdown: inside the planner section it was trapped
  // in ancestor stacking contexts, so listing cards below painted
  // over it no matter its z-index.
  const updateDatePanelPos = useCallback(() => {
    const rect = dateWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(360, window.innerWidth - 48);
    // Right-aligned to the When segment, as the old absolute panel was.
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const below = window.innerHeight - rect.bottom - 14 - 12;
    const above = rect.top - 14 - 12;
    // Calendar is ~540px tall; flip above when it fits better there.
    if (below >= 540 || below >= above) {
      setDatePanelPos({ left, top: rect.bottom + 14, bottom: null, width, maxHeight: Math.max(below, 240) });
    } else {
      setDatePanelPos({ left, top: null, bottom: window.innerHeight - rect.top + 14, width, maxHeight: Math.max(above, 240) });
    }
  }, []);

  const toggleDate = () => {
    if (!dateOpen) updateDatePanelPos();
    setDateOpen((open) => !open);
  };

  useLayoutEffect(() => {
    if (!dateOpen) return undefined;
    window.addEventListener('scroll', updateDatePanelPos, true);
    window.addEventListener('resize', updateDatePanelPos);
    return () => {
      window.removeEventListener('scroll', updateDatePanelPos, true);
      window.removeEventListener('resize', updateDatePanelPos);
    };
  }, [dateOpen, updateDatePanelPos]);

  useEffect(() => {
    if (!dateOpen) return undefined;
    const onDoc = (e) => {
      if (!dateWrapRef.current?.contains(e.target) && !datePanelRef.current?.contains(e.target)) setDateOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setDateOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [dateOpen]);

  // Land the user ready to type; PromoCards handles the scrolling.
  useEffect(() => {
    fromInputRef.current?.focus({ preventScroll: true });
  }, []);

  // Trip Fit prefill, live while open: a newly specified destination
  // (or check-in date) replaces To/When, and any tickets searched
  // for the old destination are dropped so they cannot mislabel.
  // Clearing the trip only clears values still equal to the prefill,
  // so a manually typed destination survives. Manual edits are
  // otherwise untouched — this runs only when the prefill changes.
  const [lastPrefill, setLastPrefill] = useState({ city: prefillCity, date: prefillDate });
  if (lastPrefill.city !== prefillCity || lastPrefill.date !== prefillDate) {
    setLastPrefill({ city: prefillCity, date: prefillDate });
    if (prefillCity) setTo(prefillCity);
    else setTo((current) => (current === lastPrefill.city ? '' : current));
    if (prefillDate) setTravelDate(prefillDate);
    else setTravelDate((current) => (current === lastPrefill.date ? todayInKolkata() : current));
    setOptions(null);
    setMessage('');
    setSearchedDate('');
    setStatus('idle');
  }
  // The destination-stays row below belongs to the old searched
  // city once the prefill moves; tell HomePage after render.
  const prefillSeenRef = useRef(`${prefillCity}|${prefillDate}`);
  useEffect(() => {
    const key = `${prefillCity}|${prefillDate}`;
    if (prefillSeenRef.current === key) return;
    prefillSeenRef.current = key;
    onDestinationChange?.(null);
  }, [prefillCity, prefillDate, onDestinationChange]);

  const search = async () => {
    const fromValue = from.trim();
    const toValue = to.trim();
    if (!fromValue || !toValue) {
      setMessage('Add both cities to see route options.');
      return;
    }
    if (sameCity(fromValue, toValue)) {
      setOptions([]);
      setMessage('You are already there — pick a different destination.');
      onDestinationChange?.(null);
      return;
    }
    setStatus('loading');
    setMessage('');
    try {
      const { data } = await api.get('/routes', { params: { from: fromValue, to: toValue, date: travelDate } });
      setCities(data.data.cities || []);
      setOptions(data.data.options || []);
      setFrom(data.data.from);
      setTo(data.data.to);
      try { localStorage.setItem(ORIGIN_STORAGE_KEY, data.data.from); } catch { /* private mode */ }
      setStatus('done');
      setSearchedDate(travelDate);
      // Homepage swaps the need rails below for stays in this city.
      onDestinationChange?.({ city: data.data.to, date: travelDate });
      if (!data.data.options?.length) setMessage('No route suggestions for this pair yet.');
    } catch (err) {
      setOptions([]);
      onDestinationChange?.(null);
      setMessage(err.response?.data?.message || 'Could not load route suggestions right now.');
      setStatus('done');
    }
  };

  const clear = () => {
    setFrom('');
    setTo('');
    setOptions(null);
    setMessage('');
    setStatus('idle');
    setTravelDate(todayInKolkata());
    setSearchedDate('');
    setDateOpen(false);
    onDestinationChange?.(null);
    try { localStorage.removeItem(ORIGIN_STORAGE_KEY); } catch { /* private mode */ }
  };

  return (
    <section
      id="ways-to-reach-planner"
      aria-label="We plan how you get there"
      className="pt-14"
    >
      <div className="flex items-center gap-3 px-2">
        <img src="/emoji/route-map.webp" alt="" aria-hidden="true" className="h-12 w-12 shrink-0 object-contain" />
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
          We plan how you get there
        </h2>
        <button
          type="button"
          onClick={onHide}
          aria-label="Hide route planner"
          title="Hide"
          className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ChevronUp className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-2 mt-5">
      <form
        onSubmit={(e) => { e.preventDefault(); search(); }}
        className="rounded-3xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/5 lg:rounded-full"
      >
        <div className="relative grid grid-cols-1 items-center lg:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
          <label className="relative mx-[6px] my-[3px] flex min-w-0 cursor-text items-center gap-3 rounded-full px-5 py-3 transition-colors hover:bg-slate-50 focus-within:bg-slate-50">
            <MapPin className="h-6 w-6 shrink-0 text-slate-600" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-slate-900">From</span>
              <CityAutocomplete
                inputRef={fromInputRef}
                value={from}
                onChange={setFrom}
                cities={cities}
                placeholder="Where from?"
                ariaLabel="Travelling from"
                inputClassName="w-full bg-transparent text-base text-slate-700 outline-none placeholder:text-slate-500"
                panelOffsetX={-36} panelOffsetY={24}
              />
            </span>
          </label>
          <button
            type="button"
            onClick={() => { setFrom(to); setTo(from); }}
            aria-label="Swap from and to cities"
            title="Swap cities"
            className="z-10 mx-auto flex h-11 w-11 shrink-0 items-center justify-center self-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-900 hover:text-slate-900 motion-safe:duration-300 motion-safe:hover:rotate-180"
          >
            <ArrowLeftRight className="h-[22px] w-[22px] rotate-90 lg:rotate-0" strokeWidth={2} />
          </button>
          <label className="relative mx-[6px] my-[3px] flex min-w-0 cursor-text items-center gap-3 rounded-full px-5 py-3 transition-colors hover:bg-slate-50 focus-within:bg-slate-50">
            <MapPin className="h-6 w-6 shrink-0 text-slate-600" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-slate-900">To</span>
              <CityAutocomplete
                value={to}
                onChange={setTo}
                cities={cities}
                placeholder="Where are you going?"
                ariaLabel="Travelling to"
                inputClassName="w-full bg-transparent text-base text-slate-700 outline-none placeholder:text-slate-500"
                panelOffsetX={-36} panelOffsetY={24}
              />
            </span>
          </label>
          <div ref={dateWrapRef} className="relative">
            <button
              type="button"
              onClick={toggleDate}
              aria-expanded={dateOpen}
              aria-label="Travel date"
              className={`relative mx-[6px] my-[3px] flex w-[calc(100%-12px)] cursor-pointer items-center gap-3 rounded-full px-5 py-3 text-left transition-colors hover:bg-slate-50 ${dateOpen ? 'bg-slate-50' : ''}`}
            >
              <CalendarDays className="h-6 w-6 shrink-0 text-slate-600" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-900">When</span>
                <span className="block whitespace-nowrap text-base text-slate-700">
                  {travelDate === todayInKolkata()
                    ? 'Today'
                    : new Date(`${travelDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </span>
              </span>
            </button>
            {dateOpen && datePanelPos && createPortal(
              <div
                ref={datePanelRef}
                style={{
                  left: datePanelPos.left,
                  top: datePanelPos.top ?? undefined,
                  bottom: datePanelPos.bottom ?? undefined,
                  width: datePanelPos.width,
                  maxHeight: datePanelPos.maxHeight,
                }}
                className="fixed z-[9999] overflow-y-auto rounded-3xl"
              >
                <CalendarPicker
                  checkIn={travelDate}
                  target="travel"
                  singleLabel="Travel date"
                  onSelect={(value) => { setTravelDate(value); setDateOpen(false); }}
                />
              </div>,
              document.body,
            )}
          </div>
          <button
            type="submit"
            disabled={status === 'loading'}
            className="relative z-10 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-rose-500 px-6 py-3.5 text-base font-semibold text-white transition hover:bg-rose-600 disabled:opacity-60 lg:w-auto lg:-translate-x-[4px] lg:justify-self-start lg:rounded-full"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {status === 'loading' ? 'Finding…' : 'Find routes'}
          </button>
          {(from || to || options?.length || message) && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear route search"
              title="Clear"
              className="group mt-2 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-base font-semibold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900 lg:mx-auto lg:ml-2 lg:mt-0 lg:h-[52px] lg:w-[52px] lg:shrink-0 lg:self-center lg:rounded-full lg:px-0 lg:py-0 lg:-translate-x-[4px]"
            >
              <X className="h-5 w-5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:rotate-90 motion-safe:group-hover:scale-110" strokeWidth={2} />
            </button>
          )}
        </div>
      </form>
      </div>

      {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}
      <RouteTickets options={options} date={searchedDate} />
    </section>
  );
}

// Results-screen route section (replaces the promo cards once a
// Trip Fit search is submitted — cards are fresh-main-page only).
// Two states (Ivy): initially heading left + strip From box and
// Find routes right, no capsule. Once the user enters From and
// submits, the full homepage capsule appears below the heading —
// From | swap | To (prefilled with the Trip Fit destination,
// editable) | When (check-in date by default, editable) | Find
// routes + clear — with route results below it. Clear returns to
// the initial strip state. HomePage keys this by place+date, so a
// new Trip Fit search remounts it fresh.
export function ResultsRoutePlanner({ destinationCity = '', date = '' }) {
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState(destinationCity);
  const [cities, setCities] = useCities();
  const [options, setOptions] = useState(null);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  const [travelDate, setTravelDate] = useState(() => date || todayInKolkata());
  const [searchedDate, setSearchedDate] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const dateWrapRef = useRef(null);
  const datePanelRef = useRef(null);
  const [datePanelPos, setDatePanelPos] = useState(null);

  // Calendar portalled to <body>, same as the homepage planner:
  // inside the section it is trapped in ancestor stacking contexts.
  const updateDatePanelPos = useCallback(() => {
    const rect = dateWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(360, window.innerWidth - 48);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const below = window.innerHeight - rect.bottom - 14 - 12;
    const above = rect.top - 14 - 12;
    if (below >= 540 || below >= above) {
      setDatePanelPos({ left, top: rect.bottom + 14, bottom: null, width, maxHeight: Math.max(below, 240) });
    } else {
      setDatePanelPos({ left, top: null, bottom: window.innerHeight - rect.top + 14, width, maxHeight: Math.max(above, 240) });
    }
  }, []);

  const toggleDate = () => {
    if (!dateOpen) updateDatePanelPos();
    setDateOpen((open) => !open);
  };

  useLayoutEffect(() => {
    if (!dateOpen) return undefined;
    window.addEventListener('scroll', updateDatePanelPos, true);
    window.addEventListener('resize', updateDatePanelPos);
    return () => {
      window.removeEventListener('scroll', updateDatePanelPos, true);
      window.removeEventListener('resize', updateDatePanelPos);
    };
  }, [dateOpen, updateDatePanelPos]);

  useEffect(() => {
    if (!dateOpen) return undefined;
    const onDoc = (e) => {
      if (!dateWrapRef.current?.contains(e.target) && !datePanelRef.current?.contains(e.target)) setDateOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setDateOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [dateOpen]);

  const search = async () => {
    const fromValue = origin.trim();
    const toValue = destination.trim();
    if (!fromValue || !toValue) {
      setMessage(destinationCity
        ? 'Add your starting city to see route options.'
        : 'Add both cities to see route options.');
      return;
    }
    // From entered and submitted: reveal the full capsule.
    setRevealed(true);
    if (sameCity(fromValue, toValue)) {
      setOptions([]);
      setMessage(`You are already in ${toValue} — no route needed.`);
      return;
    }
    setStatus('loading');
    setMessage('');
    try {
      const { data } = await api.get('/routes', {
        params: { from: fromValue, to: toValue, date: travelDate },
      });
      setCities(data.data.cities || []);
      setOptions(data.data.options || []);
      setOrigin(data.data.from);
      setDestination(data.data.to);
      try { localStorage.setItem(ORIGIN_STORAGE_KEY, data.data.from); } catch { /* private mode */ }
      setStatus('done');
      setSearchedDate(travelDate);
      if (!data.data.options?.length) setMessage('No route suggestions for this pair yet.');
    } catch (err) {
      setOptions([]);
      setMessage(err.response?.data?.message || 'Could not load route suggestions right now.');
      setStatus('done');
    }
  };

  // Clear returns to the initial strip state: capsule and tickets
  // hide, origin wipes, destination/check-in reset to the trip's.
  const clear = () => {
    setRevealed(false);
    setOrigin('');
    setDestination(destinationCity);
    setOptions(null);
    setMessage('');
    setStatus('idle');
    setTravelDate(date || todayInKolkata());
    setSearchedDate('');
    setDateOpen(false);
    try { localStorage.removeItem(ORIGIN_STORAGE_KEY); } catch { /* private mode */ }
  };

  const dateLabel = new Date(`${travelDate}T00:00:00`)
    .toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <section aria-label="We plan how you get there" className="pt-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 px-2">
        <div className="flex min-w-0 items-center gap-3">
          <img src="/emoji/route-map.webp" alt="" aria-hidden="true" className="h-12 w-12 shrink-0 object-contain" />
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
              We plan how you get {destinationCity ? `to ${destinationCity}` : 'there'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Travelling {dateLabel} — fares &amp; booking links are for this date
            </p>
          </div>
        </div>
        {!revealed && (
          <form
            className="flex w-full flex-nowrap items-center gap-2 sm:ml-auto sm:w-auto sm:flex-wrap"
            onSubmit={(e) => { e.preventDefault(); search(); }}
          >
            <label className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <CityAutocomplete
                value={origin}
                onChange={setOrigin}
                cities={cities}
                placeholder="From… e.g. Goa"
                ariaLabel="Travelling from"
                inputClassName={inputClass}
              />
            </label>
            {!destinationCity && (
              <label className="relative w-44 sm:w-52">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <CityAutocomplete
                  value={destination}
                  onChange={setDestination}
                  cities={cities}
                  placeholder="To… e.g. Goa"
                  ariaLabel="Travelling to"
                  inputClassName={inputClass}
                />
              </label>
            )}
            <button
              type="submit"
              disabled={status === 'loading' || !origin.trim() || (!destinationCity && !destination.trim())}
              className="h-11 shrink-0 rounded-full bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {status === 'loading' ? 'Finding…' : 'Find routes'}
            </button>
            {(origin || message) ? (
              <button
                type="button"
                onClick={clear}
                aria-label="Clear route search"
                title="Clear"
                className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:rotate-90 motion-safe:group-hover:scale-110" />
              </button>
            ) : null}
          </form>
        )}
      </div>

      {revealed && (
      <div className="mx-2 mt-5">
        <form
          onSubmit={(e) => { e.preventDefault(); search(); }}
          className="relative rounded-3xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/5 lg:rounded-full"
        >
          <div className="relative grid grid-cols-1 items-center lg:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
            <label className="relative mx-[6px] my-[3px] flex min-w-0 cursor-text items-center gap-3 rounded-full px-5 py-3 transition-colors hover:bg-slate-50 focus-within:bg-slate-50">
              <MapPin className="h-6 w-6 shrink-0 text-slate-600" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-slate-900">From</span>
                <CityAutocomplete
                  value={origin}
                  onChange={setOrigin}
                  cities={cities}
                  placeholder="Where from?"
                  ariaLabel="Travelling from"
                  inputClassName="w-full bg-transparent text-base text-slate-700 outline-none placeholder:text-slate-500"
                  panelOffsetX={-36} panelOffsetY={24}
                />
              </span>
              <span aria-hidden="true" className="absolute bottom-0 left-5 right-5 h-px bg-slate-200 lg:hidden" />
            </label>
            <button
              type="button"
              onClick={() => { setOrigin(destination); setDestination(origin); }}
              aria-label="Swap from and to cities"
              title="Swap cities"
              className="absolute right-5 top-[54px] z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-900 hover:text-slate-900 motion-safe:duration-300 motion-safe:hover:rotate-180 lg:static lg:mx-auto lg:self-center"
            >
              <ArrowLeftRight className="h-[22px] w-[22px] rotate-90 lg:rotate-0" strokeWidth={2} />
            </button>
            <label className="relative mx-[6px] my-[3px] flex min-w-0 cursor-text items-center gap-3 rounded-full px-5 py-3 transition-colors hover:bg-slate-50 focus-within:bg-slate-50">
              <MapPin className="h-6 w-6 shrink-0 text-slate-600" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-slate-900">To</span>
                <CityAutocomplete
                  value={destination}
                  onChange={setDestination}
                  cities={cities}
                  placeholder="Where are you going?"
                  ariaLabel="Travelling to"
                  inputClassName="w-full bg-transparent text-base text-slate-700 outline-none placeholder:text-slate-500"
                  panelOffsetX={-36} panelOffsetY={24}
                />
              </span>
              <span aria-hidden="true" className="absolute bottom-0 left-5 right-5 h-px bg-slate-200 lg:hidden" />
            </label>
            <div ref={dateWrapRef} className="relative">
              <button
                type="button"
                onClick={toggleDate}
                aria-expanded={dateOpen}
                aria-label="Travel date"
                className={`relative mx-[6px] my-[3px] flex w-[calc(100%-12px)] cursor-pointer items-center gap-3 rounded-full px-5 py-3 text-left transition-colors hover:bg-slate-50 ${dateOpen ? 'bg-slate-50' : ''}`}
              >
                <CalendarDays className="h-6 w-6 shrink-0 text-slate-600" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-900">When</span>
                  <span className="block whitespace-nowrap text-base text-slate-700">
                    {travelDate === todayInKolkata()
                      ? 'Today'
                      : new Date(`${travelDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </span>
                </span>
                <span aria-hidden="true" className="absolute bottom-0 left-5 right-5 h-px bg-slate-200 lg:hidden" />
              </button>
              {dateOpen && datePanelPos && createPortal(
                <div
                  ref={datePanelRef}
                  style={{
                    left: datePanelPos.left,
                    top: datePanelPos.top ?? undefined,
                    bottom: datePanelPos.bottom ?? undefined,
                    width: datePanelPos.width,
                    maxHeight: datePanelPos.maxHeight,
                  }}
                  className="fixed z-[9999] overflow-y-auto rounded-3xl"
                >
                  <CalendarPicker
                    checkIn={travelDate}
                    target="travel"
                    singleLabel="Travel date"
                    onSelect={(value) => { setTravelDate(value); setDateOpen(false); }}
                  />
                </div>,
                document.body,
              )}
            </div>
            <button
              type="submit"
              disabled={status === 'loading'}
              className="relative z-10 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-rose-500 px-6 py-3.5 text-base font-semibold text-white transition hover:bg-rose-600 disabled:opacity-60 lg:w-auto lg:-translate-x-[4px] lg:justify-self-start lg:rounded-full"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              {status === 'loading' ? 'Finding…' : 'Find routes'}
            </button>
            <button
              type="button"
              onClick={clear}
              aria-label="Clear route search"
              title="Clear"
              className="group mt-2 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-base font-semibold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900 lg:mx-auto lg:ml-2 lg:mt-0 lg:h-[52px] lg:w-[52px] lg:shrink-0 lg:self-center lg:rounded-full lg:px-0 lg:py-0 lg:-translate-x-[4px]"
            >
              <X className="h-5 w-5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:rotate-90 motion-safe:group-hover:scale-110" strokeWidth={2} />
              <span className="lg:hidden">Clear</span>
            </button>
          </div>
        </form>
      </div>
      )}

      {message && <p className="mt-3 px-2 text-sm text-slate-600">{message}</p>}
      {revealed && <RouteTickets options={options} date={searchedDate} />}
    </section>
  );
}
