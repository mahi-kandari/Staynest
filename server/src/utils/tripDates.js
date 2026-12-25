// Deterministic date / guest extraction from trip descriptions.
// Only explicit mentions produce values — "3 nights in January" has no
// exact dates, so it yields nulls rather than a guess. `today` is
// injectable for tests; production callers pass the Asia/Kolkata date.

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11,
};

export const toISODate = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

// Today in Asia/Kolkata regardless of the runtime's own timezone.
export const kolkataToday = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(get('year'), get('month') - 1, get('day'));
};

const makeDate = (year, month, day) => {
  const date = new Date(year, month, day);
  // Reject overflow like 31 Feb rolling into March.
  if (date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
};

// Month-day without a year: this year, rolled forward if already past.
const resolveMonthDay = (month, day, today, notBefore = null) => {
  let date = makeDate(today.getFullYear(), month, day);
  if (!date) return null;
  const floor = notBefore || today;
  if (date < floor) date = makeDate(today.getFullYear() + 1, month, day);
  return date;
};

const MONTH_PATTERN = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
// "28 Dec", "28th December", "Dec 28", "28/12", "28-12-2026"
const DATE_TOKEN = new RegExp(
  `(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\b(?:\\s*,?\\s*(\\d{4}))?`
  + `|(${MONTH_PATTERN})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(\\d{4}))?`
  + `|(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?)`,
  'g',
);

const tokenToDate = (match, today, notBefore = null) => {
  let day; let month; let year;
  if (match[1]) { day = Number(match[1]); month = MONTHS[match[2]]; year = match[3]; }
  else if (match[4]) { month = MONTHS[match[4]]; day = Number(match[5]); year = match[6]; }
  else {
    day = Number(match[7]); month = Number(match[8]) - 1; year = match[9];
    if (month < 0 || month > 11) return null;
  }
  if (year) {
    const fullYear = Number(year) < 100 ? 2000 + Number(year) : Number(year);
    return makeDate(fullYear, month, day);
  }
  return resolveMonthDay(month, day, today, notBefore);
};

// Explicit stay length: "for 4 nights", "4 raatein". Only meaningful
// with a date anchor (explicit date or weekend) — alone it guesses nothing.
const parseNights = (text) => {
  const match = text.match(/\b(\d{1,2})\s*(?:nights?|raatein|raat)\b/);
  if (!match) return null;
  const count = Number(match[1]);
  return count > 0 && count <= 90 ? count : null;
};

export const parseTripDates = (description, today = kolkataToday()) => {
  const text = ` ${String(description || '').toLowerCase()} `;
  const empty = { checkIn: null, checkOut: null };

  // "next weekend" / "this weekend" / "agle weekend": upcoming Sat -> Sun.
  // If today is Saturday, "this weekend" starts today; "next" jumps a week
  // when the weekend has already begun (Sat/Sun).
  const weekend = text.match(/\b(next|this|agle|is)\s+weekend\b/) || text.match(/\bweekend\b/);
  if (weekend && ![...text.matchAll(DATE_TOKEN)].length) {
    const qualifier = weekend[1] || 'this';
    const day = today.getDay();
    let daysToSaturday = (6 - day + 7) % 7;
    if (qualifier === 'next' || qualifier === 'agle') {
      if (day === 6 || day === 0) daysToSaturday += 7;
      else if (daysToSaturday === 0) daysToSaturday = 7;
    }
    const saturday = new Date(today);
    saturday.setDate(today.getDate() + daysToSaturday);
    // "next weekend for 4 nights": Saturday anchor + explicit length
    // wins over the default Sunday checkout.
    const nights = parseNights(text);
    const checkout = new Date(saturday);
    checkout.setDate(saturday.getDate() + (nights || 1));
    return { checkIn: toISODate(saturday), checkOut: toISODate(checkout) };
  }

  const tokens = [...text.matchAll(DATE_TOKEN)]
    .map((match) => ({ match, index: match.index }))
    .filter(({ match }) => tokenToDate(match, today));
  if (!tokens.length) return empty;

  const first = tokenToDate(tokens[0].match, today);
  if (!first || first < today) return empty;

  // Two explicit dates: "28 Dec to 2 Jan", "28 December se 2 January tak".
  if (tokens.length >= 2) {
    const between = text.slice(
      tokens[0].index + tokens[0].match[0].length,
      tokens[1].index,
    );
    if (/\b(to|till|until|se|tak|through|-)\b/.test(between) || between.trim() === '-') {
      const second = tokenToDate(tokens[1].match, today, first);
      if (second && second > first) {
        return { checkIn: toISODate(first), checkOut: toISODate(second) };
      }
    }
  }

  // One explicit start + explicit duration: "28 Dec for 3 nights".
  const nights = parseNights(text);
  if (nights) {
    const checkout = new Date(first);
    checkout.setDate(first.getDate() + nights);
    return { checkIn: toISODate(first), checkOut: toISODate(checkout) };
  }

  // A lone date is a check-in with no checkout — never invent the other end.
  return { checkIn: toISODate(first), checkOut: null };
};

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  ek: 1, do: 2, teen: 3, chaar: 4, paanch: 5, chhe: 6, saat: 7, aath: 8,
};
const NUM = `(\\d{1,2}|${Object.keys(NUMBER_WORDS).join('|')})`;
const toCount = (value) => NUMBER_WORDS[value] ?? Number(value);

// Travelling-companion mentions that imply family / step-free needs:
// "with parent", "mummy papa ke saath", "elderly mother", "family trip".
// "family-friendly / family room" describe the stay, not companions, so
// those phrases are stripped before testing.
const PLURAL_COMPANIONS = /\b(parents|grandparents|mummy\s*(?:and\s+|&\s*)?papa|maa\s+papa|amma\s+appa|mom\s+(?:and|&)\s+dad|mother\s+(?:and|&)\s+father)\b/;
const SINGULAR_COMPANION = /\b(parent|grandparent|grandmother|grandfather|mummy|papa|mom|dad|mother|father|elderly|seniors?|dadi|nani|dada|nana|amma|appa)\b/;
const FAMILY_COMPANION = /\b(family|parivaar|parivar)\b/;

const companionText = (description) => ` ${String(description || '').toLowerCase()} `
  .replace(/family[\s-]+(?:friendly|room|suite|amenities)/g, ' ');

export const hasFamilyCompanion = (description) => {
  const text = companionText(description);
  return PLURAL_COMPANIONS.test(text)
    || SINGULAR_COMPANION.test(text)
    || FAMILY_COMPANION.test(text);
};

export const parseTripGuests = (description) => {
  const text = ` ${String(description || '').toLowerCase()} `;
  // "2 adults 1 child" / "2 adults and 2 kids" — sum the parts.
  const adults = text.match(new RegExp(`\\b${NUM}\\s*(?:adults?|bade)\\b`));
  const children = text.match(new RegExp(`\\b${NUM}\\s*(?:child(?:ren)?|kids?|bacche|bachche)\\b`));
  if (adults || children) {
    const total = (adults ? toCount(adults[1]) : 0) + (children ? toCount(children[1]) : 0);
    if (total > 0) return Math.min(20, total);
  }
  const match = text.match(new RegExp(`\\b${NUM}\\s*(?:of us|friends|dost|log|people|guests|members|bande)\\b`))
    || text.match(/\bfamily of\s*(\d{1,2})\b/)
    || text.match(/\bhum\s*(\d{1,2})\b/);
  if (match) return Math.min(20, toCount(match[1]));
  // Companion minimums when no explicit count was given: travelling
  // with both parents is at least 3 guests, with one parent / family /
  // an elderly companion at least 2 — never the 1-guest default.
  const companions = companionText(description);
  if (PLURAL_COMPANIONS.test(companions)) return 3;
  const companionContext = /\b(?:with|along with|taking|bringing|for my|my)\b[^.]{0,24}$/;
  const singular = companions.match(SINGULAR_COMPANION)
    || companions.match(FAMILY_COMPANION);
  if (singular) {
    const before = companions.slice(0, singular.index);
    if (companionContext.test(before) || /\b(?:saath|sath)\b/.test(companions)) return 2;
  }
  return null;
};

// Validate model-supplied ISO dates; anything unusable becomes null.
export const sanitizeTripDates = (checkIn, checkOut, today = kolkataToday()) => {
  const parse = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split('-').map(Number);
    const date = makeDate(year, month - 1, day);
    return date && toISODate(date) === value ? value : null;
  };
  const validIn = parse(checkIn);
  const validOut = parse(checkOut);
  if (validIn && validIn < toISODate(today)) return { checkIn: null, checkOut: null };
  if (validIn && validOut && validOut <= validIn) return { checkIn: validIn, checkOut: null };
  return { checkIn: validIn, checkOut: validIn ? validOut : null };
};
