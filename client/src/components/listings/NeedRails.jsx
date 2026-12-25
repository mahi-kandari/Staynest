import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import ListingCard from './ListingCard';
import { buildNeedRails, selectNeedRails } from '../../utils/tripFit';

// Horizontal rails, organised by trip need instead of only by
// destination. Tapping a rail heading runs that rail's Trip Fit query.
const NeedRail = ({ rail, onApplyQuery, bookingContext }) => {
  const scrollerRef = useRef(null);

  const scrollBy = (direction) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollBy({ left: direction * scroller.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section aria-label={rail.title}>
      {/* Heading-to-cards mb-3 matches the stays grid heading. */}
      <div className="mb-3 flex items-end justify-between gap-4">
        {onApplyQuery ? (
          <button
            type="button"
            onClick={() => onApplyQuery(rail.query)}
            className="group text-left"
            title={`Find stays like this: ${rail.query}`}
          >
            <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 group-hover:underline sm:text-2xl">
              {rail.title}
              <Sparkles className="h-4 w-4 text-rose-500 opacity-0 transition group-hover:opacity-100" />
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">{rail.subtitle}</p>
          </button>
        ) : (
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{rail.title}</h2>
            {rail.subtitle && <p className="mt-0.5 text-sm text-slate-500">{rail.subtitle}</p>}
          </div>
        )}
        <div className="hidden shrink-0 gap-2 sm:flex">
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            aria-label={`Scroll ${rail.title} back`}
            className="rounded-full border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-slate-400 hover:text-slate-900"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(1)}
            aria-label={`Scroll ${rail.title} forward`}
            className="rounded-full border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-slate-400 hover:text-slate-900"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      {/* No negative margins: first card aligns exactly with the heading */}
      <div
        ref={scrollerRef}
        className="no-scrollbar flex snap-x items-stretch gap-4 overflow-x-auto"
      >
        {rail.listings.map((listing) => (
          // flex-none + exact width/basis/max-width + min-w-0: without
          // min-w-0 a flex item's automatic minimum size is its content's
          // min-content, so a long nowrap title (e.g. "Wellness Hotel in
          // Tapovan, Rishikesh") forced that card wider than its basis
          // and broke the uniform rail. Now every card is identical.
          <div
            key={listing._id}
            className="h-full w-[calc((100%-1rem)/2)] min-w-0 max-w-[calc((100%-1rem)/2)] flex-none basis-[calc((100%-1rem)/2)] snap-start sm:w-[calc((100%-2rem)/3)] sm:max-w-[calc((100%-2rem)/3)] sm:basis-[calc((100%-2rem)/3)] md:w-[calc((100%-3rem)/4)] md:max-w-[calc((100%-3rem)/4)] md:basis-[calc((100%-3rem)/4)] lg:w-[calc((100%-4rem)/5)] lg:max-w-[calc((100%-4rem)/5)] lg:basis-[calc((100%-4rem)/5)] xl:w-[calc((100%-5rem)/6)] xl:max-w-[calc((100%-5rem)/6)] xl:basis-[calc((100%-5rem)/6)]"
          >
            <ListingCard listing={listing} bookingContext={bookingContext} />
          </div>
        ))}
      </div>
    </section>
  );
};

// Only 3 of the 5 need rails show at a time, picked from the user's
// recommendation preferences (see selectNeedRails in utils/tripFit).
const NeedRails = ({ listings, onApplyQuery, userKey, tripNeeds, preferenceCounts }) => {
  const rails = selectNeedRails(buildNeedRails(listings), {
    userKey,
    tripNeeds,
    preferenceCounts,
    limit: 3,
  });
  if (!rails.length) return null;
  return (
    // Rail-to-rail gap = 15px, matching the stays grid's gap-y-[15px]:
    // one listing-row spacing across the whole homepage.
    <div className="flex flex-col gap-[15px]">
      {rails.map((rail) => (
        <NeedRail key={rail.id} rail={rail} onApplyQuery={onApplyQuery} />
      ))}
    </div>
  );
};

export default NeedRails;

// Route destination rail: once the homepage route planner finds a
// way to a city, the need rails below it give way to stays in that
// city only. Route cities are regions sometimes (Goa = Candolim /
// Morjim listings), so match city/state/address against aliases.
// No stays there yet: say so honestly and slide stays across India
// instead, labelled as the fallback it is.
const CITY_ALIASES = {
  goa: ['goa', 'candolim', 'morjim'],
  delhi: ['delhi'],
  bengaluru: ['bengaluru', 'bangalore'],
  rishikesh: ['rishikesh', 'tapovan'],
  manali: ['manali'],
  alleppey: ['alleppey', 'alappuzha'],
};
const listingPlaceText = (listing) => [
  listing.location?.city, listing.city, listing.location?.state,
  listing.state, listing.location?.address, listing.address,
].filter(Boolean).join(' ').toLowerCase();

export const DestinationStays = ({ city, date, listings }) => {
  const aliases = CITY_ALIASES[city.trim().toLowerCase()] || [city.trim().toLowerCase()];
  const inCity = listings
    .filter((listing) => aliases.some((alias) => listingPlaceText(listing).includes(alias)))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0));
  const dateLabel = date
    ? new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : '';
  const rail = inCity.length
    ? {
      id: 'route-destination',
      title: `Your stay in ${city}`,
      subtitle: `Places in ${city}${dateLabel ? ` · arriving ${dateLabel}` : ''}`,
      listings: inCity,
    }
    : {
      id: 'route-destination',
      title: `Your stay in ${city}`,
      subtitle: `No stays in ${city} yet — places across India meanwhile`,
      listings: [...listings].sort((a, b) => (b.rating || 0) - (a.rating || 0)),
    };
  if (!rail.listings.length) return null;
  return <NeedRail rail={rail} bookingContext={date ? { checkIn: date } : undefined} />;
};
