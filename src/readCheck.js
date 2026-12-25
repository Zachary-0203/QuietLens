import { bareWord } from './speechText.js';

/**
 * Compare what the child actually said with the sentence on the board and
 * flag the words they stumbled on. Pure (no DOM) so it can be unit-tested.
 *
 * A word is flagged when it is
 *   - misread  — heard, but not close enough to the written word,
 *   - missing  — skipped entirely,
 *   - hesitant — preceded by a filler ("um", "uh"…) or a long silence.
 * `threshold` is the tolerance: 0 accepts anything, 1 needs a perfect match.
 * Recognisers mishear, so a word also passes when it sounds alike, or when
 * any alternative guess heard during the attempt (`alts`) contained it.
 * Small function words are never flagged — recognisers drop them constantly.
 */

export const FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'er', 'erm', 'eh', 'ah', 'hmm', 'hm', 'mm', 'mhm']);

const FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'so', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'up',
  'he', 'she', 'it', 'we', 'i', 'me', 'him', 'her', 'his', 'my', 'our', 'us', 'they', 'them', 'their', 'you', 'your',
  'is', 'was', 'were', 'are', 'be', 'been', 'am', 'do', 'did', 'has', 'had', 'have', 'not', 'no', 'when', 'then', 'that', 'this',
]);

export function normalize(w) {
  return bareWord(w).replace(/^'+|'+$/g, '');
}

function lev(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

export function similarity(a, b) {
  if (!a && !b) return 1;
  if (a === b) return 1;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
}

/** Rough sound key: "crimson" ≈ "krimzen", "patiently" ≈ "pashently". */
export function soundKey(w) {
  let s = w.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return '';
  s = s
    .replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/ti(?=[aeiou])|ci(?=[aeiou])|sh|ch/g, 'S')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/dg/g, 'j')
    .replace(/gh/g, '').replace(/wr/g, 'r').replace(/kn/g, 'n')
    .replace(/(ed|d)$/, 'd');
  const first = s[0];
  s = first + s.slice(1).replace(/[aeiouyhw]/g, '');
  return s.replace(/(.)\1+/g, '$1');
}

/** Close in spelling, or alike in sound. */
export function soundsLike(a, b, threshold) {
  if (similarity(a, b) >= threshold) return true;
  return a.length >= 3 && b.length >= 3 && soundKey(a) === soundKey(b);
}

/**
 * @param {string[]} expected  tokens on the board
 * @param {string[]} heardRaw  recognised words, in order
 * @param {{arrivals?: number[], alts?: string[], threshold?: number, hesitationMs?: number, minWordLen?: number}} opts
 *   arrivals[k] = time (ms) the k-th heard word first appeared in the live transcript
 *   alts = every word any recogniser guess contained during the attempt
 */
export function checkReading(expected, heardRaw, opts = {}) {
  const { arrivals = [], alts = [], threshold = 0.6, hesitationMs = 1800, minWordLen = 3 } = opts;
  const exp = expected.map(normalize);
  const altWords = alts.map(normalize).filter(Boolean);
  const heardSomewhere = (e) => altWords.some((a) => soundsLike(e, a, threshold));

  // Keep fillers out of the alignment, but remember where they were.
  const heard = [];
  heardRaw.forEach((w, k) => {
    const n = normalize(w);
    if (!n) return;
    heard.push({ w: n, filler: FILLERS.has(n), t: arrivals[k] });
  });
  // Recognisers split long words ("class room", "be wild red"); glue two or
  // three pieces back when together they match a written word no piece matches alone.
  for (let k = 0; k < heard.length - 1; k++) {
    for (const span of [3, 2]) {
      const parts = heard.slice(k, k + span);
      if (parts.length < span || parts.some((p) => p.filler)) continue;
      const joined = parts.map((p) => p.w).join('');
      const hit = exp.find((e) => e.length >= 5 && soundsLike(e, joined, Math.max(threshold, 0.75)));
      if (hit && parts.every((p) => similarity(hit, p.w) < threshold)) {
        heard.splice(k, span, { w: joined, filler: false, t: parts[0].t });
        break;
      }
    }
  }

  const spoken = heard.filter((h) => !h.filler);
  if (!spoken.length) {
    return { heardNothing: true, flagged: [], matched: [], score: 0 };
  }

  // Word-level edit distance with fuzzy equality.
  const m = exp.length;
  const n = spoken.length;
  const same = (i, j) => soundsLike(exp[i], spoken[j].w, threshold);
  const D = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) D[i][0] = i;
  for (let j = 0; j <= n; j++) D[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      D[i][j] = Math.min(
        D[i - 1][j] + 1, // expected word skipped
        D[i][j - 1] + 1, // extra word said
        D[i - 1][j - 1] + (same(i - 1, j - 1) ? 0 : 1),
      );
    }
  }

  // Backtrace: expected index -> spoken index (or -1), and whether it matched.
  const map = new Array(m).fill(-1);
  const ok = new Array(m).fill(false);
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (same(i - 1, j - 1) ? 0 : 1)) {
      map[i - 1] = j - 1;
      ok[i - 1] = same(i - 1, j - 1);
      i--; j--;
    } else if (i > 0 && D[i][j] === D[i - 1][j] + 1) {
      i--;
    } else {
      j--;
    }
  }

  // Trailing words the recogniser simply cut off are not "skipped" if the
  // child read everything before them — only flag gaps inside the sentence.
  let lastHeardExp = -1;
  for (let k = m - 1; k >= 0; k--) if (map[k] >= 0) { lastHeardExp = k; break; }

  const flagged = [];
  const add = (index, reason) => {
    if (exp[index].length < minWordLen || FUNCTION_WORDS.has(exp[index])) return;
    if (reason !== 'hesitation' && heardSomewhere(exp[index])) return;
    if (flagged.some((f) => f.index === index)) return;
    flagged.push({ index, reason, word: expected[index] });
  };

  for (let k = 0; k < m; k++) {
    if (map[k] < 0) {
      if (k < lastHeardExp) add(k, 'missing');
    } else if (!ok[k]) {
      add(k, 'misread');
    }
  }

  // Hesitation: a filler or a long silence right before an expected word.
  const spokenIdxInHeard = [];
  heard.forEach((h, k) => { if (!h.filler) spokenIdxInHeard.push(k); });
  for (let k = 0; k < m; k++) {
    const sj = map[k];
    if (sj < 0) continue;
    const hk = spokenIdxInHeard[sj];
    const prev = heard[hk - 1];
    if (prev && prev.filler) add(k, 'hesitation');
    if (sj > 0) {
      const prevSpoken = heard[spokenIdxInHeard[sj - 1]];
      const t = heard[hk].t;
      if (t !== undefined && prevSpoken?.t !== undefined && t - prevSpoken.t > hesitationMs) add(k, 'hesitation');
    }
  }

  flagged.sort((a, b) => a.index - b.index);
  const score = ok.filter(Boolean).length / Math.max(1, m);
  return { heardNothing: false, flagged, matched: ok, score };
}

/** Did the child say this one word (anywhere in what was heard)? */
export function saidWord(word, heardRaw, threshold = 0.6, alts = []) {
  const target = normalize(word);
  const pool = [...heardRaw, ...alts].map(normalize).filter(Boolean);
  if (pool.some((w) => soundsLike(w, target, threshold))) return true;
  // "be wild red" → "bewildred"
  for (let k = 0; k < pool.length - 1; k++) {
    if (soundsLike(pool[k] + pool[k + 1], target, threshold)) return true;
    if (k < pool.length - 2 && soundsLike(pool[k] + pool[k + 1] + pool[k + 2], target, threshold)) return true;
  }
  return false;
}
