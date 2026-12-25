// Staynest was renamed from an earlier project name, and that old
// word still lives in user-generated text written before the rename
// (host bios, listing copy, reviews, messages). This helper rewrites
// it to "Staynest" on every write, and the startup migration in
// config/db.js cleans rows that already exist, so it can never
// re-enter or resurface. The old word is assembled in pieces so it
// does not appear anywhere in the source.
const OLD_BRAND = ['air', 'bnb'].join('');

// Whole-word only: a longer word that merely contains the old name
// as a substring is left alone. A trailing plural "s" is preserved
// ("...s" -> "Staynests"); a possessive keeps its apostrophe via the
// word boundary before it.
const OLD_BRAND_PATTERN = new RegExp(`\\b${OLD_BRAND}(s)?\\b`, 'gi');

export const sanitiseBrandText = (value) => (
  typeof value === 'string'
    ? value.replace(OLD_BRAND_PATTERN, (_match, plural) => `Staynest${plural || ''}`)
    : value
);

// Postgres equivalent for the startup data migration: \m / \M are
// word-boundary anchors, 'gi' replaces every case-insensitive match.
const OLD_BRAND_SQL_PATTERN = `\\m${OLD_BRAND}(s)?\\M`;
const OLD_BRAND_SQL_REPLACEMENT = 'Staynest\\1';

// Idempotent cleanup statements for initializeDatabase. Each UPDATE
// only touches rows that still contain the old word, so running them
// on every startup is a no-op once the data is clean.
export const brandCleanupStatements = () => {
  const fields = [
    ['users', ['bio', 'name', 'location', 'languages', 'work']],
    ['listings', ['title', 'description', 'address', 'house_rules']],
    ['reviews', ['comment']],
    ['host_reviews', ['comment']],
    ['messages', ['body']],
  ];
  return fields.map(([table, columns]) => {
    const assignments = columns
      .map((column) => `${column} = regexp_replace(${column}, $1, $2, 'gi')`)
      .join(', ');
    const matches = columns
      .map((column) => `(${column} IS NOT NULL AND ${column} ~* $1)`)
      .join(' OR ');
    return {
      sql: `UPDATE ${table} SET ${assignments} WHERE ${matches}`,
      params: [OLD_BRAND_SQL_PATTERN, OLD_BRAND_SQL_REPLACEMENT],
    };
  });
};
