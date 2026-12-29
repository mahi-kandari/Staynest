// Become a Host wizard: step definitions, validation and the
// cancellation policy choices (texts match the server whitelist in
// server/src/utils/serializers.js exactly).

export const HOST_WIZARD_STEPS = [
  { id: 'type', label: 'Place type' },
  { id: 'location', label: 'Location' },
  { id: 'basics', label: 'Basics' },
  { id: 'amenities', label: 'Amenities' },
  { id: 'photos', label: 'Photos' },
  { id: 'title', label: 'Title & description' },
  { id: 'price', label: 'Price & policy' },
  { id: 'review', label: 'Review' },
];

export const CANCELLATION_POLICIES = [
  {
    id: 'standard',
    label: 'Standard',
    text: 'Free cancellation for 48 hours after booking; 50% refund up to 5 days before check-in.',
    blurb: 'A balanced middle ground most hosts start with.',
  },
  {
    id: 'flexible',
    label: 'Flexible',
    text: 'Flexible: full refund up to 24 hours before check-in; after that, the first night is non-refundable.',
    blurb: 'Easiest on guests — tends to attract more bookings.',
  },
  {
    id: 'moderate',
    label: 'Moderate',
    text: 'Moderate: full refund up to 5 days before check-in; 50% refund after that until check-in day.',
    blurb: 'More protection for you if plans change late.',
  },
];

// Amenities offered in the wizard. The first group is what Trip Fit
// matching looks for, so hosts who tick honestly get ranked for the
// guests who actually want those things.
export const HOST_AMENITY_GROUPS = [
  {
    label: 'Guests search for these',
    amenities: [
      'Wi-Fi',
      'Dedicated workspace',
      'Kitchen',
      'Free parking',
      'Pool',
      'Pet-friendly',
      'Step-free entrance',
      'Ground-floor bedroom',
      'Elevator',
      'Quiet room',
      'Air conditioning',
      'Beach access',
      'Late checkout',
      'Family room',
    ],
  },
  {
    label: 'More to offer',
    amenities: [
      'Hot tub',
      'Patio or balcony',
      'Balcony',
      'Breakfast',
      'Smart TV',
      'Washing machine',
      'Heating',
      'BBQ grill',
      'Indoor fireplace',
      'Outdoor seating',
      'Garden',
      'Smoke alarm',
      'Fire extinguisher',
      'First-aid kit',
    ],
  },
];

export const emptyHostDraft = () => ({
  formData: {
    title: '',
    description: '',
    category: '',
    propertyType: 'Entire place',
    address: '',
    latitude: '',
    longitude: '',
    city: '',
    state: '',
    country: 'India',
    price: '',
    guests: 4,
    bedrooms: 1,
    totalRooms: 1,
    beds: 1,
    bathrooms: 1,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    cancellationPolicy: CANCELLATION_POLICIES[0].text,
    houseRules: '',
    petsAllowed: false,
    smokingAllowed: false,
    partiesAllowed: false,
  },
  amenities: [],
  step: 0,
});

// Returns a friendly error string for the step, or '' when it can
// move on. photoCount is separate because photos can't be drafted.
export const validateHostStep = (stepId, formData, amenities, photoCount) => {
  switch (stepId) {
    case 'type':
      return formData.category ? '' : 'Pick the category that fits your place best.';
    case 'location': {
      const lat = Number(formData.latitude);
      const lng = Number(formData.longitude);
      const pinned = formData.latitude !== '' && formData.latitude !== null
        && formData.latitude !== undefined
        && formData.longitude !== '' && formData.longitude !== null
        && formData.longitude !== undefined
        && Number.isFinite(lat) && Number.isFinite(lng)
        && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
        && !(lat === 0 && lng === 0);
      if (!pinned) return 'Pin your place on the map so guests can find the area.';
      if (!formData.city.trim()) return 'Which city is your place in?';
      if (!formData.country.trim()) return 'Which country is your place in?';
      return '';
    }
    case 'basics':
      if (Number(formData.guests) < 1) return 'At least 1 guest should be able to stay.';
      if (Number(formData.beds) < 1) return 'Add at least 1 bed.';
      if (Number(formData.bathrooms) < 1) return 'Add at least 1 bathroom.';
      return '';
    case 'amenities':
      return amenities.length > 0
        ? ''
        : 'Tick at least one amenity — guests filter by these.';
    case 'photos':
      if (photoCount < 3) return `Add ${3 - photoCount} more photo${3 - photoCount === 1 ? '' : 's'} — listings need at least 3.`;
      if (photoCount > 6) return 'Up to 6 photos for now — remove a few.';
      return '';
    case 'title':
      if (formData.title.trim().length < 10) return 'Give your place a title of at least 10 characters.';
      if (formData.description.trim().length < 40) return 'Tell guests a little more — at least 40 characters of description.';
      return '';
    case 'price':
      if (!Number.isFinite(Number(formData.price)) || Number(formData.price) <= 0) {
        return 'Set a price per night above ₹0.';
      }
      return '';
    case 'review':
      return (
        validateHostStep('type', formData, amenities, photoCount)
        || validateHostStep('location', formData, amenities, photoCount)
        || validateHostStep('basics', formData, amenities, photoCount)
        || validateHostStep('amenities', formData, amenities, photoCount)
        || validateHostStep('photos', formData, amenities, photoCount)
        || validateHostStep('title', formData, amenities, photoCount)
        || validateHostStep('price', formData, amenities, photoCount)
      );
    default:
      return '';
  }
};
