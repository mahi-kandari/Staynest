import React, { createContext, useContext, useState } from 'react';

const SearchContext = createContext();

export const SearchProvider = ({ children }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [guestsCount, setGuestsCount] = useState(1);
  const [priceRange, setPriceRange] = useState({ min: '', max: '' });

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('All');
    setGuestsCount(1);
    setPriceRange({ min: '', max: '' });
  };

  return (
    <SearchContext.Provider
      value={{
        searchTerm,
        setSearchTerm,
        selectedCategory,
        setSelectedCategory,
        guestsCount,
        setGuestsCount,
        priceRange,
        setPriceRange,
        resetFilters,
      }}
    >
      {children}
    </SearchContext.Provider>
  );
};

export const useSearch = () => useContext(SearchContext);
