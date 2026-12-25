import { scenarioA } from './scenarioA.js';

/**
 * Scenario registry. Scenario B (pure savor) and the rest of the framework
 * table plug in here as more data files — the ritual itself does not change.
 * Pick with `?scenario=A` for now; A is the only one shipped.
 */
export const scenarios = { A: scenarioA };

export function loadScenario() {
  const params = new URLSearchParams(window.location.search);
  const key = (params.get('scenario') || 'A').toUpperCase();
  return scenarios[key] || scenarioA;
}
