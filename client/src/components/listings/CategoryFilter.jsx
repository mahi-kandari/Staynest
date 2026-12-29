import React from 'react';
import { useSearch } from '../../context/SearchContext';
import { preferredCategoryIds } from '../../utils/tripFit';

// 3D clay emoji icons (client/public/emoji). Categories without a
// dedicated emoji reuse the closest one.
export const CATEGORIES = [
  { id: 'All', label: 'All Places', emoji: '/emoji/balloon.webp' },
  { id: 'Hotels', label: 'Hotels', emoji: '/emoji/cat-hotels.webp' },
  { id: 'Amazing Pools', label: 'Private Pools', emoji: '/emoji/cat-private-pools.webp' },
  { id: 'Beach Houses', label: 'Beach Houses', emoji: '/emoji/cat-beach-houses.webp' },
  { id: 'Villas', label: 'Villas', emoji: '/emoji/cat-villas.webp' },
  { id: 'Mountain Cabins', label: 'Mountain Cabins', emoji: '/emoji/cat-mountain-cabins.webp' },
  { id: 'Plantations', label: 'Plantations', emoji: '/emoji/cat-plantations.webp' },
  { id: 'Homestays', label: 'Homestays', emoji: '/emoji/cat-homestays.webp' },
  { id: 'Beachfront', label: 'Beachfront', emoji: '/emoji/cat-beachfront.webp' },
  { id: 'Cabins', label: 'Cabins', emoji: '/emoji/cat-cabins.webp' },
  { id: 'Iconic Cities', label: 'Iconic Cities', emoji: '/emoji/cat-iconic-cities.webp' },
  { id: 'Mansions', label: 'Mansions', emoji: '/emoji/cat-mansions.webp' },
  { id: 'Countryside', label: 'Countryside', emoji: '/emoji/cat-countryside.webp' },
  { id: 'Trending', label: 'Trending', emoji: '/emoji/balloon.webp' },
  { id: 'Tiny Homes', label: 'Tiny Homes', emoji: '/emoji/house.webp' },
  { id: 'Skiing', label: 'Skiing', emoji: '/emoji/cabin.webp' },
  { id: 'Castles', label: 'Castles', emoji: '/emoji/cat-mansions.webp' },
];

// Single filter row for the homepage. When a Trip Fit search is active,
// categories relevant to the detected needs/place move to the front
// (All Places always stays first). Label colour is uniform slate-700;
// only the selected category is slate-900 semibold with an underline.
const CategoryFilter = ({ tripNeeds = null, onCategorySelect = null }) => {
  const { selectedCategory, setSelectedCategory } = useSearch();
  const preferredIds = preferredCategoryIds(tripNeeds);
  const preferredSet = new Set(preferredIds);
  const byId = new Map(CATEGORIES.map((cat) => [cat.id, cat]));
  const orderedCategories = [
    byId.get('All'),
    ...preferredIds.map((id) => byId.get(id)).filter(Boolean),
    ...CATEGORIES.filter((cat) => cat.id !== 'All' && !preferredSet.has(cat.id)),
  ];

  return (
    <div className="border-b border-slate-100 bg-white">
      {/* Aligns with the page container (parent main: max-w-[1600px]
          px-5 sm:px-10 xl:px-20), so no extra width/padding here. */}
      <div className="no-scrollbar flex items-start gap-10 overflow-x-auto py-4 xl:gap-12">
        {orderedCategories.map((cat) => {
          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => { setSelectedCategory(cat.id); onCategorySelect?.(cat.id); }}
              aria-pressed={isSelected}
              className={`group flex min-w-[72px] sm:min-w-[88px] cursor-pointer flex-col items-center justify-center gap-2 border-b-2 pb-3 whitespace-nowrap transition ${
                isSelected
                  ? 'border-slate-900 font-semibold text-slate-900'
                  : 'border-transparent text-slate-700 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              <img
                src={cat.emoji}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className={`h-16 w-16 object-contain transition duration-200 xl:h-[72px] xl:w-[72px] ${
                  isSelected ? 'scale-105' : ''
                }`}
              />
              <span className="text-sm">{cat.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default CategoryFilter;
