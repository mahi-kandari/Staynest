import { numericSql } from './reviewRatings.js';

// Host rating prefers real host reviews. Until a host has any, it
// falls back to reviews of their stays; ratingSource lets the UI label
// that fallback honestly ("Stay reviews" rather than "Host reviews").
//
// COUNT() over an empty set is 0, not NULL, so COALESCE(host, stay)
// would pick the host count of 0 and never reach the stay fallback.
// Selection must therefore branch on whether the host count is > 0.

const toCount = (value) => {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? Math.trunc(count) : 0;
};

const toRating = (value, count) => {
  if (count === 0 || value === null || value === undefined) return null;
  const rating = Number(value);
  return Number.isFinite(rating) && rating > 0 ? rating : null;
};

export const selectHostStats = ({
  hostReviewCount,
  hostRating,
  stayReviewCount,
  stayRating,
} = {}) => {
  const hostCount = toCount(hostReviewCount);
  if (hostCount > 0) {
    return {
      reviewsCount: hostCount,
      rating: toRating(hostRating, hostCount),
      ratingSource: 'host',
    };
  }
  const stayCount = toCount(stayReviewCount);
  return {
    reviewsCount: stayCount,
    rating: toRating(stayRating, stayCount),
    ratingSource: 'listing',
  };
};

// Selected columns shared by every query that serialises a listing with
// its host (listing list/detail, favourites, Trip Fit, bookings,
// my-listings). Requires hostStatsJoins() in the same query.
export const HOST_STATS_COLUMNS = `
         CASE WHEN host_review_stats.reviews_count > 0
              THEN host_review_stats.reviews_count
              ELSE stay_stats.reviews_count END AS host_reviews_count,
         CASE WHEN host_review_stats.reviews_count > 0
              THEN host_review_stats.rating
              ELSE stay_stats.rating END AS host_rating,
         CASE WHEN host_review_stats.reviews_count > 0 THEN 'host' ELSE 'listing' END AS host_rating_source,
         host_review_stats.reviews_count AS host_review_count,
         host_review_stats.rating AS host_review_rating,
         stay_stats.reviews_count AS stay_reviews_count,
         stay_stats.rating AS stay_rating,
         host_review_stats.communication AS host_communication,
         host_review_stats.hospitality AS host_hospitality,
         host_review_stats.accuracy AS host_accuracy`;

export const hostStatsJoins = (hostIdExpression = 'l.host_id') => `
  LEFT JOIN LATERAL (
    SELECT COUNT(r.id) AS reviews_count, AVG(${numericSql('r.rating')}) AS rating
    FROM reviews r JOIN listings hl ON hl.id = r.listing_id
    WHERE hl.host_id = ${hostIdExpression}
  ) stay_stats ON TRUE
  LEFT JOIN LATERAL (
    SELECT COUNT(hr.id) AS reviews_count, AVG(${numericSql('hr.rating')}) AS rating,
           AVG(${numericSql('hr.communication')}) AS communication,
           AVG(${numericSql('hr.hospitality')}) AS hospitality,
           AVG(${numericSql('hr.accuracy')}) AS accuracy
    FROM host_reviews hr
    WHERE hr.host_id = ${hostIdExpression}
  ) host_review_stats ON TRUE`;
