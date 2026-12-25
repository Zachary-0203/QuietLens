/**
 * Pre-generate every line QuietLens can say with the GPT voice, into
 * public/tts/ (so `npm run build` ships natural speech with no API key).
 * Usage: OPENAI_API_KEY in .env, then `npm run tts`
 * Already-cached clips are skipped, so re-running only fills gaps.
 */
import { readFileSync, existsSync } from 'node:fs';
import { scenarios } from '../src/content/index.js';
import { LEXICON, lookupWord } from '../src/content/lexicon.js';
import { EMOTIONS } from '../src/emotions.js';
import { spokenChunks, ttsKey } from '../src/speechText.js';
import { getOrCreateClip, clipPath } from './tts-server.mjs';

function loadKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  const envFile = new URL('../.env', import.meta.url).pathname;
  if (!existsSync(envFile)) return null;
  const m = /^OPENAI_API_KEY\s*=\s*(.+)$/m.exec(readFileSync(envFile, 'utf8'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : null;
}

const apiKey = loadKey();
if (!apiKey) {
  console.error('OPENAI_API_KEY not found (set it in .env). See .env.example.');
  process.exit(1);
}

const jobs = new Map(); // key -> {voiceId, text}
const add = (voiceId, text) => {
  for (const c of spokenChunks(text)) jobs.set(ttsKey(voiceId, c.text), { voiceId, text: c.text });
};

for (const sc of Object.values(scenarios)) {
  for (const s of sc.story) (typeof s === 'string' ? [s] : s.levels).forEach((t) => add('teacher', t));
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const reasons = [...sc.before.because, ...sc.after.because, ...sc.after.becauseNegative];
  const feelings = [...sc.before.feelings, ...sc.after.feelings].map((id) => EMOTIONS[id]?.label).filter(Boolean);
  for (const f of feelings) for (const r of reasons) add('teacher', `I feel ${f} because ${r.text}.`);
  add('teacher', sc.copy.encourage);
  for (const w of Object.keys(LEXICON)) {
    const lex = lookupWord(w);
    add('teacher', lex.word);
    add('child', lex.word);
    lex.syllables.forEach((s, k) => add('syllable', lex.say?.[k] || s));
    if (lex.meaning) add('teacher', fill(sc.copy.meaningLine, { word: lex.word, meaning: lex.meaning }));
    lex.practice.forEach((p) => add('teacher', p));
  }
}

const todo = [...jobs.entries()].filter(([key]) => !existsSync(clipPath(key)));
console.log(`${jobs.size} clips total, ${todo.length} to generate`);

let done = 0;
let failed = 0;
const CONCURRENCY = 4;
async function worker() {
  while (todo.length) {
    const [, job] = todo.shift();
    try {
      await getOrCreateClip({ apiKey, ...job });
      done++;
      if (done % 10 === 0) console.log(`  ${done} done…`);
    } catch (err) {
      failed++;
      console.warn(`  failed "${job.text}": ${err.message}`);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log(`finished: ${done} generated, ${failed} failed`);
process.exit(failed ? 1 : 0);
