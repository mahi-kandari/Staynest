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

const btn = 'whitespace-nowrap rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 transition hover:border-slate-900 hover:text-slate-900 disabled:opacity-50';
const btnDanger = 'whitespace-nowrap rounded-md border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50';
const badge = 'inline-flex whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-700';
const badgeRose = 'inline-flex whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700';
const badgeAmber = 'inline-flex whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800';
const badgeGreen = 'inline-flex whitespace-nowrap rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-green-800';

function statusBadge(status) {
  if (status === 'cancelled') return badgeRose;
  if (status === 'confirmed' || status === 'completed' || status === 'checked_in') return badgeGreen;
  return badge;
}

function StatCard({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

// Dense data table in the spirit of a database console: column headers,
// row numbers, hairline grid lines, zebra rows, horizontal scroll on
// small screens so columns never crush.
function DataTable({ columns, rows, minWidth = '720px', emptyText = 'Nothing here.' }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-left" style={{ minWidth }}>
        <colgroup>
          <col style={{ width: '36px' }} />
          {columns.map((col) => <col key={col.label} style={col.width ? { width: col.width } : undefined} />)}
        </colgroup>
        <thead>
          <tr className="bg-slate-50">
            <th scope="col" className="w-10 border-b border-r border-slate-200 px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              #
            </th>
            {columns.map((col) => (
              <th
                key={col.label}
                scope="col"
                className={`border-b border-r border-slate-200 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 last:border-r-0 ${col.align === 'right' ? 'text-right' : ''} ${col.align === 'center' ? 'text-center' : ''}`}
              >
                {col.label}
                {col.type && <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-400">{col.type}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1} className="px-4 py-8 text-center text-sm text-slate-500">
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((row, i) => (
            <tr key={row.key} className="even:bg-slate-50/60 hover:bg-rose-50/40">
              <td className="border-b border-r border-slate-200 bg-slate-50/60 px-2 py-2 text-center align-middle text-xs tabular-nums text-slate-400">
                {i + 1}
              </td>
              {row.cells.map((cell, j) => (
                <td
                  key={columns[j].label}
                  className={`border-b border-r border-slate-200 px-3 py-2 align-middle text-[13px] text-slate-700 last:border-r-0 ${columns[j].align === 'right' ? 'text-right' : ''} ${columns[j].align === 'center' ? 'text-center' : ''}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const trunc = (value, className = 'max-w-[180px]') => (
  <span className={`block truncate ${className}`} title={value || undefined}>{value || '—'}</span>
);
const monoId = (value) => (
  <span className="block max-w-[110px] truncate font-mono text-[11px] text-slate-400" title={value || undefined}>
    {value || '—'}
  </span>
);
const strong = (value, className = 'max-w-[220px]') => (
  <span className={`block truncate font-semibold text-slate-900 ${className}`} title={value || undefined}>
    {value || '—'}
  </span>
);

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

  const rows = Array.isArray(data) ? data : [];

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
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Admin panel</h1>
      <p className="mt-1 text-sm text-slate-500">
        Founder control for Staynest — users, listings, bookings and reviews.
      </p>

      <div className="mt-5 flex gap-1 overflow-x-auto rounded-full border border-slate-200 bg-white p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => { if (id !== tab) { setData(null); setLoading(true); } setTab(id); setSearch(''); setNotice(''); setError(''); }}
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
      ) : data && tab === 'dashboard' && !Array.isArray(data) ? (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Users" value={data.totalUsers} sub={`${data.guests} guests · ${data.hosts} hosts · ${data.admins} admins`} />
            <StatCard label="Listings" value={data.listings} sub={`${data.removedListings} removed`} />
            <StatCard label="Bookings" value={data.bookings} sub={`${data.cancelledBookings} cancelled`} />
            <StatCard label="Revenue estimate" value={inr(data.revenueEstimate)} sub="Booked value, excl. cancellations" />
            <StatCard label="Reviews" value={data.reviews} />
            <StatCard label="Suspended users" value={data.suspendedUsers} />
          </div>
          <div className="mt-5 grid gap-4">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">
                Recent bookings
                <span className="ml-2 text-xs font-medium text-slate-400">{(data.recentBookings || []).length} rows</span>
              </h2>
              <DataTable
                minWidth="560px"
                emptyText="No bookings yet."
                columns={[
                  { label: 'Listing', type: 'text' },
                  { label: 'Guest', type: 'text' },
                  { label: 'Check-in', type: 'date' },
                  { label: 'Check-out', type: 'date' },
                  { label: 'Status', type: 'text' },
                  { label: 'Total', type: 'inr', align: 'right' },
                ]}
                rows={(data.recentBookings || []).map((b) => ({
                  key: b._id,
                  cells: [
                    strong(b.listingTitle, 'max-w-[280px]'),
                    trunc(b.guestName, 'max-w-[100px]'),
                    <span className="whitespace-nowrap">{dateLabel(b.checkIn)}</span>,
                    <span className="whitespace-nowrap">{dateLabel(b.checkOut)}</span>,
                    <span className={statusBadge(b.status)}>{b.status}</span>,
                    <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">{inr(b.totalPrice)}</span>,
                  ],
                }))}
              />
            </section>
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">
                Recent users
                <span className="ml-2 text-xs font-medium text-slate-400">{(data.recentUsers || []).length} rows</span>
              </h2>
              <DataTable
                minWidth="560px"
                emptyText="No users yet."
                columns={[
                  { label: 'Name', type: 'text' },
                  { label: 'Email', type: 'text' },
                  { label: 'Role', type: 'text' },
                  { label: 'Joined', type: 'date' },
                ]}
                rows={(data.recentUsers || []).map((u) => ({
                  key: u._id,
                  cells: [
                    strong(u.name, 'max-w-[160px]'),
                    trunc(u.email, 'max-w-[200px]'),
                    <span className={badge}>{u.role}</span>,
                    <span className="whitespace-nowrap">{dateLabel(u.createdAt)}</span>,
                  ],
                }))}
              />
            </section>
          </div>
        </>
      ) : data ? (
        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-bold capitalize text-slate-900">
            {tab}
            {Array.isArray(data) && (
              <span className="ml-2 text-xs font-medium normal-case text-slate-400">{rows.length} rows</span>
            )}
          </h2>

          {tab === 'users' && (
            <DataTable
              minWidth="1100px"
              columns={[
                { label: 'Name', type: 'text' },
                { label: 'Email', type: 'text' },
                { label: 'ID', type: 'text' },
                { label: 'Role', type: 'text' },
                { label: 'Status', type: 'text' },
                { label: 'Listings', type: 'int', align: 'center' },
                { label: 'Bookings', type: 'int', align: 'center' },
                { label: 'Joined', type: 'date' },
                { label: 'Actions' },
              ]}
              rows={rows.map((u) => ({
                key: u._id,
                cells: [
                  strong(u.name, 'max-w-[160px]'),
                  trunc(u.email, 'max-w-[200px]'),
                  monoId(u._id),
                  <span className={badge}>{u.role}</span>,
                  u.suspended
                    ? <span className={badgeRose}>Suspended</span>
                    : <span className={badgeGreen}>Active</span>,
                  <span className="tabular-nums">{u.listingsCount}</span>,
                  <span className="tabular-nums">{u.bookingsCount}</span>,
                  <span className="whitespace-nowrap">{dateLabel(u.createdAt)}</span>,
                  <span className="flex flex-nowrap items-center gap-1.5">
                    <select
                      value={u.role}
                      disabled={busyId === u._id || u._id === user?._id}
                      onChange={(e) => act(u._id, `Change ${u.name}'s role to ${e.target.value}?`,
                        () => api.patch(`/admin/users/${u._id}`, { role: e.target.value }),
                        `${u.name} is now ${e.target.value}.`)}
                      className="rounded-md border border-slate-300 px-1.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50"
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
                  </span>,
                ],
              }))}
            />
          )}

          {tab === 'listings' && (
            <DataTable
              minWidth="1060px"
              columns={[
                { label: 'Title', type: 'text', width: '17%' },
                { label: 'City', type: 'text' },
                { label: 'Host', type: 'text', width: '15%' },
                { label: 'Price/night', type: 'inr', align: 'right' },
                { label: 'Rooms', type: 'int', align: 'center' },
                { label: 'Bookings', type: 'int', align: 'center' },
                { label: 'Flags', type: 'text' },
                { label: 'Actions', width: '25%' },
              ]}
              rows={rows.map((l) => ({
                key: l._id,
                cells: [
                  strong(l.title, 'max-w-[200px]'),
                  trunc(`${l.city}${l.state ? `, ${l.state}` : ''}`, 'max-w-[140px]'),
                  <span className="block max-w-[200px]">
                    <span className="block truncate" title={l.host.name}>{l.host.name}</span>
                    <span className="block truncate text-xs text-slate-400" title={l.host.email}>{l.host.email}</span>
                  </span>,
                  <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">{inr(l.price)}</span>,
                  <span className="tabular-nums">{l.totalRooms}</span>,
                  <span className="tabular-nums">{l.bookingsCount}</span>,
                  <span className="flex flex-wrap gap-1">
                    {l.featured && <span className={badgeAmber}>Featured</span>}
                    {l.removed
                      ? <span className={badgeRose}>Removed</span>
                      : <span className={badgeGreen}>Live</span>}
                  </span>,
                  <span className="flex flex-nowrap items-center gap-1.5">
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
                        className="w-12 rounded-md border border-slate-300 px-1.5 py-1 text-xs"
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
                  </span>,
                ],
              }))}
            />
          )}

          {tab === 'bookings' && (
            <DataTable
              minWidth="1080px"
              columns={[
                { label: 'Listing', type: 'text' },
                { label: 'Guest', type: 'text' },
                { label: 'Host', type: 'text', width: '15%' },
                { label: 'Check-in', type: 'date' },
                { label: 'Check-out', type: 'date' },
                { label: 'Rooms', type: 'int', align: 'center' },
                { label: 'Guests', type: 'int', align: 'center' },
                { label: 'Total', type: 'inr', align: 'right' },
                { label: 'Status', type: 'text' },
                { label: 'Actions', width: '13%' },
              ]}
              rows={rows.map((b) => ({
                key: b._id,
                cells: [
                  strong(b.listing.title, 'max-w-[220px]'),
                  <span className="block max-w-[190px]">
                    <span className="block truncate" title={b.guest.name}>{b.guest.name}</span>
                    <span className="block truncate text-xs text-slate-400" title={b.guest.email}>{b.guest.email}</span>
                  </span>,
                  trunc(b.host.name, 'max-w-[130px]'),
                  <span className="whitespace-nowrap">{dateLabel(b.checkIn)}</span>,
                  <span className="whitespace-nowrap">{dateLabel(b.checkOut)}</span>,
                  <span className="tabular-nums">{b.roomsBooked}</span>,
                  <span className="tabular-nums">{b.guestsCount}</span>,
                  <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">{inr(b.totalPrice)}</span>,
                  <span className={statusBadge(b.status)}>{b.status}</span>,
                  b.status !== 'cancelled' ? (
                    <button
                      type="button" disabled={busyId === b._id} className={btnDanger}
                      onClick={() => act(b._id,
                        `Cancel this booking for ${b.guest.name}? This frees the dates immediately.`,
                        () => api.patch(`/admin/bookings/${b._id}`, { status: 'cancelled' }),
                        'Booking cancelled.')}
                    >
                      Cancel booking
                    </button>
                  ) : <span className="text-slate-300">—</span>,
                ],
              }))}
            />
          )}

          {tab === 'reviews' && (
            <DataTable
              minWidth="920px"
              columns={[
                { label: 'Rating', type: 'int', align: 'center' },
                { label: 'Listing', type: 'text' },
                { label: 'Guest', type: 'text' },
                { label: 'Comment', type: 'text' },
                { label: 'Date', type: 'date' },
                { label: 'Actions' },
              ]}
              rows={rows.map((r) => ({
                key: r._id,
                cells: [
                  <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">{r.rating}★</span>,
                  strong(r.listing.title, 'max-w-[220px]'),
                  <span className="block max-w-[190px]">
                    <span className="block truncate" title={r.guest.name}>{r.guest.name}</span>
                    <span className="block truncate text-xs text-slate-400" title={r.guest.email}>{r.guest.email}</span>
                  </span>,
                  <span className="block max-w-[320px] truncate" title={r.comment || undefined}>
                    {r.comment || <span className="text-slate-400">(no comment)</span>}
                  </span>,
                  <span className="whitespace-nowrap">{dateLabel(r.createdAt)}</span>,
                  <button
                    type="button" disabled={busyId === r._id} className={btnDanger}
                    onClick={() => act(r._id, 'Delete this review permanently?',
                      () => api.delete(`/admin/reviews/${r._id}`), 'Review deleted.')}
                  >
                    Delete
                  </button>,
                ],
              }))}
            />
          )}

          {tab === 'activity' && (
            <DataTable
              minWidth="1100px"
              columns={[
                { label: 'Action', type: 'text' },
                { label: 'Target', type: 'text' },
                { label: 'Target ID', type: 'text' },
                { label: 'By', type: 'text' },
                { label: 'Details', type: 'jsonb' },
                { label: 'Date', type: 'date' },
              ]}
              rows={rows.map((a) => ({
                key: a._id,
                cells: [
                  strong(a.action, 'max-w-[200px]'),
                  <span className={badge}>{a.targetType}</span>,
                  monoId(a.targetId),
                  a.admin ? (
                    <span className="block max-w-[200px]">
                      <span className="block truncate" title={a.admin.name}>{a.admin.name}</span>
                      <span className="block truncate text-xs text-slate-400" title={a.admin.email}>{a.admin.email}</span>
                    </span>
                  ) : <span className="text-slate-400">system</span>,
                  <span className="block max-w-[280px] truncate font-mono text-[11px] text-slate-500" title={JSON.stringify(a.details)}>
                    {JSON.stringify(a.details)}
                  </span>,
                  <span className="whitespace-nowrap">{dateLabel(a.createdAt)}</span>,
                ],
              }))}
            />
          )}
        </section>
      ) : null}
    </main>
  );
}
