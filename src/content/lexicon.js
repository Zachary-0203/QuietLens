import { bareWord } from '../speechText.js';

/**
 * Every word the child might stumble on, with what the scaffold shows:
 * syllables (+ optional `say` respellings for the voice), phonetic, meaning,
 * and a few practice sentences for "practice more". Words not listed still
 * work — they get an automatic syllable split and generic practice lines.
 */
export const LEXICON = {
  monday: { syllables: ['Mon', 'day'], say: ['mun', 'day'], phonetic: '/ˈmʌndeɪ/', meaning: 'the day after Sunday' },
  morning: { syllables: ['mor', 'ning'], say: ['more', 'ning'], phonetic: '/ˈmɔːrnɪŋ/', meaning: 'the early part of the day' },
  arrived: { syllables: ['ar', 'rived'], say: ['uh', 'rived'], phonetic: '/əˈraɪvd/', meaning: 'came to a place' },
  school: { syllables: ['school'], phonetic: '/skuːl/', meaning: 'where children go to learn' },
  upside: { syllables: ['upside'], phonetic: '/ˈʌpsaɪd/', meaning: 'upside down = the top is at the bottom' },
  hallway: { syllables: ['hall', 'way'], say: ['hall', 'way'], phonetic: '/ˈhɔːlweɪ/', meaning: 'a long space between rooms' },
  enormous: { syllables: ['e', 'nor', 'mous'], say: ['ih', 'nor', 'muss'], phonetic: '/ɪˈnɔːrməs/', meaning: 'very, very big' },
  bewildered: {
    syllables: ['be', 'wil', 'dered'],
    say: ['bih', 'will', 'derd'],
    phonetic: '/bɪˈwɪldərd/',
    meaning: 'very confused',
    practice: [
      'The puzzle - left me - bewildered.',
      'Tom looked - bewildered - by the long map.',
      'I was bewildered, -- but then - I asked for help.',
    ],
  },
  looked: { syllables: ['looked'], phonetic: '/lʊkt/', meaning: 'seemed; or used your eyes to see' },
  lost: { syllables: ['lost'], phonetic: '/lɔːst/', meaning: 'not knowing where you are' },
  utterly: { syllables: ['ut', 'ter', 'ly'], say: ['utt', 'tur', 'lee'], phonetic: '/ˈʌtərli/', meaning: 'completely' },
  locate: { syllables: ['lo', 'cate'], say: ['low', 'kate'], phonetic: '/loʊˈkeɪt/', meaning: 'to find where something is' },
  classroom: { syllables: ['class', 'room'], say: ['class', 'room'], phonetic: '/ˈklæsruːm/', meaning: 'the room where a class learns' },
  cheeks: { syllables: ['cheeks'], phonetic: '/tʃiːks/', meaning: 'the soft sides of your face' },
  turned: { syllables: ['turned'], phonetic: '/tɜːrnd/', meaning: 'became' },
  stared: { syllables: ['stared'], phonetic: '/sterd/', meaning: 'looked at something for a long time' },
  crimson: { syllables: ['crim', 'son'], say: ['krim', 'zun'], phonetic: '/ˈkrɪmzən/', meaning: 'deep red' },
  anxiously: { syllables: ['anx', 'ious', 'ly'], say: ['angk', 'shus', 'lee'], phonetic: '/ˈæŋkʃəsli/', meaning: 'in a worried way' },
  breath: { syllables: ['breath'], phonetic: '/breθ/', meaning: 'the air you take in' },
  walked: { syllables: ['walked'], phonetic: '/wɔːkt/', meaning: 'went on foot' },
  courageous: { syllables: ['cou', 'ra', 'geous'], say: ['kuh', 'ray', 'juss'], phonetic: '/kəˈreɪdʒəs/', meaning: 'brave' },
  approached: { syllables: ['ap', 'proached'], say: ['uh', 'proached'], phonetic: '/əˈproʊtʃt/', meaning: 'came closer to' },
  pointed: { syllables: ['point', 'ed'], say: ['point', 'id'], phonetic: '/ˈpɔɪntɪd/', meaning: 'showed with a finger' },
  showed: { syllables: ['showed'], phonetic: '/ʃoʊd/', meaning: 'let someone see' },
  patiently: { syllables: ['pa', 'tient', 'ly'], say: ['pay', 'shunt', 'lee'], phonetic: '/ˈpeɪʃəntli/', meaning: 'calmly, without hurrying' },
  explained: { syllables: ['ex', 'plained'], say: ['icks', 'plained'], phonetic: '/ɪkˈspleɪnd/', meaning: 'made something clear' },
  grateful: { syllables: ['grate', 'ful'], say: ['grate', 'full'], phonetic: '/ˈɡreɪtfəl/', meaning: 'thankful' },
  enormously: { syllables: ['e', 'nor', 'mous', 'ly'], say: ['ih', 'nor', 'muss', 'lee'], phonetic: '/ɪˈnɔːrməsli/', meaning: 'very much' },
  smile: { syllables: ['smile'], phonetic: '/smaɪl/', meaning: 'a happy face' },
  lunchtime: { syllables: ['lunch', 'time'], say: ['lunch', 'time'], phonetic: '/ˈlʌntʃtaɪm/', meaning: 'the time to eat lunch' },
  friends: { syllables: ['friends'], phonetic: '/frendz/', meaning: 'people you like and trust' },
  inseparable: { syllables: ['in', 'sep', 'a', 'ra', 'ble'], say: ['in', 'sep', 'uh', 'ruh', 'bull'], phonetic: '/ɪnˈsepərəbəl/', meaning: 'always together' },
};

/** Rough syllable split for words not in the lexicon. */
export function autoSyllables(word) {
  const parts = word.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]*$|[^aeiouy](?=[^aeiouy]))?/gi);
  if (!parts || parts.join('') !== word) return [word];
  // Fold a trailing silent "e" chunk back into the previous syllable.
  if (parts.length > 1 && /^le$/i.test(parts[parts.length - 1]) && /[aeiouy][^aeiouyl]$/i.test(parts[parts.length - 2])) {
    const prev = parts[parts.length - 2];
    parts[parts.length - 2] = prev.slice(0, -1);
    parts[parts.length - 1] = prev.slice(-1) + parts[parts.length - 1];
  }
  const lastPart = parts[parts.length - 1];
  if (parts.length > 1 && /^[^aeiouy]*e$/i.test(lastPart) && !/^[^aeiouyl]+le$/i.test(lastPart)) {
    const tail = parts.pop();
    parts[parts.length - 1] += tail;
  }
  // "-ed" is silent unless after t/d (looked, played vs. wanted); "-es" unless after s/x/z/ch/sh/ge/ce.
  if (parts.length > 1) {
    const last = parts[parts.length - 1].toLowerCase();
    const prev = parts[parts.length - 2].toLowerCase();
    const before = (last.length > 2 ? last.slice(0, -2) : '') || prev.slice(-1);
    const silentEd = /^[^aeiouy]?ed$/.test(last) && !/[td]$/.test(before);
    const silentEs = /^[^aeiouy]?es$/.test(last) && !/(s|x|z|ch|sh|g|c)$/.test(before);
    if (silentEd || silentEs) parts[parts.length - 2] += parts.pop();
  }
  return parts;
}

const SYLLABLE_SAY = {
  ly: 'lee', ty: 'tee', ry: 'ree', ny: 'nee', by: 'bee', dy: 'dee', py: 'pee', sy: 'see', ky: 'kee', my: 'mee', fy: 'fie',
  ble: 'bull', ple: 'pull', tle: 'tull', dle: 'dull', gle: 'gull', kle: 'kull', cle: 'kull', zle: 'zull', fle: 'full',
  tion: 'shun', sion: 'zhun', cian: 'shun', ture: 'cher', sure: 'zher',
  ous: 'us', ious: 'ee-us', eous: 'ee-us', ful: 'full', ness: 'niss', less: 'liss', ment: 'mint',
  ed: 'id', er: 'ur', es: 'iz', ex: 'icks', ut: 'utt', ab: 'abb', ob: 'obb', ad: 'add', ag: 'agg',
  a: 'uh', e: 'ih', i: 'ih', o: 'oh', u: 'uh', y: 'ee',
};

/**
 * A spelling the voice will pronounce as a sound. Bare fragments like "ly"
 * or "ex" are otherwise read out letter by letter (L-Y, E-X).
 */
export function respellSyllable(syllable) {
  const s = syllable.toLowerCase();
  if (SYLLABLE_SAY[s]) return SYLLABLE_SAY[s];
  if (/^[^aeiouy]+y$/.test(s)) return s.slice(0, -1) + 'ee';
  if (/^[^aeiouy]+le$/.test(s)) return s.slice(0, -2) + 'ull';
  if (!/[aeiouy]/.test(s)) return s;
  // Very short fragments read best with a doubled final consonant ("ut" → "utt").
  if (/^[aeiou][bcdfgklmnprstvz]$/.test(s) && !REAL_SHORT.has(s)) return s + s[1];
  return s;
}
const REAL_SHORT = new Set(['up', 'in', 'on', 'at', 'it', 'an', 'as', 'am', 'is', 'us', 'of', 'or', 'if']);

export function lookupWord(token) {
  const word = bareWord(token);
  const entry = LEXICON[word] || {};
  const syllables = entry.syllables || autoSyllables(word);
  return {
    word,
    syllables,
    say: syllables.length > 1 ? syllables.map((s, k) => entry.say?.[k] || respellSyllable(s)) : null,
    phonetic: entry.phonetic || '',
    meaning: entry.meaning || '',
    practice: entry.practice || [
      `I can say - the word -- ${word}.`,
      `Let's read - ${word} -- one more time.`,
    ],
  };
}

/** The word most likely to stop a reader — used by keyboard demo mode. */
export function trickiestIndex(tokens) {
  let best = -1;
  let bestScore = -1;
  tokens.forEach((t, i) => {
    const w = bareWord(t);
    const score = w.length + (LEXICON[w] ? 3 : 0) + (LEXICON[w]?.syllables.length || 0);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}
