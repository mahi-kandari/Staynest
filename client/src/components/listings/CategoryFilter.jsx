import React from 'react';
import { useSearch } from '../../context/SearchContext';
import CategoryIllustration from './CategoryIllustration';

export const CATEGORIES = [
  { id: 'All', label: 'All Places', icon: 'balloon' },
  { id: 'Hotels', label: 'Hotels', icon: 'hotel' },
  { id: 'Amazing Pools', label: 'Private Pools', icon: 'pool' },
  { id: 'Beach Houses', label: 'Beach Houses', icon: 'beach' },
  { id: 'Villas', label: 'Villas', icon: 'villa' },
  { id: 'Mountain Cabins', label: 'Mountain Cabins', icon: 'mountain' },
  { id: 'Plantations', label: 'Plantations', icon: 'tree' },
  { id: 'Homestays', label: 'Homestays', icon: 'home' },
  { id: 'Beachfront', label: 'Beachfront', icon: 'palm' },
  { id: 'Cabins', label: 'Cabins', icon: 'mountain' },
  { id: 'Iconic Cities', label: 'Iconic Cities', icon: 'city' },
  { id: 'Mansions', label: 'Mansions', icon: 'villa' },
  { id: 'Countryside', label: 'Countryside', icon: 'tree' },
  { id: 'Trending', label: 'Trending', icon: 'sparkle' },
  { id: 'Tiny Homes', label: 'Tiny Homes', icon: 'home' },
  { id: 'Skiing', label: 'Skiing', icon: 'snow' },
  { id: 'Castles', label: 'Castles', icon: 'castle' },
];

const CategoryFilter = () => {
  const { selectedCategory, setSelectedCategory } = useSearch();

  return (
    <div className="border-b border-slate-100 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center space-x-6 sm:space-x-8 overflow-x-auto no-scrollbar py-4">
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex flex-col items-center justify-center space-y-1.5 pb-2 border-b-2 transition whitespace-nowrap min-w-max group cursor-pointer ${
                  isSelected
                    ? 'border-slate-900 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <CategoryIllustration type={cat.icon} />
                <span className="text-xs">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CategoryFilter;
