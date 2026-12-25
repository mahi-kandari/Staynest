import { useEffect, useState } from 'react';
import { ArrowLeftRight, MapPin, Route, X } from 'lucide-react';
import api from '../../api/axios';
import RouteTickets from './RouteTickets';
const ORIGIN_STORAGE_KEY = 'staynest:origin-city';

// Homepage secondary feature, directly below the promo cards:
// "Already know where? Plan how to get there." Slim white panel in the
// promo-card language (rounded-[28px], soft shadow, slate + minimal
// rose) so it sits under Trip Fit without disturbing the first screen.
// Collapsed height is just heading + one form row; tickets expand
// inline only after a search.
export default function HomeRoutePlanner({ suggestedDestination = '', date = '' }) {
  const [from, setFrom] = useState(() => localStorage.getItem(ORIGIN_STORAGE_KEY) || '');
  const [to, setTo] = useState(suggestedDestination || '');
  const [cities, setCities] = useState([]);
  const [options, setOptions] = useState(null);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  // "To" prefills from the Trip Fit place; manual edits stand until
  // that suggested place itself changes.
  const [lastSuggested, setLastSuggested] = useState(suggestedDestination);

  // Render-phase adjustment (same pattern as HomePage): a new Trip Fit
  // place refills "To" and re-arms prefill after a manual edit/clear.
  if (lastSuggested !== suggestedDestination) {
    setLastSuggested(suggestedDestination);
    if (suggestedDestination) setTo(suggestedDestination);
  }

  useEffect(() => {
    let cancelled = false;
    api.get('/routes/cities')
      .then(({ data }) => { if (!cancelled) setCities(data.data.cities || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const search = async () => {
    const fromValue = from.trim();
    const toValue = to.trim();
    if (!fromValue || !toValue) {
      setMessage('Add both cities to see route options.');
      return;
    }
    if (fromValue.toLowerCase() === toValue.toLowerCase()) {
      setOptions([]);
      setMessage('You are already there — pick a different destination.');
      return;
    }
    setStatus('loading'); setMessage('');
    try {
      const { data } = await api.get('/routes', {
        params: { from: fromValue, to: toValue, ...(date ? { date } : {}) },
      });
      setCities(data.data.cities || []);
      setOptions(data.data.options || []);
      setFrom(data.data.from);
      setTo(data.data.to);
      localStorage.setItem(ORIGIN_STORAGE_KEY, data.data.from);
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
    setFrom('');
    setTo('');
    setOptions(null);
    setMessage('');
    setStatus('idle');
    localStorage.removeItem(ORIGIN_STORAGE_KEY);
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const showClear = Boolean(from || to || options?.length || message);
  const inputClass = 'h-11 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200';

  return (
    <section
      aria-label="Ways to reach"
      className="rounded-[28px] bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.08)] ring-1 ring-slate-100 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
          <Route className="h-5 w-5 text-rose-500" aria-hidden="true" />
          Ways to reach
        </h2>
        <p className="text-sm text-slate-500">
          Already know where? Plan how to get there — cheapest, fastest, fewest changes.
        </p>
      </div>

      <form
        className="mt-4 flex flex-col gap-2 md:flex-row md:items-center"
        onSubmit={(e) => { e.preventDefault(); search(); }}
      >
        <label className="relative flex-1">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            list="staynest-route-cities"
            placeholder="From… e.g. Chandigarh"
            aria-label="Travelling from"
            className={inputClass}
          />
        </label>
        <button
          type="button"
          onClick={swap}
          aria-label="Swap from and to cities"
          title="Swap cities"
          className="mx-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-300 text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-900"
        >
          <ArrowLeftRight className="h-4 w-4 rotate-90 md:rotate-0" />
        </button>
        <label className="relative flex-1">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rose-500" />
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            list="staynest-route-cities"
            placeholder="To… e.g. Udaipur"
            aria-label="Travelling to"
            className={inputClass}
          />
        </label>
        <datalist id="staynest-route-cities">
          {cities.map((c) => <option key={c} value={c} />)}
        </datalist>
        <button
          type="submit"
          disabled={status === 'loading'}
          className="h-11 shrink-0 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
        >
          {status === 'loading' ? 'Finding…' : 'Find routes'}
        </button>
        {showClear && (
          <button
            type="button"
            onClick={clear}
            className="flex h-11 shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900"
          >
            <X className="h-4 w-4" /> Clear
          </button>
        )}
      </form>

      {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}

      <RouteTickets options={options} />
    </section>
  );
}
