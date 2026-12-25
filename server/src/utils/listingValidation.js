// Shared create/update validation for listings. Pure and testable:
// multipart form fields arrive as strings, JSON bodies as typed
// values; both are accepted, anything else is a 400, never a 500.
// Returns { error } or { value } where value holds only the fields
// that were provided (plus defaults on create), already coerced.

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const toNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return null;
};

const textField = (body, key, label, { required, min = 0, max, allowEmpty = false }) => {
  const raw = body[key];
  if (raw === undefined) {
    return required ? { error: `${label} is required` } : {};
  }
  if (typeof raw !== 'string') return { error: `${label} must be text` };
  const value = raw.trim();
  if ((required || !allowEmpty) && !value) return { error: `${label} is required` };
  if (value.length < min) {
    return { error: `${label} must be at least ${min} characters` };
  }
  if (value.length > max) {
    return { error: `${label} must be ${max} characters or fewer` };
  }
  return { value };
};

const numberField = (body, key, label, { required, min, max, integer = false }) => {
  const raw = body[key];
  if (raw === undefined || raw === '') {
    return required ? { error: `${label} is required` } : {};
  }
  const value = toNumber(raw);
  if (value === null || (integer && !Number.isInteger(value))) {
    return { error: `${label} must be ${integer ? 'a whole number' : 'a number'}` };
  }
  if (value < min || value > max) {
    return { error: `${label} must be between ${min} and ${max}` };
  }
  return { value };
};

// partial=false (create): title/description/city/state/country/price
// are required and the rest default. partial=true (update): only
// provided fields are validated and returned.
export const validateListingInput = (body = {}, { partial = false } = {}) => {
  const value = {};
  const apply = (key, result) => {
    if (result.error) return result.error;
    if (result.value !== undefined) value[key] = result.value;
    return null;
  };

  const checks = [
    ['title', textField(body, 'title', 'Title', { required: !partial, min: 5, max: 120 })],
    ['description', textField(body, 'description', 'Description', { required: !partial, min: 1, max: 5000 })],
    ['category', textField(body, 'category', 'Category', { required: false, max: 60, allowEmpty: true })],
    ['propertyType', textField(body, 'propertyType', 'Property type', { required: false, max: 60, allowEmpty: true })],
    ['address', textField(body, 'address', 'Address', { required: false, max: 300, allowEmpty: true })],
    ['city', textField(body, 'city', 'City', { required: !partial, max: 100 })],
    ['state', textField(body, 'state', 'State', { required: !partial, max: 100 })],
    ['country', textField(body, 'country', 'Country', { required: !partial, max: 100 })],
    ['price', numberField(body, 'price', 'Price per night', { required: !partial, min: 100, max: 1_000_000 })],
    ['cleaningFee', numberField(body, 'cleaningFee', 'Cleaning fee', { required: false, min: 0, max: 100_000 })],
    ['serviceFee', numberField(body, 'serviceFee', 'Service fee', { required: false, min: 0, max: 100_000 })],
    ['guests', numberField(body, 'guests', 'Guests', { required: false, min: 1, max: 50, integer: true })],
    ['bedrooms', numberField(body, 'bedrooms', 'Bedrooms', { required: false, min: 0, max: 50, integer: true })],
    ['beds', numberField(body, 'beds', 'Beds', { required: false, min: 0, max: 50, integer: true })],
    ['bathrooms', numberField(body, 'bathrooms', 'Bathrooms', { required: false, min: 0, max: 50 })],
  ];
  for (const [key, result] of checks) {
    const error = apply(key, result);
    if (error) return { error };
  }
  // Empty category/property type means "use the default" (create) or
  // "leave unchanged" (update), matching the host wizard's payload.
  if (value.category === '') delete value.category;
  if (value.propertyType === '') delete value.propertyType;
  // Bathrooms may be in half steps (1.5) but nothing finer.
  if (value.bathrooms !== undefined && !Number.isInteger(value.bathrooms * 2)) {
    return { error: 'Bathrooms must be in half steps (for example 1.5)' };
  }

  for (const [key, label] of [['checkInTime', 'Check-in time'], ['checkOutTime', 'Check-out time']]) {
    if (body[key] === undefined || body[key] === '') continue;
    if (typeof body[key] !== 'string' || !TIME_PATTERN.test(body[key].trim())) {
      return { error: `${label} must be in HH:MM 24-hour format` };
    }
    value[key] = body[key].trim();
  }

  if (body.amenities !== undefined) {
    if (!Array.isArray(body.amenities)) return { error: 'Amenities must be a list' };
    if (body.amenities.length > 50) return { error: 'Amenities are limited to 50 items' };
    const amenities = [];
    for (const amenity of body.amenities) {
      if (typeof amenity !== 'string' || !amenity.trim() || amenity.trim().length > 80) {
        return { error: 'Each amenity must be text of 80 characters or fewer' };
      }
      if (!amenities.includes(amenity.trim())) amenities.push(amenity.trim());
    }
    value.amenities = amenities;
  }

  if (!partial) {
    value.category = value.category || 'Trending';
    value.propertyType = value.propertyType || 'Entire place';
    value.address = value.address ?? '';
    value.cleaningFee = value.cleaningFee ?? 200;
    value.serviceFee = value.serviceFee ?? 300;
    value.guests = value.guests ?? 1;
    value.bedrooms = value.bedrooms ?? 1;
    value.beds = value.beds ?? 1;
    value.bathrooms = value.bathrooms ?? 1;
    value.checkInTime = value.checkInTime || '14:00';
    value.checkOutTime = value.checkOutTime || '11:00';
    value.amenities = value.amenities ?? ['Wifi', 'Kitchen', 'Free parking'];
  }
  return { value };
};
