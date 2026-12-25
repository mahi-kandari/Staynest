import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Briefcase,
  CalendarDays,
  Languages,
  MapPin,
  MessageCircle,
  Pencil,
  CheckCircle2,
  ShieldCheck,
  Star,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import ListingCard from '../components/listings/ListingCard';
import UserAvatar from '../components/common/UserAvatar';
import { hostingDuration } from '../utils/listingDetail';
import {
  firstName,
  isHostRole,
  joinedLabel,
  reviewDateLabel,
  roleLabel,
} from '../utils/profile';

// Public profile for any Staynest user: header card with stats,
// about details, their listings (hosts), and reviews from guests.
// The owner additionally gets an Edit profile button at the end.
const ProfilePage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get(`/users/${id}`)
      .then(({ data: response }) => {
        if (active) setData(response.data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.status === 404
          ? 'This profile does not exist.'
          : 'Could not load this profile. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id, user?._id]);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-6xl animate-pulse space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-64 rounded-[32px] bg-slate-100" />
        <div className="h-6 w-1/3 rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => <div key={key} className="aspect-[20/19] rounded-[20px] bg-slate-100" />)}
        </div>
      </main>
    );
  }

  if (error || !data?.profile) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-20 text-center sm:px-6">
        <p className="text-lg font-semibold text-slate-900">{error || 'Profile not found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-5 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
        >
          Back to Explore
        </button>
      </main>
    );
  }

  const { profile, listings = [], hostReviews = [], stayReviews = [] } = data;
  const isSelf = Boolean(profile.isSelf || (user && user._id?.toString() === profile._id?.toString()));
  const host = isHostRole(profile.role);
  const name = profile.name || 'Staynest user';
  const shortName = firstName(name);
  const hostingFor = host ? hostingDuration(profile.createdAt) : null;
  const joined = joinedLabel(profile.createdAt);
  const rating = Number(profile.rating) > 0 ? Number(profile.rating) : null;
  const reviewsCount = Number(profile.reviewsCount) || 0;
  const reviewsLabel = profile.ratingSource === 'host' ? 'Host reviews' : 'Stay reviews';
  // Show the same review set the stats describe: host reviews once
  // they exist, otherwise reviews of their stays.
  const visibleReviews = hostReviews.length > 0 ? hostReviews : stayReviews;
  const details = [
    profile.location && { icon: MapPin, label: `Lives in ${profile.location}` },
    profile.languages && { icon: Languages, label: `Speaks ${profile.languages}` },
    profile.work && { icon: Briefcase, label: profile.work },
    joined && { icon: CalendarDays, label: joined },
  ].filter(Boolean);
  const hasAbout = Boolean(profile.bio) || details.length > 0;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {location.state?.profileUpdated && isSelf && (
        <p className="mb-6 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> Profile updated. This is how others see you now.
        </p>
      )}
      {/* Header: identity card + about, like a host profile */}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section
          aria-label={`${name}'s profile`}
          className="flex items-center justify-between gap-6 self-start rounded-[32px] bg-white p-8 shadow-[0_6px_24px_rgba(0,0,0,0.12)]"
        >
          <div className="min-w-0 text-center">
            <div className="relative mx-auto w-fit">
              <UserAvatar name={name} avatar={profile.avatar} seed={profile._id} className="h-28 w-28 text-5xl font-bold" />
              {profile.hostVerified && (
                <span
                  className="absolute bottom-1 right-1 rounded-full bg-rose-500 p-1.5 text-white ring-2 ring-white"
                  title="Verified host"
                >
                  <ShieldCheck className="h-4 w-4" />
                </span>
              )}
            </div>
            <h1 className="mt-3 truncate text-3xl font-bold tracking-tight text-slate-900">{name}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {roleLabel(profile.role)}
              {profile.hostVerified ? ' · Verified' : ''}
              {hostingFor ? ` · ${hostingFor}` : joined ? ` · ${joined}` : ''}
            </p>
            {!isSelf && host && listings.length > 0 && (
              <Link
                to={`/listings/${listings[0]._id}?message=1`}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                <MessageCircle className="h-4 w-4" /> Message {shortName}
              </Link>
            )}
          </div>

          <dl className="min-w-[120px] shrink-0 space-y-3">
            <div className="border-b border-slate-200 pb-3">
              <dt className="sr-only">{reviewsLabel}</dt>
              <dd className="text-xl font-bold text-slate-900">{reviewsCount}</dd>
              <dd className="text-xs text-slate-500">
                {reviewsCount === 1 ? reviewsLabel.replace(/s$/, '') : reviewsLabel}
              </dd>
            </div>
            {rating !== null && (
              <div className="border-b border-slate-200 pb-3">
                <dt className="sr-only">Rating</dt>
                <dd className="flex items-center gap-1 text-xl font-bold text-slate-900">
                  {rating.toFixed(1)} <Star className="h-4 w-4 fill-current" />
                </dd>
                <dd className="text-xs text-slate-500">
                  {profile.ratingSource === 'host' ? 'Host rating' : 'Stay rating'}
                </dd>
              </div>
            )}
            {host && (
              <div>
                <dt className="sr-only">Listings</dt>
                <dd className="text-xl font-bold text-slate-900">{listings.length}</dd>
                <dd className="text-xs text-slate-500">{listings.length === 1 ? 'Listing' : 'Listings'}</dd>
              </div>
            )}
          </dl>
        </section>

        <section aria-label={`About ${shortName}`} className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">About {shortName}</h2>
          {profile.bio ? (
            <p className="mt-4 whitespace-pre-line leading-relaxed text-slate-700">{profile.bio}</p>
          ) : isSelf ? (
            <p className="mt-4 leading-relaxed text-slate-500">
              You haven&rsquo;t added a bio yet. A few lines about yourself help guests
              {host ? ' feel at home before they book.' : ' and hosts get to know you.'}
            </p>
          ) : (
            <p className="mt-4 leading-relaxed text-slate-500">
              {shortName} hasn&rsquo;t added a bio yet.
            </p>
          )}
          {details.length > 0 && (
            <ul className="mt-6 space-y-3">
              {details.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3 text-[15px] text-slate-700">
                  <Icon className="h-5 w-5 shrink-0 text-slate-500" />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          )}
          {isSelf && !hasAbout && (
            <Link
              to="/profile/edit"
              className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-900 transition hover:border-slate-900"
            >
              <Pencil className="h-4 w-4" /> Add your details
            </Link>
          )}
          {profile.hostVerified && (
            <div className="mt-8 flex items-start gap-3 border-t border-slate-200 pt-5 text-sm text-slate-600">
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-rose-500" />
              <p>Staynest has verified {shortName}&rsquo;s identity.</p>
            </div>
          )}
        </section>
      </div>

      {/* Listings by this host */}
      {(host || listings.length > 0) && (
        <section aria-label={`Listings by ${shortName}`} className="mt-14 border-t border-slate-200 pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {isSelf ? 'Your listings' : `Listings by ${shortName}`}
          </h2>
          {listings.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-[15px] md:grid-cols-3 xl:grid-cols-4">
              {listings.map((listing) => (
                <ListingCard key={listing._id} listing={listing} />
              ))}
            </div>
          ) : (
            <p className="mt-4 text-slate-500">
              {isSelf
                ? 'You have not published a listing yet.'
                : `${shortName} has no listings right now.`}
            </p>
          )}
        </section>
      )}

      {/* Reviews from guests */}
      <section aria-label="Reviews from guests" className="mt-14 border-t border-slate-200 pt-10">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Reviews from guests
          {reviewsCount > 0 && (
            <span className="ml-2 text-base font-normal text-slate-500">
              ({reviewsCount} {profile.ratingSource === 'host' ? 'host' : 'stay'} review{reviewsCount === 1 ? '' : 's'})
            </span>
          )}
        </h2>
        {visibleReviews.length > 0 ? (
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {visibleReviews.map((review) => (
              <article key={review._id} className="min-w-0 rounded-3xl border border-slate-200 p-5">
                <div className="flex items-center gap-3">
                  {review.guest?._id ? (
                    <Link to={`/users/${review.guest._id}`} aria-label={`${review.guest.name}'s profile`}>
                      <UserAvatar name={review.guest.name} avatar={review.guest.avatar} seed={review.guest._id} className="h-10 w-10 text-sm" />
                    </Link>
                  ) : (
                    <UserAvatar name={review.guest?.name} avatar={review.guest?.avatar} seed={review.guest?._id} className="h-10 w-10 text-sm" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {review.guest?.name || 'Guest'}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {reviewDateLabel(review.createdAt)}
                      {review.listingTitle ? ` · ${review.listingTitle}` : ''}
                    </p>
                  </div>
                </div>
                <div
                  className="mt-3 flex items-center gap-0.5"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`h-4 w-4 ${star <= Math.round(review.rating) ? 'fill-slate-900 text-slate-900' : 'text-slate-300'}`}
                    />
                  ))}
                </div>
                {review.comment && (
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                    {review.comment}
                  </p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-slate-500">
            {isSelf
              ? 'No reviews yet. Reviews from your guests will appear here after completed stays.'
              : `No reviews for ${shortName} yet.`}
          </p>
        )}
      </section>

      {/* Owner-only edit entry at the end of the page */}
      {isSelf && (
        <div className="mt-14 border-t border-slate-200 pt-8">
          <Link
            to="/profile/edit"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            <Pencil className="h-4 w-4" /> Edit profile
          </Link>
          <p className="mt-3 text-sm text-slate-500">
            Update your photo, bio and details. This is how guests and hosts see you on Staynest.
          </p>
        </div>
      )}
    </main>
  );
};

export default ProfilePage;
