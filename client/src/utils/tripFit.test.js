import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreTripNeeds, tripFitHref, tripNeedsFromSearchParams } from './tripFit.js';

test('scores all requested needs and keeps unsupported listing details as not mentioned', () => {
  const fit = scoreTripNeeds({
    title: 'Remote-work cottage',
    description: 'High-speed Wi-Fi and a dedicated workspace.',
    amenities: [],
    price: 2000,
  }, {
    requirements: [
      { key: 'wifi' },
      { key: 'workspace' },
      { key: 'ground_floor_or_elevator' },
    ],
    budgetPerNight: 2500,
  });

  assert.equal(fit.matchedCount, 3);
  assert.equal(fit.totalCount, 4);
  assert.deepEqual(fit.notMentionedRequirements, ['No stairs']);
  assert.equal(fit.withinBudget, true);
});

test('reports explicit absence and over-budget prices without treating them as unknown', () => {
  const fit = scoreTripNeeds({
    title: 'City room',
    description: 'No Wi-Fi available.',
    amenities: [],
    price: 4500,
  }, {
    requirements: [{ key: 'wifi' }],
    budgetPerNight: 3000,
  });

  assert.equal(fit.matchedCount, 0);
  assert.equal(fit.totalCount, 2);
  assert.deepEqual(fit.unavailableRequirements, ['Wi-Fi']);
  assert.equal(fit.withinBudget, false);
});

test('requires explicit family and work amenities instead of matching generic wording', () => {
  const needs = {
    requirements: [{ key: 'workspace' }, { key: 'family_friendly' }],
    budgetPerNight: null,
  };
  const vagueListing = scoreTripNeeds({
    description: 'A hotel for families and friends with a front desk.',
    amenities: ['Wi-Fi'],
  }, needs);
  const supportedListing = scoreTripNeeds({
    description: '',
    amenities: ['Co-working space', 'Family room'],
  }, needs);

  assert.deepEqual(vagueListing.notMentionedRequirements, ['Workspace', 'Family-friendly']);
  assert.deepEqual(supportedListing.matchedRequirements, ['Workspace', 'Family-friendly']);
});

test('scores distinct step-free and accessibility features when listings state them', () => {
  const fit = scoreTripNeeds({
    description: '',
    amenities: ['Ground-floor bedroom', 'Elevator', 'Accessible bathroom'],
  }, {
    requirements: [
      { key: 'ground_floor' },
      { key: 'elevator' },
      { key: 'accessible' },
    ],
    budgetPerNight: null,
  });

  assert.deepEqual(fit.matchedRequirements, [
    'Ground-floor access',
    'Elevator or lift',
    'Accessibility features',
  ]);
  assert.deepEqual(fit.notMentionedRequirements, []);
});

test('carries only supported needs and budget into the listing URL', () => {
  const href = tripFitHref('stay-1', {
    requirements: [{ key: 'wifi' }, { key: 'unknown' }],
    budgetPerNight: 2500,
  });
  const params = new URLSearchParams(href.split('?')[1]);
  const needs = tripNeedsFromSearchParams(params);

  assert.equal(href, '/listings/stay-1?tf=wifi&budget=2500');
  assert.deepEqual(needs.requirements.map((need) => need.key), ['wifi']);
  assert.equal(needs.budgetPerNight, 2500);
});
