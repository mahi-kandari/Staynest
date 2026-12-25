import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_AUDIO_BYTES,
  transcribeVoice,
  validateAudioUpload,
} from '../src/services/voiceTranscriptionService.js';

const audioFile = (overrides = {}) => ({
  buffer: Buffer.from('voice'),
  size: 5,
  mimetype: 'audio/webm;codecs=opus',
  originalname: 'trip-fit-voice.webm',
  ...overrides,
});

test('validates supported voice upload types and size', () => {
  assert.deepEqual(validateAudioUpload(audioFile()), {
    mimeType: 'audio/webm',
    extension: 'webm',
  });
  assert.deepEqual(validateAudioUpload(audioFile({
    mimetype: 'audio/mp4',
    originalname: 'trip-fit-voice.m4a',
  })), {
    mimeType: 'audio/mp4',
    extension: 'mp4',
  });
  assert.throws(
    () => validateAudioUpload(audioFile({ mimetype: 'image/png', originalname: 'x.png' })),
    /WebM, OGG, MP4\/M4A, WAV, or MP3/,
  );
  assert.throws(
    () => validateAudioUpload(audioFile({ size: MAX_AUDIO_BYTES + 1 })),
    /10 MB or smaller/,
  );
  assert.throws(
    () => validateAudioUpload(audioFile({ buffer: Buffer.alloc(0), size: 0 })),
    /Record a short voice clip/,
  );
});

test('transcribes through Groq Whisper without sending a language', async () => {
  const originalKey = process.env.GROQ_API_KEY;
  const originalBase = process.env.GROQ_BASE_URL;
  process.env.GROQ_API_KEY = 'test-key';
  delete process.env.GROQ_BASE_URL;
  let request;
  try {
    const text = await transcribeVoice(audioFile(), {
      fetchImpl: async (url, options) => {
        request = { url, options };
        return new Response(JSON.stringify({
          text: ' Parents ke saath Goa, seedhiyan nahi chahiye ',
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    });
    assert.equal(text, 'Parents ke saath Goa, seedhiyan nahi chahiye');
    assert.equal(request.url, 'https://api.groq.com/openai/v1/audio/transcriptions');
    assert.equal(request.options.headers.Authorization, 'Bearer test-key');
    assert.equal(request.options.body.get('model'), 'whisper-large-v3-turbo');
    assert.equal(request.options.body.get('response_format'), 'json');
    assert.equal(request.options.body.get('language'), null);
    assert.match(request.options.body.get('prompt'), /seedhiyan nahi chahiye/);
    assert.equal(request.options.body.get('file').name, 'trip-fit-voice.webm');
  } finally {
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
    if (originalBase === undefined) delete process.env.GROQ_BASE_URL;
    else process.env.GROQ_BASE_URL = originalBase;
  }
});

test('maps missing key and Groq rate limits to friendly errors', async () => {
  const originalKey = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    await assert.rejects(
      transcribeVoice(audioFile()),
      (error) => error.status === 503 && error.message === 'Voice input is not configured',
    );

    process.env.GROQ_API_KEY = 'test-key';
    await assert.rejects(
      transcribeVoice(audioFile(), {
        fetchImpl: async () => new Response(JSON.stringify({
          error: { message: 'provider detail with test-key' },
        }), { status: 429, headers: { 'Content-Type': 'application/json' } }),
      }),
      (error) => error.status === 429
        && error.message === 'Voice limit reached, try typing'
        && !error.message.includes('test-key'),
    );
  } finally {
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
  }
});
