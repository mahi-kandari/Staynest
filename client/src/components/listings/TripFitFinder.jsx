import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ArrowUp, CalendarDays, Loader2, MapPin, Mic, Minus, Plus, Square, Users, X,
} from 'lucide-react';
import api from '../../api/axios';
import {
  getNeedDefinition,
  parseTripDescriptionFallback,
} from '../../utils/tripFit';
import { formatINR } from '../../utils/currency';
import {
  MAX_RECORDING_SECONDS,
  appendTranscript,
  chooseRecordingMimeType,
  formatRecordingTime,
  isVoiceInputSupported,
  recordingExtension,
} from '../../utils/voiceInput';
import HeroBackdrop from './HeroBackdrop';
import CalendarPicker from './CalendarPicker';

// Short labels on the chips; clicking one fills the box with the full
// sentence (it does not submit) so the guest can make it their own.
const EXAMPLES = [
  {
    label: 'Parents, no stairs',
    sentence: 'Travelling with my parents — no stairs please, somewhere quiet, under ₹3,000 a night.',
  },
  {
    label: 'Workation in the hills',
    sentence: 'A workation in the hills with fast wifi and a proper desk.',
  },
  {
    label: 'Beach with friends',
    sentence: 'A beach stay with friends, pool if possible, late checkout would be great.',
  },
];

// Trip Fit is the homepage hero: describe the trip in your own language
// (English / Hindi / Hinglish), we extract the needs, show what we
// understood as editable chips, and re-rank the stays below.
// Chip dates show the year when it is not the current one, matching
// the capsule ("2 Jan 2027" after a late-December search rolls over).
const formatChipDate = (value) => {
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
};

// `context` is the unified search state owned by HomePage
// ({ place, checkIn, checkOut, guests }); this component edits the
// needs/budget itself and reports explicit place/dates/guests from
// the text — or from the understood-card controls — via
// onContextChange. It never clears context fields on its own.
const TripFitFinder = forwardRef(({
  onNeedsChange, onContextChange, onParsedContext, context, onClearTripFit, onClearAll,
}, ref) => {
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // Parsed needs from the model (or the local fallback):
  // { requirements, budgetPerNight } | null. Place/dates/guests live
  // in the unified context prop, shared with the classic capsule.
  const [parsed, setParsed] = useState(null);
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarTarget, setCalendarTarget] = useState('checkIn');
  const textareaRef = useRef(null);
  const loadingRef = useRef(false);
  const [expanding, setExpanding] = useState(false);
  const expandTimersRef = useRef([]);
  const [voiceState, setVoiceState] = useState('idle'); // idle | recording | transcribing
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceSupported] = useState(() => isVoiceInputSupported());
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const recordingStartedRef = useRef(0);
  const voiceCancelledRef = useRef(false);
  const voiceStartingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => () => {
    expandTimersRef.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      voiceCancelledRef.current = true;
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* already stopped */ }
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
    };
  }, []);

  // Auto-grow the textarea from two lines up to a calm maximum.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 168)}px`;
  }, [description]);

  const publish = (nextParsed, descriptionText = description, explicitContext = {}) => {
    const requirements = new Map();
    for (const need of nextParsed?.requirements || []) {
      const definition = getNeedDefinition(need.key);
      if (definition) {
        requirements.set(need.key, {
          key: need.key,
          label: definition.label,
          importance: need.importance || 2,
        });
      }
    }
    onNeedsChange?.(nextParsed ? {
      requirements: [...requirements.values()],
      budgetPerNight: nextParsed.budgetPerNight || null,
      description: descriptionText || '',
      // For preference signals only; the applied context lives in
      // HomePage's unified state.
      location: explicitContext.place || null,
      guestCount: explicitContext.guests || null,
    } : null);
  };

  const updateParsed = (patch) => {
    const next = { ...parsed, ...patch };
    setParsed(next);
    publish(next);
  };

  // Clear Trip Fit: needs only — capsule place/dates/guests survive.
  const clearTripFit = () => {
    setParsed(null);
    setDescription('');
    setError('');
    setNotice('');
    setShowCalendar(false);
    onClearTripFit?.();
  };

  // Clear all: needs plus place/dates/guests.
  const clearAll = () => {
    setParsed(null);
    setDescription('');
    setError('');
    setNotice('');
    setShowCalendar(false);
    onClearAll?.();
  };

  // Plain scroll to the ranked results once they have rendered.
  const scrollToResults = () => {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.getElementById('trip-results')
          ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }, 60);
    });
  };

  const applyParsed = (needs, usedFallback, descriptionText = description) => {
    const requirements = (needs.requirements || [])
      .filter((need) => getNeedDefinition(need.key));
    const budget = Number(needs.budgetPerNight);
    const next = {
      requirements,
      budgetPerNight: Number.isFinite(budget) && budget > 0 ? budget : null,
    };
    // A new submission replaces the previous search: only fields the
    // text explicitly stated survive, absent ones are cleared by the
    // reducer (stale beach chips must not leak into a Manali trip).
    const explicitContext = {};
    if (needs.location) explicitContext.place = needs.location;
    if (needs.checkIn) {
      explicitContext.checkIn = needs.checkIn;
      explicitContext.checkOut = needs.checkOut || '';
    }
    if (needs.guestCount) explicitContext.guests = needs.guestCount;
    if (!requirements.length && !next.budgetPerNight && !Object.keys(explicitContext).length) {
      setError('I couldn’t find a stay preference there. Try mentioning a place, budget, or what matters — jaise “shaant jagah, wifi, 3k ke andar”.');
      return false;
    }
    setParsed(next);
    setError('');
    setNotice(usedFallback ? 'Matched on your device — tweak the chips below if I got anything wrong.' : '');
    publish(next, descriptionText, explicitContext);
    onParsedContext?.(explicitContext);
    scrollToResults();
    return true;
  };

  const submitDescription = async (text) => {
    if (loadingRef.current || voiceState !== 'idle') return;
    const value = text.trim();
    if (value.length < 8) {
      setError('Thoda aur batao — describe your trip in a line or two.');
      return;
    }
    loadingRef.current = true;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.post('/trip-fit', {
        description: value,
        needsOnly: true,
        includeContext: true,
      });
      // Deterministic local parsing grounds explicit context even if
      // the model/server drops it: a typo'd place ("japiur" -> Jaipur,
      // which also drives the route strip), companion guest minimum
      // ("parent k sath" = 2), and explicit dates/nights.
      const local = parseTripDescriptionFallback(value);
      const serverNeeds = data.data.needs || {};
      const merged = {
        ...serverNeeds,
        // Hills is a place intent: restore it deterministically if the
        // model dropped it, or plains stays rank for a hills trip.
        requirements: [
          ...(serverNeeds.requirements || []),
          ...local.requirements.filter(
            (need) => need.key === 'hills'
              && !(serverNeeds.requirements || []).some((existing) => existing.key === 'hills'),
          ),
        ],
        location: local.location || serverNeeds.location || null,
        guestCount: Math.max(local.guestCount || 0, serverNeeds.guestCount || 0) || null,
        checkIn: local.checkIn || serverNeeds.checkIn || null,
        checkOut: local.checkIn ? local.checkOut : (serverNeeds.checkOut || null),
      };
      if (!applyParsed(merged, false, value)) {
        applyParsed(parseTripDescriptionFallback(value), true, value);
      }
    } catch {
      // Model/API unavailable: fall back to the local Hinglish-aware parser
      // so the feature never dead-ends.
      if (!applyParsed(parseTripDescriptionFallback(value), true, value)) {
        setError('Could not understand those preferences. Please try again.');
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    submitDescription(description);
  };

  const fillExample = (sentence) => {
    setDescription(sentence);
    setError('');
    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(sentence.length, sentence.length);
    });
  };

  const stopVoiceTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const clearRecordingTimer = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const transcribeRecording = async (blob, mimeType) => {
    if (!mountedRef.current || voiceCancelledRef.current) return;
    if (!blob.size) {
      setVoiceState('idle');
      setError('I could not hear anything. Please try again or type your trip.');
      return;
    }
    setVoiceState('transcribing');
    try {
      const form = new FormData();
      form.append(
        'audio',
        blob,
        `trip-fit-voice.${recordingExtension(mimeType)}`,
      );
      const { data } = await api.post('/trip-fit/transcribe', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 35_000,
      });
      const transcript = data?.data?.text?.trim();
      if (!mountedRef.current || voiceCancelledRef.current) return;
      if (!transcript) {
        setError('Could not hear that clearly. Please try again or type your trip.');
        return;
      }
      setError('');
      setDescription((current) => appendTranscript(current, transcript, 1000));
      window.requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.focus();
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      });
    } catch (requestError) {
      if (!mountedRef.current || voiceCancelledRef.current) return;
      setError(
        requestError.response?.data?.message
        || 'Voice transcription is unavailable right now. Please try typing.',
      );
    } finally {
      if (mountedRef.current && !voiceCancelledRef.current) {
        setVoiceState('idle');
        setRecordingSeconds(0);
      }
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  const startRecording = async () => {
    if (!voiceSupported || voiceState !== 'idle' || loadingRef.current || voiceStartingRef.current) return;
    voiceStartingRef.current = true;
    setError('');
    setNotice('');
    voiceCancelledRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || voiceCancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        voiceStartingRef.current = false;
        return;
      }
      streamRef.current = stream;
      const mimeType = chooseRecordingMimeType(window.MediaRecorder);
      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        clearRecordingTimer();
        stopVoiceTracks();
        recorderRef.current = null;
        if (mountedRef.current && !voiceCancelledRef.current) {
          setVoiceState('idle');
          setRecordingSeconds(0);
          setError('Recording stopped unexpectedly. Please try again or type your trip.');
        }
      };
      recorder.onstop = () => {
        clearRecordingTimer();
        stopVoiceTracks();
        recorderRef.current = null;
        const recordedType = recorder.mimeType || mimeType || chunksRef.current[0]?.type || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedType });
        chunksRef.current = [];
        transcribeRecording(blob, recordedType);
      };

      voiceStartingRef.current = false;
      recordingStartedRef.current = Date.now();
      setRecordingSeconds(0);
      setVoiceState('recording');
      recorder.start(250);
      recordingTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartedRef.current) / 1000);
        setRecordingSeconds(Math.min(elapsed, MAX_RECORDING_SECONDS));
        if (elapsed >= MAX_RECORDING_SECONDS) stopRecording();
      }, 250);
    } catch (recordError) {
      voiceStartingRef.current = false;
      stopVoiceTracks();
      recorderRef.current = null;
      if (!mountedRef.current) return;
      setVoiceState('idle');
      setRecordingSeconds(0);
      if (['NotAllowedError', 'SecurityError'].includes(recordError?.name)) {
        setError('Microphone permission was denied. Allow mic access in your browser, or type your trip.');
      } else if (recordError?.name === 'NotFoundError') {
        setError('No microphone was found. Please type your trip.');
      } else {
        setError('Could not start recording. Please try again or type your trip.');
      }
    }
  };

  const expandEditor = () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    expandTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    expandTimersRef.current = [];
    if (!reduceMotion) setExpanding(true);
    expandTimersRef.current.push(window.setTimeout(
      () => textareaRef.current?.focus({ preventScroll: true }),
      reduceMotion ? 50 : 450,
    ));
    expandTimersRef.current.push(window.setTimeout(() => setExpanding(false), 1100));
  };

  // Navbar compact pill asks the hero box to expand via this event.
  useEffect(() => {
    const onExpand = () => expandEditor();
    window.addEventListener('staynest:expand-trip-fit', onExpand);
    return () => window.removeEventListener('staynest:expand-trip-fit', onExpand);
  });

  useImperativeHandle(ref, () => ({
    focusEditor: expandEditor,
    clear: clearTripFit,
    clearAll,
    applyQuery: (query) => {
      if (loadingRef.current) return;
      setDescription(query);
      submitDescription(query);
    },
  }));

  const hasUnderstood = Boolean(parsed && (
    parsed.requirements.length || parsed.budgetPerNight
    || context?.place || context?.checkIn
  ));
  const contextPlace = context?.place || '';
  const contextCheckIn = context?.checkIn || '';
  const contextCheckOut = context?.checkOut || '';
  const contextGuests = context?.guests || 1;

  const pickContextDate = (value) => {
    if (calendarTarget === 'checkIn') {
      onContextChange?.({
        checkIn: value,
        checkOut: contextCheckOut && value >= contextCheckOut ? '' : contextCheckOut,
      });
      setCalendarTarget('checkOut');
    } else if (!contextCheckIn || value > contextCheckIn) {
      onContextChange?.({ checkOut: value });
      setShowCalendar(false);
      setCalendarTarget('checkIn');
    }
  };

  const chipClass = 'inline-flex items-center gap-1.5 rounded-full bg-white/55 py-1.5 pl-3.5 pr-1.5 text-sm text-stone-800 shadow-sm ring-1 ring-white/60 backdrop-blur-md';
  const chipButtonClass = 'rounded-full p-1 text-stone-500 transition hover:bg-white/70 hover:text-stone-800';

  return (
    <section id="trip-fit-hero" className="relative flex min-h-[calc(100svh-3.5rem-7rem)] flex-1 scroll-mt-24 items-center overflow-hidden px-4 pb-10 pt-10 sm:min-h-0 sm:pb-8 sm:pt-12">
      <HeroBackdrop />
      {/* Content nudged 5px up per design feedback */}
      <div className="relative mx-auto w-full max-w-5xl -translate-y-[5px] text-center">
        <h1
          className="text-balance font-semibold tracking-[-0.02em] text-stone-800 md:whitespace-nowrap"
          style={{ fontSize: 'clamp(1.65rem, 7.2vw, 3.5rem)', lineHeight: 1.1 }}
        >
          Describe your trip, in your own words
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-stone-500 sm:mt-4 sm:text-lg">
          <span className="sm:hidden">We rank stays by how well they fit your trip.</span>
          <span className="hidden sm:inline">Tell us the vacation you actually want, and we’ll rank stays by how well they fit it.</span>
        </p>

        <form
          id="trip-fit-prompt"
          onSubmit={handleSubmit}
          className={`relative mx-[2px] mt-8 max-w-[720px] origin-top rounded-[20px] border border-white/70 bg-rose-500/20 ring-1 ring-white/40 text-left shadow-[0_24px_50px_-20px_rgba(159,18,57,0.55)] backdrop-blur-xl backdrop-saturate-150 sm:mx-auto sm:mt-9 sm:border-[#e4ddd3] sm:bg-white sm:ring-0 sm:shadow-[0_24px_50px_-32px_rgba(87,64,45,0.45)] sm:backdrop-blur-none transition-all duration-500 ease-out focus-within:border-[#d8cec0] ${
            expanding
              ? 'scale-[1.015] border-rose-200 ring-4 ring-rose-200/60'
              : 'scale-100 border-[#e4ddd3] ring-0 ring-transparent'
          }`}
        >
          <label htmlFor="trip-fit-description" className="sr-only">
            Describe your trip in your own words
          </label>
          <textarea
            ref={textareaRef}
            id="trip-fit-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey
                && !event.nativeEvent?.isComposing && event.keyCode !== 229) {
                event.preventDefault();
                if (!loadingRef.current) submitDescription(description);
              }
            }}
            minLength={8}
            maxLength={1000}
            rows={2}
            placeholder="Parents ke saath Goa, no stairs, 3k ke andar…"
            className="block max-h-[168px] w-full resize-none overflow-y-auto rounded-[20px] bg-transparent min-h-[132px] px-5 pb-20 pt-5 text-base font-medium leading-relaxed text-white outline-none placeholder:font-medium placeholder:text-white [text-shadow:0_1px_10px_rgba(159,18,57,0.55)] sm:min-h-0 sm:pb-16 sm:pt-4 sm:font-normal sm:placeholder:font-normal sm:px-6 sm:text-lg sm:text-stone-800 sm:placeholder:text-stone-400 sm:[text-shadow:none]"
          />
          {voiceState === 'recording' && (
            <span className="absolute bottom-6 right-[112px] text-xs font-medium tabular-nums text-rose-600" aria-hidden="true">
              {formatRecordingTime(recordingSeconds)}
            </span>
          )}
          <button
            type="button"
            disabled={!voiceSupported || loading || voiceState === 'transcribing'}
            onClick={voiceState === 'recording' ? stopRecording : startRecording}
            aria-label={voiceState === 'recording' ? 'Stop recording' : 'Describe your trip by voice'}
            title={!voiceSupported
              ? 'Voice input is not supported in this browser'
              : voiceState === 'recording'
                ? 'Stop recording'
                : 'Describe your trip by voice'}
            className={`absolute bottom-3 right-[60px] flex h-11 w-11 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
              voiceState === 'recording'
                ? 'animate-pulse border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
                : 'border-white/80 bg-white text-stone-800 shadow-md hover:bg-rose-50 sm:border-stone-200 sm:bg-white sm:text-stone-600 sm:backdrop-blur-none sm:hover:border-rose-200 sm:hover:bg-rose-50 sm:hover:text-rose-600'
            }`}
          >
            {voiceState === 'transcribing' ? (
              <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.5} aria-hidden="true" />
            ) : voiceState === 'recording' ? (
              <Square className="h-4 w-4 fill-current" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Mic className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
          <button
            type="submit"
            disabled={loading || voiceState !== 'idle'}
            aria-label="Find my fit"
            className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#2b2622] text-white transition hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <ArrowUp className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
        </form>

        {(voiceState === 'recording' || voiceState === 'transcribing') && (
          <p className="mx-auto mt-3 max-w-xl text-sm text-stone-600" aria-live="polite">
            {voiceState === 'recording'
              ? `Listening… tap stop when done · ${formatRecordingTime(recordingSeconds)} / ${formatRecordingTime(MAX_RECORDING_SECONDS)}`
              : 'Turning your voice into text…'}
          </p>
        )}

        {error && (
          <p role="alert" className="mx-auto mt-4 max-w-xl rounded-2xl bg-rose-50/90 px-4 py-3 text-sm text-rose-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2 px-1 sm:mt-5">
          {EXAMPLES.map((example) => (
            <button
              key={example.label}
              type="button"
              disabled={loading || voiceState !== 'idle'}
              onClick={() => fillExample(example.sentence)}
              className="min-h-10 whitespace-nowrap rounded-full border border-stone-200 bg-white/75 px-3.5 py-2 text-[13px] text-stone-600 backdrop-blur transition hover:border-stone-400 hover:text-stone-900 disabled:opacity-60 sm:min-h-11 sm:px-4 sm:py-2.5 sm:text-sm"
            >
              {example.label}
            </button>
          ))}
        </div>

        {hasUnderstood && (
          <div className="mx-auto mt-8 max-w-[720px] rounded-[20px] border border-white/50 bg-white/40 px-5 py-4 text-left shadow-[0_24px_50px_-32px_rgba(159,18,57,0.45)] backdrop-blur-xl backdrop-saturate-150" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-stone-800">Here’s what I understood</h2>
              <span className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs font-medium text-stone-500 underline decoration-stone-300 underline-offset-2 transition hover:text-stone-800"
                >
                  Clear all
                </button>
              </span>
            </div>
            {notice && <p className="mt-1 text-xs text-stone-500">{notice}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {contextPlace && (
                <span className={chipClass}>
                  <MapPin className="h-3.5 w-3.5 text-stone-400" />
                  {contextPlace}
                  <button
                    type="button"
                    aria-label="Remove place"
                    onClick={() => onContextChange?.({ place: '' })}
                    className={chipButtonClass}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
              {contextCheckIn && (
                <span className={chipClass}>
                  <CalendarDays className="h-3.5 w-3.5 text-stone-400" />
                  <button
                    type="button"
                    aria-label="Edit dates"
                    onClick={() => { setCalendarTarget('checkIn'); setShowCalendar(true); }}
                    className="font-medium"
                  >
                    {formatChipDate(contextCheckIn)}
                    {contextCheckOut ? ` → ${formatChipDate(contextCheckOut)}` : ' → Add check-out'}
                  </button>
                  <button
                    type="button"
                    aria-label="Remove dates"
                    onClick={() => onContextChange?.({ checkIn: '', checkOut: '' })}
                    className={chipButtonClass}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
              <span className={chipClass}>
                <Users className="h-3.5 w-3.5 text-stone-400" />
                {contextGuests} guest{contextGuests === 1 ? '' : 's'}
                <button
                  type="button"
                  aria-label="Fewer guests"
                  onClick={() => onContextChange?.({ guests: Math.max(1, contextGuests - 1) })}
                  className={chipButtonClass}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="More guests"
                  onClick={() => onContextChange?.({ guests: Math.min(16, contextGuests + 1) })}
                  className={chipButtonClass}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </span>
              {parsed.budgetPerNight && (
                <span className={chipClass}>
                  Under
                  <span className="inline-flex items-center">
                    ₹
                    <input
                      key={parsed.budgetPerNight}
                      type="number"
                      min="1"
                      defaultValue={parsed.budgetPerNight}
                      aria-label="Maximum nightly budget in rupees"
                      onBlur={(event) => {
                        const value = Number(event.target.value);
                        if (Number.isFinite(value) && value > 0 && value !== parsed.budgetPerNight) {
                          updateParsed({ budgetPerNight: value });
                        } else {
                          event.target.value = parsed.budgetPerNight;
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                      }}
                      className="w-16 bg-transparent font-medium outline-none"
                    />
                  </span>
                  / night
                  <span className="sr-only">({formatINR(parsed.budgetPerNight)})</span>
                  <button
                    type="button"
                    aria-label="Remove budget"
                    onClick={() => updateParsed({ budgetPerNight: null })}
                    className={chipButtonClass}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
              {parsed.requirements.map((need) => (
                <span key={need.key} className={chipClass}>
                  {getNeedDefinition(need.key)?.label || need.label}
                  <button
                    type="button"
                    aria-label={`Remove ${getNeedDefinition(need.key)?.label || need.label} preference`}
                    onClick={() => updateParsed({
                      requirements: parsed.requirements.filter((item) => item.key !== need.key),
                    })}
                    className={chipButtonClass}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
            {!contextCheckIn && (
              <button
                type="button"
                onClick={() => { setCalendarTarget('checkIn'); setShowCalendar((open) => !open); }}
                className="mt-3 inline-flex items-center gap-2 rounded-full bg-stone-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-500"
              >
                <CalendarDays className="h-4 w-4" />
                Add dates to check availability
              </button>
            )}
            {showCalendar && (
              <div className="relative z-30 mt-3">
                <CalendarPicker
                  checkIn={contextCheckIn}
                  checkOut={contextCheckOut}
                  target={calendarTarget}
                  onSelect={pickContextDate}
                  className="mx-auto w-[min(560px,100%)]"
                />
                <button
                  type="button"
                  onClick={() => setShowCalendar(false)}
                  className="mt-2 text-xs font-medium text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-stone-800"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
});

TripFitFinder.displayName = 'TripFitFinder';

export default TripFitFinder;
