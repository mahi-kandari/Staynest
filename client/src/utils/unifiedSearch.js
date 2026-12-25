// One search context, two editors: the Trip Fit text box and the
// classic capsule both read/write this state. Neither editor may wipe
// the other's fields — Trip Fit parsing only overwrites place/dates/
// guests it explicitly detected, classic Search only overwrites
// place/dates/guests and always keeps the Trip Fit needs.

export const initialUnifiedSearch = {
  needs: null, // { requirements, budgetPerNight, description } | null
  place: '',
  checkIn: '',
  checkOut: '',
  guests: 1,
  category: 'All',
};

const clampGuests = (value, fallback) => {
  const count = Number(value);
  return Number.isFinite(count) && count > 0
    ? Math.min(20, Math.max(1, Math.round(count)))
    : fallback;
};

export const unifiedSearchReducer = (state, action) => {
  switch (action.type) {
    case 'tripFitParsed': {
      // Explicit fields only: a parse with no place/dates/guests keeps
      // whatever the capsule (or an earlier parse) already set.
      const next = { ...state, needs: action.needs ?? state.needs };
      if (action.place) next.place = action.place;
      if (action.checkIn) {
        next.checkIn = action.checkIn;
        next.checkOut = action.checkOut || '';
      } else if (action.checkOut) {
        next.checkOut = action.checkOut;
      }
      if (action.guests) next.guests = clampGuests(action.guests, state.guests);
      return next;
    }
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
      return { ...state, needs: null };
    case 'clearClassic':
      // Place/dates/guests only — Trip Fit needs stay.
      return { ...state, place: '', checkIn: '', checkOut: '', guests: 1 };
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
