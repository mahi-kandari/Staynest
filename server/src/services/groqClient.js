import 'dotenv/config';

export const callGroq = async (
  messages,
  maxTokens = 800,
  responseFormat = { type: 'json_object' }
) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    const error = new Error('AI features are not configured. Set GROQ_API_KEY in server/.env.');
    error.status = 503;
    throw error;
  }

  const endpoint = `${(process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '')}/chat/completions`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      temperature: 0.1,
      max_tokens: maxTokens,
      response_format: responseFormat,
      messages,
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const detail = errorBody?.error?.message;
    const error = new Error(
      detail
        ? `Groq request failed with status ${response.status}: ${detail}`
        : `Groq request failed with status ${response.status}`
    );
    error.status = 502;
    throw error;
  }

  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('AI response did not contain structured content');
  try {
    return JSON.parse(content);
  } catch {
    throw new Error('AI returned invalid structured content');
  }
};
