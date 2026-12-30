import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Heart,
  Calendar,
  Home as HomeIcon,
  PlusCircle,
  CalendarCheck,
  CalendarX,
  Bell,
  MessageCircle,
  Star,
  BadgeCheck,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSearch } from '../../context/SearchContext';
import UserAvatar from './UserAvatar';
import api from '../../api/axios';
import { badgeLabel, formatRelativeTime } from '../../utils/messaging';

// Notification links come from the server; only ever navigate to a
// same-app path, never an absolute/protocol-relative/external URL.
const internalLink = (link) => {
  if (typeof link !== 'string' || !link.startsWith('/') || link.startsWith('//')) return null;
  if (link.includes('\\')) return null;
  try {
    const url = new URL(link, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
};

const NOTIFICATION_ICONS = {
  message: MessageCircle,
  booking: CalendarCheck,
  booking_confirmation: CalendarCheck,
  booking_cancelled: CalendarX,
  booking_check_in: CalendarCheck,
  check_in_reminder: CalendarCheck,
  welcome: CalendarCheck,
  review: Star,
  host_review: Star,
  listing_published: HomeIcon,
  host_promoted: BadgeCheck,
};

const Navbar = () => {
  const { user, logout, openAuthModal } = useAuth();
  const { resetFilters } = useSearch();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const dropdownRef = useRef(null);
  const bellRef = useRef(null);
  const userIdRef = useRef(null);
  useEffect(() => { userIdRef.current = user?._id || null; }, [user]);
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === '/';

  // Compact-pill compression: the centred mini Trip Fit pill appears only
  // after the main Trip Fit prompt box has scrolled away (not merely after
  // some scroll distance, which showed both at once). Off the homepage
  // there is no prompt box, so fall back to a scroll threshold.
  useEffect(() => {
    if (!isHome) {
      const onScroll = () => setScrolled(window.scrollY > 320);
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
      return () => window.removeEventListener('scroll', onScroll);
    }

    let observer = null;
    let retryTimer = null;
    const observePrompt = () => {
      const prompt = document.getElementById('trip-fit-prompt');
      if (!prompt) {
        retryTimer = window.setTimeout(observePrompt, 150);
        return;
      }
      observer = new IntersectionObserver(
        ([entry]) => {
          // Show only when the box is above the viewport (scrolled past),
          // not when it is still below the fold.
          setScrolled(!entry.isIntersecting && entry.boundingClientRect.top < 0);
        },
        { rootMargin: '-72px 0px 0px 0px', threshold: 0 },
      );
      observer.observe(prompt);
    };
    observePrompt();
    return () => {
      if (retryTimer) window.clearTimeout(retryTimer);
      observer?.disconnect();
    };
  }, [isHome]);

  const focusTripFit = () => {
    if (isHome) {
      // The hero listens for this: it scrolls to the top and expands /
      // highlights the full Trip Fit input box, then focuses it. The
      // IntersectionObserver above hides this pill once the box is back
      // in view.
      window.dispatchEvent(new CustomEvent('staynest:expand-trip-fit'));
    } else {
      navigate('/#trip-fit');
    }
  };

  // Bell + message badges: poll every 30s, refresh on window focus
  // and whenever another screen signals a change (thread opened,
  // message sent) via the staynest:badges-refresh event.
  const loadBadges = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadNotifications(0);
      setUnreadMessages(0);
      return;
    }
    if (document.hidden) return;
    const requestedFor = user._id;
    const [notificationResult, messageResult] = await Promise.allSettled([
      api.get('/notifications'),
      api.get('/messages/unread-count'),
    ]);
    // Signed out / switched account while polling: drop stale badges.
    if (userIdRef.current !== requestedFor) return;
    if (notificationResult.status === 'fulfilled') {
      setNotifications(notificationResult.value.data.data || []);
      setUnreadNotifications(notificationResult.value.data.unreadCount || 0);
    }
    if (messageResult.status === 'fulfilled') {
      setUnreadMessages(messageResult.value.data.data?.unreadCount || 0);
    }
  }, [user]);

  useEffect(() => {
    loadBadges();
    if (!user) return undefined;
    const timer = window.setInterval(loadBadges, 30_000);
    const onFocus = () => loadBadges();
    const onVisible = () => { if (document.visibilityState === 'visible') loadBadges(); };
    window.addEventListener('focus', onFocus);
    window.addEventListener('staynest:badges-refresh', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('staynest:badges-refresh', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadBadges, user]);

  useEffect(() => {
    setDropdownOpen(false);
    setNotificationsOpen(false);
  }, [location.pathname]);

  const openNotification = async (notification) => {
    setNotificationsOpen(false);
    if (!notification.isRead) {
      setNotifications((rows) => rows.map((row) => (
        row._id === notification._id ? { ...row, isRead: true } : row
      )));
      setUnreadNotifications((count) => Math.max(0, count - 1));
      try {
        await api.post(`/notifications/${notification._id}/read`);
      } catch { /* badge refresh will reconcile */ }
    }
    const target = internalLink(notification.link);
    if (target) navigate(target);
  };

  const markAllNotificationsRead = async () => {
    setNotifications((rows) => rows.map((row) => ({ ...row, isRead: true })));
    setUnreadNotifications(0);
    try {
      await api.post('/notifications/read', { all: true });
    } catch { loadBadges(); }
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-100 transition-all duration-200">
      <div className="relative mx-auto max-w-[1600px] px-4 sm:px-10 xl:px-20">
        <div className={`flex items-center justify-between transition-all duration-300 ${scrolled ? 'h-14 sm:h-16' : 'h-14 sm:h-20'}`}>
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

          {/* Compact Trip Fit pill, shown once hero scrolled away */}
          <button
            type="button"
            onClick={focusTripFit}
            aria-hidden={!scrolled}
            tabIndex={scrolled ? 0 : -1}
            aria-label="Describe your trip"
            className={`absolute left-1/2 hidden -translate-x-1/2 items-center rounded-full border border-slate-200 bg-white py-1.5 pl-3 pr-1.5 text-sm shadow-[0_2px_12px_rgba(0,0,0,0.10)] transition-all duration-300 hover:shadow-[0_4px_18px_rgba(0,0,0,0.14)] md:flex ${
              scrolled ? 'pointer-events-auto opacity-100' : 'pointer-events-none -translate-y-2 opacity-0'
            }`}
          >
            <img
              src="/emoji/house.webp"
              alt=""
              aria-hidden="true"
              className="mr-2 h-8 w-8 bg-white object-contain"
            />
            <span className="whitespace-nowrap px-3 font-semibold text-slate-800">Describe your trip</span>
            <span aria-hidden="true" className="h-6 w-px bg-slate-200" />
            <span className="hidden whitespace-nowrap px-3 text-slate-600 lg:inline">In your words</span>
            <span aria-hidden="true" className="hidden h-6 w-px bg-slate-200 lg:block" />
            <span className="hidden whitespace-nowrap px-3 text-slate-600 xl:inline">Find stays</span>
            <span className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white">
              <Search className="h-4 w-4" strokeWidth={2.5} />
            </span>
          </button>

          {/* Right Action Menu */}
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => {
                if (!user) openAuthModal('login', { redirectTo: '/become-a-host' });
                else if (['host', 'admin'].includes(user.role)) navigate('/manage-listings');
                else navigate('/become-a-host');
              }}
              className="hidden text-[15px] font-semibold text-slate-800 transition hover:text-rose-600 sm:block"
            >
              {user && ['host', 'admin'].includes(user.role) ? 'Host dashboard' : 'Become a host'}
            </button>
            {user && (
              <Link
                to="/messages"
                aria-label={unreadMessages ? `Messages, ${unreadMessages} unread` : 'Messages'}
                title="Messages"
                className="relative hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 min-[430px]:flex"
              >
                <MessageCircle className="h-5 w-5" />
                {unreadMessages > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-white">
                    {badgeLabel(unreadMessages)}
                  </span>
                )}
              </Link>
            )}

            {user && (
              <div className="relative shrink-0" ref={bellRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen((open) => !open);
                    setDropdownOpen(false);
                    loadBadges();
                  }}
                  aria-label={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : 'Notifications'}
                  title="Notifications"
                  className="relative flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
                >
                  <Bell className="h-5 w-5" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-white">
                      {badgeLabel(unreadNotifications)}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="fixed inset-x-4 top-20 z-50 overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[min(92vw,24rem)]">
                    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                      <p className="font-bold text-slate-900">Notifications</p>
                      {unreadNotifications > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-sm font-semibold text-rose-600 hover:text-rose-700"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-[min(70dvh,28rem)] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-6 py-12 text-center">
                          <Bell className="mx-auto h-9 w-9 text-slate-300" />
                          <p className="mt-3 font-semibold text-slate-900">All caught up</p>
                          <p className="mt-1 text-sm text-slate-500">
                            Bookings, messages and reviews will show up here.
                          </p>
                        </div>
                      ) : (
                        <ul>
                          {notifications.map((notification) => {
                            const Icon = NOTIFICATION_ICONS[notification.type] || Bell;
                            return (
                              <li key={notification._id}>
                                <button
                                  type="button"
                                  onClick={() => openNotification(notification)}
                                  className={`flex w-full items-start gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50 ${notification.isRead ? '' : 'bg-rose-50/60'}`}
                                >
                                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                                    <Icon className="h-5 w-5" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-start justify-between gap-2">
                                      <span className={`text-sm leading-snug ${notification.isRead ? 'font-medium text-slate-700' : 'font-bold text-slate-900'}`}>
                                        {notification.title}
                                      </span>
                                      {!notification.isRead && (
                                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-label="Unread" />
                                      )}
                                    </span>
                                    {notification.body && (
                                      <span className="mt-0.5 block truncate text-sm text-slate-500">
                                        {notification.body}
                                      </span>
                                    )}
                                    <span className="mt-1 block text-xs text-slate-400">
                                      {formatRelativeTime(notification.createdAt)}
                                    </span>
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user && (
              <Link
                to={`/users/${user._id}`}
                aria-label="Your profile"
                title="Your profile"
                className="shrink-0 rounded-full transition hover:ring-2 hover:ring-rose-200"
              >
                <UserAvatar name={user.name} avatar={user.avatar} seed={user._id} className="h-10 w-10 text-base" />
              </Link>
            )}

            {/* Profile / Menu Pill */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 transition hover:bg-slate-200"
                aria-label="User navigation menu"
              >
                <Menu className="h-4 w-4 text-slate-700" />
              </button>

              {/* Dropdown Menu */}
              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 z-50 animate-in fade-in duration-150">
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

                      <Link
                        to="/messages"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                      >
                        <MessageCircle className="w-4 h-4 text-slate-500" />
                        <span className="flex-1">Messages</span>
                        {unreadMessages > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                            {badgeLabel(unreadMessages)}
                          </span>
                        )}
                      </Link>

                      {['host', 'admin'].includes(user.role) && (
                        <Link
                          to="/manage-listings"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                        >
                          <HomeIcon className="w-4 h-4 text-slate-500" />
                          <span>Host Dashboard / My Listings</span>
                        </Link>
                      )}

                      {['host', 'admin'].includes(user.role) && (
                        <Link
                          to="/become-a-host"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                        >
                          <PlusCircle className="w-4 h-4 text-slate-500" />
                          <span>Add New Listing</span>
                        </Link>
                      )}

                      {!['host', 'admin'].includes(user.role) && (
                        <Link
                          to="/become-a-host"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                        >
                          <PlusCircle className="w-4 h-4 text-slate-500" />
                          <span>Become a host</span>
                        </Link>
                      )}

                      {user.role === 'admin' && (
                        <Link
                          to="/admin"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
                        >
                          <ShieldCheck className="w-4 h-4 text-rose-500" />
                          <span>Admin panel</span>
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
                          openAuthModal('login', { redirectTo: '/become-a-host' });
                          setDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 transition"
                      >
                        Become a host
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
