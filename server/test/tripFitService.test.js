import test from 'node:test';
import assert from 'node:assert/strict';
import {
  explainTripFit,
  extractTripNeeds,
  scoreListing,
} from '../src/services/tripFitService.js';

const needs = {
  budgetPerNight: 2500,
  location: 'Manali',
  requirements: [
    { key: 'wifi', label: 'Wi-Fi', importance: 2 },
    { key: 'workspace', label: 'A workspace', importance: 2 },
    { key: 'ground_floor_or_elevator', label: 'Ground-floor access or a lift', importance: 1 },
  ],
};

const listing = {
  title: 'Remote Work Cottage',
  description: 'Quiet stay with a dedicated workspace and elevator access.',
  city: 'Manali',
  country: 'India',
  price: 2000,
  amenities: ['Wi-Fi', 'Work desk', 'Lift'],
};

test('scores listing evidence, budget and location together', () => {
  const result = scoreListing(listing, needs);
  assert.equal(result.score, 100);
  assert.deepEqual(result.matchedRequirements, ['Wi-Fi', 'A workspace', 'Ground-floor access or a lift']);
  assert.deepEqual(result.missingRequirements, []);
  assert.equal(result.withinBudget, true);
  assert.equal(result.locationMatches, true);
});

test('marks unmentioned requirements as missing and penalizes over-budget listings', () => {
  const result = scoreListing({
    ...listing,
    description: 'Quiet stay with internet.',
    amenities: ['Wi-Fi'],
    price: 4000,
  }, needs);
  assert.deepEqual(result.missingRequirements, ['A workspace', 'Ground-floor access or a lift']);
  assert.equal(result.withinBudget, false);
  assert.ok(result.score < 60);
});

test('extracts only supported requirements and explains scored listings using the AI provider', async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.GROQ_API_KEY;
  const originalModel = process.env.GROQ_MODEL;
  process.env.GROQ_API_KEY = 'test-key-not-a-credential';
  delete process.env.GROQ_MODEL;
  const requests = [];
  const responses = [
    {
      tripDurationDays: 4,
      budgetPerNight: 2500,
      guestCount: 3,
      location: 'Manali',
      purpose: 'Remote work with parents',
      requirements: [
        { key: 'wifi', importance: 3 },
        { key: 'wifi', importance: 3 },
        { key: 'ground_floor_or_elevator', importance: 1 },
        { key: 'ignore_safety', importance: 3 },
      ],
    },
    { explanations: [{ listingId: 'listing-1', explanation: 'Fits the budget and lists Wi-Fi.' }] },
  ];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(responses.shift()) } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const needs = await extractTripNeeds('4 days of remote work with my parents, budget ₹2,500');
    assert.equal(needs.tripDurationDays, 4);
    assert.equal(needs.guestCount, 3);
    assert.deepEqual(needs.requirements.map((requirement) => requirement.key), [
      'wifi',
      'ground_floor_or_elevator',
    ]);

    const explanations = await explainTripFit(needs, [{
      listing: { id: 'listing-1', title: 'Remote Stay', price: 2200, city: 'Manali', amenities: ['Wi-Fi'], description: 'Work-friendly' },
      fit: { score: 80, matchedRequirements: ['Wi-Fi'], missingRequirements: [], withinBudget: true, locationMatches: true },
    }]);
    assert.match(explanations[0].explanation, /Fits the budget/);
    assert.equal(requests[0].url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(requests[0].body.model, 'openai/gpt-oss-120b');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalApiKey;
    if (originalModel === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = originalModel;
  }
});

test('includes the provider message for failed AI requests', async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-key-not-a-credential';
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: { message: 'The requested model is unavailable.' },
  }), { status: 404, headers: { 'Content-Type': 'application/json' } });

  try {
    await assert.rejects(
      extractTripNeeds('A week away with wifi'),
      /Groq request failed with status 404: The requested model is unavailable\./
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalApiKey;
  }
});

test('extracts only explicit stay preferences for the existing-search refinement flow', async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.GROQ_API_KEY;
  let messages;
  process.env.GROQ_API_KEY = 'test-key-not-a-credential';
  globalThis.fetch = async (_url, options) => {
    messages = JSON.parse(options.body).messages;
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        requirements: [{ key: 'family_friendly', importance: 2 }],
        budgetPerNight: null,
        tripDurationDays: null,
        guestCount: null,
        location: null,
        purpose: '',
      }) } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const extracted = await extractTripNeeds('A few days with my parents', { preferenceOnly: true });
    assert.match(messages[0].content, /Do not extract location, trip duration, or guest count/);
    assert.match(messages[0].content, /do not infer accessibility, mobility, or family needs from travel companions/);
    assert.deepEqual(extracted.requirements.map((requirement) => requirement.key), ['family_friendly']);
    assert.equal(extracted.guestCount, null);
    assert.equal(extracted.location, null);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalApiKey;
  }
});
