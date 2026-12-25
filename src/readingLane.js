import * as THREE from 'three';
import { clay, rbox, contactShadow } from './clay.js';
import gsap from 'gsap';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { puffyLetter } from './puffyLetters.js';
import { speakText, prefetchSpeech } from './audio.js';
import { parseSpoken, spokenSlice, bareWord } from './speechText.js';

/**
 * The reading lane (Scenario A).
 *
 * One rolling cream whiteboard is what the child pushes. Sentences live ON
 * the board and are built on demand (any wording level, practice lines).
 * Any word of the sentence on the board can rise as the wall and split into
 * syllable blocks. A small picture sits on top of the board for each
 * sentence. The emotion mirror nests in the board's bottom-left corner.
 */

// Portfolio board type: em ≈ 0.29 m, line step ≈ 1.1 em, word gap ≈ 0.3 em.
const WORD_H = 0.47;
const GAP = 0.02;
const MAX_LINE_W = 3.3;
const LINE_STEP = 0.335;
const BOARD_CENTER_Y = 2.2;
const BOARD_W = 4.2;
const BOARD_H = 2.25;
const TEXT_MAX_W = 3.45;
const TEXT_MAX_H = 1.78;
const SLAB_H = 1.45;
// As in the portfolio (P7 Case 1), the slab is wider than the board and a long
// word runs past both posts.
const SLAB_W = 5.4;
const WORD_W = 5.0;

// Shows as #382d44 on screen (the tone curve's toe deepens dark colours).
const COLOR_INK = 0x4e4858;
const COLOR_NOW = 0xe8623c;
const COLOR_TARGET_HOT = 0xff6a38;
const COLOR_TARGET_DONE = 0x2ba883;
const COLOR_FLAG = 0xd9481f;

const BOARD_FONT = '800 144px "Baloo 2"';
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

/**
 * A word painted onto a plane that sits ON the board (not a Sprite).
 * Colour is baked so we can repaint (ink → orange → green).
 */
function wordSprite(text, { fontSize = 144, worldHeight = WORD_H } = {}) {
  const k = fontSize / 72;
  const pad = 8 * k;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `800 ${fontSize}px "Baloo 2", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  const h = Math.ceil(fontSize * 1.4) + pad * 2;
  canvas.width = w;
  canvas.height = h;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  function paint(color = COLOR_INK, { underline = false } = {}) {
    ctx.clearRect(0, 0, w, h);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // no light outline: the board face is always cream, and an outline turns into a fuzzy halo when the word is drawn small
    const c = typeof color === 'string' ? color : hex(color);
    ctx.fillStyle = c;
    ctx.fillText(text, w / 2, h / 2 + 1);
    if (underline) {
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(4 * k, fontSize * 0.08);
      ctx.beginPath();
      // A wavy underline: "this one was tricky", not "this is wrong".
      const y = h / 2 + fontSize * 0.55;
      for (let x = pad; x <= w - pad; x += 4 * k) {
        const yy = y + Math.sin((x - pad) / (7 * k)) * 3 * k;
        if (x === pad) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    tex.needsUpdate = true;
  }
  paint(COLOR_INK);

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(worldHeight * (w / h), worldHeight),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  );
  mesh.userData.paint = paint;
  mesh.userData.noAO = true; // printed on the board: its empty margin must not cast occlusion
  mesh.userData.worldW = worldHeight * (w / h);
  mesh.userData.worldH = worldHeight;
  return mesh;
}

/** How far a letter reaches to the left and right at each height (rows of ~2 cm). */
const ROWS = 30;
const ROW_H = 0.022;
const edges = new Map();
function letterEdges(ch, geo) {
  if (edges.has(ch)) return edges.get(ch);
  const L = new Array(ROWS).fill(Infinity), R = new Array(ROWS).fill(-Infinity);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor((p.getY(i) + 0.03) / ROW_H)));
    L[r] = Math.min(L[r], p.getX(i));
    R[r] = Math.max(R[r], p.getX(i));
  }
  // look two rows up and down, so diagonal neighbours keep their distance too
  const near = (a, f) => a.map((_, r) => f(...a.slice(Math.max(0, r - 2), r + 3)));
  const e = { L: near(L, Math.min), R: near(R, Math.max) };
  edges.set(ch, e);
  return e;
}

/**
 * One mesh per word or syllable, set from the sculpted balloon letters, which
 * stand on y = 0. Every pair is spaced by its real shapes: the clear gap between
 * them is always LETTER_GAP, so round, straight and slanted letters look evenly
 * set and never touch.
 */
const LETTER_GAP = 0.045;
const MAX_TUCK = 0.03; // how far a letter may slide under its neighbour's overhang (LT, AY …)
function trackedText(text) {
  const parts = [];
  let prev = null; // { edges, x, right } of the letter before
  let end = 0;
  for (const ch of text) {
    const letter = puffyLetter(ch);
    if (!letter) { end += 0.16; prev = null; continue; }
    const { min, max } = letter.boundingBox;
    const e = letterEdges(ch, letter);
    let x = end - min.x;
    if (prev) {
      let need = -Infinity;
      for (let r = 0; r < ROWS; r++) if (prev.edges.R[r] > -Infinity && e.L[r] < Infinity) need = Math.max(need, prev.x + prev.edges.R[r] - e.L[r]);
      x = Math.max(need + LETTER_GAP, prev.right - min.x + LETTER_GAP - MAX_TUCK);
    }
    const g = letter.clone();
    g.translate(x, 0, 0);
    parts.push(g);
    prev = { edges: e, x, right: x + max.x };
    end = x + max.x;
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingBox();
  const { min, max } = merged.boundingBox;
  merged.translate(-(min.x + max.x) / 2, 0, 0);
  return { geometry: merged, width: max.x - min.x };
}

/**
 * The portfolio looks at the word through a long lens: you see the faces, hardly
 * any sides, and the gaps stay open. The game camera is close, so the sides are
 * drawn in along the line of sight instead. `center` = where the piece's middle
 * sits in the word (the camera looks at the word's middle).
 */
const VIEW_DIST = 5.6;
const FRONTAL = 0.85;
function faceCamera(geometry, center = 0) {
  geometry.computeBoundingBox();
  const front = geometry.boundingBox.max.z;
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) + (p.getX(i) + center) * FRONTAL * ((front - p.getZ(i)) / VIEW_DIST));
  }
  p.needsUpdate = true;
}

function wordWidth(s) {
  return s.userData.worldW ?? s.scale.x;
}

/**
 * Balanced wrap: take the fewest lines a greedy wrap needs, then choose the
 * breaks that make those lines as even as possible ("He held his map / upside
 * down in / the long hallway."), so no line is left with one or two stray words.
 */
function wrapTokens(sprites, maxW) {
  const n = sprites.length;
  const w = sprites.map(wordWidth);
  // greedy pass: how many lines are needed at all
  let count = 1;
  let lineW = 0;
  for (let i = 0; i < n; i++) {
    const next = lineW === 0 ? w[i] : lineW + GAP + w[i];
    if (next > maxW && lineW > 0) { count++; lineW = w[i]; } else lineW = next;
  }
  if (count === 1 || n <= count) {
    const lines = [[]];
    lineW = 0;
    for (let i = 0; i < n; i++) {
      const next = lineW === 0 ? w[i] : lineW + GAP + w[i];
      if (next > maxW && lineW > 0) { lines.push([i]); lineW = w[i]; } else { lines[lines.length - 1].push(i); lineW = next; }
    }
    return lines;
  }
  const span = (i, j) => { let t = 0; for (let k = i; k < j; k++) t += w[k] + (k > i ? GAP : 0); return t; };
  // best[l][j]: least sum of squared widths for the first j words set on l lines
  const best = Array.from({ length: count + 1 }, () => new Array(n + 1).fill(Infinity));
  const cut = Array.from({ length: count + 1 }, () => new Array(n + 1).fill(0));
  best[0][0] = 0;
  for (let l = 1; l <= count; l++) {
    for (let j = l; j <= n; j++) {
      for (let i = l - 1; i < j; i++) {
        const lw = span(i, j);
        if (lw > maxW && j - i > 1) continue;
        const c = best[l - 1][i] + lw * lw;
        if (c < best[l][j]) { best[l][j] = c; cut[l][j] = i; }
      }
    }
  }
  const lines = [];
  let j = n;
  for (let l = count; l >= 1; l--) {
    const i = cut[l][j];
    lines.unshift(Array.from({ length: j - i }, (_, k) => i + k));
    j = i;
  }
  return lines.filter((line) => line.length > 0);
}

function makeBoard() {
  const g = new THREE.Group();
  const W = BOARD_W;
  const H = BOARD_H;
  const wood = clay(0xd6a868, 0.6, { emissive: 0x000000, emissiveIntensity: 0 });
  const cream = clay(0xfcf8f2, 0.85);
  const trim = clay(0xd4c4a8, 0.7);

  const surface = new THREE.Mesh(rbox(W - 0.16, H - 0.16, 0.06), cream);
  surface.position.set(0, BOARD_CENTER_Y, 0);
  surface.castShadow = true;
  surface.receiveShadow = false;
  g.add(surface);

  // Round honey-coloured rods, like the portfolio board: the two uprights
  // stand between the top and bottom beams, each rod with soft round ends.
  const fr = 0.088;
  /** A solid rod of length len with rounded ends (radius of the rounding: e). */
  const rod = (r, len, e = 0.055) => {
    const pts = [new THREE.Vector2(0, -len / 2)];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, -len / 2 + e + Math.sin(a) * e)); }
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, len / 2 - e + Math.sin(a) * e)); }
    pts.push(new THREE.Vector2(0, len / 2));
    return new THREE.LatheGeometry(pts, 28);
  };
  [-1, 1].forEach((side) => {
    const up = new THREE.Mesh(rod(fr, H - fr * 4 + 0.012), wood);
    up.position.set(side * (W / 2 - fr), BOARD_CENTER_Y, 0.03);
    up.castShadow = true;
    g.add(up);
  });
  [-1, 1].forEach((side) => {
    const beam = new THREE.Mesh(rod(fr, W + 0.02, 0.07), wood);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, BOARD_CENTER_Y + side * (H / 2 - fr), 0.03);
    beam.castShadow = true;
    g.add(beam);
  });

  const lip = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.28, H - 0.28), trim);
  lip.position.set(0, BOARD_CENTER_Y, 0.035);
  g.add(lip);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.32, H - 0.32), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.14, 1.115, 1.08) }));
  face.position.set(0, BOARD_CENTER_Y, 0.04);
  g.add(face);

  const postGeo = new THREE.CylinderGeometry(0.045, 0.045, BOARD_CENTER_Y - H / 2 - 0.15, 18);
  [-1, 1].forEach((side) => {
    const post = new THREE.Mesh(postGeo, wood);
    post.position.set(side * (W / 2 - 0.4), (BOARD_CENTER_Y - H / 2 + 0.15) / 2, 0);
    post.castShadow = true;
    g.add(post);
    // toy caster: a fat disc with soft edges and a dished hub on both faces
    const wheel = new THREE.Mesh(
      new THREE.LatheGeometry(
        [[0, -0.045], [0.07, -0.045], [0.088, -0.05], [0.098, -0.072], [0.112, -0.08], [0.128, -0.078], [0.144, -0.066], [0.15, -0.045], [0.15, 0.045], [0.144, 0.066], [0.128, 0.078], [0.112, 0.08], [0.098, 0.072], [0.088, 0.05], [0.07, 0.045], [0, 0.045]]
          .map(([r, y]) => new THREE.Vector2(r, y)),
        40
      ),
      clay(0x61476a, 0.55)
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * (W / 2 - 0.4), 0.15, 0);
    wheel.castShadow = true;
    g.add(wheel);
    const foot = contactShadow(0.42, 0.44, 0.29);
    foot.position.x = wheel.position.x;
    g.add(foot);
  });

  // Push bar: hidden by default (the portfolio board has none). It folds out of
  // the bottom beam only when the board is ready to be pushed on, and folds
  // away again once the push is done. Two slanted struts join it to the beam,
  // so it never floats free of the board.
  const pushBar = new THREE.Group();
  const BEAM_Y = BOARD_CENTER_Y - H / 2 + fr; // centre of the bottom beam
  pushBar.position.set(0, BEAM_Y, 0.1);
  const BAR_DY = 1.0 - BEAM_Y;
  const BAR_DZ = 0.48;
  const strutLen = Math.hypot(BAR_DY, BAR_DZ);
  [-0.55, 0.55].forEach((x) => {
    const strut = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, strutLen, 6, 12), wood);
    strut.position.set(x, BAR_DY / 2, BAR_DZ / 2);
    strut.rotation.x = Math.atan2(BAR_DZ, BAR_DY); // capsule axis (y) → along the strut
    strut.castShadow = true;
    pushBar.add(strut);
  });
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 1.3, 6, 16), wood);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, BAR_DY, BAR_DZ);
  bar.castShadow = true;
  pushBar.add(bar);
  pushBar.visible = false;
  pushBar.scale.setScalar(0.001);
  g.add(pushBar);

  const nest = new THREE.Group();
  nest.position.set(-W / 2 + 0.55, 0.55, 0.64); // in front of the word slab (its face is at z = 0.28), so the small mirror never sinks into it
  g.add(nest);

  return { group: g, surface, face, nest, pushBar, width: W, height: H, frameMat: wood };
}

/** A round picture badge that sits on the board's top edge. */
function makeArtBadge() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  );
  function paint(emoji) {
    ctx.clearRect(0, 0, size, size);
    if (!emoji) {
      tex.needsUpdate = true;
      return;
    }
    ctx.fillStyle = '#fff6e8';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#e8c39a';
    ctx.stroke();
    ctx.font = `${Math.round(size * 0.52)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, size / 2, size / 2 + size * 0.03);
    tex.needsUpdate = true;
  }
  return { mesh, paint };
}

/** A small framed picture of the sentence's scene, for stories that ship scene art. */
function makeScenePicture() {
  const w = 480;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.69),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  );
  let token = 0;
  function paint(src) {
    const my = ++token;
    ctx.clearRect(0, 0, w, h);
    tex.needsUpdate = true;
    if (!src) return Promise.resolve(false);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (my !== token) return resolve(false);
        const pad = 12;
        const r = 28;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, r);
        ctx.fillStyle = '#fff6e8';
        ctx.fill();
        ctx.clip();
        const s = Math.max((w - pad * 2) / img.width, (h - pad * 2) / img.height);
        const dw = img.width * s;
        const dh = img.height * s;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        ctx.restore();
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#e8c39a';
        ctx.beginPath();
        ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, r);
        ctx.stroke();
        tex.needsUpdate = true;
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = src;
    });
  }
  return { mesh, paint };
}

export function createReadingLane(scene, { laneStart, pushStep, ahead = 0.95 }) {
  const root = new THREE.Group();
  scene.add(root);

  const board = makeBoard();
  board.group.position.set(laneStart.x, 0, laneStart.z - ahead);
  root.add(board.group);

  // Walk guide: a coral ring where the child should stand and three chevrons
  // leading up to it (first card of the portfolio's Experience Flow). Shown
  // only while the child is walking to the board.
  const guide = new THREE.Group();
  const guideMat = new THREE.MeshBasicMaterial({ color: 0xff8468, transparent: true, opacity: 0, depthWrite: false });
  {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.37, 0.49, 64), guideMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0, 0);
    guide.add(ring);
    const chev = new THREE.Shape();
    const hw = 0.44, rise = 0.26, th = 0.13;
    chev.moveTo(-hw, 0); chev.lineTo(0, rise); chev.lineTo(hw, 0);
    chev.lineTo(hw, -th); chev.lineTo(0, rise - th); chev.lineTo(-hw, -th); chev.closePath();
    const chevGeo = new THREE.ShapeGeometry(chev);
    [0.78, 1.22, 1.66].forEach((dz) => {
      const c = new THREE.Mesh(chevGeo, guideMat);
      c.rotation.x = -Math.PI / 2; // the chevron's tip points toward the board (−z)
      c.position.set(0, 0, dz);
      guide.add(c);
    });
  }
  guide.position.set(laneStart.x, 0.03, laneStart.z);
  guide.visible = false;
  root.add(guide);
  let guideTween = null;

  const textLayer = new THREE.Group();
  textLayer.position.set(0, BOARD_CENTER_Y, 0.08);
  board.group.add(textLayer);

  const art = makeArtBadge();
  art.mesh.position.set(BOARD_W / 2 - 0.42, BOARD_CENTER_Y + BOARD_H / 2 + 0.2, 0.24);
  art.mesh.visible = false;
  board.group.add(art.mesh);
  const picture = makeScenePicture();
  const PICTURE_Y = BOARD_CENTER_Y + BOARD_H / 2 - 0.02;
  picture.mesh.position.set(BOARD_W / 2 + 0.22, PICTURE_Y, 0.24); // clear of the frame tubes (front at z ≈ 0.16)
  picture.mesh.renderOrder = 5;
  picture.mesh.userData.noAO = true;
  picture.mesh.rotation.z = -0.06;
  picture.mesh.visible = false;
  board.group.add(picture.mesh);
  let artBob = null;

  // --- sentences, built on demand -------------------------------------------------
  const cache = new Map();

  function prepare(spokenText) {
    if (cache.has(spokenText)) return cache.get(spokenText);
    const { words: tokens, pauses, display } = parseSpoken(spokenText);
    const sprites = tokens.map((t) => wordSprite(t));
    const lines = wrapTokens(sprites, MAX_LINE_W);
    const words = tokens.map((t, idx) => ({ token: t, bareWord: bareWord(t), sprite: sprites[idx] }));

    let widest = 0;
    lines.forEach((line) => {
      const lw = line.reduce((acc, idx) => acc + wordWidth(sprites[idx]), 0) + GAP * (line.length - 1);
      if (lw > widest) widest = lw;
    });
    const blockH = (lines.length - 1) * LINE_STEP + WORD_H;
    const fit = Math.min(1, TEXT_MAX_W / Math.max(widest, 0.01), TEXT_MAX_H / Math.max(blockH, 0.01));
    const step = LINE_STEP * fit;
    const topF = ((lines.length - 1) * step) / 2;

    lines.forEach((line, li) => {
      const scaled = line.map((idx) => wordWidth(sprites[idx]) * fit);
      const total = scaled.reduce((a, b) => a + b, 0) + GAP * fit * (line.length - 1);
      let x = -total / 2;
      line.forEach((idx, k) => {
        const s = sprites[idx];
        s.scale.set(fit, fit, 1);
        s.position.set(x + scaled[k] / 2, topF - li * step, 0);
        x += scaled[k] + GAP * fit;
        s.material.opacity = 0;
        s.userData.baseScale = { x: fit, y: fit };
        s.visible = false;
      });
    });
    const entry = { spoken: spokenText, text: display, tokens, pauses, words, lines };
    // Words measured before Baloo 2 has loaded use the fallback font's widths: keep those out of the cache.
    if (!document.fonts || document.fonts.check(BOARD_FONT)) cache.set(spokenText, entry);
    return entry;
  }

  let active = null;

  function showOnBoard(entry, { opacity = 0 } = {}) {
    while (textLayer.children.length) textLayer.remove(textLayer.children[0]);
    active = entry;
    if (!entry) return;
    entry.words.forEach((w) => {
      w.sprite.visible = true;
      w.sprite.material.opacity = opacity;
      w.sprite.userData.paint(COLOR_INK);
      const b = w.sprite.userData.baseScale;
      w.sprite.scale.set(b.x, b.y, 1);
      textLayer.add(w.sprite);
    });
  }

  function popIn(mesh, y0) {
    mesh.visible = true;
    mesh.scale.setScalar(0.001);
    gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'back.out(2)' });
    mesh.position.y = y0;
    artBob = gsap.to(mesh.position, { y: y0 + 0.06, duration: 1.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  /** The sentence's picture above the board: a scene image if the story has one, else its emoji. */
  let artCall = 0;
  async function setArt(emoji, scene) {
    const my = ++artCall;
    artBob?.kill();
    art.mesh.visible = false;
    picture.mesh.visible = false;
    if (scene) {
      const ok = await picture.paint(scene);
      if (my !== artCall) return; // a newer sentence took over while the image loaded
      if (ok) {
        popIn(picture.mesh, PICTURE_Y);
        return;
      }
    }
    art.paint(emoji);
    if (emoji) popIn(art.mesh, BOARD_CENTER_Y + BOARD_H / 2 + 0.2);
  }

  // --- the wall (any word, extruded) — sits IN FRONT of the board ---------------
  const wallMat = clay(0xff8038, 0.5, { vertexColors: true, sheen: 0.25, emissive: 0xa83408, emissiveIntensity: 0.16 });
  const slabMat = clay(0xe87f78, 0.6, { emissive: 0x3a1210, emissiveIntensity: 0.12 });
  const wallGroup = new THREE.Group();
  // The letters carry their own baked shading. The screen-space shading pass sees
  // this plain sheet in their place, so it leaves no grey specks round them and
  // nothing from behind (posts, lockers, shelf) shows through on their faces.
  const aoLid = new THREE.Mesh(new THREE.PlaneGeometry(SLAB_W - 0.1, 3), new THREE.MeshBasicMaterial());
  aoLid.position.set(0, SLAB_H + 1.5, 0.1);
  aoLid.visible = false;
  aoLid.userData.aoOnly = true;
  wallGroup.add(aoLid);
  wallGroup.visible = false;
  root.add(wallGroup);
  let slab = null;
  let wall = null;
  const syllableGroup = new THREE.Group();
  syllableGroup.visible = false;
  root.add(syllableGroup);
  let syllableBlocks = [];

  let wallActive = false;
  let wallWord = null; // { entry, index }
  let pushing = false;

  function buildWall(word) {
    if (slab) { wallGroup.remove(slab); slab.geometry.dispose(); }
    if (wall) { wallGroup.remove(wall); wall.geometry.dispose(); }
    const tw = trackedText(word.toUpperCase());
    const slabGeo = new RoundedBoxGeometry(SLAB_W, SLAB_H, 0.3, 8, 0.14);
    slabGeo.translate(0, SLAB_H / 2, 0);
    slab = new THREE.Mesh(slabGeo, slabMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    slab.scale.y = 0.001;
    wallGroup.add(slab);
    faceCamera(tw.geometry);
    wall = new THREE.Mesh(tw.geometry, wallMat);
    wall.castShadow = true;
    wall.userData.noAO = true; // see aoLid
    wall.position.y = SLAB_H + 0.28;
    // Long words are shrunk so they stay on the slab.
    wall.userData.fit = Math.min(1, WORD_W / Math.max(tw.width, 0.01));
    wall.scale.setScalar(0.001);
    wallGroup.add(wall);
  }

  function childZ(k) {
    return laneStart.z - k * pushStep;
  }

  function setWordLook(w, { opacity, color, scaleMul = 1, underline = false }) {
    if (opacity !== undefined) w.sprite.material.opacity = opacity;
    if (color !== undefined) w.sprite.userData.paint(color, { underline });
    const b = w.sprite.userData.baseScale;
    w.sprite.scale.set(b.x * scaleMul, b.y * scaleMul, 1);
  }

  function setBoardOpacity(opacity, duration = 0.5) {
    if (!active) return;
    active.words.forEach((w) => gsap.to(w.sprite.material, { opacity, duration }));
  }

  /** Slide the child + board one step; the new sentence goes on the board. */
  function pushTo(k, avatarRoot, { duration = 0.75, entry } = {}) {
    pushing = true;
    const zChild = childZ(k);
    const zBoard = zChild - ahead;
    if (entry) showOnBoard(entry);
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: () => { pushing = false; resolve(); } });
      tl.to(avatarRoot.position, { x: laneStart.x, z: zChild, duration, ease: 'power2.inOut' }, 0);
      tl.to(board.group.position, { z: zBoard, duration, ease: 'power2.inOut' }, 0);
      tl.to(board.group.rotation, { x: 0, duration: duration * 0.5, ease: 'sine.inOut' }, 0);
    });
  }

  /** The teacher voice reads words [startWord, endWord) with a moving highlight. */
  async function readSentence(entry, { startWord = 0, endWord, onWord, keep = [] } = {}) {
    if (active !== entry) showOnBoard(entry);
    const end = endWord === undefined ? entry.words.length : endWord;
    entry.words.forEach((w, idx) => {
      if (idx < startWord) return;
      gsap.to(w.sprite.material, { opacity: idx < end ? 1 : 0.45, duration: 0.3 });
    });
    const slice = spokenSlice(entry.tokens, entry.pauses, startWord, end);
    if (!slice) return;
    let current = -1;
    const restColor = (idx) => (keep.includes(idx) ? COLOR_TARGET_DONE : COLOR_INK);
    const light = (idx) => {
      if (idx === current || idx < startWord || idx >= end) return;
      if (current >= 0) setWordLook(entry.words[current], { opacity: 1, color: restColor(current) });
      current = idx;
      setWordLook(entry.words[idx], { opacity: 1, color: COLOR_NOW, scaleMul: 1.08 });
      onWord?.(idx);
    };
    light(startWord);
    await speakText(slice, { onWord: (wi) => light(startWord + wi) });
    for (let k = startWord; k < end; k++) setWordLook(entry.words[k], { opacity: 1, color: restColor(k) });
  }

  /** Whole sentence visible, no voice (the child's turn). */
  function revealSentence(entry) {
    if (active !== entry) showOnBoard(entry);
    entry.words.forEach((w) => {
      w.sprite.visible = true;
      gsap.to(w.sprite.material, { opacity: 1, duration: 0.3 });
    });
  }

  /** @param {'flag'|'done'|'ink'} kind */
  function markWord(entry, idx, kind) {
    const w = entry.words[idx];
    if (!w) return;
    if (kind === 'flag') {
      setWordLook(w, { opacity: 1, color: COLOR_FLAG, underline: true });
      gsap.fromTo(w.sprite.position, { y: w.sprite.position.y }, { y: w.sprite.position.y + 0.05, duration: 0.14, yoyo: true, repeat: 3 });
    } else if (kind === 'done') {
      setWordLook(w, { opacity: 1, color: COLOR_TARGET_DONE });
    } else {
      setWordLook(w, { opacity: 1, color: COLOR_INK });
    }
  }

  /** The word rises as a wall between the child and the board. */
  function raiseWall(entry, idx, { quick = false } = {}) {
    if (active !== entry) showOnBoard(entry, { opacity: 1 });
    const w = entry.words[idx];
    buildWall(w.bareWord);
    wallActive = true;
    wallWord = { entry, index: idx };
    wallGroup.visible = true;
    wall.visible = true;
    wallGroup.position.set(board.group.position.x, 0, board.group.position.z + 0.14);
    const k = quick ? 0.45 : 1;
    const fit = wall.userData.fit;
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      const s = w.sprite;
      const bs = s.userData.baseScale;
      tl.to(s.material, { opacity: 1, duration: 0.4 * k });
      tl.call(() => s.userData.paint(COLOR_TARGET_HOT));
      tl.to(s.scale, { x: bs.x * 1.35, y: bs.y * 1.35, duration: 0.9 * k, ease: 'power2.in' });
      entry.words.forEach((ww) => {
        tl.to(ww.sprite.material, { opacity: 0, duration: 0.7 * k }, '<');
      });
      tl.call(() => { entry.words.forEach((ww) => { ww.sprite.visible = false; }); });
      tl.to(slab.scale, { y: 1, duration: 1.4 * k, ease: 'power3.out' }, '>-0.2');
      tl.to(wall.scale, { x: fit, y: fit, z: fit, duration: 2.0 * k, ease: 'back.out(1.4)' }, '<+0.4');
      tl.to(board.frameMat.emissive, { r: 0.3, g: 0.08, b: 0.04, duration: 1.2 * k }, '<');
      tl.to(board.frameMat, { emissiveIntensity: 0.55, duration: 1.2 * k }, '<');
    });
  }

  /** Retry: the wall sinks again and the full sentence comes back. */
  function lowerWall() {
    if (!wallActive) return Promise.resolve();
    const { entry } = wallWord;
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          wallActive = false;
          wallGroup.visible = false;
          resolve();
        },
      });
      tl.to(wall.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.5, ease: 'power2.in' });
      tl.to(slab.scale, { y: 0.001, duration: 0.6, ease: 'power2.inOut' }, '<+0.1');
      tl.to(board.frameMat, { emissiveIntensity: 0, duration: 0.6 }, '<');
      tl.call(() => {
        showOnBoard(entry);
        entry.words.forEach((ww) => gsap.to(ww.sprite.material, { opacity: 1, duration: 0.4 }));
      });
    });
  }

  function nudge() {
    const tl = gsap.timeline();
    const z0 = board.group.position.z;
    tl.to(board.group.position, { z: z0 - 0.08, duration: 0.09, ease: 'power2.out' });
    tl.to(board.group.position, { z: z0, duration: 0.22, ease: 'elastic.out(1, 0.5)' });
    tl.fromTo(board.group.rotation, { z: 0 }, { z: 0.02, duration: 0.08, yoyo: true, repeat: 3 }, 0);
    tl.set(board.group.rotation, { z: 0 });
    tl.fromTo(wallMat, { emissiveIntensity: 0.16 }, { emissiveIntensity: 1.0, duration: 0.12, yoyo: true, repeat: 1 }, 0);
    tl.fromTo(slabMat, { emissiveIntensity: 0.12 }, { emissiveIntensity: 0.6, duration: 0.12, yoyo: true, repeat: 1 }, 0);
    tl.fromTo(wallGroup.position, { x: board.group.position.x }, { x: board.group.position.x + 0.04, duration: 0.06, yoyo: true, repeat: 3 }, 0);
    tl.set(wallGroup.position, { x: board.group.position.x });
    return tl;
  }

  function splitIntoSyllables(syllables) {
    syllableBlocks.forEach((b) => { syllableGroup.remove(b.mesh); b.mesh.geometry.dispose(); b.mat.dispose(); });
    syllableBlocks = [];
    const built = syllables.map((syl) => trackedText(syl.toUpperCase()));
    const SYL_GAP = 0.3;
    const total = built.reduce((a, b) => a + b.width, 0) + SYL_GAP * (built.length - 1);
    const fit = Math.min(1, WORD_W / Math.max(total, 0.01));
    let x = -total / 2;
    built.forEach((b) => {
      faceCamera(b.geometry, x + b.width / 2);
      const mat = wallMat.clone();
      mat.emissiveIntensity = 0.35;
      const mesh = new THREE.Mesh(b.geometry, mat);
      const center = (x + b.width / 2) * fit;
      mesh.position.set(0, 0, 0);
      mesh.castShadow = true;
      mesh.userData.noAO = true;
      mesh.userData.restX = center;
      mesh.userData.fit = fit;
      mesh.scale.setScalar(0.001);
      syllableGroup.add(mesh);
      syllableBlocks.push({ mesh, mat, width: b.width });
      x += b.width + SYL_GAP;
    });

    syllableGroup.position.copy(wallGroup.position);
    syllableGroup.position.y = SLAB_H + 0.28;
    syllableGroup.visible = true;
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(wall.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.5, ease: 'power2.in' });
      tl.call(() => { wall.visible = false; });
      syllableBlocks.forEach((b, i) => {
        const f = b.mesh.userData.fit;
        tl.to(b.mesh.scale, { x: f, y: f, z: f, duration: 0.5, ease: 'back.out(1.6)' }, 0.35 + i * 0.12);
        tl.to(b.mesh.position, { x: b.mesh.userData.restX, duration: 0.6, ease: 'power2.out' }, 0.35 + i * 0.12);
      });
    });
  }

  function litSyllable(i) {
    const b = syllableBlocks[i];
    if (!b) return;
    gsap.to(b.mat.color, { r: 0.115, g: 0.41, b: 0.33, duration: 0.3 });
    gsap.to(b.mat.emissive, { r: 0.02, g: 0.12, b: 0.1, duration: 0.3 });
    gsap.fromTo(b.mat, { emissiveIntensity: 1.0 }, { emissiveIntensity: 0.4, duration: 0.6 });
    gsap.fromTo(b.mesh.position, { y: 0 }, { y: 0.16, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' });
  }

  /** All syllables glow together — "you said the whole word". */
  function celebrateSyllables() {
    syllableBlocks.forEach((b, i) => {
      gsap.to(b.mat.color, { r: 0.115, g: 0.41, b: 0.33, duration: 0.3 });
      gsap.to(b.mat.emissive, { r: 0.02, g: 0.12, b: 0.1, duration: 0.3 });
      gsap.fromTo(b.mesh.position, { y: 0 }, { y: 0.22, duration: 0.2, yoyo: true, repeat: 1, delay: i * 0.08, ease: 'power2.out' });
    });
  }

  /** Blocks merge, the wall sinks, the sentence returns with the word in green. */
  function mergeAndShrink() {
    const { entry, index } = wallWord || {};
    return new Promise((resolve) => {
      if (!entry) { resolve(); return; }
      showOnBoard(entry);
      const s = entry.words[index].sprite;
      const bs = s.userData.baseScale;
      const tl = gsap.timeline({
        onComplete: () => {
          wallActive = false;
          syllableGroup.visible = false;
          wallGroup.visible = false;
          wall.visible = true;
          resolve();
        },
      });
      syllableBlocks.forEach((blk) => {
        tl.to(blk.mesh.position, { x: 0, duration: 0.5, ease: 'power2.inOut' }, 0.1);
      });
      tl.to(slab.scale, { y: 0.001, duration: 0.9, ease: 'power2.inOut' }, 0.3);
      tl.to(board.frameMat, { emissiveIntensity: 0, duration: 0.9 }, 0.3);
      syllableBlocks.forEach((blk) => {
        tl.to(blk.mesh.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.7, ease: 'power2.in' }, 0.65);
      });
      tl.call(() => {
        s.scale.set(bs.x, bs.y, 1);
        s.userData.paint(COLOR_TARGET_DONE);
      }, null, 1.25);
      entry.words.forEach((w) => {
        tl.to(w.sprite.material, { opacity: 1, duration: 0.4 }, 1.25);
      });
      tl.fromTo(s.scale, { x: bs.x * 0.6, y: bs.y * 0.6 }, { x: bs.x, y: bs.y, duration: 0.5, ease: 'back.out(2)' }, 1.25);
    });
  }

  function setWarm() {
    gsap.to(board.frameMat.color, { r: 0.9, g: 0.65, b: 0.3, duration: 1.6 });
  }

  /** Everything back to how it stands before the first push (for reading the story again). */
  const woodColor = board.frameMat.color.clone();
  function reset() {
    [board.group.position, board.group.rotation, board.frameMat, board.frameMat.color, board.frameMat.emissive, wallGroup.position, slab?.scale, wall?.scale]
      .forEach((o) => o && gsap.killTweensOf(o));
    pushing = false;
    wallActive = false;
    wallWord = null;
    wallGroup.visible = false;
    syllableGroup.visible = false;
    showOnBoard(null);
    setArt('', null);
    board.group.position.set(laneStart.x, 0, laneStart.z - ahead);
    board.group.rotation.set(0, 0, 0);
    board.frameMat.color.copy(woodColor);
    board.frameMat.emissive.setRGB(0, 0, 0);
    board.frameMat.emissiveIntensity = 0;
    gsap.killTweensOf(board.pushBar.scale);
    board.pushBar.visible = false;
    board.pushBar.scale.setScalar(0.001);
  }

  function boardWorldPosition() {
    return board.group.position.clone().add(new THREE.Vector3(0, BOARD_CENTER_Y, 0));
  }

  function getMirrorNest() {
    const p = new THREE.Vector3();
    board.nest.getWorldPosition(p);
    return { x: p.x, y: p.y, z: p.z, rotY: board.group.rotation.y, scale: 0.22 };
  }

  return {
    root,
    lens: board.group,
    board: board.group,
    wall: wallGroup,
    childZ,
    prepare,
    prefetch: (entry) => prefetchSpeech(entry.spoken),
    showOnBoard,
    setArt,
    pushTo,
    readSentence,
    revealSentence,
    markWord,
    raiseWall,
    lowerWall,
    nudge,
    splitIntoSyllables,
    litSyllable,
    celebrateSyllables,
    mergeAndShrink,
    setWarm,
    reset,
    setBoardOpacity,
    boardWorldPosition,
    getMirrorNest,
    get active() { return active; },
    get wallActive() { return wallActive; },
    /** Coral ring + chevrons on the rug that lead the child to the board. */
    showGuide(on) {
      guideTween?.kill();
      if (on) {
        guide.visible = true;
        guideMat.opacity = 1;
        guideTween = gsap.to(guideMat, { opacity: 0.7, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      } else {
        guideTween = gsap.to(guideMat, { opacity: 0, duration: 0.35, onComplete: () => { guide.visible = false; } });
      }
    },
    /** The push bar folds out of the bottom beam (the board can be pushed now). */
    showPushBar() {
      const b = board.pushBar;
      gsap.killTweensOf(b.scale);
      b.visible = true;
      gsap.to(b.scale, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'back.out(2)' });
    },
    /** …and folds away again; at rest the board has no bar, as in the portfolio. */
    hidePushBar() {
      const b = board.pushBar;
      gsap.killTweensOf(b.scale);
      gsap.to(b.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.25, ease: 'power2.in', onComplete: () => { b.visible = false; } });
    },
    get pushing() { return pushing; },
  };
}
