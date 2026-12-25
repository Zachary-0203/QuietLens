/**
 * Writes scripts/letter_outlines.json: capital outlines of three.js's own
 * Helvetiker Bold (the typeface the first word wall used, and the one the
 * portfolio's puffy letters were drawn from), flattened to polygons with cap
 * height 1. Run once: node scripts/letter_outlines.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
const json = JSON.parse(readFileSync(new URL('../node_modules/three/examples/fonts/helvetiker_bold.typeface.json', import.meta.url)));
const font = new FontLoader().parse(json);
const S = 1000;
const bounds = (polys) => { const a = polys.flat(); return [Math.min(...a.map((p) => p[0])), Math.min(...a.map((p) => p[1])), Math.max(...a.map((p) => p[1]))]; };
const get = (ch) => font.generateShapes(ch, S).flatMap((s) => { const { shape, holes } = s.extractPoints(14); return [shape, ...holes].map((c) => c.map((p) => [p.x, p.y])); });
const [, h0, h1] = bounds(get('H'));
const cap = h1 - h0;
const out = {};
for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ'-") {
  const polys = get(ch);
  const [x0, y0, y1] = bounds(polys);
  // round letters overshoot in the font; set them to exactly cap height so the word sits on one line
  const full = !"Q'-".includes(ch);
  const ky = full ? 1 / (y1 - y0) : 1 / cap;
  const oy = full ? y0 : h0;
  out[ch] = polys.map((p) => p.map(([x, y]) => [+((x - x0) / cap).toFixed(4), +((y - oy) * ky).toFixed(4)]));
}
writeFileSync(new URL('./letter_outlines.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'letters');
