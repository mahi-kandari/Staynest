// Classic-search capsule flow: Where -> When -> Check out -> Who.
// Enter confirms the current segment and glides to the next one;
// Enter on Who (or the Search button) searches with whatever
// inputs are filled — partial searches are welcome, nothing gates.

export const CAPSULE_SEGMENTS = ['where', 'checkIn', 'checkOut', 'who'];

export function nextCapsuleSegment(section) {
  const index = CAPSULE_SEGMENTS.indexOf(section);
  if (index === -1 || index === CAPSULE_SEGMENTS.length - 1) return null;
  return CAPSULE_SEGMENTS[index + 1];
}

// What pressing Enter should do on a given segment.
// Returns { type: 'select-suggestion' } | { type: 'advance', next }
//       | { type: 'search' } | { type: 'none' }
export function capsuleEnterAction({ section, hasHighlightedSuggestion = false } = {}) {
  if (section === 'where' && hasHighlightedSuggestion) {
    return { type: 'select-suggestion' };
  }
  if (section === 'who') return { type: 'search' };
  const next = nextCapsuleSegment(section);
  if (next) return { type: 'advance', next };
  return { type: 'none' };
}
