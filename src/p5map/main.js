/**
 * P5 Scenario Map — portfolio-only composite (never part of the game).
 * One long classroom with all eight reading boards standing on the reading
 * lane at once, so a single top-down picture can show the whole story.
 * Built from the game's own parts: clay materials, room props, Quinn, the
 * scene pictures and the board's honey frame as on the P1 cover.
 *
 *   p5map.html?state=before   grey "before reading" plate (graded in post)
 *   p5map.html?state=after    sunny plate with flowers
 * window.__P5__ exposes render() and boardQuads() for the export script.
 */
import * as THREE from 'three';
import { clay, rbox } from '../clay.js';
import { createCartoonCharacter } from '../character.js';
import {
  canvasTexture, woodFloorTexture, posterTexture, windowTexture,
  makeDesk, makeBookshelf, makeLockers, makePlant, makeRunner, toon,
} from './roomParts.js';
import * as P from './props.js';

const params = new URLSearchParams(location.search);
const STATE = params.get('state') || 'before';
var PS = 1;
const VGROUPS = [];
const W = Number(params.get('w')) || 965;
const H = Number(params.get('h')) || 1913;
const DPR = Number(params.get('dpr')) || 1;

// Path the game really allows: s1–s2 at the middle wording, two "I feel
// good" picks move the level up, so s3–s8 are read at the richest wording.
// Words with friction >= 0.763 (P4 rule) are marked, as the game marks a
// stumbled word: orange with a wavy line before, green once it is learned.
const STORY = [
  { text: 'On Monday, a new boy came to our school.', scene: 1 },
  { text: 'He held his map upside down in the long hallway.', scene: 2 },
  { text: 'The boy looked utterly bewildered when he could not locate his classroom.', scene: 3, mark: ['bewildered'] },
  { text: 'His cheeks turned crimson, and he stared anxiously at the floor.', scene: 4, mark: ['anxiously'] },
  { text: 'I took a courageous breath and approached him.', scene: 5 },
  { text: 'I pointed at the map and patiently explained the way.', scene: 6 },
  { text: 'He gave me an enormously grateful smile.', scene: 7 },
  { text: 'By lunchtime, we were inseparable friends.', scene: 8, mark: ['inseparable'] },
];

const INK = '#3a2f45';
const FLAG = '#e0603e';
const DONE = '#2ba883';

// --- renderer / scene --------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(DPR);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(params.get('bg') ? '#' + params.get('bg') : '#f6ecdd');

// --- the long room -------------------------------------------------------------
const ROOM = { width: Number(params.get('rw')) || 10.6, height: 3.6, backZ: Number(params.get('back')) || -20.4, frontZ: Number(params.get('front')) || 12 };
const depth = ROOM.frontZ - ROOM.backZ;
const midZ = (ROOM.backZ + ROOM.frontZ) / 2;
const room = new THREE.Group();
scene.add(room);

const floorTex = woodFloorTexture();
floorTex.repeat.set(4.2, depth / 3.2);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(ROOM.width, depth),
  new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.z = midZ;
floor.receiveShadow = true;
room.add(floor);

const wallMat = toon(0xf9ead2, 0.95);
if (params.get('base') === '1') {
  // Diorama plinth: the room sits on a thick slab, like an architectural model.
  const slab = new THREE.Mesh(rbox(ROOM.width + 0.9, 0.7, depth + 0.6, 0.12), toon(0xf1e2c8, 0.9));
  slab.position.set(0, -0.36, midZ - 0.1);
  slab.receiveShadow = true;
  scene.add(slab);
}
const wainscotMat = toon(0xa9d3b2, 0.9);
const capMat = toon(0xf3dfc2, 0.8);
const WT = Number(params.get('wt')) || 0.42;
function wall(len, x, z, rotY, h = ROOM.height) {
  const m = new THREE.Mesh(rbox(len, h, WT), wallMat);
  m.position.set(x, h / 2, z);
  m.rotation.y = rotY;
  m.castShadow = true;
  m.receiveShadow = true;
  room.add(m);
  const skirt = new THREE.Mesh(rbox(len, Math.min(0.9, h), WT + 0.02), wainscotMat);
  skirt.position.set(x, Math.min(0.9, h) / 2, z);
  skirt.rotation.y = rotY;
  skirt.receiveShadow = true;
  room.add(skirt);
  const cap = new THREE.Mesh(rbox(len + 0.02, 0.06, WT + 0.04), capMat);
  cap.position.set(x, h + 0.02, z);
  cap.rotation.y = rotY;
  room.add(cap);
}
// Dollhouse cut-away: tall window wall on the left, low partition on the
// right, back wall closes the lane; no front wall, no ceiling.
wall(ROOM.width + 0.22, 0, ROOM.backZ, 0);
wall(depth, -ROOM.width / 2, midZ, Math.PI / 2);
wall(depth, ROOM.width / 2, midZ, -Math.PI / 2, 1.15);

const winTex = windowTexture();
const windowZs = [-15.5, -8.5, -1.5, 5.5];
for (const z of windowZs) {
  const x = -ROOM.width / 2 + 0.12;
  const frame = new THREE.Mesh(rbox(0.16, 2.0, 2.4), toon(0xffffff, 0.5));
  frame.position.set(x, 2.05, z);
  room.add(frame);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.75), new THREE.MeshBasicMaterial({ map: winTex }));
  glass.position.set(x + 0.09, 2.05, z);
  glass.rotation.y = Math.PI / 2;
  room.add(glass);
  const bar1 = new THREE.Mesh(rbox(0.03, 1.75, 0.07), toon(0xffffff, 0.5));
  bar1.position.set(x + 0.1, 2.05, z);
  room.add(bar1);
  const bar2 = new THREE.Mesh(rbox(0.03, 0.07, 2.15), toon(0xffffff, 0.5));
  bar2.position.set(x + 0.1, 2.05, z);
  room.add(bar2);
}
[
  ['READ!', '📚', '#7cb4dd', -14],
  ['GROW', '🌱', '#93c880', -7],
  ['BE KIND', '🌈', '#e9c274', 0],
].forEach(([t, e, bg, z]) => {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: posterTexture(t, e, bg) }));
  p.position.set(-ROOM.width / 2 + 0.13, 2.2, z);
  p.rotation.y = Math.PI / 2;
  room.add(p);
});

// Reading lane: the game's runner rug, stretched to the whole story.
const LANE_START = 5.0;
const STEP = Number(params.get('step')) || 2.85;
const RICH = params.get('rich') === '1';
const LAYOUT = params.get('layout') || 'row';
const OFF = Number(params.get('off')) || 3.15;   // board centre: midway between the flower line and the wall   // stations: board centre distance from the path
const PATH_START = LANE_START + 1.4, PATH_END = LANE_START - 1.6 - 7 * STEP - 2.2;
function pathRug() {
  // A felt runner with a soft border and round ends, from Quinn's start mat to the last stop.
  const len = PATH_START - PATH_END, mid = (PATH_START + PATH_END) / 2;
  const g = new THREE.Group();
  // plain matte felt, no weave (11/24: the woven texture read as noise after the polish)
  const layer = (w, mat, y) => {
    const body = new THREE.Mesh(new THREE.PlaneGeometry(w, len - w), mat); body.rotation.x = -Math.PI / 2; body.position.set(0, y, mid); g.add(body);
    [PATH_START - w / 2, PATH_END + w / 2].forEach((z) => { const c = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 40), mat); c.rotation.x = -Math.PI / 2; c.position.set(0, y, z); g.add(c); });
  };
  layer(1.5, new THREE.MeshStandardMaterial({ color: 0xe3aa66, roughness: 0.95 }), 0.012);
  layer(1.28, new THREE.MeshStandardMaterial({ color: 0xf4d7a6, roughness: 0.95 }), 0.016);
  g.traverse((o2) => { if (o2.isMesh) o2.receiveShadow = true; });
  return g;
}
const rug = LAYOUT === 'stations'
  ? pathRug()
  : makeRunner(2.9, STEP * 7 + 5.2);
if (LAYOUT !== 'stations') rug.position.set(0, 0.012, LANE_START - (STEP * 7) / 2 - 0.4);
room.add(rug);

// Props along the edges, kept clear of the lane.
if (!RICH) {
const lockers = makeLockers(4);
lockers.position.set(-4.15, 0, ROOM.backZ + 0.45);
room.add(lockers);
const shelfBack = makeBookshelf(2.0, 2.0);
shelfBack.position.set(3.6, 0, ROOM.backZ + 0.42);
room.add(shelfBack);
(params.get('zig') ? [] : [[3.3, -6.5, 0.1], [3.3, -17.0, -0.08], [-3.4, 1.6, 0.06], [-3.4, -9.4, -0.1]]).forEach(([x, z, r]) => {
  const d = makeDesk();
  d.position.set(x, 0, z);
  d.rotation.y = r;
  room.add(d);
});
[[-4.4, 6.2], [4.3, 6.4], [-4.4, -20.4], [4.4, -3.2], [-4.4, -5.6]].forEach(([x, z]) => {
  const p = makePlant();
  p.position.set(x, 0, z);
  room.add(p);
});
const toyColors = [0xf3777f, 0x76b9e6, 0xf5c451];
[[2.6, -19.6], [3.1, -20.2], [2.2, -20.4]].forEach(([x, z], i) => {
  const t = new THREE.Mesh(rbox(0.26, 0.26, 0.26), toon(toyColors[i], 0.6));
  t.position.set(x, 0.13, z);
  t.rotation.y = i * 0.7;
  t.castShadow = true;
  room.add(t);
});
} else {
  buildRich();
}


function putAt(obj, cx, z, y = 0, centreY = false) {
  room.add(obj); obj.position.set(0, 0, z); obj.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(obj); const c = bb.getCenter(new THREE.Vector3());
  obj.position.x = cx - c.x; obj.position.y = centreY ? y - (c.y - obj.position.y) : y; return obj;
}
function put(obj, x, z, ry = 0, y = 0) { obj.position.set(x, y, z); obj.rotation.y = ry; if (PS !== 1) obj.scale.multiplyScalar(PS); room.add(obj); return obj; }
function buildRich() {
  const L = -ROOM.width / 2 + WT / 2, R = ROOM.width / 2 - WT / 2;
  const zs = (k) => LANE_START - 1.6 - k * STEP;
  const side = (k) => (k % 2 ? -1 : 1);       // free side, opposite the board
  // back wall, symmetric about the path: lockers | calendar · clock · pinboard | bookshelf
  const wallZ = ROOM.backZ + WT / 2;
  putAt(makeLockers(4), -3.45, wallZ + 0.36, 0);
  putAt(makeBookshelf(2.4, 2.0), 3.45, wallZ + 0.3, 0);
  putAt(P.calendarChart(1.5, 1.0), -1.0, wallZ + 0.03, 2.0, true);
  putAt(P.pinboard(1.6, 1.0), 1.0, wallZ + 0.04, 2.0, true);
  putAt(P.clock(), 0, wallZ + 0.05, 2.95, true);
  // one clay succulent in the back-right corner (echoes the cover), clear of the bookshelf
  put(P.succulent(0.85), (3.45 + 1.2 + R) / 2 - 0.05, wallZ + 0.5);
  // left wall: one continuous sill with an evenly spaced row of small pots
  const sillA = ROOM.backZ + 0.9, sillB = LANE_START + 3.0, sillLen = sillB - sillA;
  const sl = P.sill(sillLen); sl.position.set(L + 0.36, 1.05, (sillA + sillB) / 2); room.add(sl);
  const potCols = [P.PAL.pot, P.PAL.cream, P.PAL.sky, P.PAL.butter];
  const nPots = 14;
  for (let i = 0; i < nPots; i++) put(P.pottedPlant(0.42, potCols[i % 4]), L + 0.36, sillA + 0.5 + i * ((sillLen - 1.0) / (nPots - 1)), 0, 1.08);
  // right partition: string lights + paper pennants along its whole top
  const lights = P.stringLights(ROOM.frontZ - ROOM.backZ - 1.0, STATE === 'after');
  lights.position.set(R + 0.02, 1.32, midZ + 0.2); room.add(lights);
  const bun = P.bunting2(ROOM.frontZ - ROOM.backZ - 1.6); bun.position.set(R + 0.02, 1.22, midZ + 0.2); room.add(bun);
  // a different, real-classroom corner beside every station (opposite its board,
  // a step behind it so the board in front never hides it)
  PS = Number(params.get('ps')) || 1.2;
  const V = [
    (x, z) => { put(P.roundRug(1.3, 0xf6d9c6, 0xf08a7e), x, z); put(P.beanbag(P.PAL.coral), x - 0.62, z - 0.15); put(P.beanbag(P.PAL.sky), x + 0.68, z + 0.05, 0); put(P.basket(), x + 0.1, z + 0.75); put(P.floorLamp(), x + 1.15, z - 0.75); },
    (x, z) => { put(P.deskGroup(), x, z, 0); },
    (x, z) => { put(P.kidneyTable(), x, z); },
    (x, z) => { put(P.globe(), x, z - 0.1, 0); },
    (x, z) => { put(P.fishTank(), x + 0.2, z - 0.2, 0); put(P.rollingCart(), x - 0.9, z + 0.2); },
    (x, z) => { put(P.easel(), x, z - 0.2, 0); },
    (x, z) => { put(P.squareMat(3, 0.42), x, z, 0); put(P.blockCorner(), x, z, 0); },
    (x, z) => { put(P.teacherDesk(), x, z, 0); },
  ];
  const VB = (params.get('vb') || '0.6,1.15,1.1,1.15,1.15,1.15,1.15,1.15').split(',').map(Number);   // how far behind its station each corner sits
  const VX = Number(params.get('vx')) || 3.1;
  for (let k = 0; k < 8; k++) { const n0 = room.children.length; V[k](side(k) * VX, zs(k) - VB[k]); VGROUPS[k] = room.children.slice(n0); }
  PS = 1;
  put(P.roundRug(0.78, 0xf3c48f, 0xe3aa66), 0, LANE_START + 0.6, 0, 0.004);
  put(P.roundRug(0.78, 0xf3c48f, 0xe3aa66), 0, LANE_START - 1.6 - 7 * STEP - 1.35, 0, 0.004);
}

// --- boards (cover style: honey frame, cream face, plum wheels) -------------------
const BOARD_W = Number(params.get('bw')) || 3.6;
const BOARD_H = 2.2;
const BOARD_Y = Number(params.get('by')) || 1.95;
const honey = STATE === 'after' ? clay(0xe9a24c, 0.5, { emissive: 0x5a2a00, emissiveIntensity: 0.25 }) : clay(0xd9a560, 0.55);
const honeyDark = clay(0xc28c47, 0.6);
const plum = clay(0x5a4868, 0.5);
const cream = clay(0xfbf6ec, 0.9);

function wrapBalanced(ctx, words, maxW) {
  const greedy = wrapWords(ctx, words, maxW);
  const n = greedy.length; if (n < 2) return greedy;
  const sp = ctx.measureText(' ').width, wl = words.map((w) => ctx.measureText(w).width);
  let best = greedy, bestScore = Infinity;
  const rec = (i, lines) => {
    if (lines.length === n - 1) {
      const rest = words.slice(i); const w = rest.reduce((a, x, j) => a + wl[i + j], 0) + sp * (rest.length - 1);
      if (!rest.length || w > maxW) return;
      const all = [...lines, rest]; const ws = all.map((l) => l.reduce((a, x) => a + ctx.measureText(x).width, 0) + sp * (l.length - 1));
      const score = Math.max(...ws) - Math.min(...ws);
      if (score < bestScore) { bestScore = score; best = all; }
      return;
    }
    let w = 0;
    for (let j = i; j < words.length; j++) { w += wl[j] + (j > i ? sp : 0); if (w > maxW) break; rec(j + 1, [...lines, words.slice(i, j + 1)]); }
  };
  rec(0, []);
  return best;
}
function wrapWords(ctx, words, maxW) {
  const lines = [[]];
  let cur = 0;
  const sp = ctx.measureText(' ').width;
  for (const w of words) {
    const ww = ctx.measureText(w).width;
    if (lines[lines.length - 1].length && cur + sp + ww > maxW) { lines.push([]); cur = 0; }
    cur += (lines[lines.length - 1].length ? sp : 0) + ww;
    lines[lines.length - 1].push(w);
  }
  return lines;
}

function faceTexture(item, state) {
  const cw = 2048;
  const ch = Math.round(cw * (BOARD_H - 0.36) / (BOARD_W - 0.36));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(0, 0, cw, ch);
  const size = Number(params.get('fs')) || 190;
  ctx.font = `800 ${size}px "Baloo 2"`;
  ctx.textBaseline = 'alphabetic';
  const words = item.text.split(' ');
  const lines = wrapBalanced(ctx, words, cw * 0.86);
  const lh = size * 1.18;
  let y = (ch - lines.length * lh) / 2 + size * 0.86;
  for (const line of lines) {
    const full = line.join(' ');
    let x = (cw - ctx.measureText(full).width) / 2;
    for (const w of line) {
      const bare = w.replace(/[.,!?;:]/g, '').toLowerCase();
      const marked = (item.mark || []).includes(bare);
      const col = state === 'after' ? '#4E9E93' : '#D0605F';
      ctx.fillStyle = marked ? col : INK;
      ctx.fillText(w, x, y);
      if (marked) {
        const ww = ctx.measureText(w.replace(/[.,!?;:]/g, '')).width;
        ctx.strokeStyle = col; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        const uy = y + size * 0.2;
        if (state === 'after') { ctx.moveTo(x + 4, uy); ctx.lineTo(x + ww - 4, uy); }
        else for (let t = 0; t <= ww; t += 3) { const yy = uy + Math.sin(t / 14) * 8; if (t === 0) ctx.moveTo(x, yy); else ctx.lineTo(x + t, yy); }
        ctx.stroke();
      }
      x += ctx.measureText(w + ' ').width;
    }
    y += lh;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function pictureTexture(n) {
  return new Promise((resolve) => {
    const w = 640, h = 480, pad = 16, r = 40;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, r); ctx.clip();
      const s = Math.max((w - pad * 2) / img.width, (h - pad * 2) / img.height);
      ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
      ctx.restore();
      ctx.lineWidth = 16; ctx.strokeStyle = '#f1d3a4';
      ctx.beginPath(); ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, r); ctx.stroke();
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      resolve(tex);
    };
    img.src = `/scenes/${n}.jpg`;
  });
}

const boards = [];
async function makeBoard(item, k) {
  const g = new THREE.Group();
  // Thick rounded honey frame, as on the cover.
  const fw = 0.19;
  const back = new THREE.Mesh(rbox(BOARD_W, BOARD_H, 0.12), honeyDark);
  back.position.set(0, BOARD_Y, -0.05);
  back.castShadow = true;
  g.add(back);
  [
    [BOARD_W, fw, 0, BOARD_Y + BOARD_H / 2 - fw / 2],
    [BOARD_W, fw, 0, BOARD_Y - BOARD_H / 2 + fw / 2],
    [fw, BOARD_H, -BOARD_W / 2 + fw / 2, BOARD_Y],
    [fw, BOARD_H, BOARD_W / 2 - fw / 2, BOARD_Y],
  ].forEach(([w, h, x, y]) => {
    const m = new THREE.Mesh(rbox(w, h, 0.24, 0.09, 5), honey);
    m.position.set(x, y, 0.03);
    m.castShadow = true;
    g.add(m);
  });
  const blank = params.get('blank') === '1';
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD_W - 0.36, BOARD_H - 0.36),
    blank ? new THREE.MeshBasicMaterial({ color: 0xfbf6ec, toneMapped: false })
          : new THREE.MeshBasicMaterial({ map: faceTexture(item, STATE), toneMapped: false })
  );
  face.position.set(0, BOARD_Y, 0.03);
  g.add(face);
  // The panel leans back a little on its posts so the sentence faces the high camera.
  const pivotY = BOARD_Y - BOARD_H / 2;
  const panel = new THREE.Group(); panel.position.set(0, pivotY, 0);
  [...g.children].forEach((c) => { g.remove(c); c.position.y -= pivotY; panel.add(c); });
  panel.rotation.x = -THREE.MathUtils.degToRad(params.has('lean') ? Number(params.get('lean')) : 16);
  g.add(panel);
  // Legs, axle, plum wheels and push bar — the game's board cart.
  [-1, 1].forEach((side) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, BOARD_Y - BOARD_H / 2, 12), honey);
    post.position.set(side * (BOARD_W / 2 - 0.45), (BOARD_Y - BOARD_H / 2) / 2, 0);
    post.castShadow = true;
    g.add(post);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 24), plum);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * (BOARD_W / 2 - 0.45), 0.16, 0);
    wheel.castShadow = true;
    g.add(wheel);
  });
  const axle = new THREE.Mesh(rbox(BOARD_W - 0.9, 0.09, 0.09), honey);
  axle.position.set(0, 0.26, 0);
  g.add(axle);
  // The sentence's scene picture sits on the board's top-right corner, as in the game.
  const pic = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 0.79),
    new THREE.MeshBasicMaterial({ map: await pictureTexture(item.scene), transparent: true, toneMapped: false })
  );
  pic.position.set(BOARD_W / 2 - 0.35, BOARD_Y + BOARD_H / 2 + 0.12, 0.16);
  pic.rotation.z = -0.06;
  if (params.get('pics') !== '0') g.add(pic);

  const zig = Number(params.get('zig')) || 0;
  if (LAYOUT === 'stations') {
    const sd = k % 2 ? 1 : -1;                      // board 1 on the left of the path, then alternate
    g.position.set(sd * OFF, 0, LANE_START - 1.6 - k * STEP);
    g.rotation.y = -sd * (Number(params.get('turn')) || 0.12);   // turned slightly toward the path
  } else g.position.set(zig ? (k % 2 ? zig : -zig) : 0, 0, LANE_START - 1.6 - k * STEP);
  scene.add(g);
  boards.push({ group: g, face });
}


// --- "after" plate: what the game shows once the child has read through -------------
if (STATE === 'after') {
  const PET = [0xf3777f, 0xf5c451, 0xb894e0, 0x76b9e6, 0xffa8c5, 0xffffff];
  let n = 0;
  for (let z = LANE_START + 0.2; z > LANE_START - 1.6 - 7 * STEP - 0.6; z -= 0.42) {
    for (const x of [-0.95, 0.95]) {
      const f = P.flower(PET[n % PET.length]); f.scale.setScalar(1.5 + ((n * 7) % 5) * 0.12);
      f.position.set(x + (((n * 13) % 7) - 3) * 0.03, 0, z + (((n * 5) % 5) - 2) * 0.05); f.rotation.y = n; scene.add(f); n++;
    }
  }
  // sunlight: one soft shaft per board, all at the same angle from the left windows, landing on the board
  for (let k = 0; k < 8; k++) {
    const sd = k % 2 ? 1 : -1, z = LANE_START - 1.6 - k * STEP, x = sd * OFF;
    const shape = new THREE.Shape([new THREE.Vector2(-2.0, -1.5), new THREE.Vector2(2.2, -1.5), new THREE.Vector2(1.3, 1.2), new THREE.Vector2(-2.9, 1.2)]);
    const patch = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
    patch.rotation.x = -Math.PI / 2; patch.position.set(x, 0.02, z + 0.3); scene.add(patch);
  }
  // sparkles around the three boards whose hard word was learned
  [2, 3, 7].forEach((k) => {
    const sd = k % 2 ? 1 : -1, z = LANE_START - 1.6 - k * STEP;
    [[-1.6, 3.4], [1.7, 3.2], [1.9, 1.2], [-1.9, 1.5], [0.2, 3.7]].forEach(([dx, y], i) => {
      const sp = P.sparkle(i % 2 ? 0xfff1b0 : 0xffd6a0, 0.08 + (i % 3) * 0.03); sp.position.set(sd * OFF + dx, y, z + 0.2); scene.add(sp);
    });
  });
}

// --- Quinn at the start of the lane -------------------------------------------------
const quinn = createCartoonCharacter();
if (STATE === 'after') {
  // read through: Quinn stands at the end of the path and turns back to the room
  quinn.root.position.set(0, 0, LANE_START - 1.6 - 7 * STEP - 1.35);
  quinn.root.rotation.y = 0;
} else {
  quinn.root.position.set(Number(params.get('qx')) || 0.0, 0, Number(params.get('qz')) || LANE_START + 0.6);
  quinn.root.rotation.y = Math.PI;
}
quinn.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
scene.add(quinn.root);

// --- light -----------------------------------------------------------------------------
scene.add(new THREE.AmbientLight(0xfff2dd, 0.85));
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0xe8c39a, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(STATE === 'after' ? 0xffe2b0 : 0xfff0d0, STATE === 'after' ? 2.6 : 2.1);
sun.position.set(-3.5, 24, 1.5);   // high sun: short, calm shadows
sun.target.position.set(0, 0, midZ);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
sun.shadow.bias = -0.0008;
sun.shadow.radius = 4;
scene.add(sun, sun.target);

// --- camera -------------------------------------------------------------------------
const ORTHO = params.get('ortho') === '1';
const span = Number(params.get('span')) || 26;   // ortho: visible height in world units
const camera = ORTHO
  ? new THREE.OrthographicCamera(-span * W / H / 2, span * W / H / 2, span / 2, -span / 2, 1, 400)
  : new THREE.PerspectiveCamera(Number(params.get('fov')) || 22, W / H, 1, 300);
const pitch = THREE.MathUtils.degToRad(Number(params.get('pitch')) || 50);
const yaw = THREE.MathUtils.degToRad(params.has('yaw') ? Number(params.get('yaw')) : 14);
const dist = Number(params.get('dist')) || (ORTHO ? 120 : 78);
const aim = new THREE.Vector3(Number(params.get('ax')) || 0, 0, Number(params.get('az')) || -7.6);
camera.position.set(
  aim.x + Math.sin(yaw) * Math.cos(pitch) * dist,
  aim.y + Math.sin(pitch) * dist,
  aim.z + Math.cos(yaw) * Math.cos(pitch) * dist
);
camera.lookAt(aim);

function overlaps() {
  // Every prop (direct child of room after the walls) vs every board and wall: report intersections.
  const items = room.children.filter((o) => o.isGroup || o.isMesh).map((o) => ({ o, bb: new THREE.Box3().setFromObject(o) }));
  const boardsBB = boards.map(({ group }, i) => ({ name: 'board' + (i + 1), bb: new THREE.Box3().setFromObject(group).expandByScalar(-0.02) }));
  const out = [];
  items.forEach(({ o, bb }, i) => {
    boardsBB.forEach((b) => { if (bb.intersectsBox(b.bb)) out.push([o.type + '#' + i, b.name, bb.min.toArray().map((v) => +v.toFixed(2)), bb.max.toArray().map((v) => +v.toFixed(2))]); });
  });
  return out;
}
function hidden() {
  // Screen-space check: any prop whose box is drawn behind a board that stands in front of it.
  const proj = (bb) => {
    const xs = [], ys = [];
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const v = new THREE.Vector3(x, y, z).project(camera); xs.push(v.x); ys.push(v.y);
    }
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const B = boards.map(({ group }, i) => { const bb = new THREE.Box3().setFromObject(group); return { i, bb, r: proj(bb) }; });
  const out = [];
  room.children.forEach((o, j) => {
    if (!(o.isGroup || o.isMesh)) return;
    const bb = new THREE.Box3().setFromObject(o); const size = bb.getSize(new THREE.Vector3());
    if (size.x > 6 || size.z > 6) return;            // walls, floor, sill, rugs-long
    const r = proj(bb);
    B.forEach((b) => {
      if (b.bb.max.z < bb.min.z + 0.05) return;     // board is behind the prop
      if (b.bb.min.z > bb.max.z || true) {
        const ix = Math.min(r.x1, b.r.x1) - Math.max(r.x0, b.r.x0), iy = Math.min(r.y1, b.r.y1) - Math.max(r.y0, b.r.y0);
        if (ix > 0.005 && iy > 0.005 && b.bb.min.z > bb.min.z) out.push({ prop: j, board: b.i + 1, cover: +(ix * iy / ((r.x1 - r.x0) * (r.y1 - r.y0))).toFixed(2), at: bb.getCenter(new THREE.Vector3()).toArray().map((v) => +v.toFixed(1)) });
      }
    });
  });
  return out;
}
function boardQuads() {
  const out = [];
  const v = new THREE.Vector3();
  for (const { face } of boards) {
    face.updateWorldMatrix(true, false);
    const pos = face.geometry.attributes.position;
    const pts = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(face.matrixWorld).project(camera);
      pts.push([(v.x + 1) / 2 * W * DPR, (1 - v.y) / 2 * H * DPR]);
    }
    out.push(pts);
  }
  return out;
}

function centreCorners() {
  camera.updateMatrixWorld(true); camera.updateProjectionMatrix(); scene.updateMatrixWorld(true);
  const ndcY = (bb) => {
    let lo = Infinity, hi = -Infinity;
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const v = new THREE.Vector3(x, y, z).project(camera); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y);
    }
    return [lo, hi];
  };
  const bY = boards.map(({ group }) => ndcY(new THREE.Box3().setFromObject(group)));
  const gaps = [];
  for (let k = 0; k < 8; k++) {
    const front = k - 1 >= 0 ? bY[k - 1] : null, behind = k + 1 < 8 ? bY[k + 1] : null;
    gaps[k] = { top: behind ? behind[0] : null, bot: front ? front[1] : null };
  }
  const G = gaps[2].top - gaps[2].bot;
  const perNdc = (camera.top - camera.bottom) / 2;                 // world units per NDC unit (ortho)
  const sinP = Math.sin(pitch);
  const report = [];
  VGROUPS.forEach((items, k) => {
    if (!items || !items.length) return;
    let { top, bot } = gaps[k];
    if (top === null) top = bot + G; if (bot === null) bot = top - G;
    const bb = new THREE.Box3(); items.forEach((o) => bb.expandByObject(o));
    const [lo, hi] = ndcY(bb);
    const d = (top + bot) / 2 - (lo + hi) / 2;                      // NDC shift wanted (up = farther)
    const dz = -(d * perNdc) / sinP;
    const cx = bb.getCenter(new THREE.Vector3()).x, sideX = (k % 2 ? -1 : 1) * OFF;
    items.forEach((o) => { o.position.z += dz; o.position.x += sideX - cx; });
    report.push({ k: k + 1, dz: +dz.toFixed(2), gap: [+bot.toFixed(3), +top.toFixed(3)], item: [+lo.toFixed(3), +hi.toFixed(3)] });
  });
  return report;
}
let CENTRE_REPORT = [];
async function build() {
  await document.fonts.load('800 150px "Baloo 2"');
  for (let k = 0; k < STORY.length; k++) await makeBoard(STORY[k], k);
  if (RICH && LAYOUT === 'stations') CENTRE_REPORT = centreCorners();
  renderer.render(scene, camera);
}

// Optional soft contact shadows, as in the game's post stack (?ao=1).
let draw = () => renderer.render(scene, camera);
if (params.get('ao') === '1') {
  const { EffectComposer } = await import('three/examples/jsm/postprocessing/EffectComposer.js');
  const { RenderPass } = await import('three/examples/jsm/postprocessing/RenderPass.js');
  const { GTAOPass } = await import('three/examples/jsm/postprocessing/GTAOPass.js');
  const { OutputPass } = await import('three/examples/jsm/postprocessing/OutputPass.js');
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(DPR);
  composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, W * DPR, H * DPR);
  gtao.blendIntensity = 0.75;
  gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 24 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 8, rings: 2, samples: 16 });
  composer.addPass(gtao);
  composer.addPass(new OutputPass());
  draw = () => composer.render();
}
window.__P5__ = { ready: build().then(() => draw()), boardQuads, overlaps, hidden, centre: () => CENTRE_REPORT, render: () => draw() };
