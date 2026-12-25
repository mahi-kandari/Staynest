// Defensive normalisers for the reviews endpoint. The listing page must
// render even if the server is an older build (no stats), returns
// numeric strings (Postgres NUMERIC), or sends partial shapes.

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export const normaliseReview = (review) => {
  if (!review || typeof review !== 'object') return null;
  const guest = review.guest && typeof review.guest === 'object' ? review.guest : {};
  return {
    ...review,
    _id: review._id ?? review.id ?? Math.random().toString(36).slice(2),
    rating: toNumber(review.rating) ?? 0,
    comment: typeof review.comment === 'string' ? review.comment : '',
    photos: Array.isArray(review.photos)
      ? review.photos.filter((photo) => typeof photo === 'string' && photo)
      : [],
    guest: {
      _id: guest._id ?? guest.id ?? null,
      name: typeof guest.name === 'string' && guest.name.trim() ? guest.name : 'Guest',
      avatar: typeof guest.avatar === 'string' ? guest.avatar : '',
      createdAt: guest.createdAt ?? guest.created_at ?? null,
    },
  };
};

export const normaliseReviewsPayload = (payload) => {
  const data = payload && typeof payload === 'object'
    ? (payload.data && typeof payload.data === 'object' ? payload.data : payload)
    : {};
  const rawReviews = Array.isArray(data.reviews) ? data.reviews : [];
  const reviews = rawReviews.map(normaliseReview).filter(Boolean);
  return {
    reviews,
    totalCount: toNumber(data.totalCount) ?? reviews.length,
    stats: normaliseReviewStats(data.stats, reviews),
  };
};

export const normaliseReviewStats = (stats, reviews = []) => {
  const safeReviews = Array.isArray(reviews) ? reviews : [];
  const source = stats && typeof stats === 'object' ? stats : {};

  let averageRating = toNumber(source.averageRating ?? source.average);
  if (averageRating === null && safeReviews.length) {
    averageRating = safeReviews.reduce((sum, review) => sum + (toNumber(review?.rating) ?? 0), 0)
      / safeReviews.length;
  }
  if (averageRating !== null) {
    averageRating = Math.round(Math.min(5, Math.max(0, averageRating)) * 10) / 10;
  }

  const rawDistribution = Array.isArray(source.distribution) ? source.distribution : [];
  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const entry = rawDistribution.find((item) => toNumber(item?.stars) === stars) || {};
    const fallbackCount = safeReviews.filter(
      (review) => Math.round(toNumber(review?.rating) ?? 0) === stars,
    ).length;
    const count = toNumber(entry.count) ?? fallbackCount;
    let share = toNumber(entry.share);
    if (share === null) share = safeReviews.length ? count / safeReviews.length : 0;
    return { stars, count, share: Math.min(1, Math.max(0, share)) };
  });

  const rawCategories = source.categories && typeof source.categories === 'object'
    ? source.categories
    : {};
  const categories = {};
  for (const [key, value] of Object.entries(rawCategories)) {
    const average = toNumber(value?.average ?? value);
    categories[key] = {
      average: average === null ? null : Math.round(Math.min(5, Math.max(0, average)) * 10) / 10,
      count: toNumber(value?.count) ?? 0,
    };
  }

  return { averageRating, distribution, categories };
};

export const normaliseSummary = (payload) => {
  const data = payload && typeof payload === 'object'
    ? (payload.data && typeof payload.data === 'object' ? payload.data : payload)
    : null;
  if (!data || data.available !== true) return null;
  const cleanItems = (items) => (Array.isArray(items) ? items : [])
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      topic: typeof item.topic === 'string' ? item.topic : '',
      quote: typeof item.quote === 'string' ? item.quote : '',
    }))
    .filter((item) => item.topic || item.quote);
  return {
    ...data,
    verdict: typeof data.verdict === 'string' ? data.verdict : '',
    loved: cleanItems(data.loved),
    headsUp: cleanItems(data.headsUp),
    topics: (Array.isArray(data.topics) ? data.topics : [])
      .filter((topic) => topic && typeof topic === 'object')
      .map((topic) => ({
        name: typeof topic.name === 'string' ? topic.name : 'Topic',
        mentions: (Array.isArray(topic.mentions) ? topic.mentions : [])
          .filter((mention) => mention && typeof mention === 'object')
          .map((mention) => ({
            review_id: mention.review_id ?? mention.reviewId ?? '',
            quote: typeof mention.quote === 'string' ? mention.quote : '',
            sentiment: mention.sentiment === 'negative' ? 'negative' : 'positive',
          })),
      })),
  };
};
