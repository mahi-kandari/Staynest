import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capsuleEnterAction, nextCapsuleSegment } from './capsuleFlow.js';

test('segments advance Where -> When -> Check out -> Who', () => {
  assert.equal(nextCapsuleSegment('where'), 'checkIn');
  assert.equal(nextCapsuleSegment('checkIn'), 'checkOut');
  assert.equal(nextCapsuleSegment('checkOut'), 'who');
  assert.equal(nextCapsuleSegment('who'), null);
  assert.equal(nextCapsuleSegment(''), null);
});

test('Enter in Where with free text advances to When, never searches', () => {
  assert.deepEqual(
    capsuleEnterAction({ section: 'where', hasHighlightedSuggestion: false }),
    { type: 'advance', next: 'checkIn' },
  );
});

test('Enter in Where with a highlighted suggestion selects it', () => {
  assert.deepEqual(
    capsuleEnterAction({ section: 'where', hasHighlightedSuggestion: true }),
    { type: 'select-suggestion' },
  );
});

test('Enter confirms When and Check out by advancing', () => {
  assert.deepEqual(capsuleEnterAction({ section: 'checkIn' }), { type: 'advance', next: 'checkOut' });
  assert.deepEqual(capsuleEnterAction({ section: 'checkOut' }), { type: 'advance', next: 'who' });
});

test('only Enter on Who searches', () => {
  assert.deepEqual(capsuleEnterAction({ section: 'who' }), { type: 'search' });
  assert.deepEqual(capsuleEnterAction({ section: '' }), { type: 'none' });
  assert.deepEqual(capsuleEnterAction(), { type: 'none' });
});
