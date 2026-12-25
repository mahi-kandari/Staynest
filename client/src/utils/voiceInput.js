export const MAX_RECORDING_SECONDS = 60;

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

export const isVoiceInputSupported = (browserWindow = globalThis.window) => Boolean(
  browserWindow
  && typeof browserWindow.MediaRecorder === 'function'
  && typeof browserWindow.navigator?.mediaDevices?.getUserMedia === 'function',
);

export const chooseRecordingMimeType = (MediaRecorderImpl = globalThis.window?.MediaRecorder) => {
  if (!MediaRecorderImpl) return '';
  if (typeof MediaRecorderImpl.isTypeSupported !== 'function') return '';
  return MIME_CANDIDATES.find((type) => MediaRecorderImpl.isTypeSupported(type)) || '';
};

export const recordingExtension = (mimeType = '') => {
  const base = String(mimeType).split(';', 1)[0].trim().toLowerCase();
  if (base === 'audio/mp4' || base === 'audio/m4a' || base === 'audio/x-m4a') return 'm4a';
  if (base === 'audio/ogg') return 'ogg';
  if (base === 'audio/wav' || base === 'audio/x-wav') return 'wav';
  if (base === 'audio/mpeg' || base === 'audio/mp3') return 'mp3';
  return 'webm';
};

export const appendTranscript = (existing = '', transcript = '', maxLength = 1000) => {
  const current = String(existing || '');
  const spoken = String(transcript || '').trim();
  if (!spoken) return current.slice(0, maxLength);
  const joined = current.trim() ? `${current.trimEnd()} ${spoken}` : spoken;
  return joined.slice(0, maxLength);
};

export const formatRecordingTime = (seconds = 0) => {
  const safe = Math.max(0, Math.min(MAX_RECORDING_SECONDS, Math.floor(Number(seconds) || 0)));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
};
