/**
 * Inflates the letter outlines (scripts/letter_outlines.json) into the thick,
 * soft clay capitals of the portfolio's word wall (P7 Case 1, cards 1 and 3)
 * and writes src/puffyLetters.js. Heavy strokes (about 0.31 of the cap height),
 * small counters, a nearly flat face with well rounded edges.
 * Run after changing a shape: node scripts/bake_letters.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { sculpt } from '../src/sculpt.js';

const outlines = JSON.parse(readFileSync(new URL('./letter_outlines.json', import.meta.url)));
const CAP = 0.585; // finished cap height in metres
const FAT = 0.07 * CAP; // every outline is thickened by this much
const CORE = CAP - 2 * FAT; // cap height of the outline before thickening
const HALF = 0.14 * CAP; // half thickness at the edge of the face
const DOME = 0.015 * CAP; // the face swells by this much towards the middle of a stroke
const ROUND = 0.125 * CAP; // edge rounding
const ERODE = 0.02 * CAP; // taken off first and put back round: corner radius = ERODE + FAT
const SOFT = 0.032 * CAP; // smoothing inside the letter
const out = {};
let total = 0;
for (const [ch, polys] of Object.entries(outlines)) {
  const P = polys.map((p) => p.map(([x, y]) => [x * CORE + FAT, y * CORE + FAT]));
  const all = P.flat();
  const maxX = Math.max(...all.map((p) => p[0])), minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
  const memo = new Map();
  const d2 = (x, y) => {
    const key = Math.round(x * 1e5) * 4e6 + Math.round(y * 1e5);
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let best = 1e9, wind = 0;
    for (const p of P) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, ay] = p[j], [bx, by] = p[i];
      const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12)));
      best = Math.min(best, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      const cross = ex * wy - ey * wx;
      if (ay <= y && by > y && cross > 0) wind++;
      else if (ay > y && by <= y && cross < 0) wind--;
    }
    const v = (wind % 2 ? -1 : 1) * Math.sqrt(best);
    memo.set(key, v);
    return v;
  };
  // 2D field on a grid. The outline is eroded and thickened again, which gives
  // every corner a generous radius. Inside the letter the distance is smoothed,
  // so strokes have no ridges or mitre lines and the face is one soft surface.
  const G = 0.005, R = Math.ceil(2.5 * SOFT / G);
  const gx0 = -0.1, gy0 = minY - 0.1, gw = Math.ceil((maxX + FAT + 0.2) / G) + 1, gh = Math.ceil((maxY - minY + 0.2) / G) + 1;
  const core = new Float64Array(gw * gh), seeds = [];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = gx0 + i * G, y = gy0 + j * G, v = d2(x, y);
    core[j * gw + i] = v;
    if (v <= -ERODE && v > -ERODE - 3 * G) seeds.push([x, y, -ERODE - v]);
  }
  const edge = new Float64Array(gw * gh), raw = new Float64Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const q = j * gw + i;
    let d = core[q] + ERODE;
    if (d > 0) { d = 1e9; const x = gx0 + i * G, y = gy0 + j * G; for (const [sx, sy, r] of seeds) { const t = Math.hypot(x - sx, y - sy) - r; if (t < d) d = t; } }
    edge[q] = d - ERODE - FAT;
    raw[q] = Math.max(-0.13 * CAP, edge[q]);
  }
  const k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-(((i - R) * G) ** 2) / (2 * SOFT * SOFT)));
  const ks = k.reduce((u, v) => u + v, 0);
  const pass = (src, dx, dy) => { const o = new Float64Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { let v = 0; for (let t = -R; t <= R; t++) v += k[t + R] * src[Math.min(gh - 1, Math.max(0, j + dy * t)) * gw + Math.min(gw - 1, Math.max(0, i + dx * t))]; o[j * gw + i] = v / ks; } return o; };
  const soft = pass(pass(raw, 1, 0), 0, 1);
  const at = (f, x, y) => {
    const u = Math.min(gw - 1.001, Math.max(0, (x - gx0) / G)), v = Math.min(gh - 1.001, Math.max(0, (y - gy0) / G));
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, q = j * gw + i;
    return (f[q] * (1 - fu) + f[q + 1] * fu) * (1 - fv) + (f[q + gw] * (1 - fu) + f[q + gw + 1] * fu) * fv;
  };
  const sdf = (x, y, z) => {
    const e = at(edge, x, y);
    const w = Math.min(1, Math.max(0, -e / (0.07 * CAP)));
    const d = e + (Math.min(at(soft, x, y), 0) - e) * w * w * (3 - 2 * w) * (e < 0 ? 1 : 0);
    const t = Math.min(1, Math.max(0, -d / (0.15 * CAP)));
    const a = d + ROUND, b = Math.abs(z) - HALF - DOME * t * (2 - t) + ROUND;
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - ROUND;
  };
  const m = 0.05;
  const g = sculpt(sdf, { min: [-m, minY - m, -HALF - DOME - 0.03], max: [maxX + m, maxY + m, HALF + DOME + 0.03], cell: 0.0145, ao: 0.7 });
  const n = g.attributes.position.count;
  total += n;
  const p = new Int16Array(n * 3), q = new Int8Array(n * 3), c = new Uint8Array(n);
  for (let i = 0; i < n * 3; i++) { p[i] = Math.round(g.attributes.position.array[i] * 20000); q[i] = Math.round(g.attributes.normal.array[i] * 127); }
  for (let i = 0; i < n; i++) c[i] = Math.round(g.attributes.color.array[i * 3 + 1] * (1 - 0.3 * Math.max(0, -g.attributes.normal.array[i * 3 + 1])) * 255); // undersides are a little deeper
  const b64 = (t) => Buffer.from(t.buffer).toString('base64');
  out[ch] = [b64(p), b64(q), b64(c), b64(Uint16Array.from(g.index.array))];
}
writeFileSync(new URL('../src/puffyLetters.js', import.meta.url), `import * as THREE from 'three';
// Generated by scripts/bake_letters.mjs. Do not edit by hand.
const DATA = ${JSON.stringify(out)};
const bytes = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const cache = new Map();
/** One balloon letter (A–Z, ' and -), standing on y = 0; null if there is no such letter. */
export function puffyLetter(ch) {
  if (cache.has(ch)) return cache.get(ch);
  const d = DATA[ch];
  if (!d) return null;
  const p = new Int16Array(bytes(d[0]).buffer), n = new Int8Array(bytes(d[1]).buffer), c = bytes(d[2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v / 20000), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, (v) => v / 127), 3));
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: c.length * 3 }, (_, i) => c[(i / 3) | 0] / 255), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d[3]).buffer), 1));
  g.computeBoundingBox();
  cache.set(ch, g);
  return g;
}
`);
console.log('baked', Object.keys(out).length, 'letters,', total, 'vertices');
