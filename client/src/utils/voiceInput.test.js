import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTranscript,
  chooseRecordingMimeType,
  formatRecordingTime,
  isVoiceInputSupported,
  recordingExtension,
} from './voiceInput.js';

test('chooses WebM where available and MP4 for Safari-style recorders', () => {
  assert.equal(
    chooseRecordingMimeType({ isTypeSupported: (type) => type.includes('webm') }),
    'audio/webm;codecs=opus',
  );
  assert.equal(
    chooseRecordingMimeType({ isTypeSupported: (type) => type === 'audio/mp4' }),
    'audio/mp4',
  );
  assert.equal(chooseRecordingMimeType({ isTypeSupported: () => false }), '');
  assert.equal(recordingExtension('audio/mp4'), 'm4a');
  assert.equal(recordingExtension('audio/webm;codecs=opus'), 'webm');
});

test('detects voice support and appends transcript without replacing typed text', () => {
  assert.equal(isVoiceInputSupported({
    MediaRecorder: function MediaRecorder() {},
    navigator: { mediaDevices: { getUserMedia: async () => {} } },
  }), true);
  assert.equal(isVoiceInputSupported({ navigator: {} }), false);
  assert.equal(
    appendTranscript('Goa with parents', 'seedhiyan nahi chahiye'),
    'Goa with parents seedhiyan nahi chahiye',
  );
  assert.equal(appendTranscript('', '  shaant jagah  '), 'shaant jagah');
  assert.equal(appendTranscript('123456', '789', 8), '123456 7');
});

test('formats and caps the recording timer at one minute', () => {
  assert.equal(formatRecordingTime(0), '0:00');
  assert.equal(formatRecordingTime(7), '0:07');
  assert.equal(formatRecordingTime(60), '1:00');
  assert.equal(formatRecordingTime(90), '1:00');
});
