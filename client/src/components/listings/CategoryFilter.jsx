import React from 'react';
import {
  Waves,
  TreePine,
  Building,
  Palmtree,
  Sparkles,
  Mountain,
  Flame,
  Home,
  Snowflake,
  Castle,
  Compass,
  Hotel,
} from 'lucide-react';
import { useSearch } from '../../context/SearchContext';

export const CATEGORIES = [
  { id: 'All', label: 'All Places', icon: Compass },
  { id: 'Hotels', label: 'Hotels', icon: Hotel },
  { id: 'Amazing Pools', label: 'Private Pools', icon: Waves },
  { id: 'Beach Houses', label: 'Beach Houses', icon: Palmtree },
  { id: 'Villas', label: 'Villas', icon: Sparkles },
  { id: 'Mountain Cabins', label: 'Mountain Cabins', icon: Mountain },
  { id: 'Plantations', label: 'Plantations', icon: TreePine },
  { id: 'Homestays', label: 'Homestays', icon: Home },
  { id: 'Beachfront', label: 'Beachfront', icon: Palmtree },
  { id: 'Cabins', label: 'Cabins', icon: TreePine },
  { id: 'Iconic Cities', label: 'Iconic Cities', icon: Building },
  { id: 'Mansions', label: 'Mansions', icon: Sparkles },
  { id: 'Countryside', label: 'Countryside', icon: Mountain },
  { id: 'Trending', label: 'Trending', icon: Flame },
  { id: 'Tiny Homes', label: 'Tiny Homes', icon: Home },
  { id: 'Skiing', label: 'Skiing', icon: Snowflake },
  { id: 'Castles', label: 'Castles', icon: Castle },
];

const CategoryFilter = () => {
  const { selectedCategory, setSelectedCategory } = useSearch();

  return (
    <div className="border-b border-slate-100 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center space-x-6 sm:space-x-8 overflow-x-auto no-scrollbar py-4">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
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
                <Icon
                  className={`w-6 h-6 transition-transform group-hover:scale-110 ${
                    isSelected ? 'stroke-[2.2]' : 'stroke-[1.6]'
                  }`}
                />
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
