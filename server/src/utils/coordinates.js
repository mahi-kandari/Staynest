// Hosts pin their exact location in the wizard (Blinkit-style).
// Coordinates are required for new listings and validated here so a
// bad pin can never reach the database; guests only ever see the
// approximate area on the detail page.

export const parseCoordinate = (value, min, max) => {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
};

export const parseCoordinatePair = (latitude, longitude) => {
  const lat = parseCoordinate(latitude, -90, 90);
  const lng = parseCoordinate(longitude, -180, 180);
  if (lat === null || lng === null || (lat === 0 && lng === 0)) return null;
  return { latitude: lat, longitude: lng };
};

export const PIN_REQUIRED_MESSAGE = 'Pin your place on the map so guests can find the area.';
