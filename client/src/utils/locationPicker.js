// Pure helpers for the Blinkit-style map pin picker: coordinate
// validation and turning Nominatim (OpenStreetMap) geocoding results
// into the address fields the listing form already uses.

export const isValidCoordinatePair = (latitude, longitude) => {
  if (latitude === '' || latitude === null || latitude === undefined) return false;
  if (longitude === '' || longitude === null || longitude === undefined) return false;
  const lat = Number(latitude);
  const lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
    && !(lat === 0 && lng === 0);
};

export const roundCoordinate = (value) => Math.round(Number(value) * 1e6) / 1e6;

// Nominatim address objects vary a lot across India: city may arrive
// as town/village/county, state as state_district, and the street
// part is scattered across road/neighbourhood/suburb. Normalise into
// { address, city, state, country } without inventing anything.
export const addressFromNominatim = (result) => {
  const address = result?.address || {};
  const city = address.city || address.town || address.village
    || address.municipality || address.county || '';
  const state = address.state || address.state_district || '';
  const country = address.country || '';
  const streetParts = [
    address.house_number,
    address.road,
    address.neighbourhood,
    address.suburb,
    address.village && address.village !== city ? address.village : null,
  ].filter(Boolean);
  const street = [...new Set(streetParts)].join(', ');
  return {
    // Keep the street-level part as the (private) address; fall back
    // to the first chunk of the display name when there is none.
    address: street || String(result?.display_name || '').split(',')[0]?.trim() || '',
    city,
    state,
    country,
  };
};

export const placeFromNominatim = (result) => {
  const latitude = Number(result?.lat);
  const longitude = Number(result?.lon);
  if (!isValidCoordinatePair(latitude, longitude)) return null;
  return {
    latitude: roundCoordinate(latitude),
    longitude: roundCoordinate(longitude),
    label: result.display_name || '',
    ...addressFromNominatim(result),
  };
};

export const nominatimSearchUrl = (query) => (
  'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=in&q='
  + encodeURIComponent(query)
);

export const nominatimReverseUrl = (latitude, longitude) => (
  'https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18'
  + `&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
);
