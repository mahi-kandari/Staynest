import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyHostDraft, validateHostStep } from './hostWizard.js';

const filledDraft = () => {
  const { formData } = emptyHostDraft();
  return {
    ...formData,
    category: 'Homestays',
    latitude: 32.2396,
    longitude: 77.1887,
    city: 'Manali',
    country: 'India',
    title: 'Sunny cottage near Old Manali',
    description: 'A quiet cottage with a garden, mountain views and a kitchen for slow mornings.',
    price: 2800,
  };
};

test('empty draft fails the first steps with friendly errors', () => {
  const { formData, amenities } = emptyHostDraft();
  assert.match(validateHostStep('type', formData, amenities, 0), /category/);
  assert.match(validateHostStep('location', formData, amenities, 0), /Pin your place/);
  assert.match(validateHostStep('amenities', formData, amenities, 0), /amenity/);
  assert.match(validateHostStep('photos', formData, amenities, 1), /2 more photos/);
  assert.match(validateHostStep('title', formData, amenities, 3), /title/);
  assert.match(validateHostStep('price', formData, amenities, 3), /price/);
});

test('basics require guests, beds and bathrooms', () => {
  const formData = { ...filledDraft(), guests: 0 };
  assert.match(validateHostStep('basics', formData, ['Wi-Fi'], 3), /guest/);
  assert.equal(validateHostStep('basics', filledDraft(), ['Wi-Fi'], 3), '');
});

test('photo count must be between 3 and 6', () => {
  const formData = filledDraft();
  assert.match(validateHostStep('photos', formData, ['Wi-Fi'], 2), /1 more photo/);
  assert.equal(validateHostStep('photos', formData, ['Wi-Fi'], 3), '');
  assert.equal(validateHostStep('photos', formData, ['Wi-Fi'], 6), '');
  assert.match(validateHostStep('photos', formData, ['Wi-Fi'], 7), /Up to 6/);
});

test('review re-validates every step', () => {
  const formData = filledDraft();
  assert.equal(validateHostStep('review', formData, ['Wi-Fi', 'Kitchen'], 4), '');
  assert.match(
    validateHostStep('review', { ...formData, price: '' }, ['Wi-Fi'], 4),
    /price/
  );
});

test('location requires a map pin', () => {
  assert.match(
    validateHostStep('location', { ...filledDraft(), latitude: '', longitude: '' }, ['Wi-Fi'], 3),
    /Pin your place/,
  );
  assert.equal(validateHostStep('location', filledDraft(), ['Wi-Fi'], 3), '');
});
