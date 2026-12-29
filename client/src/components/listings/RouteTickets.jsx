import { useState } from 'react';
import { Bus, TrainFront, Plane, Car, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';

const CITY_CODES = {
  Chandigarh: 'CHD', Delhi: 'DEL', Jaipur: 'JAI', Udaipur: 'UDR', Manali: 'MNL',
  Goa: 'GOI', Mumbai: 'BOM', Bengaluru: 'BLR', Rishikesh: 'RSH', Haridwar: 'HDR',
  Dehradun: 'DDN', Mussoorie: 'MUS', Nainital: 'NTL', Haldwani: 'HDW', Kochi: 'COK',
  Alleppey: 'ALP', Kumarakom: 'KUM', Lonavala: 'LNL', Pune: 'PNQ', Agra: 'AGR',
  Varanasi: 'VNS', Kolkata: 'CCU', Chennai: 'MAA', Hyderabad: 'HYD', Ahmedabad: 'AMD',
  Jodhpur: 'JDH', Amritsar: 'ATQ', Shimla: 'SML', Dharamshala: 'DHM',
};
const cityCode = (city) => CITY_CODES[city] || city.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();

const MODE_ICONS = { bus: Bus, train: TrainFront, flight: Plane, drive: Car };
const MODE_LABELS = { bus: 'Bus', train: 'Train', flight: 'Flight', drive: 'Drive / cab' };
const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

function Badge({ children, tone = 'slate', small = false }) {
  const tones = {
    rose: 'text-rose-600',
    green: 'text-green-700',
    dark: 'text-slate-900',
    slate: 'text-slate-600',
  };
  return (
    <span className={`font-semibold leading-tight ${small ? 'text-xs' : 'text-[13px]'} ${tones[tone]}`}>
      {children}
    </span>
  );
}

function optionBadges(option) {
  const priceBadge = option.priceType === 'live'
    ? { label: 'Live fare', tone: 'green', small: true }
    : option.priceType === 'mixed'
      ? { label: 'Part live', tone: 'green', small: true }
      : { label: 'Estimate', tone: 'slate', small: true };
  const headline = option.labels?.[0];
  const badges = headline
    ? [{ label: headline, tone: headline === 'Cheapest' ? 'rose' : 'dark' }, priceBadge]
    : [priceBadge];
  return badges.slice(0, 2);
}

function ModeSequence({ legs }) {
  return (
    <span className="flex items-center gap-1" aria-label={legs.map((l) => MODE_LABELS[l.mode]).join(', then ')}>
      {legs.map((leg, i) => {
        const Icon = MODE_ICONS[leg.mode] || Bus;
        return (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-slate-400" aria-hidden="true">+</span>}
            <Icon className="h-6 w-6 text-slate-900" strokeWidth={1.6} aria-hidden="true" />
          </span>
        );
      })}
    </span>
  );
}

// The summary row describes the option itself — endpoints live once in
// the container title, so rows read "Direct bus", "Flight via Delhi".
function optionLabel(option) {
  const via = option.chain.slice(1, -1);
  const modes = [...new Set(option.legs.map((l) => MODE_LABELS[l.mode] || 'Bus'))];
  const modeText = modes.join(' + ');
  if (!via.length) return `Direct ${modeText.toLowerCase()}`;
  return `${modeText} via ${via.join(', ')}`;
}

// Journey line shown when a row expands: source dot — dotted line —
// mode icon — via city — destination dot, like the earlier tickets.
function JourneyLine({ option }) {
  const { chain, legs } = option;
  const dash = <span className="mt-[11px] min-w-1 flex-1 border-t border-dashed border-slate-400 sm:min-w-2" />;
  const arrow = (
    <span className="mt-[5px] hidden shrink-0 items-center bg-slate-50 px-[2px] text-slate-500 sm:flex">
      <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
    </span>
  );
  return (
    <div className="mx-auto flex w-full items-start px-0 pb-4 pt-7 sm:w-[82%] sm:px-2 sm:pt-9" aria-hidden="true">
      {chain.map((city, i) => {
        const endpoint = i === 0 || i === chain.length - 1;
        const leg = legs[i];
        const Icon = leg ? (MODE_ICONS[leg.mode] || Bus) : null;
        return (
          <span key={i} className="contents">
            <span className={`flex shrink-0 flex-col items-center gap-2 px-1 text-center ${endpoint ? 'w-11 sm:w-14' : 'min-w-10 sm:min-w-16'}`} title={city}>
              <span className={endpoint
                ? 'mt-[7px] h-2.5 w-2.5 rounded-full bg-slate-900'
                : 'mt-[8px] h-2 w-2 rounded-full border-2 border-slate-400 bg-white'}
              />
              <span className={endpoint
                ? 'text-base font-semibold sm:text-[19px] leading-tight tracking-wide text-slate-900'
                : 'whitespace-nowrap text-xs font-medium sm:text-[13px] leading-tight text-slate-600'}
              >
                {endpoint ? cityCode(city) : city}
              </span>
            </span>
            {leg && (
              <span className="mx-1 flex min-w-0 flex-1 items-start sm:mx-2">
                {dash}{arrow}{dash}
                <span className="flex shrink-0 items-center justify-center bg-slate-50 px-[2px] text-slate-900">
                  <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.6} />
                </span>
                {dash}{arrow}{dash}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

// Google-Flights-style route rows: one bordered container, route title
// once at top centre, hairline dividers, symmetric columns — modes |
// option label | duration centred | badges | price | chevron.
// Expanding a row reveals the journey line and its legs with booking
// links. Shared by homepage planner, results/Trips strip and the
// listing page.
export default function RouteTickets({ options, date = '' }) {
  // First (cheapest) row open by default; a new search resets it
  // because the stored options reference no longer matches.
  const [selection, setSelection] = useState({ options: null, index: 0 });
  const expanded = selection.options === options ? selection.index : 0;
  const setExpanded = (index) => setSelection({ options, index });

  if (!options?.length) return null;
  const titleFrom = options[0].chain[0];
  const titleTo = options[0].chain[options[0].chain.length - 1];
  return (
      <div className="mt-4 overflow-hidden rounded-xl border border-slate-300 bg-white">
        <div className="border-b border-slate-200 px-5 py-4 text-center">
          <h3 className="text-[21px] font-semibold leading-tight tracking-tight text-slate-900">
            {titleFrom} <span className="font-normal text-slate-500">→</span> {titleTo}
          </h3>
          {date && (
            <p className="mt-1 text-[13px] text-slate-500">
              Travelling {new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} — fares &amp; booking links are for this date
            </p>
          )}
        </div>
        {options.map((option, i) => {
          const open = expanded === i;
          return (
            <article key={i} className={i > 0 ? 'border-t border-slate-200' : ''}>
              <button
                type="button"
                onClick={() => setExpanded(open ? -1 : i)}
                aria-expanded={open}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 md:grid-cols-[7.5rem_minmax(0,1fr)_8rem_10rem_11rem_2rem] md:gap-x-6"
              >
                <ModeSequence legs={option.legs} />

                <span className="min-w-0 break-words text-[15px] sm:truncate sm:text-[17px] font-semibold leading-tight tracking-tight text-slate-900">
                  {optionLabel(option)}
                </span>

                <span className="hidden pl-6 text-left md:block">
                  <span className="block whitespace-nowrap text-[15px] font-medium tabular-nums text-slate-900">
                    ~{option.totalDurationHrs} hrs
                  </span>
                  <span className="mt-0.5 block text-[13px] text-slate-600">
                    {option.changes === 0 ? 'Direct' : `${option.changes} change${option.changes > 1 ? 's' : ''}`}
                  </span>
                </span>

                <span className="hidden flex-col items-start justify-center gap-1 md:flex">
                  {optionBadges(option).map((badge) => (
                    <Badge key={badge.label} tone={badge.tone} small={badge.small}>{badge.label}</Badge>
                  ))}
                </span>

                <span className="text-right">
                  <span className="block whitespace-nowrap text-lg font-bold tracking-tight text-slate-900">
                    {inr(option.totalCostInr[0])}
                    <span className="text-[13px] font-medium text-slate-600">–{inr(option.totalCostInr[1])}</span>
                  </span>
                  <span className="mt-0.5 block whitespace-nowrap text-xs tabular-nums text-slate-600 md:hidden">
                    ~{option.totalDurationHrs} hrs · {option.changes === 0 ? 'Direct' : `${option.changes} change${option.changes > 1 ? 's' : ''}`}
                  </span>
                </span>

                <ChevronDown
                  className={`hidden h-5 w-5 justify-self-end text-slate-600 transition-transform md:block ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {open && (
                <div className="border-t border-slate-300 bg-slate-50 px-5 pb-4 shadow-[inset_0_3px_10px_rgba(15,23,42,0.07)]">
                  <JourneyLine option={option} />
                  <ul className="mt-4 divide-y divide-slate-200">
                    {option.legs.map((leg, j) => {
                      const Icon = MODE_ICONS[leg.mode] || Bus;
                      return (
                        <li
                          key={j}
                          className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto_2.25rem] items-center gap-x-3 py-4 sm:gap-x-5 md:grid-cols-[2.75rem_minmax(0,1fr)_8rem_10rem_2.25rem] md:gap-x-12"
                          title={leg.note}
                        >
                          <span
                            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-900"
                            role="img"
                            aria-label={MODE_LABELS[leg.mode]}
                            title={MODE_LABELS[leg.mode]}
                          >
                            <Icon className="h-6 w-6" strokeWidth={1.6} />
                          </span>
                          <span className="min-w-0 break-words text-[15px] font-semibold leading-6 text-slate-900 sm:truncate sm:text-base">
                            {leg.from} <span className="font-normal text-slate-500">→</span> {leg.to}
                          </span>
                          <span className="text-left md:pl-6">
                            <span className="block whitespace-nowrap text-[13px] font-medium leading-6 tabular-nums sm:text-sm md:text-base text-slate-900">
                              {leg.durationHrs[0]}–{leg.durationHrs[1]} hrs
                            </span>
                          </span>
                          <span className="hidden text-[15px] leading-6 text-slate-600 md:block">
                            {leg.bookingProvider ? `Book on ${leg.bookingProvider}` : ''}
                          </span>
                          <a
                            href={leg.bookingUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Book ${MODE_LABELS[leg.mode]} ${leg.from} to ${leg.to}${leg.bookingProvider ? ` on ${leg.bookingProvider}` : ''}`}
                            title="Book"
                            className="flex h-9 w-9 items-center justify-center justify-self-end rounded-lg border-[1.5px] border-slate-900 bg-white text-slate-900 transition-colors hover:bg-slate-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
                          >
                            <ExternalLink className="h-[18px] w-[18px]" strokeWidth={2.5} aria-hidden="true" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </article>
          );
        })}
      </div>
  );
}
