import assert from 'node:assert/strict';
import test from 'node:test';
import { listingCardTitle, stayTypeLabel } from './listingTitle.js';

const at = (propertyType, city = 'Manali', extra = {}) => ({
  title: 'Some Very Long Host Written Title',
  propertyType,
  location: { city, state: 'Himachal Pradesh', country: 'India' },
  ...extra,
});

test('type + place card titles', () => {
  assert.equal(listingCardTitle(at('Private room')), 'Room in Manali');
  assert.equal(listingCardTitle(at('Shared room')), 'Shared room in Manali');
  assert.equal(listingCardTitle(at('Entire villa')), 'Villa in Manali');
  assert.equal(listingCardTitle(at('Chalet')), 'Chalet in Manali');
  assert.equal(listingCardTitle(at('Farm stay', 'Vashist')), 'Farm stay in Vashist');
  assert.equal(listingCardTitle(at('Homestay', 'Kumarakom')), 'Homestay in Kumarakom');
  assert.equal(listingCardTitle(at('Hotel room', 'Rishikesh')), 'Hotel room in Rishikesh');
  assert.equal(listingCardTitle(at('Cabin', 'Old Manali')), 'Cabin in Old Manali');
  assert.equal(listingCardTitle(at('Entire place')), 'Home in Manali');
  assert.equal(listingCardTitle(at('Apartment', 'Bengaluru')), 'Apartment in Bengaluru');
});

test('country appended only outside India', () => {
  const villa = at('Villa', 'Wingene', { location: { city: 'Wingene', country: 'Belgium' } });
  assert.equal(listingCardTitle(villa), 'Villa in Wingene, Belgium');
  assert.equal(listingCardTitle(at('Villa', 'Candolim')), 'Villa in Candolim');
});

test('generic type falls back to a descriptive category', () => {
  assert.equal(listingCardTitle(at('Entire place', 'Morjim', { category: 'Villas' })), 'Villa in Morjim');
  assert.equal(listingCardTitle(at('Entire place', 'Manali', { category: 'Cabins' })), 'Cabin in Manali');
  assert.equal(listingCardTitle(at('Entire place', 'Goa', { category: 'Trending' })), 'Home in Goa');
  // A specific property type always wins over category.
  assert.equal(listingCardTitle(at('Private room', 'Manali', { category: 'Villas' })), 'Room in Manali');
});

test('unknown specific types are cleaned, not dropped', () => {
  assert.equal(stayTypeLabel({ propertyType: 'Entire heritage haveli' }), 'Heritage haveli');
});

test('missing type or city falls back to the original title', () => {
  assert.equal(listingCardTitle({ title: 'Little Riyasat', location: { city: 'Haldwani' } }), 'Little Riyasat');
  assert.equal(listingCardTitle({ title: 'Little Riyasat', propertyType: 'Villa' }), 'Little Riyasat');
  assert.equal(listingCardTitle({}), 'Stay');
});
