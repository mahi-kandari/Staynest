import React from 'react';

// Promo row: three wide white cards with 3D clay emoji icons,
// a semibold headline and a pale pill button. Each button does something
// real — browse a category, run a Trip Fit query, or jump to the hero.
const PromoCards = ({ onBrowseBeach, onApplyQuery, onDescribeTrip }) => {
  const cards = [
    {
      id: 'beach',
      icon: '/emoji/deckchair.webp',
      headline: 'Explore beachfront retreats',
      button: 'Browse homes',
      onClick: onBrowseBeach,
    },
    {
      id: 'workation',
      icon: '/emoji/cabin.webp',
      headline: 'Workation-ready in the hills',
      button: 'Find your fit',
      onClick: () => onApplyQuery?.(
        'A workation in the hills with fast wifi and a proper desk, somewhere quiet.',
      ),
    },
    {
      id: 'unique',
      icon: '/emoji/balloon.webp',
      headline: 'Find unique stays for your trip',
      button: 'Describe your trip',
      onClick: onDescribeTrip,
    },
  ];

  return (
    <section aria-label="Ways to explore">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.id}
            className="flex items-center gap-4 rounded-[28px] bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.08)] ring-1 ring-slate-100 sm:gap-5"
          >
            <img
              src={card.icon}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="h-24 w-24 shrink-0 bg-white object-contain"
            />
            <div className="min-w-0">
              <h3 className="text-base font-semibold leading-snug tracking-tight text-slate-900 sm:text-lg">
                {card.headline}
              </h3>
              <button
                type="button"
                onClick={card.onClick}
                className="mt-3 rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-rose-50 hover:text-rose-600"
              >
                {card.button}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default PromoCards;
