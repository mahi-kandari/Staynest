import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  KeyRound,
  LoaderCircle,
  Map as MapIcon,
  MessageCircle,
  Sparkles,
  Star,
  Tag,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import api from '../../api/axios';
import UserAvatar from '../common/UserAvatar';
import {
  normaliseReviewsPayload,
  normaliseSummary,
} from '../../utils/reviewStats';

const CATEGORY_COLUMNS = [
  ['cleanliness', 'Cleanliness', Sparkles],
  ['checkin', 'Check-in', KeyRound],
  ['communication', 'Communication', MessageCircle],
  ['location', 'Location', MapIcon],
  ['value', 'Value', Tag],
];

const PAGE_SIZE = 6;

const getRequestError = (error, fallback) => error.response?.data?.message || fallback;

const relativeTime = (value) => {
  if (!value) return '';
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  const years = Math.floor(months / 12);
  return years === 1 ? '1 year ago' : `${years} years ago`;
};

const timeOnStaynest = (value) => {
  if (!value) return '';
  const months = Math.floor((Date.now() - new Date(value).getTime()) / (30.44 * 86400000));
  if (months < 1) return 'New to Staynest';
  if (months < 12) return months === 1 ? '1 month on Staynest' : `${months} months on Staynest`;
  const years = Math.floor(months / 12);
  return years === 1 ? '1 year on Staynest' : `${years} years on Staynest`;
};

const ReviewComment = ({ comment }) => {
  const [expanded, setExpanded] = useState(false);
  const isLong = comment.length > 220;
  return (
    <div className="mt-2">
      <p className={`whitespace-pre-line text-[15px] leading-relaxed text-slate-800 ${isLong && !expanded ? 'line-clamp-3' : ''}`}>
        {comment}
      </p>
      {isLong && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="mt-1.5 text-[15px] font-semibold text-slate-900 underline underline-offset-2 hover:text-rose-600"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
};

const ListingReviews = ({ listingId }) => {
  const [reviews, setReviews] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [stats, setStats] = useState(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    let active = true;
    api.get(`/listings/${listingId}/reviews`)
      .then(({ data }) => {
        if (!active) return;
        // Defensive: an older server build may not send stats (or may
        // send numeric strings); normalising keeps the page rendering.
        const payload = normaliseReviewsPayload(data);
        setReviews(payload.reviews);
        setTotalCount(payload.totalCount);
        setStats(payload.stats);
      })
      .catch((error) => {
        if (active) setReviewsError(getRequestError(error, 'Could not load property reviews.'));
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });
    return () => { active = false; };
  }, [listingId]);

  useEffect(() => {
    let active = true;
    api.get(`/listings/${listingId}/reviews/summary`)
      .then(({ data }) => { if (active) setSummary(normaliseSummary(data)); })
      .catch((error) => {
        if (active) setSummaryError(getRequestError(error, 'Could not load the review summary.'));
      });
    return () => { active = false; };
  }, [listingId]);

  const average = typeof stats?.averageRating === 'number' ? stats.averageRating : null;
  const distribution = Array.isArray(stats?.distribution) ? stats.distribution : [];
  const categoryColumns = CATEGORY_COLUMNS
    .map(([key, label, Icon]) => ({ key, label, Icon, ...(stats?.categories?.[key] || {}) }))
    .filter((column) => typeof column.average === 'number');
  const hasSample = reviews.some((review) => review.isSample);
  return (
    <section className="border-t border-slate-200 py-10" aria-labelledby="listing-reviews-heading">
      <h2 id="listing-reviews-heading" className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
        <Star aria-hidden="true" className="h-6 w-6 fill-slate-900 text-slate-900" />
        {average !== null ? average.toFixed(1) : '—'}
        <span aria-hidden="true">·</span>
        {totalCount} {totalCount === 1 ? 'review' : 'reviews'}
      </h2>
      {hasSample && (
        <p className="mt-1.5 text-[13px] text-slate-500">Demo preview includes fictional sample reviews.</p>
      )}

      {reviewsLoading ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-slate-600">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Loading reviews…
        </p>
      ) : reviewsError ? (
        <p role="alert" className="mt-6 flex items-center gap-2 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4" /> {reviewsError}
        </p>
      ) : reviews.length === 0 ? (
        <p className="mt-6 text-sm text-slate-600">No guest reviews yet.</p>
      ) : (
        <>
          {/* Rating breakdown: overall distribution + category scores */}
          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-[minmax(180px,1.4fr)_repeat(5,minmax(0,1fr))] lg:gap-x-0 lg:divide-x lg:divide-slate-200">
            <div className="col-span-2 pr-0 sm:col-span-3 lg:col-span-1 lg:pr-8">
              <h3 className="text-sm font-semibold text-slate-900">Overall rating</h3>
              <div className="mt-3 space-y-1.5">
                {distribution.map(({ stars, count, share }) => (
                  <div key={stars} className="flex items-center gap-2.5" aria-label={`${count} ${stars}-star reviews`}>
                    <span className="w-3 text-xs text-slate-600">{stars}</span>
                    <span aria-hidden="true" className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <span className="block h-full rounded-full bg-slate-900" style={{ width: `${Math.round(share * 100)}%` }} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {categoryColumns.map(({ key, label, Icon, average: categoryAverage }) => (
              <div key={key} className="lg:px-6">
                <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
                <p className="mt-1.5 text-base font-semibold text-slate-900">{categoryAverage.toFixed(1)}</p>
                <Icon aria-hidden="true" className="mt-5 h-7 w-7 text-slate-800" strokeWidth={1.5} />
              </div>
            ))}
          </div>

          {/* Compact summary strip: verdict + loved / heads-up only */}
          {summaryError ? (
            <p className="mt-8 text-sm text-rose-700">{summaryError}</p>
          ) : summary?.available && (
            <div className="mt-10 border-y border-slate-200 py-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {summary.verdict && (
                  <p className="text-[15px] font-semibold text-slate-900">{summary.verdict}</p>
                )}
                {summary.source === 'demo' && (
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Demo preview</span>
                )}
              </div>
              <div className="mt-3 grid gap-x-10 gap-y-2 text-sm leading-6 text-slate-700 md:grid-cols-2">
                {summary.loved?.length > 0 && (
                  <p className="flex gap-2">
                    <ThumbsUp aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-slate-700" />
                    <span>
                      <span className="font-semibold text-slate-900">Loved:</span>{' '}
                      {summary.loved.slice(0, 2).map((item) => `${item.topic} — “${item.quote}”`).join(' · ')}
                    </span>
                  </p>
                )}
                {summary.headsUp?.length > 0 && (
                  <p className="flex gap-2">
                    <ThumbsDown aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      <span className="font-semibold text-slate-900">Heads-up:</span>{' '}
                      {summary.headsUp.slice(0, 2).map((item) => `${item.topic} — “${item.quote}”`).join(' · ')}
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Review cards */}
          <div className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-2">
            {reviews.slice(0, visibleCount).map((review) => (
              <article key={review._id} className="min-w-0">
                <div className="flex items-center gap-3">
                  {review.guest._id ? (
                    <Link to={`/users/${review.guest._id}`} aria-label={`${review.guest.name}'s profile`}>
                      <UserAvatar name={review.guest.name} avatar={review.guest.avatar} seed={review.guest._id} className="h-12 w-12 text-lg font-semibold" />
                    </Link>
                  ) : (
                    <UserAvatar name={review.guest.name} avatar={review.guest.avatar} seed={review.guest._id} className="h-12 w-12 text-lg font-semibold" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-slate-900">{review.guest.name}</p>
                    {timeOnStaynest(review.guest.createdAt) && (
                      <p className="text-sm text-slate-500">{timeOnStaynest(review.guest.createdAt)}</p>
                    )}
                  </div>
                </div>
                <p className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                  <span className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 ${value <= Math.round(review.rating) ? 'fill-slate-900 text-slate-900' : 'fill-slate-200 text-slate-200'}`}
                      />
                    ))}
                  </span>
                  <span aria-hidden="true">·</span>
                  {relativeTime(review.createdAt)}
                  {review.isSample && <span>· Demo review</span>}
                </p>
                {review.comment && <ReviewComment comment={review.comment} />}
                {review.photos?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {review.photos.map((photo, index) => (
                      <a key={`${photo}-${index}`} href={photo} target="_blank" rel="noreferrer" className="block">
                        <img
                          src={photo}
                          alt={`Guest review photo ${index + 1}`}
                          loading="lazy"
                          className="h-20 w-20 rounded-xl object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>

          {visibleCount < reviews.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              className="mt-10 rounded-xl border border-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
            >
              Show more reviews
            </button>
          )}
          {totalCount > reviews.length && visibleCount >= reviews.length && (
            <p className="mt-6 text-xs text-slate-500">Showing the latest {reviews.length} of {totalCount} reviews.</p>
          )}
        </>
      )}
    </section>
  );
};

export default ListingReviews;
