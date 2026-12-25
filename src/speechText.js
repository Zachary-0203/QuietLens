/**
 * Pure text helpers shared by the browser and the node TTS scripts (no DOM).
 *
 * Pause marks: a standalone "-", "--" or "---" between two words in story
 * text means a short / medium / long breath when the line is read aloud.
 * They never reach the whiteboard — only the voice hears them.
 *   "The boy looked --- bewildered."
 * "-" and "--" stay inside one synthesised clip ("--" is voiced as a comma);
 * only "---" cuts the line into separate clips. Every cut restarts the
 * voice's intonation, so a line chopped into fragments sounds unnatural.
 */

export const PAUSE_MS = [0, 0, 0, 450];

export const TTS = {
  model: 'gpt-4o-mini-tts',
  voices: {
    teacher: {
      voice: 'coral',
      instructions:
        'You are a warm primary-school teacher reading a picture book aloud to an 8-year-old. '
        + 'Speak clearly at a natural, everyday speaking pace with gentle, flowing expression, '
        + 'reading each sentence as one connected phrase. Do not slow down or drag the words. Never sound robotic.',
    },
    syllable: {
      voice: 'coral',
      instructions:
        'You are a kind teacher modelling one syllable of a word for a child. The text is a phonetic respelling: '
        + 'pronounce it as one spoken sound, slowly and clearly, once. Never spell it out letter by letter and never read it as an abbreviation.',
    },
    child: {
      voice: 'nova',
      instructions: 'You are a shy 8-year-old child reading aloud carefully and a little softly.',
    },
  },
};

const PAUSE_RE = /^-{1,3}$/;

/** Split story text into display words + the pause level after each word. */
export function parseSpoken(text) {
  const raw = String(text).trim().split(/\s+/).filter(Boolean);
  const words = [];
  const pauses = [];
  for (const t of raw) {
    if (PAUSE_RE.test(t)) {
      if (words.length) pauses[words.length - 1] = Math.max(pauses[words.length - 1], t.length);
      continue;
    }
    words.push(t);
    pauses.push(0);
  }
  return { words, pauses, display: words.join(' ') };
}

export function displayText(text) {
  return parseSpoken(text).display;
}

/** Rebuild spoken text (with pause marks) for words [start, end). */
export function spokenSlice(words, pauses, start = 0, end = words.length) {
  const out = [];
  for (let k = start; k < end; k++) {
    out.push(words[k]);
    if (k < end - 1 && pauses[k]) out.push('-'.repeat(pauses[k]));
  }
  return out.join(' ');
}

/** Breath-group chunks: each is synthesised separately, silence goes between. */
export function spokenChunks(text) {
  const { words, pauses } = parseSpoken(text);
  const voiced = words.map((w, i) => (pauses[i] === 2 && !/[,.;:!?]$/.test(w) ? `${w},` : w));
  const chunks = [];
  let start = 0;
  words.forEach((_, i) => {
    const p = pauses[i];
    if (p === 3 || i === words.length - 1) {
      chunks.push({
        text: voiced.slice(start, i + 1).join(' '),
        wordStart: start,
        wordCount: i + 1 - start,
        pauseMs: i === words.length - 1 ? 0 : PAUSE_MS[p] || 0,
      });
      start = i + 1;
    }
  });
  return chunks;
}

/** Stable cache key for one synthesised clip (FNV-1a, 32-bit). */
export function ttsKey(voiceId, text) {
  const v = TTS.voices[voiceId] || TTS.voices.teacher;
  const s = `${TTS.model}|${voiceId}|${v.voice}|${v.instructions}|${text}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function bareWord(token) {
  return String(token).replace(/[^a-zA-Z'-]/g, '').replace(/^-+|-+$/g, '').toLowerCase();
}
