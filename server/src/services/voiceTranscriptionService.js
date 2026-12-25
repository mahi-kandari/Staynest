import 'dotenv/config';

export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

const AUDIO_TYPES = new Map([
  ['audio/webm', 'webm'],
  ['audio/ogg', 'ogg'],
  ['audio/mp4', 'mp4'],
  ['audio/m4a', 'm4a'],
  ['audio/x-m4a', 'm4a'],
  ['audio/wav', 'wav'],
  ['audio/x-wav', 'wav'],
  ['audio/wave', 'wav'],
  ['audio/mpeg', 'mp3'],
  ['audio/mp3', 'mp3'],
]);

const EXTENSION_TYPES = new Map([
  ['webm', 'audio/webm'],
  ['ogg', 'audio/ogg'],
  ['mp4', 'audio/mp4'],
  ['m4a', 'audio/mp4'],
  ['wav', 'audio/wav'],
  ['mp3', 'audio/mpeg'],
]);

const validationError = (message) => {
  const error = new Error(message);
  error.status = 400;
  error.expose = true;
  return error;
};

export const normaliseAudioMimeType = (mimeType = '') => (
  String(mimeType).split(';', 1)[0].trim().toLowerCase()
);

export const validateAudioUpload = (file) => {
  if (!file?.buffer?.length) {
    throw validationError('Record a short voice clip first.');
  }
  if (file.buffer.length > MAX_AUDIO_BYTES || Number(file.size) > MAX_AUDIO_BYTES) {
    throw validationError('Voice clip must be 10 MB or smaller.');
  }

  let mimeType = normaliseAudioMimeType(file.mimetype);
  if (!AUDIO_TYPES.has(mimeType)) {
    const extension = String(file.originalname || '').split('.').pop()?.toLowerCase();
    // Some browsers label MediaRecorder output generically; the known
    // extension is enough to choose a Groq-supported container safely.
    if (['application/octet-stream', 'binary/octet-stream', ''].includes(mimeType)
      && EXTENSION_TYPES.has(extension)) {
      mimeType = EXTENSION_TYPES.get(extension);
    } else {
      throw validationError('Voice clip must be WebM, OGG, MP4/M4A, WAV, or MP3 audio.');
    }
  }

  return {
    mimeType,
    extension: AUDIO_TYPES.get(mimeType),
  };
};

const friendlyGroqError = (status) => {
  if (status === 429) {
    const error = new Error('Voice limit reached, try typing');
    error.status = 429;
    error.expose = true;
    return error;
  }
  const error = new Error('Voice transcription is unavailable right now. Please try typing.');
  error.status = 502;
  error.expose = true;
  return error;
};

export const transcribeVoice = async (file, { fetchImpl = globalThis.fetch } = {}) => {
  const { mimeType, extension } = validateAudioUpload(file);
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    const error = new Error('Voice input is not configured');
    error.status = 503;
    error.expose = true;
    throw error;
  }

  const form = new FormData();
  form.append(
    'file',
    new Blob([file.buffer], { type: mimeType }),
    `trip-fit-voice.${extension}`,
  );
  form.append(
    'model',
    process.env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo',
  );
  form.append('response_format', 'json');
  form.append('temperature', '0');
  // No language field: Whisper auto-detects English, Hindi, and mixed
  // Hinglish. The prompt only biases travel vocabulary and place names.
  form.append(
    'prompt',
    'Staynest trip description in English, Hindi, or Hinglish. Travel words may include Goa, Manali, Rishikesh, parents ke saath, seedhiyan nahi chahiye, shaant jagah, beach ke paas, workation, wifi, kitchen, parking, pool, pet-friendly, late checkout, budget, hazaar, ke andar.',
  );

  const endpoint = `${(process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '')}/audio/transcriptions`;
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (cause) {
    if (cause?.name === 'TimeoutError' || cause?.name === 'AbortError') {
      const error = new Error('Voice transcription timed out. Please try again or type your trip.');
      error.status = 504;
      error.expose = true;
      throw error;
    }
    throw friendlyGroqError(502);
  }

  if (!response.ok) {
    // Consume/ignore provider details so credentials or provider internals
    // can never be reflected to the browser.
    await response.text?.().catch(() => '');
    throw friendlyGroqError(response.status);
  }

  const payload = await response.json().catch(() => null);
  const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
  if (!text) {
    const error = new Error('Could not hear that clearly. Please try again or type your trip.');
    error.status = 422;
    error.expose = true;
    throw error;
  }
  return text.slice(0, 1000);
};
