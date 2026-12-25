import { CONFIG } from './config.js';
import { normalize, similarity, soundsLike } from './readCheck.js';

/**
 * Listening to the child read (Web Speech API, en-US).
 *
 * `listen()` keeps a live transcript and records when each word first
 * appears, so a long silence before a word can count as hesitation. It stops
 * on its own once the last word of the sentence is heard, after a stretch of
 * silence, or at a hard timeout. Chrome / Edge / Safari only; elsewhere the
 * flow falls back to keyboard demo controls.
 */

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

export function micSupported() {
  return !!SR;
}

function tokenize(text) {
  return text.split(/\s+/).map((w) => w.trim()).filter(Boolean);
}

/**
 * @param {{expected: string[], onUpdate?: (text: string) => void, maxMs?: number}} opts
 * @returns {{promise: Promise<{words: string[], arrivals: number[], alts: string[], transcript: string}>, stop: () => void}}
 */
export function listen({ expected, onUpdate, maxMs } = {}) {
  const cfg = CONFIG.reading;
  const rec = new SR();
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 4;

  const t0 = performance.now();
  let words = [];
  let arrivals = [];
  const alts = new Set();
  let lastChange = 0;
  let stopped = false;
  let timers = [];
  let resolveFn;
  let rejectFn;
  const lastExpected = normalize(expected[expected.length - 1] || '');
  const limit = maxMs ?? Math.max(6000, expected.length * 1300 + 5000);

  const promise = new Promise((res, rej) => { resolveFn = res; rejectFn = rej; });

  const result = () => ({ words: [...words], arrivals: [...arrivals], alts: [...alts], transcript: words.join(' ') });
  const done = () => {
    if (stopped) return;
    stopped = true;
    timers.forEach(clearTimeout);
    clearInterval(poll);
    try { rec.stop(); } catch { /* already stopped */ }
    resolveFn(result());
  };

  rec.onresult = (e) => {
    let all = '';
    for (let i = 0; i < e.results.length; i++) {
      all += e.results[i][0].transcript + ' ';
      for (let a = 0; a < e.results[i].length; a++) tokenize(e.results[i][a].transcript).forEach((w) => alts.add(w));
    }
    const next = tokenize(all);
    const now = performance.now() - t0;
    // Words keep their first-seen time, even when the recogniser re-spells
    // them mid-sentence — otherwise every revision looks like a pause.
    const keep = [];
    for (let k = 0; k < next.length; k++) {
      const prev = k < words.length ? normalize(words[k]) : null;
      keep.push(prev !== null && soundsLike(prev, normalize(next[k]), 0.5) ? arrivals[k] : now);
    }
    words = next;
    arrivals = keep;
    lastChange = performance.now();
    onUpdate?.(words.join(' '));
    const tail = normalize(words[words.length - 1] || '');
    if (lastExpected && similarity(tail, lastExpected) >= cfg.matchThreshold && words.length >= Math.ceil(expected.length * 0.6)) {
      timers.push(setTimeout(done, cfg.endGraceMs));
    }
  };

  rec.onerror = (e) => {
    if (stopped) return;
    if (e.error === 'no-speech' || e.error === 'aborted') return; // onend resolves
    stopped = true;
    timers.forEach(clearTimeout);
    clearInterval(poll);
    rejectFn(Object.assign(new Error(e.error), { code: e.error }));
  };
  // Chrome sometimes ends a continuous session early; whatever we have is the answer.
  rec.onend = () => done();

  const poll = setInterval(() => {
    const now = performance.now();
    if (now - t0 > limit) done();
    else if (lastChange && now - lastChange > cfg.silenceMs) done();
    else if (!lastChange && now - t0 > cfg.noSpeechMs) done();
  }, 150);

  try {
    rec.start();
  } catch (err) {
    stopped = true;
    clearInterval(poll);
    rejectFn(Object.assign(err, { code: 'start-failed' }));
  }

  return { promise, stop: done };
}
