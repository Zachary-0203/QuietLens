/** Every sentence that is read with a word-by-word highlight, by clip key (for align_words.py). */
import { existsSync } from 'node:fs';
import { scenarios } from '../src/content/index.js';
import { LEXICON, lookupWord } from '../src/content/lexicon.js';
import { spokenChunks, ttsKey } from '../src/speechText.js';

const list = {};
const add = (text) => {
  for (const { text: t } of spokenChunks(text)) {
    const key = ttsKey('teacher', t);
    const clip = new URL(`../public/tts/${key}.mp3`, import.meta.url);
    if (t.trim().split(/\s+/).length > 1 && existsSync(clip)) list[key] = t;
  }
};
for (const sc of Object.values(scenarios)) sc.story.forEach((s) => (typeof s === 'string' ? [s] : s.levels).forEach(add));
for (const w of Object.keys(LEXICON)) lookupWord(w).practice.forEach(add);
console.log(JSON.stringify(list));
