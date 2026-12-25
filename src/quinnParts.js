import * as THREE from 'three';
import { sculpt, smin, smax, ellipsoid, capsule, roundBox, profile, clamp, mix, smooth } from './sculpt.js';

/**
 * Quinn's sculpted parts, measured from the character sheet (front, side and
 * back views; 1.66 m tall). Head parts are local to the head centre; hoodie
 * parts use world landmarks (y = height above the floor).
 * This file is the source: `node scripts/bake_quinn.mjs` writes the finished
 * meshes to quinnMesh.js, so the game does not sculpt at load time.
 */

const gauss = (x, w) => Math.exp(-(x * x) / (w * w));

// --- head ------------------------------------------------------------------
export function headSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y + 0.012, z, 0.3, 0.302, 0.284);
  d = smin(d, ellipsoid(ax - 0.05, y + 0.14, z - 0.03, 0.215, 0.17, 0.235), 0.08); // full cheeks
  return d;
}
function skinSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = headSdf(x, y, z);
  d = smin(d, ellipsoid(x, y + 0.158, z - 0.285, 0.034, 0.028, 0.028), 0.014); // button nose
  // ears: round shells with a shallow bowl
  let ear = ellipsoid(ax - 0.3, y + 0.148, z + 0.012, 0.05, 0.08, 0.058);
  ear = smax(ear, -ellipsoid(ax - 0.34, y + 0.146, z - 0.03, 0.032, 0.046, 0.036), 0.018);
  d = smin(d, ear, 0.02);
  d = smin(d, capsule(x, y, z, 0, -0.24, -0.02, 0, -0.42, -0.02, 0.1), 0.03); // neck
  return d;
}

// --- hair ------------------------------------------------------------------
const HC = [0, 0.018, -0.012]; // hair centre
const HR = [0.334, 0.33, 0.316];
/** A point on the hair surface from a rough head-local point. */
function onHair(p, out = 1) {
  const d = [p[0] - HC[0], p[1] - HC[1], p[2] - HC[2]];
  const k = out / Math.hypot(d[0] / HR[0], d[1] / HR[1], d[2] / HR[2]);
  return [HC[0] + d[0] * k, HC[1] + d[1] * k, HC[2] + d[2] * k];
}
/** A flattened, tapering lock lying on the hair along a swept path. */
function lock(a, m, b, width, thick, tipW = 0.2) {
  const S = 18;
  const pts = [];
  const mid = [0, 0, 0];
  for (let i = 0; i <= S; i++) {
    const t = i / S;
    const u = 1 - t;
    const p = onHair([0, 1, 2].map((c) => u * u * a[c] + 2 * u * t * m[c] + t * t * b[c]), mix(0.93, 1, smooth(0, 0.45, t)));
    const n = [p[0] - HC[0], p[1] - HC[1], p[2] - HC[2]];
    const l = Math.hypot(...n);
    // rounded at the root, full in the middle, drawn to a soft point at the tip
    const w = width * mix(0.5, 1, smooth(0, 0.4, t)) * mix(1, tipW, Math.pow(smooth(0.5, 1, t), 1.3));
    pts.push([p, n.map((q) => q / l), w, thick * mix(0.8, 1, smooth(0, 0.4, t)) * mix(1, 0.75, t)]);
    for (let c = 0; c < 3; c++) mid[c] += p[c] / (S + 1);
  }
  const bound = Math.max(...pts.map(([p]) => Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]))) + width;
  return (x, y, z) => {
    const far = Math.hypot(x - mid[0], y - mid[1], z - mid[2]) - bound;
    if (far > 0.05) return far;
    // nearest point of the path, then one flattened cross-section there
    let bi = 0, bt = 0, bd = 1e9;
    for (let i = 0; i < S; i++) {
      const A = pts[i][0], C = pts[i + 1][0];
      const dx = C[0] - A[0], dy = C[1] - A[1], dz = C[2] - A[2];
      const t = clamp(((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
      const d2 = (x - A[0] - dx * t) ** 2 + (y - A[1] - dy * t) ** 2 + (z - A[2] - dz * t) ** 2;
      if (d2 < bd) { bd = d2; bi = i; bt = t; }
    }
    const A = pts[bi], C = pts[bi + 1];
    const vx = x - mix(A[0][0], C[0][0], bt), vy = y - mix(A[0][1], C[0][1], bt), vz = z - mix(A[0][2], C[0][2], bt);
    const dn = vx * mix(A[1][0], C[1][0], bt) + vy * mix(A[1][1], C[1][1], bt) + vz * mix(A[1][2], C[1][2], bt);
    const dt = Math.sqrt(Math.max(vx * vx + vy * vy + vz * vz - dn * dn, 0));
    const w = mix(A[2], C[2], bt), h = mix(A[3], C[3], bt);
    const q = Math.hypot(dt / w, dn / h);
    const g = Math.hypot(dt / (w * w), dn / (h * h));
    return g < 1e-9 ? -h : (q * (q - 1)) / g;
  };
}
// Parting sits high on Quinn's left; everything sweeps away from it.
const LOCKS = [
  lock([0.03, 0.31, 0.08], [-0.19, 0.24, 0.18], [-0.306, -0.01, 0.115], 0.12, 0.024, 0.5),
  lock([0.11, 0.29, 0.14], [-0.07, 0.22, 0.27], [-0.2, 0.05, 0.25], 0.125, 0.04, 0.48),
  lock([0.15, 0.27, 0.16], [0.09, 0.19, 0.28], [-0.045, 0.05, 0.31], 0.112, 0.05, 0.45),
  lock([0.185, 0.24, 0.14], [0.262, 0.17, 0.19], [0.3, 0.0, 0.135], 0.1, 0.036, 0.5),
];
const burnLock = [0.298, 0.0, 0.055, 0.29, -0.125, 0.052];
function hairSdf(x, y, z) {
  const ax = Math.abs(x);
  // the main dome, and a second, lower mass on Quinn's left: the two meet along
  // the parting and show as the soft fold at the upper left from behind
  let d = ellipsoid(x + 0.012, y - 0.02, z + 0.012, 0.32, 0.328, 0.316);
  d = smin(d, ellipsoid(x - 0.088, y + 0.016, z + 0.004, 0.254, 0.272, 0.288), 0.012);
  // open the face, then follow the ear and drop to the nape behind it
  const face = ellipsoid(x, y + 0.17, z - 0.3, 0.27, 0.262, 0.25);
  d = smax(d, -face, 0.03);
  const front = -(y + 0.075);
  const back = (-(y + 0.105) + 2.6 * (z + 0.045)) * 0.36;
  d = smax(d, z > 0 ? front : mix(back, front, smooth(-0.05, 0.0, z)), 0.03);
  d = smax(d, -(y + 0.272) + 0.012 * smooth(0.08, 0.13, ax), 0.05);
  LOCKS.forEach((l, i) => { d = smin(d, l(x, y, z), i ? 0.012 : 0.05); }); // the outermost lock melts into the dome
  // pointed sideburn in front of each ear
  d = smin(d, capsule(ax * 1.35 - 0.1043, y, z, burnLock[0], burnLock[1], burnLock[2], burnLock[3], burnLock[4], burnLock[5], 0.042, 0.012), 0.03);
  // two shallow grooves where the nape hair gathers
  if (z < -0.1 && y < 0) d += 0.005 * gauss(ax - 0.125 - (y + 0.28) * 0.15, 0.012) * smooth(-0.06, -0.2, y);
  return d;
}

// --- hoodie ----------------------------------------------------------------
const bodyW = profile([[0.485, 0.228], [0.54, 0.246], [0.62, 0.247], [0.74, 0.226], [0.86, 0.188], [0.95, 0.14], [1.0, 0.115]]);
function hoodieSdf(x, y, z) {
  const ax = Math.abs(x);
  const w = bodyW(y);
  const depth = w * 0.8;
  const q = Math.hypot(x / w, z / depth);
  let d = (q - 1) * depth * 0.95;
  d = smax(d, 0.487 - y, 0.075);
  d = smax(d, y - 0.985, 0.04);
  d += 0.009 * gauss(y - 0.545, 0.0065); // ribbed hem: one soft line, same cloth
  // shoulders the sleeves grow out of
  d = smin(d, ellipsoid(ax - 0.15, y - 0.862, z, 0.075, 0.07, 0.09), 0.05);
  // hood: a wide drape lying on the shoulders, tapering to a rounded tip …
  const t = clamp((0.95 - y) / 0.21, 0, 1);
  const hw = 0.222 * mix(1, 0.86, t);
  let lens = ellipsoid(x * (0.222 / hw), y - 0.895, z + 0.146, 0.222, 0.152, 0.096) * 0.9;
  d = smin(d, lens, 0.01);
  // … whose rolled edge runs round the neck and dips to a soft V at the front
  const ang = Math.atan2(x, z);
  const co = Math.cos(ang);
  const front = Math.max(co, 0);
  const ry = 0.962 - 0.05 * front * front + 0.02 * Math.max(-co, 0);
  const ringR = Math.hypot(0.176 * Math.sin(ang), (z > 0 ? 0.138 : 0.172) * co);
  const rr = Math.hypot(x, z + 0.012) - ringR;
  let roll = Math.hypot(rr, (y - ry) * 0.95) - (0.047 + 0.006 * Math.max(-co, 0));
  if (z > 0) roll += 0.02 * gauss(x, 0.012) * smooth(0.95, 0.89, y);
  return smin(d, roll, 0.01);
}
const sleeveR = profile([[-0.25, 0.103], [-0.16, 0.1], [-0.06, 0.09], [0.0, 0.08], [0.05, 0.068]]);
function sleeveSdf(x, y, z) {
  const c = clamp(y, -0.25, 0.02);
  // a puffy tube whose rounded end the hand pokes out of
  return Math.hypot(x, z * 0.94, y - c) - sleeveR(c) + 0.008 * gauss(y + 0.292, 0.006);
}
function handSdf(side) {
  return (x, y, z) => {
    let d = ellipsoid(x, y + 0.385, z, 0.064, 0.066, 0.066);
    d = smin(d, capsule(x, y, z, side * -0.02, -0.365, 0.045, side * -0.028, -0.405, 0.055, 0.02, 0.019), 0.018); // thumb
    return d;
  };
}

// --- shorts ----------------------------------------------------------------
// Each leg runs up under the hoodie, so the shorts read as one clean piece with
// a notch; the hip block only fills the groove between the legs.
function hipSdf(x, y, z) {
  return roundBox(x, y - 0.475, z, 0.16, 0.075, 0.132, 0.05);
}
function shortLegSdf(x, y, z) { // local to the hip pivot (y = height − 0.5)
  const h = y + 0.5;
  const w = mix(0.126, 0.112, smooth(0.32, 0.48, h)) * mix(1, 0.72, smooth(0.45, 0.51, h)); // legs flare a touch, and tuck in under the hoodie
  let d = (Math.pow(Math.pow(Math.abs(x) / w, 2.3) + Math.pow(Math.abs(z) / (w * 1.4), 2.3), 1 / 2.3) - 1) * w * 0.9;
  d = smax(d, 0.318 - h, 0.018);
  d = smax(d, h - 0.53, 0.03);
  return d + 0.003 * gauss(h - 0.35, 0.005); // stitched turn-up
}

// --- shoe ------------------------------------------------------------------
function shoeSdf(x, y, z) {
  // sole: a thick slab with a crisp rounded edge, wider at the toe
  const w = mix(0.106, 0.126, smooth(-0.12, 0.1, z));
  const plan = (Math.pow(Math.pow(Math.abs(x) / w, 2.7) + Math.pow(Math.abs(z - 0.03) / 0.196, 2.7), 1 / 2.7) - 1) * w;
  const sole = smax(plan, Math.abs(y - 0.028) - 0.028, 0.018);
  // upper: full round toe rising into a chunky ankle
  let up = ellipsoid(x, y - 0.07, z - 0.098, 0.115, 0.082, 0.118);
  const ankle = smax(Math.hypot(x, (z + 0.045) * 0.92) - mix(0.112, 0.097, smooth(0.04, 0.2, y)), Math.abs(y - 0.125) - 0.1, 0.04);
  up = smin(up, ankle, 0.075);
  let d = smin(up, sole, 0.006);
  // padded collar round the ankle, one strap across the instep, and the tongue
  const collar = smax(up - 0.008, Math.abs(y - 0.2 - (z + 0.045) * 0.08) - 0.024, 0.014);
  d = smin(d, collar, 0.006);
  const strap = smax(up - 0.011, smax(Math.abs(y - 0.118 - 0.3 * z) * 0.95 - 0.018, 0.012 - z, 0.03), 0.014);
  d = smin(d, strap, 0.006);
  d = smin(d, ellipsoid(x, y - 0.198, z - 0.05, 0.06, 0.034, 0.032), 0.008);
  return d;
}

/** @param {number} coarse cell-size multiplier: 1 for the visible meshes, ~2.6 for the shadow stand-ins */
export function sculptQuinn(coarse = 1) {
  const hairTint = (x, y, z, n, c) => {
    // lit plum at the crown → near-black plum at the nape (portfolio falloff)
    const t = clamp((y + 0.29) / 0.62, 0, 1);
    const f = t < 0.5 ? mix(0.46, 0.76, t / 0.5) : mix(0.76, 1.04, (t - 0.5) / 0.5);
    c[0] = f; c[1] = f; c[2] = mix(f, f * 1.04, t);
  };
  const skinTint = (x, y, z, n, c) => {
    // soft warm cheeks painted into the skin, and a little shade under the fringe
    const g = Math.exp(-(((Math.abs(x) - 0.185) / 0.058) ** 2) - (((y + 0.175) / 0.04) ** 2)) * (z > 0.05 ? 1 : 0);
    c[1] *= 1 - 0.24 * g; c[2] *= 1 - 0.2 * g;
    const shade = smooth(-0.09, 0.03, y) * (z > 0 ? 1 : 0.6) * 0.16;
    const chin = smooth(-0.26, -0.34, y) * 0.3;
    const s = 1 - shade - chin;
    c[0] *= s; c[1] *= s * (1 - 0.1 * (shade + chin)); c[2] *= s;
  };
  const hoodieTint = (x, y, z, n, c) => {
    const s = mix(0.86, 1, smooth(0.49, 0.7, y)); // cloth deepens toward the hem
    // shaded by the head above
    const under = 1 - 0.28 * smooth(0.9, 1.0, y) * smooth(0.2, 0.08, Math.hypot(x, z));
    c[0] = c[1] = c[2] = s * under;
  };
  const shoeTint = (x, y, z, n, c) => { const s = mix(0.88, 1, smooth(0, 0.07, y)); c[0] = s; c[1] = s * 0.995; c[2] = s * 0.98; };
  return {
    skin: sculpt(skinSdf, { min: [-0.39, -0.4, -0.33], max: [0.39, 0.33, 0.35], cell: 0.0112 * coarse, tint: skinTint, ao: 0.55 }),
    hair: sculpt(hairSdf, { min: [-0.4, -0.34, -0.4], max: [0.41, 0.4, 0.4], cell: 0.0094 * coarse, tint: hairTint, ao: 0.95 }),
    hoodie: sculpt(hoodieSdf, { min: [-0.3, 0.46, -0.28], max: [0.3, 1.06, 0.24], cell: 0.0108 * coarse, tint: hoodieTint, ao: 0.95 }),
    sleeve: sculpt(sleeveSdf, { min: [-0.13, -0.38, -0.13], max: [0.13, 0.13, 0.13], cell: 0.012 * coarse, tint: (x, y, z, n, c) => { c[0] = c[1] = c[2] = mix(0.9, 1, smooth(-0.33, -0.12, y)); }, ao: 0.8 }),
    handL: sculpt(handSdf(-1), { min: [-0.09, -0.48, -0.09], max: [0.09, -0.29, 0.1], cell: 0.0085 * coarse, ao: 0.8 }),
    handR: sculpt(handSdf(1), { min: [-0.09, -0.48, -0.09], max: [0.09, -0.29, 0.1], cell: 0.0085 * coarse, ao: 0.8 }),
    hip: sculpt(hipSdf, { min: [-0.23, 0.38, -0.19], max: [0.23, 0.6, 0.19], cell: 0.012 * coarse, ao: 0.8 }),
    shortLeg: sculpt(shortLegSdf, { min: [-0.15, -0.21, -0.21], max: [0.15, 0.08, 0.21], cell: 0.012 * coarse, tint: (x, y, z, n, c) => { c[0] = c[1] = c[2] = mix(0.84, 1, smooth(-0.2, -0.06, y)); }, ao: 0.8 }),
    shoe: sculpt(shoeSdf, { min: [-0.16, -0.02, -0.21], max: [0.16, 0.27, 0.26], cell: 0.0085 * coarse, tint: shoeTint, ao: 0.7 }),
  };
}

/** Where a ray from the front (x, y fixed) meets the face: seats eyes, brows and mouth. */
export function faceZ(x, y) {
  let z = 0.4;
  for (let i = 0; i < 60; i++) { const d = headSdf(x, y, z); if (d < 0.0004) break; z -= d * 0.8; }
  return z;
}
export function faceNormal(x, y) {
  const z = faceZ(x, y), e = 0.004;
  return new THREE.Vector3(headSdf(x + e, y, z) - headSdf(x - e, y, z), headSdf(x, y + e, z) - headSdf(x, y - e, z), headSdf(x, y, z + e) - headSdf(x, y, z - e)).normalize();
}
