import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Globe,
  Menu,
  User as UserIcon,
  Heart,
  Calendar,
  Home,
  PlusCircle,
  CalendarCheck,
  LogOut,
  Settings,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSearch } from '../../context/SearchContext';

const Navbar = () => {
  const { user, logout, openAuthModal } = useAuth();
  const { resetFilters } = useSearch();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-100 transition-all duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Logo */}
          <Link
            to="/"
            onClick={resetFilters}
            className="flex items-center space-x-2 text-rose-500 hover:opacity-95 transition"
          >
            <img
              src="/staynest-airplane.png"
              alt="Staynest"
              className="h-10 w-10 bg-white object-contain"
            />
            <span className="font-extrabold text-xl sm:text-2xl tracking-tight text-rose-500">
              staynest
            </span>
          </Link>

          {/* Right Action Menu */}
          <div className="flex items-center space-x-3">
            {user && ['host', 'admin'].includes(user.role) && (
              <Link
                to="/create-listing"
                className="hidden sm:block text-sm font-semibold text-slate-700 hover:bg-slate-50 py-2.5 px-4 rounded-full transition"
              >
                Airbnb your home
              </Link>
            )}

            {/* Profile / Menu Pill */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="flex items-center space-x-3 border border-slate-200 rounded-full py-1.5 px-3 hover:shadow-md transition bg-white"
                aria-label="User navigation menu"
              >
                <Menu className="w-4 h-4 text-slate-600" />
                {user ? (
                  <img
                    src={user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.name}`}
                    alt={user.name}
                    className="w-7 h-7 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-slate-500 flex items-center justify-center text-white">
                    <UserIcon className="w-4 h-4" />
                  </div>
                )}
              </button>

              {/* Dropdown Menu */}
              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 z-50 animate-in fade-in duration-150">
                  {user ? (
                    <>
                      <div className="px-4 py-2.5 border-b border-slate-100">
                        <p className="text-sm font-semibold text-slate-900 truncate">{user.name}</p>
                        <p className="text-xs text-slate-500 truncate">{user.email}</p>
                      </div>

                      <Link
                        to="/dashboard"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                      >
                        <Calendar className="w-4 h-4 text-slate-500" />
                        <span>My Trips & Bookings</span>
                      </Link>

                      <Link
                        to="/favorites"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                      >
                        <Heart className="w-4 h-4 text-slate-500" />
                        <span>Saved / Favourites</span>
                      </Link>

                      <Link
                        to="/profile"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                      >
                        <Settings className="w-4 h-4 text-slate-500" />
                        <span>Profile settings</span>
                      </Link>

                      {['host', 'admin'].includes(user.role) && (
                        <Link
                          to="/host-reservations"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                        >
                          <CalendarCheck className="w-4 h-4 text-slate-500" />
                          <span>Guest reservations</span>
                        </Link>
                      )}

                      {['host', 'admin'].includes(user.role) && (
                        <Link
                          to="/manage-listings"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                        >
                          <Home className="w-4 h-4 text-slate-500" />
                          <span>Host Dashboard / My Listings</span>
                        </Link>
                      )}

                      {['host', 'admin'].includes(user.role) && (
                        <Link
                          to="/create-listing"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                        >
                          <PlusCircle className="w-4 h-4 text-slate-500" />
                          <span>Add New Listing</span>
                        </Link>
                      )}

                      <div className="my-1 border-t border-slate-100" />

                      <button
                        onClick={() => {
                          logout();
                          setDropdownOpen(false);
                        }}
                        className="w-full flex items-center space-x-3 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 transition text-left"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Log out</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          openAuthModal('login');
                          setDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
                      >
                        Log in
                      </button>
                      <button
                        onClick={() => {
                          openAuthModal('register');
                          setDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 transition"
                      >
                        Sign up
                      </button>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        onClick={() => {
                          openAuthModal('login');
                          setDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 transition"
                      >
                        Airbnb your home
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </header>
  );
};

export default Navbar;
