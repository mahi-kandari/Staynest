import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, Users, Home, CalendarCheck, Star, ScrollText, Search,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'listings', label: 'Listings', icon: Home },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'activity', label: 'Activity', icon: ScrollText },
];

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const dateLabel = (value) => (value
  ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

const btn = 'rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-900 hover:text-slate-900 disabled:opacity-50';
const btnDanger = 'rounded-full border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50';
const badge = 'inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-700';

function StatCard({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function Row({ title, sub, meta, children }) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3.5 last:border-0 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
        {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
        {meta && <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">{meta}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const path = tab === 'dashboard' ? '/admin/stats' : `/admin/${tab}`;
      const { data: res } = await api.get(path, {
        params: tab === 'dashboard' || tab === 'activity' ? {} : { search, limit: 50 },
      });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load admin data.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    const timer = setTimeout(load, tab === 'dashboard' ? 0 : 300);
    return () => clearTimeout(timer);
  }, [load, tab]);

  const act = async (id, confirmText, request, successText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyId(id);
    setNotice('');
    try {
      await request();
      setNotice(successText);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed. Please try again.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Admin panel</h1>
      <p className="mt-1 text-sm text-slate-500">
        Founder control for Staynest — users, listings, bookings and reviews.
      </p>

      <div className="mt-5 flex gap-1 overflow-x-auto rounded-full border border-slate-200 bg-white p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => { setTab(id); setSearch(''); setNotice(''); }}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition ${
              tab === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {tab !== 'dashboard' && tab !== 'activity' && (
        <label className="relative mt-4 block max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab}…`}
            className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-sm outline-none focus:border-slate-400"
          />
        </label>
      )}

      {notice && (
        <p className="mt-4 rounded-xl bg-green-50 px-4 py-2.5 text-sm font-medium text-green-800">{notice}</p>
      )}
      {error && (
        <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p>
      )}

      {loading ? (
        <div className="flex min-h-[30vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-rose-500" />
        </div>
      ) : data && tab === 'dashboard' ? (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Users" value={data.totalUsers} sub={`${data.guests} guests · ${data.hosts} hosts · ${data.admins} admins`} />
            <StatCard label="Listings" value={data.listings} sub={`${data.removedListings} removed`} />
            <StatCard label="Bookings" value={data.bookings} sub={`${data.cancelledBookings} cancelled`} />
            <StatCard label="Revenue estimate" value={inr(data.revenueEstimate)} sub="Booked value, excl. cancellations" />
            <StatCard label="Reviews" value={data.reviews} />
            <StatCard label="Suspended users" value={data.suspendedUsers} />
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">Recent bookings</h2>
              {data.recentBookings.length === 0 && <p className="px-4 py-6 text-sm text-slate-500">No bookings yet.</p>}
              {data.recentBookings.map((b) => (
                <Row
                  key={b._id}
                  title={b.listingTitle}
                  sub={`${b.guestName} · ${dateLabel(b.checkIn)} → ${dateLabel(b.checkOut)}`}
                  meta={<><span className={badge}>{b.status}</span><span>{inr(b.totalPrice)}</span></>}
                />
              ))}
            </section>
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">Recent users</h2>
              {data.recentUsers.map((u) => (
                <Row
                  key={u._id}
                  title={u.name}
                  sub={u.email}
                  meta={<><span className={badge}>{u.role}</span><span>Joined {dateLabel(u.createdAt)}</span></>}
                />
              ))}
            </section>
          </div>
        </>
      ) : data ? (
        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {Array.isArray(data) && data.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-slate-500">Nothing here.</p>
          )}

          {tab === 'users' && data.map((u) => (
            <Row
              key={u._id}
              title={u.name}
              sub={u.email}
              meta={(
                <>
                  <span className={badge}>{u.role}</span>
                  {u.suspended && <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">Suspended</span>}
                  <span>{u.listingsCount} listings · {u.bookingsCount} bookings · joined {dateLabel(u.createdAt)}</span>
                </>
              )}
            >
              <select
                value={u.role}
                disabled={busyId === u._id || u._id === user?._id}
                onChange={(e) => act(u._id, `Change ${u.name}'s role to ${e.target.value}?`,
                  () => api.patch(`/admin/users/${u._id}`, { role: e.target.value }),
                  `${u.name} is now ${e.target.value}.`)}
                className="rounded-full border border-slate-300 px-2 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50"
                aria-label={`Role for ${u.name}`}
              >
                <option value="guest">Guest</option>
                <option value="host">Host</option>
                <option value="admin">Admin</option>
              </select>
              {u._id !== user?._id && (
                <button
                  type="button"
                  disabled={busyId === u._id}
                  onClick={() => act(u._id,
                    u.suspended ? `Restore ${u.name}'s account?` : `Suspend ${u.name}? They will be logged out and unable to sign in.`,
                    () => api.patch(`/admin/users/${u._id}`, { suspended: !u.suspended }),
                    u.suspended ? `${u.name} restored.` : `${u.name} suspended.`)}
                  className={u.suspended ? btn : btnDanger}
                >
                  {u.suspended ? 'Restore' : 'Suspend'}
                </button>
              )}
            </Row>
          ))}

          {tab === 'listings' && data.map((l) => (
            <Row
              key={l._id}
              title={l.title}
              sub={`${l.city}${l.state ? `, ${l.state}` : ''} · host ${l.host.name} (${l.host.email})`}
              meta={(
                <>
                  <span>{inr(l.price)}/night · {l.totalRooms} room{l.totalRooms === 1 ? '' : 's'} · {l.bookingsCount} bookings</span>
                  {l.featured && <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Featured</span>}
                  {l.removed && <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">Removed</span>}
                </>
              )}
            >
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                Rooms
                <input
                  type="number" min="1" max="100" defaultValue={l.totalRooms}
                  disabled={busyId === l._id}
                  onBlur={(e) => {
                    const rooms = Number(e.target.value);
                    if (rooms && rooms !== l.totalRooms) {
                      act(l._id, null,
                        () => api.patch(`/admin/listings/${l._id}`, { totalRooms: rooms }),
                        `Rooms updated for ${l.title}.`);
                    }
                  }}
                  className="w-16 rounded-full border border-slate-300 px-2 py-1.5 text-xs"
                  aria-label={`Total rooms for ${l.title}`}
                />
              </label>
              <button
                type="button" disabled={busyId === l._id} className={btn}
                onClick={() => act(l._id, null,
                  () => api.patch(`/admin/listings/${l._id}`, { featured: !l.featured }),
                  l.featured ? 'Removed from featured.' : 'Featured.')}
              >
                {l.featured ? 'Unfeature' : 'Feature'}
              </button>
              <button
                type="button" disabled={busyId === l._id}
                className={l.removed ? btn : btnDanger}
                onClick={() => act(l._id,
                  l.removed ? `Restore "${l.title}"?` : `Remove "${l.title}" from Staynest? Bookings history is kept.`,
                  () => api.patch(`/admin/listings/${l._id}`, { removed: !l.removed }),
                  l.removed ? 'Listing restored.' : 'Listing removed.')}
              >
                {l.removed ? 'Restore' : 'Remove'}
              </button>
            </Row>
          ))}

          {tab === 'bookings' && data.map((b) => (
            <Row
              key={b._id}
              title={b.listing.title}
              sub={`Guest ${b.guest.name} (${b.guest.email}) · Host ${b.host.name}`}
              meta={(
                <>
                  <span className={badge}>{b.status}</span>
                  <span>{dateLabel(b.checkIn)} → {dateLabel(b.checkOut)} · {b.roomsBooked} room{b.roomsBooked === 1 ? '' : 's'} · {b.guestsCount} guests · {inr(b.totalPrice)}</span>
                </>
              )}
            >
              {b.status !== 'cancelled' && (
                <button
                  type="button" disabled={busyId === b._id} className={btnDanger}
                  onClick={() => act(b._id,
                    `Cancel this booking for ${b.guest.name}? This frees the dates immediately.`,
                    () => api.patch(`/admin/bookings/${b._id}`, { status: 'cancelled' }),
                    'Booking cancelled.')}
                >
                  Cancel booking
                </button>
              )}
            </Row>
          ))}

          {tab === 'reviews' && data.map((r) => (
            <Row
              key={r._id}
              title={`${r.rating}★ — ${r.listing.title}`}
              sub={`${r.guest.name} (${r.guest.email}) · ${dateLabel(r.createdAt)}`}
              meta={<span className="line-clamp-2">{r.comment || '(no comment)'}</span>}
            >
              <button
                type="button" disabled={busyId === r._id} className={btnDanger}
                onClick={() => act(r._id, 'Delete this review permanently?',
                  () => api.delete(`/admin/reviews/${r._id}`), 'Review deleted.')}
              >
                Delete
              </button>
            </Row>
          ))}

          {tab === 'activity' && data.map((a) => (
            <Row
              key={a._id}
              title={a.action}
              sub={`${a.targetType} ${a.targetId || ''} · by ${a.admin ? `${a.admin.name} (${a.admin.email})` : 'system'}`}
              meta={<span>{dateLabel(a.createdAt)} · {JSON.stringify(a.details)}</span>}
            />
          ))}
        </section>
      ) : null}
    </main>
  );
}
