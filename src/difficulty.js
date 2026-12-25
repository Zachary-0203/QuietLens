/**
 * Adaptive wording (2026-09-22 review, "option 2"). The story never changes —
 * only how it is told. Every recorded feeling is a +1 / −1 (flow.js decides
 * whether that is per sentence or per pick):
 *   two negatives in a row → next sentences use simpler wording,
 *   two positives in a row → richer wording,
 *   mixed → stay where we are.
 */
export function createDifficulty({ enabled = true, start = 1, levels = 3 } = {}) {
  let level = start;
  let stream = [];
  const history = [];
  const listeners = [];

  function setLevel(next) {
    const clamped = Math.max(0, Math.min(levels - 1, next));
    if (clamped === level) return;
    level = clamped;
    stream = [];
    listeners.forEach((fn) => fn(level));
  }

  return {
    get level() { return level; },
    get levels() { return levels; },
    get enabled() { return enabled; },
    get history() { return history; },
    /** Back to the starting level, with nothing recorded. */
    reset() { history.length = 0; stream = []; setLevel(start); },
    onChange(fn) { listeners.push(fn); fn(level); },
    record(valence, label = '') {
      history.push({ valence, label, level });
      if (!enabled || !valence) return;
      stream.push(valence > 0 ? 1 : -1);
      if (stream.length < 2) return;
      const [a, b] = stream.slice(-2);
      if (a < 0 && b < 0) setLevel(level - 1);
      else if (a > 0 && b > 0) setLevel(level + 1);
    },
    /** The wording of a story sentence at the current level. */
    pick(sentence) {
      if (typeof sentence === 'string') return sentence;
      const lv = sentence.levels;
      return lv[Math.min(level, lv.length - 1)];
    },
  };
}
