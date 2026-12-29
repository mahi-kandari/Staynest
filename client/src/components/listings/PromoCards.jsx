import React, { useEffect, useRef, useState } from 'react';
import { IdleRoutePlanner } from './RoutePlanner';

// Promo row (fresh main page only — the Trip Fit results screen
// replaces these with the route heading row): three wide white
// cards with 3D clay emoji icons,
// a semibold headline and a pale pill button. The first explores
// every stay, the second is Trip Fit, and the third is Staynest's
// second feature, Ways to reach, given equal billing instead of a
// text link. The routes button expands the full From/To route
// planner inline below the row and scrolls it into view;
// Hide/Clear live in the planner.
const PromoCards = ({ onBrowseAll, onApplyQuery, onRouteDestination }) => {
  const [plannerOpen, setPlannerOpen] = useState(false);
  const plannerRef = useRef(null);

  useEffect(() => {
    if (!plannerOpen) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    plannerRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }, [plannerOpen]);

  const cards = [
    {
      id: 'explore',
      icon: '/emoji/deckchair.webp',
      headline: 'Explore stays across India',
      button: 'Browse homes',
      onClick: onBrowseAll,
    },
    {
      id: 'trip-fit',
      icon: '/emoji/cabin.webp',
      headline: 'Stays that fit your trip',
      button: 'Find your fit',
      onClick: () => onApplyQuery?.(
        'A workation in the hills with fast wifi and a proper desk, somewhere quiet.',
      ),
    },
    {
      id: 'routes',
      icon: '/emoji/route-bus.webp',
      headline: 'We plan how you get there',
      button: plannerOpen ? 'Hide planner' : 'Plan my route',
      onClick: () => { if (plannerOpen) onRouteDestination?.(null); setPlannerOpen((open) => !open); },
      expanded: plannerOpen,
    },
  ];

  return (
    <section aria-label="Ways to explore">
      <div className="grid grid-cols-1 gap-3 min-[900px]:grid-cols-3 sm:gap-4">
        {cards.map((card) => (
          <div
            key={card.id}
            className="flex items-center gap-3 rounded-[24px] bg-white p-3.5 shadow-[0_2px_16px_rgba(0,0,0,0.08)] ring-1 ring-slate-100 sm:gap-5 sm:rounded-[28px] sm:p-5"
          >
            <img
              src={card.icon}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="h-12 w-12 shrink-0 bg-white object-contain sm:h-20 sm:w-20 lg:h-24 lg:w-24"
            />
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold leading-snug tracking-tight text-slate-900 sm:text-lg">
                {card.headline}
              </h3>
              <button
                type="button"
                onClick={card.onClick}
                aria-expanded={card.expanded}
                aria-controls={card.id === 'routes' ? 'ways-to-reach-planner' : undefined}
                className="mt-2 min-h-10 rounded-full bg-slate-100 px-3.5 py-2 text-[13px] font-semibold text-slate-800 transition hover:bg-rose-50 hover:text-rose-600 sm:mt-3 sm:min-h-11 sm:px-4 sm:py-2.5 sm:text-sm"
              >
                {card.button}
              </button>
            </div>
          </div>
        ))}
      </div>

      {plannerOpen && (
        <div ref={plannerRef} className="mt-4 scroll-mt-28">
          <IdleRoutePlanner onHide={() => { setPlannerOpen(false); onRouteDestination?.(null); }} onDestinationChange={onRouteDestination} />
        </div>
      )}
    </section>
  );
};

export default PromoCards;
