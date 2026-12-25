import test from 'node:test';
import assert from 'node:assert/strict';
import { brandCleanupStatements, sanitiseBrandText } from '../src/utils/brandText.js';
import { validateMessageInput } from '../src/utils/messages.js';
import { validateHostReviewInput } from '../src/utils/hostReviews.js';

// The pre-rename brand word, assembled so it never appears in source.
const OLD = ['air', 'bnb'].join('');
const Old = OLD[0].toUpperCase() + OLD.slice(1);

test('sanitiseBrandText rewrites every case variant to Staynest', () => {
  assert.equal(sanitiseBrandText(`${Old} community explorer`), 'Staynest community explorer');
  assert.equal(sanitiseBrandText(`booked via ${OLD} twice`), 'booked via Staynest twice');
  assert.equal(sanitiseBrandText(`${OLD.toUpperCase()}!`), 'Staynest!');
  assert.equal(sanitiseBrandText(`${Old} and ${OLD}`), 'Staynest and Staynest');
});

test('sanitiseBrandText keeps possessives and plurals readable', () => {
  assert.equal(sanitiseBrandText(`${Old}'s hosts`), "Staynest's hosts");
  assert.equal(sanitiseBrandText(`two ${OLD}s nearby`), 'two Staynests nearby');
});

test('sanitiseBrandText does not mangle longer words containing it', () => {
  assert.equal(sanitiseBrandText(`x${OLD} and ${OLD}x stay`), `x${OLD} and ${OLD}x stay`);
  assert.equal(sanitiseBrandText('A quiet Staynest stay'), 'A quiet Staynest stay');
});

test('sanitiseBrandText passes non-strings through untouched', () => {
  assert.equal(sanitiseBrandText(null), null);
  assert.equal(sanitiseBrandText(undefined), undefined);
  assert.equal(sanitiseBrandText(42), 42);
});

test('message and host-review validation sanitise on write', () => {
  const message = validateMessageInput({
    listingId: 'l1', body: `Saw you on ${Old}!`, senderId: 'g1', hostId: 'h1',
  });
  assert.equal(message.value.body, 'Saw you on Staynest!');

  const hostReview = validateHostReviewInput({
    bookingId: 'b1', rating: 5, comment: `Best ${OLD} host ever`,
  });
  assert.equal(hostReview.value.comment, 'Best Staynest host ever');
});

test('brand cleanup statements cover all user-generated text fields', () => {
  const statements = brandCleanupStatements();
  const sql = statements.map((statement) => statement.sql).join('\n');
  for (const target of [
    'UPDATE users', 'bio = regexp_replace',
    'UPDATE listings', 'title = regexp_replace', 'description = regexp_replace',
    'address = regexp_replace', 'house_rules = regexp_replace',
    'UPDATE reviews', 'UPDATE host_reviews', 'comment = regexp_replace',
    'UPDATE messages', 'body = regexp_replace',
  ]) {
    assert.ok(sql.includes(target), `missing ${target}`);
  }
  // Guarded so re-running on startup only touches matching rows,
  // and the old word itself is only ever a bound parameter.
  for (const statement of statements) {
    assert.match(statement.sql, /WHERE/);
    assert.match(statement.sql, /~\* \$1/);
    assert.ok(!statement.sql.toLowerCase().includes(OLD));
    assert.ok(statement.params[0].includes(OLD));
    assert.match(statement.params[1], /^Staynest/);
  }
});
