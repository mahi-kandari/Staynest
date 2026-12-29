import { useEffect, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import api from '../../api/axios';
import RouteTickets from './RouteTickets';
import { CityAutocomplete } from './RoutePlanner';

const ORIGIN_STORAGE_KEY = 'staynest:origin-city';

export default function WaysToReach({ destinationCity, checkIn }) {
  const [origin, setOrigin] = useState(() => localStorage.getItem(ORIGIN_STORAGE_KEY) || '');
  const [cities, setCities] = useState([]);
  const [options, setOptions] = useState(null);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');

  const search = async (from) => {
    const value = (from ?? origin).trim();
    if (!value || !destinationCity) return;
    setStatus('loading'); setMessage('');
    try {
      const { data } = await api.get('/routes', {
        params: { from: value, to: destinationCity, ...(checkIn ? { date: checkIn } : {}) },
      });
      setCities(data.data.cities || []);
      setOptions(data.data.options || []);
      localStorage.setItem(ORIGIN_STORAGE_KEY, data.data.from);
      setOrigin(data.data.from);
      setStatus('done');
      if (!data.data.options?.length) setMessage('No route suggestions for this pair yet.');
    } catch (err) {
      setOptions([]);
      setCities(err.response?.data?.cities || cities);
      setMessage(err.response?.data?.message || 'Could not load route suggestions right now.');
      setStatus('done');
    }
  };

  const clear = () => {
    setOrigin('');
    setOptions(null);
    setMessage('');
    setStatus('idle');
    localStorage.removeItem(ORIGIN_STORAGE_KEY);
  };

  useEffect(() => {
    if (origin && destinationCity) search(origin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinationCity]);

  // City suggestions up front, so the dropdown works before first search.
  useEffect(() => {
    let cancelled = false;
    api.get('/routes/cities')
      .then(({ data }) => { if (!cancelled) setCities(data.data.cities || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!destinationCity) return null;

  const showClear = Boolean(origin || options?.length || message);

  return (
    <section className="border-t border-slate-200 pb-8 pt-14" aria-label={`We plan how you get to ${destinationCity}`}>
      <h2 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
        <img src="/emoji/route-map.webp" alt="" aria-hidden="true" className="h-12 w-12 shrink-0 object-contain" />
        We plan how you get to {destinationCity}
      </h2>
      <div className="mx-2 mt-4 max-w-2xl">
      <form
        className="rounded-3xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/5 md:rounded-full"
        onSubmit={(e) => { e.preventDefault(); search(); }}
      >
        <div className="relative grid grid-cols-1 items-center md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="relative mx-[6px] my-[3px] flex cursor-text items-center gap-3 rounded-full px-5 py-3 transition-colors hover:bg-slate-50 focus-within:bg-slate-50">
            <MapPin className="h-6 w-6 shrink-0 text-slate-600" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-slate-900">From</span>
              <CityAutocomplete
                value={origin}
                onChange={setOrigin}
                cities={cities}
                placeholder="Where from? e.g. Chandigarh"
                ariaLabel="Travelling from"
                inputClassName="w-full bg-transparent text-base text-slate-700 outline-none placeholder:text-slate-500"
                panelOffsetX={-36} panelOffsetY={24}
              />
            </span>
          </label>
          <button type="submit" disabled={status === 'loading'}
            className="relative z-10 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-rose-500 px-6 py-3.5 text-base font-semibold text-white transition hover:bg-rose-600 disabled:opacity-60 md:w-auto md:-translate-x-[4px] md:justify-self-start md:rounded-full">
            <Search className="h-4 w-4" aria-hidden="true" />
            {status === 'loading' ? 'Finding…' : 'Find routes'}
          </button>
          {showClear && (
            <button type="button" onClick={clear} aria-label="Clear route search" title="Clear"
              className="group mt-2 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-base font-semibold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900 md:mx-auto md:ml-2 md:mt-0 md:h-[52px] md:w-[52px] md:shrink-0 md:self-center md:rounded-full md:px-0 md:py-0 md:-translate-x-[4px]">
              <X className="h-5 w-5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:rotate-90 motion-safe:group-hover:scale-110" strokeWidth={2} />
              <span className="md:hidden">Clear</span>
            </button>
          )}
        </div>
      </form>
      </div>

      {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}

      <RouteTickets options={options} date={checkIn || ''} />
    </section>
  );
}
