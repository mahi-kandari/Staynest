import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addressFromNominatim,
  isValidCoordinatePair,
  placeFromNominatim,
} from './locationPicker.js';

test('coordinate pairs must be real, in range, and non-empty', () => {
  assert.equal(isValidCoordinatePair(29.2183, 79.513), true);
  assert.equal(isValidCoordinatePair('29.2183', '79.513'), true);
  assert.equal(isValidCoordinatePair('', ''), false);
  assert.equal(isValidCoordinatePair(null, 79.513), false);
  assert.equal(isValidCoordinatePair(0, 0), false);
  assert.equal(isValidCoordinatePair(91, 79.513), false);
  assert.equal(isValidCoordinatePair(29.2183, 181), false);
  assert.equal(isValidCoordinatePair('abc', 79.513), false);
});

test('nominatim results normalise into listing address fields', () => {
  const place = placeFromNominatim({
    lat: '29.2183004',
    lon: '79.5130004',
    display_name: 'Little Riyasat, Kaladungi Road, Haldwani, Uttarakhand, India',
    address: {
      road: 'Kaladungi Road',
      suburb: 'Rampur',
      city: 'Haldwani',
      state: 'Uttarakhand',
      country: 'India',
    },
  });
  assert.equal(place.latitude, 29.2183);
  assert.equal(place.longitude, 79.513);
  assert.equal(place.city, 'Haldwani');
  assert.equal(place.state, 'Uttarakhand');
  assert.equal(place.country, 'India');
  assert.match(place.address, /Kaladungi Road/);
});

test('village results use the village as city', () => {
  const fields = addressFromNominatim({
    display_name: 'Kaladungi, Nainital, Uttarakhand, India',
    address: { village: 'Kaladungi', county: 'Nainital', state: 'Uttarakhand', country: 'India' },
  });
  assert.equal(fields.city, 'Kaladungi');
  assert.equal(placeFromNominatim({ lat: 'x', lon: 'y' }), null);
});
