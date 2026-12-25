// Category ratings collected alongside the overall stay rating.
// `field` is the API/form name, `column` the reviews table column and
// `key` the name used in serialized reviews and aggregate stats.
export const REVIEW_CATEGORIES = [
  { key: 'cleanliness', field: 'cleanliness', column: 'cleanliness', label: 'Cleanliness' },
  { key: 'accuracy', field: 'accuracy', column: 'accuracy', label: 'Accuracy' },
  { key: 'checkin', field: 'checkin', column: 'checkin', label: 'Check-in' },
  { key: 'communication', field: 'communication', column: 'communication', label: 'Communication' },
  { key: 'location', field: 'location', column: 'location', label: 'Location' },
  { key: 'value', field: 'valueRating', column: 'value_rating', label: 'Value' },
];

const isBlank = (value) => value === undefined || value === null || value === '';

// Legacy migrated databases may hold rating columns as TEXT, where
// AVG(rating)/ROUND(rating) throw instead of aggregating. Cast via
// text, blanking empties and anything non-numeric to NULL so AVG /
// COUNT / ROUND only ever see real numbers (or skip the row).
export const numericSql = (expression) =>
  `(CASE WHEN BTRIM(${expression}::text) ~ '^-?[0-9]+(\\.[0-9]+)?$' ` +
  `THEN NULLIF(BTRIM(${expression}::text), '')::numeric END)`;

// Aggregate query for GET /listings/:id/reviews stats. Kept here so
// tests can pin the SQL shape — a missing comma before the category
// aggregates once made every reviews request 500 with a syntax error.
export const buildListingReviewStatsQuery = () => {
  const categoryAggregates = REVIEW_CATEGORIES.map((category) => `
              AVG(${numericSql(category.column)}) AS ${category.column}_average,
              COUNT(${numericSql(category.column)})::INTEGER AS ${category.column}_count`).join(',');
  const rating = numericSql('rating');
  return `SELECT COUNT(*)::INTEGER AS total_count,
              AVG(${rating}) AS average_rating,
              COUNT(*) FILTER (WHERE ROUND(${rating}) = 5)::INTEGER AS rating_5_count,
              COUNT(*) FILTER (WHERE ROUND(${rating}) = 4)::INTEGER AS rating_4_count,
              COUNT(*) FILTER (WHERE ROUND(${rating}) = 3)::INTEGER AS rating_3_count,
              COUNT(*) FILTER (WHERE ROUND(${rating}) = 2)::INTEGER AS rating_2_count,
              COUNT(*) FILTER (WHERE ROUND(${rating}) = 1)::INTEGER AS rating_1_count,${categoryAggregates}
       FROM reviews WHERE listing_id = $1`;
};

// Optional sub-ratings: blank stays null (never invented), anything
// provided must be a whole star from 1 to 5.
export const validateCategoryRatings = (body = {}) => {
  const value = {};
  for (const category of REVIEW_CATEGORIES) {
    const raw = body[category.field] ?? body[category.column];
    if (isBlank(raw)) {
      value[category.key] = null;
      continue;
    }
    const rating = Number(raw);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { error: `${category.label} rating must be a whole number from 1 to 5.`, value: null };
    }
    value[category.key] = rating;
  }
  return { error: null, value };
};

const round1 = (value) => Math.round(value * 10) / 10;

// Shape the aggregate row from getListingReviews into the stats the
// detail page renders. Category averages are null when nobody rated
// that category, so the UI hides the column instead of inventing one.
export const buildReviewStats = (row = {}) => {
  const totalCount = Number(row.total_count) || 0;
  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const count = Number(row[`rating_${stars}_count`]) || 0;
    return {
      stars,
      count,
      share: totalCount > 0 ? count / totalCount : 0,
    };
  });
  const categories = {};
  for (const category of REVIEW_CATEGORIES) {
    const average = row[`${category.column}_average`];
    const count = Number(row[`${category.column}_count`]) || 0;
    categories[category.key] = {
      average: average === null || average === undefined || count === 0
        ? null
        : round1(Number(average)),
      count,
    };
  }
  return {
    totalCount,
    averageRating: totalCount > 0 && row.average_rating !== null && row.average_rating !== undefined
      ? round1(Number(row.average_rating))
      : null,
    distribution,
    categories,
    hasCategoryRatings: Object.values(categories).some((category) => category.average !== null),
  };
};

// Pure equivalent over review rows, used by tests and any caller that
// already has the reviews in hand.
export const summarizeReviewRatings = (reviews = []) => {
  // Ratings may arrive as strings from legacy TEXT columns; blanks or
  // junk must not drag the average toward 0 or land in a bucket.
  const ratings = reviews
    .map((review) => review.rating)
    .filter((value) => !isBlank(value) && Number.isFinite(Number(value)))
    .map(Number);
  const row = {
    total_count: reviews.length,
    average_rating: ratings.length
      ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
      : null,
  };
  for (const stars of [5, 4, 3, 2, 1]) {
    row[`rating_${stars}_count`] = ratings.filter(
      (rating) => Math.min(5, Math.max(1, Math.round(rating))) === stars,
    ).length;
  }
  for (const category of REVIEW_CATEGORIES) {
    const values = reviews
      .map((review) => review[category.key] ?? review[category.column])
      .filter((value) => !isBlank(value))
      .map(Number)
      .filter((value) => Number.isFinite(value));
    row[`${category.column}_count`] = values.length;
    row[`${category.column}_average`] = values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : null;
  }
  return buildReviewStats(row);
};
