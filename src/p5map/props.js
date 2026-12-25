/**
 * Extra classroom props for the P5 map plate, drawn in the game's clay style
 * (rounded vinyl-toy blocks, soft palette). Portfolio composite only.
 */
import * as THREE from 'three';
import { clay, rbox } from '../clay.js';

export const PAL = {
  cream: 0xfbf3e4, honey: 0xd9a560, honeyDark: 0xc28c47, wood: 0xe0b47a, sage: 0xa9d3b2,
  coral: 0xf08a7e, sky: 0x86bfe6, butter: 0xf5c96a, plum: 0xb59ad8, mint: 0x9fd6c2,
  leaf: 0x7fbf6a, leafDark: 0x5e9f55, pot: 0xe58a62, white: 0xffffff, ink: 0x4a3b52,
};
const m = (c, r = 0.7) => clay(c, r);
const shadow = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };

export function roundRug(r, color, ring) {
  const g = new THREE.Group();
  const a = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 48), m(color, 0.95));
  a.position.y = 0.016; g.add(a);
  if (ring) {
    const b = new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, 0.035, 8, 48), m(ring, 0.9));
    b.rotation.x = Math.PI / 2; b.position.y = 0.034; g.add(b);
  }
  a.receiveShadow = true;
  return g;
}

export function beanbag(color) {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 20), m(color, 0.8));
  s.scale.set(1, 0.62, 1); s.position.y = 0.34; g.add(s);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), m(color, 0.8));
  top.scale.set(1, 0.55, 1); top.position.set(0.06, 0.66, 0.12); g.add(top);
  return shadow(g);
}

export function cushion(color, w = 0.7) {
  const c = new THREE.Mesh(rbox(w, 0.16, w, 0.08, 5), m(color, 0.85));
  c.position.y = 0.08;
  const g = new THREE.Group(); g.add(c); return shadow(g);
}

export function book(color, w = 0.3, h = 0.06, d = 0.22) {
  return new THREE.Mesh(rbox(w, h, d, 0.02, 2), m(color, 0.7));
}

export function bookStack(n = 4, seed = 0) {
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.plum, PAL.mint, PAL.sage];
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const b = book(cols[(i + seed) % cols.length], 0.34 - (i % 2) * 0.04, 0.07, 0.26);
    b.position.y = 0.035 + i * 0.072; b.rotation.y = ((i * 37 + seed * 11) % 20 - 10) / 60;
    g.add(b);
  }
  return shadow(g);
}

export function basket(color = PAL.wood) {
  const g = new THREE.Group();
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.3, 28), m(color, 0.8)); tub.position.y = 0.15; g.add(tub);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 8, 28), m(PAL.honeyDark, 0.7)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.3; g.add(rim);
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.plum];
  cols.forEach((c, i) => { const bk = book(c, 0.06, 0.26, 0.2); bk.position.set(-0.13 + i * 0.087, 0.36, 0); bk.rotation.z = (i - 1.5) * 0.08; g.add(bk); });
  return shadow(g);
}

export function roundTable(r = 0.6, color = PAL.wood) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 36), m(color, 0.6));
  top.position.y = 0.62; g.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.6, 12), m(PAL.honeyDark, 0.6));
  leg.position.y = 0.3; g.add(leg);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 20), m(PAL.honeyDark, 0.6));
  foot.position.y = 0.02; g.add(foot);
  return shadow(g);
}

export function stool(color) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20), m(color, 0.6));
  seat.position.y = 0.42; g.add(seat);
  [0, 1, 2].forEach((i) => {
    const a = (i / 3) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.4, 8), m(PAL.honeyDark, 0.6));
    l.position.set(Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12); g.add(l);
  });
  return shadow(g);
}

export function pottedPlant(scale = 1, potColor = PAL.pot) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.32, 20), m(potColor, 0.6));
  pot.position.y = 0.16; g.add(pot);
  const lv = [[0, 0.5, 0, 0.22], [0.12, 0.44, 0.06, 0.16], [-0.12, 0.45, -0.04, 0.17], [0.03, 0.62, -0.08, 0.15]];
  lv.forEach(([x, y, z, r], i) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m(i % 2 ? PAL.leaf : PAL.leafDark, 0.7));
    s.position.set(x, y, z); g.add(s);
  });
  g.scale.setScalar(scale);
  return shadow(g);
}

export function tree(scale = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.5, 24), m(PAL.cream, 0.6));
  pot.position.y = 0.25; g.add(pot);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.2, 10), m(0xb07a4c, 0.7));
  trunk.position.y = 1.0; g.add(trunk);
  [[0, 1.75, 0, 0.5], [0.32, 1.5, 0.1, 0.36], [-0.3, 1.55, -0.08, 0.38], [0.05, 2.1, 0.05, 0.36]].forEach(([x, y, z, r], i) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), m(i % 2 ? PAL.leaf : PAL.leafDark, 0.75));
    s.position.set(x, y, z); g.add(s);
  });
  g.scale.setScalar(scale);
  return shadow(g);
}

export function cubby(cols = 3, rows = 2, w = 0.55) {
  const g = new THREE.Group();
  const W = cols * w + 0.1, H = rows * w + 0.1, D = 0.5;
  const body = new THREE.Mesh(rbox(W, H, D, 0.05, 3), m(PAL.cream, 0.7));
  body.position.y = H / 2; g.add(body);
  const bins = [PAL.coral, PAL.sky, PAL.butter, PAL.mint, PAL.plum, PAL.sage];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const b = new THREE.Mesh(rbox(w - 0.1, w - 0.16, 0.12, 0.04, 3), m(bins[(r * cols + c) % bins.length], 0.7));
    b.position.set(-W / 2 + 0.05 + w / 2 + c * w, 0.05 + w / 2 + r * w - 0.02, D / 2);
    g.add(b);
  }
  return shadow(g);
}

export function globe() {
  const g = new THREE.Group();
  const cab = new THREE.Mesh(rbox(0.8, 0.7, 0.55, 0.06, 3), m(PAL.wood, 0.6));
  cab.position.y = 0.35; g.add(cab);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.25, 10), m(PAL.honeyDark, 0.6));
  stand.position.y = 0.82; g.add(stand);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), m(PAL.sky, 0.5));
  ball.position.y = 1.12; g.add(ball);
  const land = new THREE.Mesh(new THREE.SphereGeometry(0.245, 24, 18, 0, 1.6, 0.6, 1.2), m(PAL.leaf, 0.6));
  land.position.y = 1.12; g.add(land);
  const sb = bookStack(3, 2); sb.position.set(-0.22, 0.7, 0); sb.scale.setScalar(0.8); g.add(sb);
  return shadow(g);
}

export function easel() {
  const g = new THREE.Group();
  const legMat = m(PAL.honeyDark, 0.6);
  [[-0.3, 0.1], [0.3, 0.1], [0, -0.35]].forEach(([x, z]) => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), legMat);
    l.position.set(x * 0.8, 0.78, z * 0.6); l.rotation.x = z < 0 ? -0.25 : 0.08; g.add(l);
  });
  const paper = new THREE.Mesh(rbox(0.9, 0.7, 0.03, 0.02, 2), m(PAL.white, 0.9));
  paper.position.set(0, 1.15, 0.12); paper.rotation.x = -0.08; g.add(paper);
  [[PAL.butter, -0.15, 1.25, 0.16], [PAL.sky, 0.18, 1.08, 0.12], [PAL.coral, -0.05, 1.02, 0.1]].forEach(([c, x, y, r]) => {
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 24), m(c, 0.8));
    d.position.set(x, y, 0.145); d.rotation.x = -0.08; g.add(d);
  });
  [PAL.coral, PAL.sky, PAL.butter].forEach((c, i) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 14), m(c, 0.6));
    p.position.set(0.55 + i * 0.17, 0.05, 0.25); g.add(p);
  });
  return shadow(g);
}

export function blocks() {
  const g = new THREE.Group();
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.mint, PAL.plum];
  [[0, 0, 0], [0.3, 0, 0.05], [0.15, 0.27, 0.02], [-0.35, 0, 0.3], [0.6, 0, 0.45]].forEach(([x, y, z], i) => {
    const b = new THREE.Mesh(rbox(0.26, 0.26, 0.26, 0.05, 3), m(cols[i], 0.6));
    b.position.set(x, 0.13 + y, z); b.rotation.y = i * 0.4; g.add(b);
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), m(PAL.coral, 0.5));
  ball.position.set(-0.1, 0.2, 0.75); g.add(ball);
  return shadow(g);
}

export function pinboard(w = 2.0, h = 1.1) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(rbox(w, h, 0.06, 0.05, 3), m(0xe2c39a, 0.9));
  g.add(b);
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.mint, PAL.plum, PAL.white];
  const pw = (w - 0.3) / 4 - 0.08;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, h * 0.3), m(cols[i % cols.length], 0.9));
    p.position.set(-w / 2 + 0.15 + pw / 2 + 0.04 + (i % 4) * (pw + 0.08), (i < 4 ? h * 0.2 : -h * 0.2), 0.035);
    p.rotation.z = ((i * 13) % 9 - 4) / 40; g.add(p);
  }
  return g;
}

export function clock() {
  const g = new THREE.Group();
  const f = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 32), m(PAL.white, 0.6));
  f.rotation.x = Math.PI / 2; g.add(f);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 32), m(PAL.coral, 0.6));
  g.add(rim);
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.01), m(PAL.ink, 0.6)); h1.position.set(0, 0.07, 0.04); g.add(h1);
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.01), m(PAL.ink, 0.6)); h2.position.set(0.05, 0, 0.04); g.add(h2);
  return g;
}

export function curtain(color, h = 2.2) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 10), m(color, 0.85));
    f.position.set(0, h / 2, i * 0.13); g.add(f);
  }
  return shadow(g);
}

export function wallShelf(len = 1.6) {
  const g = new THREE.Group();
  const s = new THREE.Mesh(rbox(len, 0.06, 0.3, 0.02, 2), m(PAL.wood, 0.6)); g.add(s);
  const p = pottedPlant(0.55); p.position.set(-len / 2 + 0.25, 0.03, 0); g.add(p);
  const bs = bookStack(3, 1); bs.position.set(0.15, 0.03, 0); bs.scale.setScalar(0.8); g.add(bs);
  const p2 = pottedPlant(0.45, PAL.sky); p2.position.set(len / 2 - 0.2, 0.03, 0); g.add(p2);
  return shadow(g);
}

export function bunting(len, colors = [PAL.coral, PAL.butter, PAL.sky, PAL.mint, PAL.plum]) {
  const g = new THREE.Group();
  const n = Math.floor(len / 0.42);
  for (let i = 0; i < n; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 3), m(colors[i % colors.length], 0.8));
    t.rotation.x = Math.PI; t.position.set(-len / 2 + 0.21 + i * 0.42, -0.14 - Math.sin((i / (n - 1)) * Math.PI) * 0.18, 0);
    g.add(t);
  }
  return shadow(g);
}

export function binShelf(len = 2.2) {
  // Low cabinet against the wall with open colour bins on top (reads well from above).
  const g = new THREE.Group();
  const body = new THREE.Mesh(rbox(len, 0.55, 0.55, 0.05, 3), m(PAL.cream, 0.7));
  body.position.y = 0.275; g.add(body);
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.mint, PAL.plum];
  const n = Math.max(2, Math.round(len / 0.7));
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * (len / n);
    const box = new THREE.Mesh(rbox(len / n - 0.1, 0.22, 0.45, 0.04, 3), m(cols[i % cols.length], 0.7));
    box.position.set(x, 0.66, 0); g.add(box);
    const inner = new THREE.Mesh(rbox(len / n - 0.2, 0.02, 0.35, 0.01, 2), m(0xf7ecd8, 0.8));
    inner.position.set(x, 0.775, 0); g.add(inner);
    for (let j = 0; j < 3; j++) {
      const bk = new THREE.Mesh(rbox(0.05, 0.22, 0.26, 0.01, 2), m(cols[(i + j + 2) % cols.length], 0.7));
      bk.position.set(x - 0.1 + j * 0.08, 0.83, 0); bk.rotation.z = (j - 1) * 0.15; g.add(bk);
    }
  }
  return shadow(g);
}

export function deskGroup() {
  // Two pupil desks pushed together, four chairs, a pencil pot and books.
  const g = new THREE.Group();
  const top = m(PAL.wood, 0.6), legM = m(PAL.honeyDark, 0.6);
  [-0.42, 0.42].forEach((x) => {
    const t = new THREE.Mesh(rbox(0.8, 0.06, 0.6, 0.03, 3), top); t.position.set(x, 0.62, 0); g.add(t);
    [[-0.34, -0.24], [0.34, -0.24], [-0.34, 0.24], [0.34, 0.24]].forEach(([a, b]) => {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 8), legM); l.position.set(x + a, 0.3, b); g.add(l);
    });
  });
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.mint];
  [[-0.42, -0.6, 0], [0.42, -0.6, 0], [-0.42, 0.6, Math.PI], [0.42, 0.6, Math.PI]].forEach(([x, z, r], i) => {
    const c = new THREE.Group();
    const seat = new THREE.Mesh(rbox(0.38, 0.05, 0.36, 0.02, 2), m(cols[i], 0.6)); seat.position.y = 0.38; c.add(seat);
    const back = new THREE.Mesh(rbox(0.38, 0.3, 0.05, 0.02, 2), m(cols[i], 0.6)); back.position.set(0, 0.56, -0.17); c.add(back);
    [[-0.15, -0.14], [0.15, -0.14], [-0.15, 0.14], [0.15, 0.14]].forEach(([a, b]) => {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 6), legM); l.position.set(a, 0.19, b); c.add(l);
    });
    c.position.set(x, 0, z); c.rotation.y = r; g.add(c);
  });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.13, 12), m(PAL.plum, 0.6)); pot.position.set(0.1, 0.71, 0.1); g.add(pot);
  [PAL.coral, PAL.butter, PAL.sky].forEach((c, i) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), m(c, 0.6)); p.position.set(0.08 + i * 0.02, 0.8, 0.1); p.rotation.z = (i - 1) * 0.2; g.add(p);
  });
  const bs = bookStack(2, 4); bs.position.set(-0.45, 0.65, -0.05); bs.scale.setScalar(0.8); g.add(bs);
  return shadow(g);
}

export function rockingChair() {
  const g = new THREE.Group();
  const wood = m(0xc98f55, 0.6);
  [-0.3, 0.3].forEach((x) => {
    const rk = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 8, 24, 1.3), wood);
    rk.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.65); rk.position.set(x, 0.78, 0.05); g.add(rk);
  });
  const seat = new THREE.Mesh(rbox(0.7, 0.08, 0.62, 0.03, 3), wood); seat.position.y = 0.5; g.add(seat);
  const back = new THREE.Mesh(rbox(0.7, 0.75, 0.07, 0.03, 3), wood); back.position.set(0, 0.92, -0.3); back.rotation.x = -0.18; g.add(back);
  const pad = new THREE.Mesh(rbox(0.58, 0.08, 0.52, 0.04, 3), m(PAL.sage, 0.85)); pad.position.y = 0.58; g.add(pad);
  const throwB = new THREE.Mesh(rbox(0.5, 0.05, 0.4, 0.03, 3), m(PAL.butter, 0.85)); throwB.position.set(0.05, 0.64, 0.05); throwB.rotation.y = 0.3; g.add(throwB);
  return shadow(g);
}

export function sideTable() {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24), m(PAL.cream, 0.6)); t.position.y = 0.5; g.add(t);
  const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.5, 10), m(PAL.honeyDark, 0.6)); l.position.y = 0.25; g.add(l);
  const bs = bookStack(3, 0); bs.position.y = 0.53; bs.scale.setScalar(0.8); g.add(bs);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 12), m(PAL.coral, 0.5)); mug.position.set(0.16, 0.59, 0.1); g.add(mug);
  return shadow(g);
}

export function fishTank() {
  const g = new THREE.Group();
  const cab = new THREE.Mesh(rbox(1.3, 0.62, 0.55, 0.05, 3), m(PAL.mint, 0.7)); cab.position.y = 0.31; g.add(cab);
  const water = new THREE.Mesh(rbox(1.1, 0.55, 0.42, 0.04, 3), new THREE.MeshPhysicalMaterial({ color: 0x9fd8ef, roughness: 0.15, transmission: 0.0, transparent: true, opacity: 0.85 }));
  water.position.y = 0.92; g.add(water);
  const lid = new THREE.Mesh(rbox(1.16, 0.05, 0.46, 0.02, 2), m(PAL.white, 0.5)); lid.position.y = 1.22; g.add(lid);
  [[PAL.coral, -0.25, 0.9], [PAL.butter, 0.2, 1.0], [PAL.coral, 0.35, 0.82]].forEach(([c, x, y]) => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), m(c, 0.5)); f.scale.set(1.6, 1, 0.8); f.position.set(x, y, 0.1); g.add(f);
  });
  [-0.4, -0.3, 0.42].forEach((x) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.35, 6), m(PAL.leaf, 0.7)); w.position.set(x, 0.85, -0.05); g.add(w);
  });
  return shadow(g);
}

export function squareMat(n = 3, s = 0.5) {
  // A play mat of soft coloured squares (no letters).
  const g = new THREE.Group();
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.mint, PAL.plum, PAL.sage];
  for (let i = 0; i < n; i++) for (let j = 0; j < n + 1; j++) {
    const t = new THREE.Mesh(rbox(s - 0.02, 0.03, s - 0.02, 0.01, 2), m(cols[(i * 2 + j) % cols.length], 0.9));
    t.position.set(-(n * s) / 2 + s / 2 + i * s, 0.015, -((n + 1) * s) / 2 + s / 2 + j * s); g.add(t);
  }
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  return g;
}

export function wateringCan() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.24, 16), m(PAL.sky, 0.5)); b.position.y = 0.12; g.add(b);
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 8), m(PAL.sky, 0.5)); sp.position.set(0.2, 0.2, 0); sp.rotation.z = -0.9; g.add(sp);
  return shadow(g);
}

export function sill(len) {
  const s = new THREE.Mesh(rbox(0.32, 0.06, len, 0.02, 2), m(PAL.wood, 0.6));
  s.castShadow = true; s.receiveShadow = true;
  return s;
}

export function floorLamp() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 20), m(PAL.honeyDark, 0.6)); base.position.y = 0.02; g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 8), m(PAL.honeyDark, 0.6)); pole.position.y = 0.72; g.add(pole);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.28, 24, 1, true), m(PAL.butter, 0.7));
  shade.material.side = THREE.DoubleSide; shade.position.y = 1.45; g.add(shade);
  return shadow(g);
}

export function kidneyTable() {
  // Kidney (bean) small-group table: pupils round the outer curve, teacher in the hollow.
  const g = new THREE.Group();
  const sh = new THREE.Shape();
  sh.absellipse(0, 0, 1.0, 0.9, 0, Math.PI, false);
  const c = -1.2, r = Math.hypot(1, c);
  sh.absarc(0, c, r, Math.atan2(-c, -1), Math.atan2(-c, 1), true);
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 32 }), m(PAL.wood, 0.6));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.6; g.add(top);   // shape y -> world -z
  [[-0.6, 0.48], [0.6, 0.48], [0, 0.66]].forEach(([x, y]) => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), m(PAL.honeyDark, 0.6)); l.position.set(x, 0.3, -y); g.add(l);
  });
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.mint];
  [0.45, 1.15, 1.99, 2.69].forEach((a, i) => { const st = stool(cols[i]); st.position.set(Math.cos(a) * 1.25, 0, -Math.sin(a) * 1.12); g.add(st); });
  const teacher = stool(PAL.plum); teacher.position.set(0, 0, 0.05); g.add(teacher);
  const bs = bookStack(2, 2); bs.position.set(0.35, 0.68, -0.5); bs.scale.setScalar(0.7); g.add(bs);
  return shadow(g);
}

export function flower(color) {
  // Same flower as the game's environment.js (sprouts on positive picks).
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.34, 6), m(0x5aa04e, 0.85)); stem.position.y = 0.17; g.add(stem);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), m(0x67b45e, 0.85)); leaf.scale.set(1.4, 0.35, 0.7); leaf.position.set(0.04, 0.13, 0); leaf.rotation.z = -0.5; g.add(leaf);
  const pm = m(color, 0.6);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), pm); p.scale.set(1, 0.45, 1); p.position.set(Math.cos(a) * 0.05, 0.36, Math.sin(a) * 0.05); g.add(p); }
  const c = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), m(0xffd166, 0.5)); c.position.y = 0.37; g.add(c);
  return shadow(g);
}

export function sparkle(color = 0xfff1b0, s = 0.09) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 });
  const a = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), mat); a.scale.set(0.35, 1.4, 0.35); g.add(a);
  const b = a.clone(); b.rotation.z = Math.PI / 2; g.add(b);
  return g;
}

export function rollingCart() {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(rbox(0.5, 0.95, 0.45, 0.03, 3), m(PAL.white, 0.6)); frame.position.y = 0.55; g.add(frame);
  [PAL.coral, PAL.butter, PAL.sky].forEach((c, i) => {
    const d = new THREE.Mesh(rbox(0.44, 0.24, 0.06, 0.02, 2), m(c, 0.6)); d.position.set(0, 0.28 + i * 0.29, 0.23); g.add(d);
  });
  [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].forEach(([x, z]) => {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), m(PAL.ink, 0.5)); w.position.set(x, 0.04, z); g.add(w);
  });
  return shadow(g);
}

export function bookDisplay() {
  // A low front-facing book rack: covers face the room.
  const g = new THREE.Group();
  const body = new THREE.Mesh(rbox(1.3, 0.7, 0.4, 0.04, 3), m(PAL.cream, 0.7)); body.position.y = 0.35; g.add(body);
  const cols = [PAL.coral, PAL.sky, PAL.butter, PAL.mint, PAL.plum, PAL.sage];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(rbox(0.32, 0.28, 0.03, 0.01, 2), m(cols[(r * 3 + i) % 6], 0.7));
    b.position.set(-0.4 + i * 0.4, 0.2 + r * 0.32 + 0.1, 0.22); b.rotation.x = -0.25; g.add(b);
  }
  return shadow(g);
}

export function teacherDesk() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(rbox(1.5, 0.08, 0.75, 0.03, 3), m(PAL.wood, 0.6)); top.position.y = 0.72; g.add(top);
  const ped = new THREE.Mesh(rbox(0.45, 0.68, 0.7, 0.03, 3), m(PAL.honey, 0.6)); ped.position.set(0.5, 0.34, 0); g.add(ped);
  const leg = new THREE.Mesh(rbox(0.06, 0.68, 0.65, 0.02, 2), m(PAL.honey, 0.6)); leg.position.set(-0.7, 0.34, 0); g.add(leg);
  const lap = new THREE.Mesh(rbox(0.42, 0.02, 0.3, 0.01, 2), m(0xcfd6de, 0.4)); lap.position.set(-0.15, 0.77, 0.05); g.add(lap);
  const scr = new THREE.Mesh(rbox(0.42, 0.28, 0.02, 0.01, 2), m(0xb8c2cc, 0.4)); scr.position.set(-0.15, 0.91, -0.1); scr.rotation.x = -0.2; g.add(scr);
  const apple = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), m(0xe0574f, 0.45)); apple.position.set(0.45, 0.83, 0.15); g.add(apple);
  const bs = bookStack(3, 5); bs.position.set(0.45, 0.76, -0.15); bs.scale.setScalar(0.75); g.add(bs);
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(rbox(0.48, 0.07, 0.45, 0.03, 3), m(PAL.sage, 0.6)); seat.position.y = 0.45; chair.add(seat);
  const back = new THREE.Mesh(rbox(0.48, 0.45, 0.06, 0.03, 3), m(PAL.sage, 0.6)); back.position.set(0, 0.72, 0.22); chair.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), m(PAL.ink, 0.5)); post.position.y = 0.22; chair.add(post);
  chair.rotation.y = Math.PI; chair.position.set(-0.2, 0, -0.62); chair.scale.setScalar(0.9); g.add(chair);
  const panel = new THREE.Mesh(rbox(1.2, 0.5, 0.04, 0.02, 2), m(PAL.honey, 0.6)); panel.position.set(-0.1, 0.42, 0.3); g.add(panel);
  return shadow(g);
}

export function calendarChart(w = 1.4, h = 1.0) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(rbox(w, h, 0.04, 0.03, 2), m(PAL.sky, 0.8)); g.add(b);
  const cols = [PAL.white, PAL.butter, PAL.coral, PAL.mint];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(w / 6, h / 6), m(cols[(r * 5 + c) % 9 === 3 ? 2 : (r + c) % 7 === 0 ? 1 : 0], 0.9));
    t.position.set(-w / 2 + w / 10 + c * (w / 5) * 0.95, h / 2 - 0.22 - r * (h / 5), 0.025); g.add(t);
  }
  return g;
}

export function stringLights(len, lit = false, colors = [0xfff1c9, 0xffd6a0, 0xffe7f0, 0xd9f1ff]) {
  // Fairy lights draped along a wall top: a thin wire with soft bulbs.
  const g = new THREE.Group();
  const n = Math.floor(len / 0.32);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = -len / 2 + t * len;
    const sag = -Math.abs(Math.sin(t * Math.PI * 6)) * 0.12;
    pts.push(new THREE.Vector3(0, sag, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, n * 4, 0.012, 6, false), m(0x8a7a6a, 0.6)); g.add(wire);
  pts.forEach((p, i) => {
    const mat = lit
      ? new THREE.MeshStandardMaterial({ color: colors[i % colors.length], emissive: colors[i % colors.length], emissiveIntensity: 1.6, roughness: 0.4 })
      : m(colors[i % colors.length], 0.5);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), mat); b.position.copy(p).add(new THREE.Vector3(0, -0.05, 0)); g.add(b);
  });
  return g;
}

export function bunting2(len) {
  // Paper pennants lying along the wall top (reads well from above).
  const g = new THREE.Group();
  const cols = [PAL.coral, PAL.butter, PAL.sky, PAL.mint, PAL.plum];
  const n = Math.floor(len / 0.5);
  for (let i = 0; i < n; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 3), m(cols[i % cols.length], 0.85));
    t.rotation.set(0, 0, Math.PI / 2); t.scale.set(1, 1, 0.25);
    t.position.set(-0.18, -0.05, -len / 2 + 0.25 + i * 0.5); g.add(t);
  }
  return shadow(g);
}

export function backpackBench() {
  // Low cubby bench where pupils drop their backpacks and lunch boxes.
  const g = new THREE.Group();
  const bench = new THREE.Mesh(rbox(1.7, 0.42, 0.5, 0.05, 3), m(PAL.wood, 0.6)); bench.position.y = 0.21; g.add(bench);
  const cols = [PAL.coral, PAL.sky, PAL.butter];
  cols.forEach((c, i) => {
    const x = -0.55 + i * 0.55;
    const bag = new THREE.Mesh(rbox(0.42, 0.5, 0.26, 0.12, 4), m(c, 0.7)); bag.position.set(x, 0.68, 0); g.add(bag);
    const pocket = new THREE.Mesh(rbox(0.3, 0.2, 0.08, 0.06, 3), m(c, 0.6)); pocket.position.set(x, 0.58, 0.16); g.add(pocket);
    const flap = new THREE.Mesh(rbox(0.4, 0.06, 0.24, 0.03, 2), m(PAL.cream, 0.7)); flap.position.set(x, 0.94, 0); g.add(flap);
  });
  const box = new THREE.Mesh(rbox(0.36, 0.22, 0.24, 0.05, 3), m(PAL.mint, 0.6)); box.position.set(0.95, 0.11, 0.35); g.add(box);
  const box2 = new THREE.Mesh(rbox(0.36, 0.22, 0.24, 0.05, 3), m(PAL.plum, 0.6)); box2.position.set(-0.95, 0.11, 0.35); g.add(box2);
  return shadow(g);
}

export function blockCorner() {
  // Big soft building blocks like the ones on the cover: a small tower, a few loose blocks, a ball.
  const g = new THREE.Group();
  const B = (c, x, y, z, ry = 0, s = 0.3) => { const b = new THREE.Mesh(rbox(s, s, s, 0.06, 4), m(c, 0.55)); b.position.set(x, y + s / 2, z); b.rotation.y = ry; g.add(b); };
  B(PAL.sky, -0.25, 0, -0.2); B(PAL.coral, 0.08, 0, -0.2); B(PAL.butter, -0.08, 0.3, -0.2);
  B(PAL.coral, 0.45, 0, 0.25, 0.4, 0.28); B(PAL.sky, -0.5, 0, 0.35, -0.3, 0.26); B(PAL.mint, 0.1, 0, 0.45, 0.2, 0.24);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), m(PAL.plum, 0.5)); ball.position.set(0.55, 0.17, -0.35); g.add(ball);
  return shadow(g);
}

// chunky clay succulent (echo of the cover): terracotta pot + layered rosette of fat pointed leaves
export function succulent(scale = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 28), m(0xd98a5f, 0.6));
  pot.position.y = 0.21; g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.045, 10, 28), m(0xe39a6e, 0.6));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.42; g.add(rim);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), m(0x8a6248, 0.9));
  soil.position.y = 0.41; g.add(soil);
  const tiers = [[9, 0.30, 0.95, 0x7fae86, 0.0], [7, 0.22, 0.75, 0x95c39a, 0.35], [5, 0.13, 0.5, 0xb5d8aa, 0.7]];
  tiers.forEach(([n, len, tilt, col, off]) => {
    for (let i = 0; i < n; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), m(col, 0.65));
      leaf.scale.set(0.075, 0.06, len);
      const a = (i + off) / n * Math.PI * 2;
      const piv = new THREE.Group(); piv.rotation.y = a; piv.position.y = 0.46;
      const arm = new THREE.Group(); arm.rotation.x = -(Math.PI / 2 - tilt) * 0.55;
      leaf.position.z = len * 0.85; arm.add(leaf); piv.add(arm); g.add(piv);
    }
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), m(0xc9e4b8, 0.6));
  core.position.y = 0.53; g.add(core);
  g.scale.setScalar(scale);
  return shadow(g);
}
