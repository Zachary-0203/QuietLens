/**
 * Emotion catalogue (proposal §3.3 "multichannel"): every feeling the child
 * can name carries its own particle signature — colour + density + tremble
 * speed + spread + swirl — so two feelings never differ by hue alone.
 * `valence` (+1 / −1) drives the branch after the pick: environment,
 * encouragement, practice, and adaptive difficulty.
 *
 * Nothing here is ever *detected*; the child picks, the catalogue only says
 * how the pick should look once it is chosen (proposal §3.1 scaffold ≠ detect).
 */
export const EMOTIONS = {
  worried: {
    id: 'worried',
    label: 'worried',
    hint: 'something might go wrong',
    face: 'worried',
    valence: -1,
    particle: { color: [1.0, 0.45, 0.2], jitter: 0.03, jitterSpeed: 2.6, radius: 0.42, swirl: 1.35, size: 0.046, ease: 0.16, yMax: 1.05 },
  },
  nervous: {
    id: 'nervous',
    label: 'nervous',
    hint: 'my tummy feels tight',
    face: 'nervous',
    valence: -1,
    particle: { color: [1.0, 0.62, 0.25], jitter: 0.036, jitterSpeed: 3.4, radius: 0.38, swirl: 1.7, size: 0.042, ease: 0.18, yMax: 1.05 },
  },
  scared: {
    id: 'scared',
    label: 'scared',
    hint: 'of getting it wrong',
    face: 'scared',
    valence: -1,
    particle: { color: [0.86, 0.42, 0.58], jitter: 0.026, jitterSpeed: 2.1, radius: 0.34, swirl: 0.9, size: 0.044, ease: 0.16, yMax: 0.92 },
  },
  confused: {
    id: 'confused',
    label: 'confused',
    hint: 'I do not know which way',
    face: 'confused',
    valence: -1,
    particle: { color: [0.64, 0.56, 0.95], jitter: 0.018, jitterSpeed: 0.9, radius: 0.72, swirl: 0.35, size: 0.05, ease: 0.1, yMax: 1.1 },
  },
  unsure: {
    id: 'unsure',
    label: 'unsure',
    hint: 'not quite there yet',
    face: 'unsure',
    valence: -1,
    particle: { color: [0.55, 0.68, 0.9], jitter: 0.016, jitterSpeed: 1.4, radius: 0.5, swirl: 0.7, size: 0.046, ease: 0.12, yMax: 1.0 },
  },
  relieved: {
    id: 'relieved',
    label: 'relieved',
    hint: 'I can breathe again',
    face: 'relieved',
    valence: 1,
    particle: { color: [0.35, 0.92, 0.68], jitter: 0.008, jitterSpeed: 0.55, radius: 0.62, swirl: 0.55, size: 0.048, ease: 0.12, yMax: 1.05 },
  },
  proud: {
    id: 'proud',
    label: 'proud',
    hint: 'I did that',
    face: 'proud',
    valence: 1,
    particle: { color: [1.0, 0.84, 0.36], jitter: 0.006, jitterSpeed: 0.7, radius: 0.5, swirl: 0.7, size: 0.05, ease: 0.12, yMax: 1.45 },
  },
  calm: {
    id: 'calm',
    label: 'calm',
    hint: 'quiet inside',
    face: 'calm',
    valence: 1,
    particle: { color: [0.6, 0.85, 0.95], jitter: 0.005, jitterSpeed: 0.4, radius: 0.66, swirl: 0.4, size: 0.048, ease: 0.1, yMax: 1.05 },
  },
  good: {
    id: 'good',
    label: 'good',
    hint: 'I can keep going',
    face: 'proud',
    valence: 1,
    particle: { color: [1.0, 0.8, 0.45], jitter: 0.007, jitterSpeed: 0.6, radius: 0.56, swirl: 0.6, size: 0.048, ease: 0.12, yMax: 1.2 },
  },
  other: {
    id: 'other',
    label: 'something else',
    hint: 'I will say it my way',
    face: 'other',
    valence: 0,
    particle: { color: [0.9, 0.86, 0.8], jitter: 0.012, jitterSpeed: 1.0, radius: 0.55, swirl: 0.85, size: 0.046, ease: 0.13, yMax: 1.05 },
  },
};

/**
 * Resolve a chosen feeling. A custom word typed into "something else" gets
 * the neutral "other" signature but keeps the child's own word as its label.
 */
export function emotionFor(id, customLabel) {
  const base = EMOTIONS[id] || EMOTIONS.other;
  if (customLabel) return { ...base, id: 'other', label: customLabel, custom: true, valence: 0 };
  return base;
}
