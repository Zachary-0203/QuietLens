import { spokenChunks, ttsKey, TTS } from './speechText.js';
import wordTiming from './content/wordTiming.json'; // when each word starts, as a share of the clip (scripts/align_words.py)

/**
 * Soft soundscape + speech.
 *
 * Speech engines, best first:
 *   1. 'openai' — the dev server proxies GPT TTS (`/api/tts`, key stays in .env
 *      on the server) and caches every clip into public/tts/.
 *   2. 'static' — no key, but clips already cached in public/tts/ (manifest).
 *   3. 'webspeech' — the browser's own voice, per chunk, as a last resort.
 *
 * Text is read at natural speed, one clip per line where possible; pause
 * marks (see speechText.js) shape the phrasing, never stretch the line.
 */

let ctx = null;
let cachedVoice = null;
let voicesReady = false;

function ensureCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, duration, peak = 0.08, type = 'sine') {
  let ac;
  try {
    ac = ensureCtx();
  } catch {
    return;
  }
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2200;
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = ac.currentTime + start;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0005, t0 + duration);
  osc.connect(filter).connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sfx = {
  init() {
    try { ensureCtx(); } catch { /* audio optional */ }
    if ('speechSynthesis' in window) {
      const warm = () => { pickVoice(true); };
      warm();
      window.speechSynthesis.onvoiceschanged = warm;
    }
    detectEngine();
  },
  push() {
    tone(330, 0, 0.18, 0.035, 'triangle');
    tone(392, 0.06, 0.22, 0.03);
  },
  thud() {
    tone(96, 0, 0.28, 0.09, 'triangle');
    tone(64, 0.02, 0.34, 0.07, 'sine');
  },
  mirrorSummon() {
    tone(523, 0, 0.35, 0.04);
    tone(659, 0.1, 0.4, 0.04);
    tone(784, 0.2, 0.5, 0.035);
    tone(1046, 0.32, 0.7, 0.03);
  },
  select() {
    tone(660, 0, 0.12, 0.03);
  },
  confirm() {
    tone(523, 0, 0.25, 0.045);
    tone(784, 0.1, 0.4, 0.04);
  },
  unlock() {
    tone(587, 0, 0.3, 0.05);
    tone(740, 0.12, 0.35, 0.05);
    tone(880, 0.26, 0.5, 0.04);
  },
  relieved() {
    tone(440, 0, 0.8, 0.045);
    tone(554, 0.25, 0.9, 0.04);
    tone(659, 0.5, 1.2, 0.035);
  },
  bloom() {
    tone(784, 0, 0.3, 0.03);
    tone(988, 0.08, 0.35, 0.028);
    tone(1175, 0.16, 0.5, 0.024);
  },
  listen() {
    tone(880, 0, 0.12, 0.03);
    tone(1175, 0.08, 0.16, 0.025);
  },
  soft() {
    tone(494, 0, 0.25, 0.035);
  },
};

// --- engine detection ----------------------------------------------------------------

const params = new URLSearchParams(window.location.search);
const FAST = params.get('tts') === 'fast'; // automated tests: no audio, short timers
let engine = 'webspeech';
let staticKeys = null;
let enginePromise = null;
let apiFailures = 0;
const engineListeners = [];

export function detectEngine() {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    if (FAST || params.get('tts') === 'browser') return setEngine('webspeech');
    try {
      const r = await fetch('/api/tts/health', { cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
        const j = await r.json();
        if (j.hasKey) return setEngine('openai');
      }
    } catch { /* static hosting — no dev server */ }
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}tts/manifest.json`, { cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
        const j = await r.json();
        staticKeys = new Set(j.keys || []);
        if (staticKeys.size) return setEngine('static');
      }
    } catch { /* no cached clips */ }
    return setEngine('webspeech');
  })();
  return enginePromise;
}

function setEngine(e) {
  engine = e;
  engineListeners.forEach((fn) => fn(e));
  return e;
}

export function getEngine() { return engine; }
export function onEngineChange(fn) { engineListeners.push(fn); fn(engine); }

// --- clip cache -------------------------------------------------------------------------

const clipCache = new Map(); // key -> Promise<string|null> (object URL)

function clipUrl(voiceId, text) {
  const key = ttsKey(voiceId, text);
  if (engine === 'openai') return `/api/tts?v=${encodeURIComponent(voiceId)}&t=${encodeURIComponent(text)}`;
  if (engine === 'static' && staticKeys?.has(key)) return `${import.meta.env.BASE_URL}tts/${key}.mp3`;
  return null;
}

function getClip(voiceId, text) {
  if (engine === 'webspeech') return Promise.resolve(null);
  const key = ttsKey(voiceId, text);
  if (clipCache.has(key)) return clipCache.get(key);
  const url = clipUrl(voiceId, text);
  if (!url) return Promise.resolve(null);
  const p = fetch(url)
    .then(async (r) => {
      const type = r.headers.get('content-type') || '';
      if (!r.ok || !type.includes('audio')) throw new Error(`tts ${r.status}`);
      apiFailures = 0;
      return URL.createObjectURL(await r.blob());
    })
    .catch((err) => {
      console.warn('[QuietLens] TTS clip failed, using browser voice:', err.message);
      clipCache.delete(key);
      if (engine === 'openai' && ++apiFailures >= 3) setEngine('webspeech');
      return null;
    });
  clipCache.set(key, p);
  return p;
}

/** Warm the cache for a line before it is needed (no-op on browser voice). */
export function prefetchSpeech(text, voiceId = 'teacher') {
  if (FAST) return;
  detectEngine().then(() => {
    spokenChunks(text).forEach((c) => getClip(voiceId, c.text));
  });
}

// --- playback ---------------------------------------------------------------------------

let speakToken = 0;
let currentAudio = null;
let currentStop = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function playClip(url, { rate = 1, onProgress } = {}) {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    currentAudio = audio;
    let raf = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      if (currentAudio === audio) currentAudio = null;
      currentStop = null;
      resolve();
    };
    currentStop = () => { audio.pause(); finish(); };
    const tick = () => {
      if (done) return;
      if (audio.duration > 0) onProgress?.(Math.min(1, audio.currentTime / audio.duration));
      raf = requestAnimationFrame(tick);
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().then(() => { raf = requestAnimationFrame(tick); }).catch(finish);
  });
}

/** Prefer warm, natural en-US/en-GB voices; actively avoid "Compact"/robotic. */
function pickVoice(force = false) {
  if (!('speechSynthesis' in window)) return null;
  if (cachedVoice && !force && voicesReady) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedVoice;

  const score = (v) => {
    const n = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase();
    let s = 0;
    if (/en-us|en_us/.test(lang)) s += 40;
    else if (/en-gb|en_gb|en-au|en-ie/.test(lang)) s += 28;
    else if (lang.startsWith('en')) s += 18;
    else return -100;
    if (/samantha|karen|moira|tessa|fiona|victoria|allison|ava|susan|zoe|natacha|google us english|google uk english female|microsoft (aria|jenny|guy|sara)|neural|premium|enhanced|natural/.test(n)) s += 50;
    if (/female|woman|girl/.test(n)) s += 8;
    if (/compact|eloquence|whisper|novelty|bad news|good news|pipes|trinoids|boing|zarvox|cellos|bubbles|organ|bruce|fred|junior|ralph|albert/.test(n)) s -= 80;
    return s;
  };

  const ranked = [...voices].sort((a, b) => score(b) - score(a));
  cachedVoice = ranked[0] || null;
  voicesReady = voices.length > 0;
  return cachedVoice;
}

const WEB_VOICE = {
  teacher: { rate: 1.05, pitch: 1.02 },
  syllable: { rate: 0.85, pitch: 1.0 },
  child: { rate: 1.0, pitch: 1.15 },
};

const CLIP_RATE = { teacher: 1.08, child: 1.06 };

function estimateMs(text, rate = 1) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return (words * 330 + 250) / rate;
}

/** Browser voice for one chunk; `onChar(charIndex)` at each word boundary. */
function webSpeak(text, { voiceId = 'teacher', onChar } = {}) {
  const { rate, pitch } = WEB_VOICE[voiceId] || WEB_VOICE.teacher;
  return new Promise((resolve) => {
    const est = estimateMs(text, rate);
    let done = false;
    let timers = [];
    let gotBoundary = false;
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      timers = [];
      currentStop = null;
      resolve();
    };
    const fallbackBoundaries = () => {
      let c = 0;
      const words = text.split(' ');
      words.forEach((w, i) => {
        const ci = c;
        timers.push(setTimeout(() => { if (!gotBoundary) onChar?.(ci); }, (est * i) / words.length));
        c += w.length + 1;
      });
    };
    currentStop = () => {
      try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
      finish();
    };

    if (FAST || !('speechSynthesis' in window)) {
      const ms = FAST ? Math.min(400, est * 0.12) : est;
      timers.push(setTimeout(finish, ms));
      return;
    }

    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = rate;
    utter.pitch = pitch;
    const voice = pickVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang || 'en-US';
    } else {
      utter.lang = 'en-US';
    }
    utter.onboundary = (e) => {
      if (e.name && e.name !== 'word') return;
      gotBoundary = true;
      onChar?.(e.charIndex ?? 0);
    };
    let started = false;
    utter.onstart = () => {
      started = true;
      timers.push(setTimeout(() => { if (!gotBoundary) fallbackBoundaries(); }, 350));
    };
    utter.onend = finish;
    utter.onerror = finish;
    timers.push(setTimeout(() => {
      if (!started && !done) {
        fallbackBoundaries();
        timers.push(setTimeout(finish, est));
      }
    }, 1200));
    timers.push(setTimeout(finish, est * 2 + 2500));
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    } catch {
      fallbackBoundaries();
      timers.push(setTimeout(finish, est));
    }
  });
}

/**
 * Speak text (pause marks allowed) and resolve when done.
 * `onWord(i)` fires with the index of the display word being spoken.
 */
export async function speakText(text, { voice = 'teacher', onWord } = {}) {
  const token = ++speakToken;
  await detectEngine();
  const chunks = spokenChunks(text);
  // Fetch every breath group up front so the gaps are only the pauses we asked for.
  const clips = chunks.map((c) => getClip(voice, c.text));
  const rate = engine === 'webspeech' ? 1 : CLIP_RATE[voice] ?? 1;

  for (let ci = 0; ci < chunks.length; ci++) {
    if (token !== speakToken) return;
    const ch = chunks[ci];
    const words = ch.text.split(' ');
    const starts = [];
    let acc = 0;
    words.forEach((w) => { starts.push(acc); acc += w.length + 1; });
    let last = -1;
    const emit = (local) => {
      if (local === last || local < 0 || local >= words.length) return;
      last = local;
      onWord?.(ch.wordStart + local);
    };
    emit(0);

    const url = await clips[ci];
    if (token !== speakToken) return;
    if (url) {
      await playClip(url, {
        rate,
        // Weight by letters so long words hold the highlight longer.
        onProgress: (f) => {
          const T = wordTiming[ttsKey(voice, ch.text)];
          const at = T ? f + 0.012 : f * acc * 0.98;
          let idx = 0;
          for (let k = 0; k < starts.length; k++) if ((T ? T[k] : starts[k]) <= at) idx = k;
          emit(idx);
        },
      });
    } else {
      await webSpeak(ch.text, {
        voiceId: voice,
        onChar: (charIndex) => {
          let idx = 0;
          for (let k = 0; k < starts.length; k++) if (starts[k] <= charIndex) idx = k;
          emit(idx);
        },
      });
    }
    if (token !== speakToken) return;
    if (ch.pauseMs) await wait(FAST ? 30 : ch.pauseMs);
  }
}

/** One syllable, modelled by the teacher. `say` is an optional respelling. */
export function speakSyllable(syllable, say) {
  return speakText(say || syllable, { voice: 'syllable' });
}

export function speakAsChild(text) {
  return speakText(text, { voice: 'child' });
}

export function stopSpeaking() {
  speakToken++;
  try { currentStop?.(); } catch { /* ignore */ }
  try { currentAudio?.pause(); } catch { /* ignore */ }
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
}

export const TTS_VOICES = Object.keys(TTS.voices);
