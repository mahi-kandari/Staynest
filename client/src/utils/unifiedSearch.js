// One search context, two editors: the Trip Fit text box and the
// classic capsule both read/write this state. A NEW Trip Fit text
// submission replaces the whole search — needs/context the text does
// not state are cleared, so a beach search can never leak into the
// next "trip with friends in Manali". Refinements merge instead:
// understood-card chip edits and classic Search keep the needs.

export const initialUnifiedSearch = {
  needs: null, // { requirements, budgetPerNight, description } | null
  place: '',
  checkIn: '',
  checkOut: '',
  guests: 1,
  category: 'All',
  // True after a Trip Fit text submission (even place-only, with no
  // needs): results render first, above promos/rails, and the page
  // scrolls to them. Cleared with Trip Fit / clear-all.
  tripSubmitted: false,
};

const clampGuests = (value, fallback) => {
  const count = Number(value);
  return Number.isFinite(count) && count > 0
    ? Math.min(20, Math.max(1, Math.round(count)))
    : fallback;
};

export const unifiedSearchReducer = (state, action) => {
  switch (action.type) {
    case 'tripFitParsed':
      // Replace, never merge: fields the new text did not state are
      // cleared (place/dates/guests/budget/needs/category), so stale
      // chips from a previous search cannot zero out the new one.
      return {
        ...state,
        needs: action.needs !== undefined ? action.needs : state.needs,
        place: action.place || '',
        checkIn: action.checkIn || '',
        checkOut: action.checkIn ? (action.checkOut || '') : '',
        guests: action.guests ? clampGuests(action.guests, 1) : 1,
        category: 'All',
        tripSubmitted: true,
      };
    case 'needsEdited':
      return { ...state, needs: action.needs };
    case 'classicSubmitted':
      // Refines the same search: needs and category survive.
      return {
        ...state,
        place: action.place ?? '',
        checkIn: action.checkIn ?? '',
        checkOut: action.checkOut ?? '',
        guests: clampGuests(action.guests, 1),
      };
    case 'contextEdited': {
      // Understood-card edits (place chip, dates, guests stepper).
      const next = { ...state };
      if (action.place !== undefined) next.place = action.place || '';
      if (action.checkIn !== undefined) next.checkIn = action.checkIn || '';
      if (action.checkOut !== undefined) next.checkOut = action.checkOut || '';
      if (action.guests !== undefined) next.guests = clampGuests(action.guests, 1);
      if (next.checkIn && next.checkOut && next.checkOut <= next.checkIn) {
        next.checkOut = '';
      }
      return next;
    }
    case 'categorySelected':
      return { ...state, category: action.category || 'All' };
    case 'clearTripFit':
      // Needs only — place/dates/guests stay in the capsule.
      return { ...state, needs: null, tripSubmitted: false };
    case 'clearClassic':
      // Place/dates/guests only — Trip Fit needs stay. With no needs
      // left either, the page returns to the idle layout.
      return {
        ...state,
        place: '', checkIn: '', checkOut: '', guests: 1,
        tripSubmitted: tripFitIsActive(state.needs) ? state.tripSubmitted : false,
      };
    case 'clearAll':
      return { ...initialUnifiedSearch, category: state.category };
    default:
      return state;
  }
};

export const tripFitIsActive = (needs) => Boolean(
  needs && (needs.requirements?.length || needs.budgetPerNight),
);

export const hasClassicContext = (state) => Boolean(
  state.place || state.checkIn || state.checkOut || state.guests > 1,
);
