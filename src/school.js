import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clay, rbox, contactShadow } from './clay.js';

/**
 * Small cartoon school room (PRD §6): warm lighting, rounded proportions,
 * soft toy-like materials. Decorative only — no E prompts on any of it.
 * Returns walkable bounds, static colliders, and key story locations.
 */

// The room is deliberately longer than the walkable area: the camera rig
// lives inside the extra front stretch (backZ..frontZ), so every pixel of
// the frame is filled by floor / walls / ceiling instead of sky-coloured
// background. Story geometry hangs off backZ, so its layout is unchanged.
const ROOM = { width: 19.4, depth: 16, height: 5.2, backZ: -6, frontZ: 10 };
const WALK_MAX_Z = 4.2; // keep the child clear of the camera's front stretch

function canvasTexture(size, draw, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function woodFloorTexture() {
  const tex = canvasTexture(1024, (ctx, s) => {
    // One warm base colour, hair-thin plank seams (~8–10% darker), no wide stripes.
    ctx.fillStyle = '#f2cb9a';
    ctx.fillRect(0, 0, s, s);
    const plank = s / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(160, 105, 55, 0.09)';
      ctx.fillRect(0, i * plank + plank - 2, s, 2);
      // very soft per-plank tone shift so it reads as wood, not paint
      ctx.fillStyle = i % 2 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(150, 100, 50, 0.025)';
      ctx.fillRect(0, i * plank, s, plank - 2);
    }
  }, 7.5, 4.5);
  tex.anisotropy = 8;
  return tex;
}

/** The cover's "READ!" poster: three stacked books on cream paper, drawn (no emoji fonts needed). */
function readPosterTexture() {
  const W = 480, H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  // A closed book lying flat, seen from slightly above: cover on top, spine at
  // the left, page block at the front right.
  const book = (x, y, w, h, [top, side, dark], tilt) => {
    const lift = 34; // how much of the cover's top face shows
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.fillStyle = dark; // back cover edge
    ctx.beginPath(); ctx.roundRect(0, h - 10, w, 16, 8); ctx.fill();
    ctx.fillStyle = '#f7eccf'; // pages
    ctx.beginPath(); ctx.roundRect(w * 0.52, 0, w * 0.45, h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(160,130,90,0.45)';
    ctx.lineWidth = 2;
    for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.moveTo(w * 0.56, (h * k) / 5); ctx.lineTo(w * 0.96, (h * k) / 5 - 2); ctx.stroke(); }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, side); g.addColorStop(1, dark);
    ctx.fillStyle = g; // rounded spine and front cover
    ctx.beginPath(); ctx.roundRect(-6, -4, w * 0.62, h + 10, [20, 4, 4, 20]); ctx.fill();
    ctx.fillStyle = top; // top face
    ctx.beginPath();
    ctx.moveTo(6, 0); ctx.lineTo(w * 0.34, -lift); ctx.lineTo(w * 1.0, -lift + 12); ctx.lineTo(w * 0.6, 4); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = top; ctx.stroke(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,205,0.65)'; // two bands on the spine
    ctx.fillRect(w * 0.1, 0, 5, h + 2); ctx.fillRect(w * 0.15, 0, 3, h + 2);
    ctx.restore();
  };
  const draw = () => {
    ctx.fillStyle = '#fbf0d9';
    ctx.fillRect(0, 0, W, H);
    book(80, 340, 300, 66, ['#6b85b8', '#5a76ad', '#41598c'], 0.05);
    book(76, 258, 292, 62, ['#ee8a45', '#e6772f', '#bf5a1d'], -0.03);
    book(96, 178, 250, 58, ['#62a59d', '#4f918a', '#39706b'], 0.04);
    ctx.fillStyle = '#6d6350';
    ctx.font = '800 128px "Baloo 2", "Arial Rounded MT Bold", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('READ!', W / 2, 520);
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.load('800 128px "Baloo 2"').then(draw).catch(() => {});
  return tex;
}

function windowTexture() {
  return canvasTexture(256, (ctx, s) => {
    const sky = ctx.createLinearGradient(0, 0, 0, s);
    sky.addColorStop(0, '#9fd8f5');
    sky.addColorStop(1, '#d8f0fb');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(70, 70, 26, 0, Math.PI * 2); ctx.arc(100, 62, 32, 0, Math.PI * 2); ctx.arc(130, 74, 24, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(180, 150, 20, 0, Math.PI * 2); ctx.arc(205, 144, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7fbf6a';
    ctx.fillRect(0, s - 40, s, 40);
  });
}

const toon = (color, rough = 0.85) => clay(color, rough);

function makeDesk() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(rbox(1.1, 0.08, 0.7), toon(0xe8b877, 0.6));
  top.position.y = 0.68;
  const legGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.66, 8);
  const legMat = toon(0x8a6a4a);
  [[-0.48, -0.28], [0.48, -0.28], [-0.48, 0.28], [0.48, 0.28]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(x, 0.33, z);
    g.add(leg);
  });
  g.add(top);
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(rbox(0.42, 0.06, 0.42), toon(0xf3777f, 0.7));
  seat.position.y = 0.4;
  const back = new THREE.Mesh(rbox(0.42, 0.4, 0.05), toon(0xf3777f, 0.7));
  back.position.set(0, 0.62, 0.2);
  const chairLegGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.38, 6);
  [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(chairLegGeo, legMat);
    leg.position.set(x, 0.19, z);
    chair.add(leg);
  });
  chair.add(seat, back);
  chair.position.set(0, 0, 0.72);
  g.add(chair);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/** A rounded rectangular frame: one continuous piece with soft edges (centred on x and y). */
function roundFrame(w, h, thick, r, depth, bevel = 0.025) {
  const path = (P, hw, hh, rr) => {
    P.moveTo(-hw + rr, -hh);
    P.lineTo(hw - rr, -hh); P.absarc(hw - rr, -hh + rr, rr, -Math.PI / 2, 0, false);
    P.lineTo(hw, hh - rr); P.absarc(hw - rr, hh - rr, rr, 0, Math.PI / 2, false);
    P.lineTo(-hw + rr, hh); P.absarc(-hw + rr, hh - rr, rr, Math.PI / 2, Math.PI, false);
    P.lineTo(-hw, -hh + rr); P.absarc(-hw + rr, -hh + rr, rr, Math.PI, Math.PI * 1.5, false);
    return P;
  };
  const shape = path(new THREE.Shape(), w / 2 - bevel, h / 2 - bevel, r);
  shape.holes.push(path(new THREE.Path(), w / 2 - thick + bevel, h / 2 - thick + bevel, Math.max(r * 0.35, 0.02)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 });
  geo.translate(0, 0, bevel - depth / 2);
  return toCreasedNormals(geo, 0.6);
}

function makeBookshelf(width = 2.2, height = 2.2) {
  // One rounded wooden case with a dark inside and chunky toy books, as in the
  // portfolio pictures.
  const depth = 0.62;
  const thick = 0.17;
  const g = new THREE.Group();
  const wood = toon(0xd0935a, 0.62);
  const inside = toon(0x8f5a32, 0.9);
  let seed = Math.round(width * 100 + height * 10) >>> 0;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  const box = new THREE.Mesh(roundFrame(width, height, thick, 0.13, depth, 0.045), wood);
  box.position.set(0, height / 2, 0);
  g.add(box);
  const back = new THREE.Mesh(rbox(width - 0.1, height - 0.1, 0.06), inside);
  back.position.set(0, height / 2, -depth / 2 + 0.05);
  g.add(back);

  const innerW = width - thick * 2;
  const rows = 3;
  const rowH = (height - thick * 2) / rows;
  for (let row = 1; row < rows; row++) {
    const board = new THREE.Mesh(rbox(innerW + 0.06, 0.06, depth - 0.1), wood);
    board.position.set(0, thick + row * rowH, -0.02);
    g.add(board);
  }

  const colors = [0xb79ae0, 0xf5a65f, 0xf4ecd8, 0x9bcb74, 0xf7cd57, 0xf27d78, 0x7fb4d9];
  let last = -1;
  for (let row = 0; row < rows; row++) {
    const shelfY = thick + row * rowH + (row ? 0.03 : 0);
    let x = -innerW / 2 + 0.015;
    const end = innerW / 2 - 0.015;
    while (end - x > 0.07) {
      let bw = 0.105 + rand() * 0.085;
      if (end - x - bw < 0.1) bw = end - x; // the last book fills the row
      const bh = rowH * (0.66 + rand() * 0.14);
      const bd = 0.34;
      let c = Math.floor(rand() * colors.length);
      if (c === last) c = (c + 3) % colors.length;
      last = c;
      const book = new THREE.Mesh(new RoundedBoxGeometry(bw - 0.006, bh, bd, 4, 0.038), toon(colors[c], 0.6));
      book.position.set(x + bw / 2, shelfY + bh / 2, 0.06 + rand() * 0.05);
      book.userData.still = true; // tucked inside the case: no shadow of its own needed
      g.add(book);
      x += bw;
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.still; o.receiveShadow = true; } });
  return g;
}

function makeLockers(count = 4, pitch = 0.765) {
  // Four soft-cornered toy lockers standing shoulder to shoulder: a long white
  // slot handle toward the upper left, a round knob lower right.
  const g = new THREE.Group();
  const colors = [0x82b8dc, 0x9ccb7c, 0xf9cb5a, 0xf5817b, 0xb9a3e0];
  const trim = toon(0xfffaf0, 0.45);
  const body = new RoundedBoxGeometry(0.78, 1.95, 0.6, 8, 0.17);
  for (let i = 0; i < count; i++) {
    const locker = new THREE.Mesh(body, toon(colors[i % colors.length], 0.6));
    locker.position.set(i * pitch, 0.975, 0);
    g.add(locker);
    const slot = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.085, 0.07, 4, 0.034), trim);
    slot.position.set(i * pitch - 0.07, 1.53, 0.3);
    g.add(slot);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), trim);
    knob.position.set(i * pitch + 0.14, 1.01, 0.325);
    g.add(knob);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function makePlant() {
  // A clump of plump upright cactus lobes in a terracotta pot with a rolled rim.
  const g = new THREE.Group();
  const clayPot = toon(0xe08a55, 0.7);
  const pot = new THREE.Mesh(
    new THREE.LatheGeometry(
      [[0, 0], [0.17, 0], [0.19, 0.015], [0.245, 0.29], [0.285, 0.3], [0.298, 0.325], [0.298, 0.385], [0.285, 0.41], [0.25, 0.41], [0.24, 0.37], [0, 0.36]].map(([r, y]) => new THREE.Vector2(r, y)),
      36
    ),
    clayPot
  );
  g.add(pot);
  const leafMat = toon(0x74b862, 0.72);
  // [x, z, base height, half-width, half-height, lean]
  [[-0.02, -0.06, 0.4, 0.15, 0.34, 0.03], [-0.2, 0.0, 0.42, 0.135, 0.3, 0.3], [0.2, -0.02, 0.4, 0.135, 0.29, -0.28], [0.06, 0.12, 0.36, 0.135, 0.25, -0.05], [-0.27, -0.1, 0.42, 0.1, 0.2, 0.55]].forEach(([x, z, y, w, h, lean]) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 22), leafMat);
    leaf.scale.set(w, h, w * 0.8);
    leaf.rotation.z = lean;
    leaf.position.set(x, y + h * 0.86, z);
    g.add(leaf);
  });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/**
 * Long runner rug down the middle of the room — the reading path. Soft
 * stripes across it mark the push steps without shouting "level grid".
 */
function makeRunner(width = 1.4, length = 7.6) {
  // Portfolio runner: plain cream with a narrow peach border down both long
  // edges. The texture is drawn across the width only, so nothing repeats
  // along the length and no cross stripes appear.
  const tex = canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#fbe9d2';
    ctx.fillRect(0, 0, s, s);
    const band = Math.round(s * 0.055);
    ctx.fillStyle = '#efc692';
    ctx.fillRect(0, 0, band, s);
    ctx.fillRect(s - band, 0, band, s);
    ctx.fillStyle = 'rgba(206, 150, 92, 0.45)';
    ctx.fillRect(0, 0, 2, s);
    ctx.fillRect(s - 2, 0, 2, s);
    ctx.fillStyle = 'rgba(206, 150, 92, 0.18)';
    ctx.fillRect(band, 0, 2, s);
    ctx.fillRect(s - band - 2, 0, 2, s);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.012;
  rug.receiveShadow = true;
  return rug;
}

export function createSchool(scene) {
  const { width, depth, height, backZ, frontZ } = ROOM;
  const midZ = (backZ + frontZ) / 2;
  const group = new THREE.Group();
  const colliders = [];

  function addCollider(cx, cz, w, d) {
    const box = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 };
    colliders.push(box);
    return box;
  }

  // --- floor / walls / ceiling trim -----------------------------------------
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ map: woodFloorTexture(), roughness: 0.9 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = midZ;
  floor.receiveShadow = true;
  group.add(floor);

  // Walls are mostly self-lit: the sun only adds a little, so the left, back
  // and right walls read as the same flat cream as in the portfolio pictures.
  const selfLit = (hex, lit = 0.12, glow = 1.0) => {
    const m = toon(hex, 0.95);
    m.sheen = 0;
    m.emissive = new THREE.Color(hex).multiplyScalar(glow);
    m.emissiveIntensity = 1;
    m.color.multiplyScalar(lit);
    return m;
  };
  const wallMat = selfLit(0xffeedb);
  const wainscotMat = selfLit(0xc6d2b2, 0.12, 0.97);
  const baseMat = selfLit(0xb4c09e, 0.12, 0.97);

  function wall(w, x, z, rotY) {
    const m = new THREE.Mesh(rbox(w, height, 0.12), wallMat);
    m.position.set(x, height / 2, z);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    group.add(m);
    const skirt = new THREE.Mesh(rbox(w, 0.9, 0.13), wainscotMat);
    skirt.position.set(x, 0.45, z);
    skirt.rotation.y = rotY;
    group.add(skirt);
    // thin darker line where the wall meets the floor
    const base = new THREE.Mesh(rbox(w, 0.05, 0.15), baseMat);
    base.position.set(x, 0.025, z);
    base.rotation.y = rotY;
    group.add(base);
  }
  wall(width, 0, backZ, 0); // back
  wall(width, 0, frontZ, Math.PI); // front
  wall(depth, -width / 2, midZ, Math.PI / 2); // left
  wall(depth, width / 2, midZ, -Math.PI / 2); // right

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.4, depth + 0.4),
    new THREE.MeshStandardMaterial({ color: 0x4a3e30, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xecd0a6, emissiveIntensity: 0.95 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, height - 0.01, midZ);
  ceiling.receiveShadow = true;
  group.add(ceiling);

  // --- one window on the right wall --------------------------------------------
  const winTex = windowTexture();
  for (const z of [1.4]) {
    const frame = new THREE.Mesh(rbox(0.14, 2.1, 2.3), toon(0xffffff, 0.5));
    frame.position.set(width / 2 - 0.06, 2.5, z);
    group.add(frame);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.05, 1.85),
      new THREE.MeshBasicMaterial({ map: winTex })
    );
    glass.position.set(width / 2 - 0.15, 2.5, z);
    glass.rotation.y = -Math.PI / 2;
    group.add(glass);
    const bar1 = new THREE.Mesh(rbox(0.035, 1.85, 0.11), toon(0xffffff, 0.5));
    bar1.position.set(width / 2 - 0.16, 2.5, z);
    group.add(bar1);
    const bar2 = new THREE.Mesh(rbox(0.035, 0.11, 2.05), toon(0xffffff, 0.5));
    bar2.position.set(width / 2 - 0.16, 2.5, z);
    group.add(bar2);
  }

  // --- classroom door on the front wall (decorative) ------------------------
  const door = new THREE.Mesh(rbox(1.5, 3, 0.12), toon(0xdb8f56, 0.6));
  door.position.set(-4.5, 1.5, frontZ - 0.06);
  group.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), toon(0xf5e08a, 0.3));
  knob.position.set(-3.95, 1.45, frontZ - 0.16);
  group.add(knob);
  const doorSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.34),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(128, (ctx, s) => {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#5a5a6a';
        ctx.font = 'bold 40px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('3B', s / 2, s / 2 + 32);
      }),
    })
  );
  doorSign.position.set(-4.5, 2.55, frontZ - 0.14);
  doorSign.rotation.y = Math.PI;
  group.add(doorSign);

  // --- posters ---------------------------------------------------------------
  // Unlit so all three read at exactly the same brightness wherever they
  // hang, and so none of them drifts over the bloom threshold and glows.
  // Back-wall rhythm: lockers | READ | mirror | BE KIND | shelf.
  // All four gaps match; the mirror stays on x = 0.
  // One poster, on the left wall: the "READ!" poster from the portfolio cover, in its slate-blue frame.
  {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.68), new THREE.MeshBasicMaterial({ map: readPosterTexture() }));
    p.position.set(-width / 2 + 0.15, 2.75, 2.2);
    p.rotation.y = Math.PI / 2;
    group.add(p);
    const frame = new THREE.Mesh(roundFrame(1.52, 1.94, 0.13, 0.12, 0.07), toon(0x7ba0cc, 0.6));
    frame.position.z = -0.03;
    frame.castShadow = true;
    p.add(frame);
  }

  // (wall clock is added after the lockers, see below)

  /** Soft contact shadow under a prop. */
  function ground(x, z, w, d, strength = 0.27) {
    const m = contactShadow(w, d, strength);
    m.position.x = x;
    m.position.z = z;
    group.add(m);
  }

  const props = []; // small movable-looking things (see mirror.hideSlivers)

  // --- furniture --------------------------------------------------------------
  // Both desks sit on the right so the centre lane (x = 0) is the reading
  // path and the left side stays clear for the summoned mirror.
  // Desks (and their chairs) are parked behind the camera's reach, out of the
  // frame, so the lane view carries only the board, lockers, shelves and toys.
  const deskSpots = [
    [-6.6, 6.3, 0.5], [6.6, 6.3, -0.5],
  ];
  deskSpots.forEach(([x, z, ry]) => {
    const desk = makeDesk();
    desk.position.set(x, 0, z);
    desk.rotation.y = ry;
    desk.visible = false; // parked out of the room's walkable area and out of every camera view
    group.add(desk);
  });

  // Bookshelves flanking the reading corner (right-back).
  // Everything along the back wall is a little larger than life, so it reads at
  // the size it has in the portfolio pictures from the lane camera.
  const PROP = 1.18;
  const shelfW = 2.45;
  const shelfX = 7.35; // clear of the board from the first step of the lane
  const shelf1 = makeBookshelf(shelfW, 2.25);
  shelf1.position.set(shelfX, 0, backZ + 0.44);
  shelf1.scale.setScalar(PROP);
  group.add(shelf1);
  addCollider(shelfX, backZ + 0.44, shelfW * PROP + 0.1, 0.85);
  ground(shelfX, backZ + 0.8, shelfW * PROP + 0.7, 0.9);

  // Lockers along the left-back wall.
  const lockerCount = 4;
  const lockerPitch = 0.765 * PROP;
  const lockerHalf = 0.39 * PROP;
  const lockerSpan = (lockerCount - 1) * lockerPitch + lockerHalf * 2;
  const lockerRight = -5.95;
  const lockerGroupX = lockerRight - lockerSpan + lockerHalf;
  const lockers = makeLockers(lockerCount);
  lockers.scale.setScalar(PROP);
  lockers.position.set(lockerGroupX, 0, backZ + 0.44);
  group.add(lockers);
  addCollider(lockerGroupX + (lockerCount - 1) * lockerPitch / 2, backZ + 0.44, lockerSpan + 0.1, 0.85);
  ground(lockerGroupX + ((lockerCount - 1) * lockerPitch) / 2, backZ + 0.8, lockerSpan + 0.7, 0.9);

  // Coral wall clock above the lockers: cream face, two plum hands in a soft "V".
  {
    const clock = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.036, 16, 64), toon(0xf4776a, 0.55));
    const faceC = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.03, 48), toon(0xfbecd8, 0.8));
    faceC.rotation.x = Math.PI / 2;
    faceC.material.emissive = new THREE.Color(0xfbecd8);
    faceC.material.emissiveIntensity = 0.3;
    rim.position.z = 0.03;
    clock.add(rim, faceC);
    const handMat = toon(0x6a4f9a, 0.6);
    [[-1, 0.17], [1, 0.2]].forEach(([side, len]) => {
      const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, len, 6, 12), handMat);
      const a = side * 0.9;
      hand.rotation.z = -a;
      hand.position.set(Math.sin(a) * (len / 2 + 0.01), Math.cos(a) * (len / 2 + 0.01) - 0.06, 0.045);
      clock.add(hand);
    });
    clock.position.set(lockerRight - 0.12, 3.95, backZ + 0.09);
    clock.scale.setScalar(PROP);
    clock.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(clock);
  }

  // A potted plant right beside the lockers.
  {
    const plant = makePlant();
    plant.position.set(lockerRight + 0.5, 0, backZ + 0.75);
    plant.scale.setScalar(PROP);
    ground(lockerRight + 0.5, backZ + 0.75, 0.95, 0.8);
    group.add(plant);
    addCollider(lockerRight + 0.5, backZ + 0.62, 0.5, 0.5);
  }

  // Plants in corners. The two front ones sit just past the walkable edge so
  // they frame the shot as soft, out-of-focus foreground.
  [[-width / 2 + 0.9, 5.1], [width / 2 - 0.9, 5.1]].forEach(([x, z]) => {
    const plant = makePlant();
    plant.position.set(x, 0, z);
    group.add(plant);
    props.push(plant);
    addCollider(x, z, 0.5, 0.5);
  });

  // Reading path: a runner rug down the middle of the room. The lane starts
  // near the front and ends just short of the mirror on the back wall.
  const LANE_START_Z = 3.0;
  const LANE_END_Z = -3.6;
  const rug = makeRunner(1.4, LANE_START_Z - LANE_END_Z + 5.2);
  rug.position.set(0, 0.012, (LANE_START_Z + LANE_END_Z) / 2 + 2.0);
  group.add(rug);

  // Toys, placed as in the portfolio pictures: a three-block stack on the
  // left near the lockers, a ball on the right.
  {
    const stack = new THREE.Group();
    group.add(stack);
    props.push(stack);
    const B = 0.62;
    const bx = -4.65; // beside the board, clear of where the big mirror lands (x −3.4)
    const bz = 0.2;
    [[0xf4817f, 0.02, B * 1.5, 0.0, 0.1], [0x7fb4d6, -B * 0.545, B / 2, 0.02, -0.05], [0xf8c650, B * 0.545, B / 2, -0.03, 0.05]].forEach(([c, dx, y, dz, ry]) => {
      const toy = new THREE.Mesh(new RoundedBoxGeometry(B, B, B, 7, 0.095), toon(c, 0.6));
      toy.position.set(bx + dx, y, bz + dz);
      toy.rotation.y = ry;
      toy.castShadow = true;
      toy.receiveShadow = true;
      stack.add(toy);
    });
    ground(bx, bz, B * 2.9, B * 1.9, 0.29);
    stack.add(group.children[group.children.length - 1]); // its contact shadow goes with it
    addCollider(bx, bz, B * 2.2, B * 1.2);
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 48, 36), toon(0xf4807c, 0.55));
  ball.position.set(4.45, 0.4, 0.1);
  ground(4.45, 0.1, 0.85, 0.75, 0.29);
  ball.castShadow = true;
  group.add(ball);
  addCollider(4.45, 0.1, 0.8, 0.8);

  // The mirror's glass opens onto a space behind it where the reflection stands.
  // Real things in the room that happen to stand there must never show through
  // the glass, so they are not drawn where the glass is on screen (stencil 1).
  props.forEach((o) => o.traverse((m) => {
    if (!m.isMesh) return;
    Object.assign(m.material, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
  }));

  scene.add(group);

  // --- lighting: warm, soft, child-friendly ----------------------------------
  // Light recipe measured from the portfolio pictures: a strong warm ambient
  // (shadows stay light and warm: floor in shadow = 0.83/0.76/0.69 of lit floor)
  // plus a cooler, weaker sun, so the two add up to near-white on lit surfaces.
  const ambient = new THREE.AmbientLight(0xffeddb, 0.77);
  scene.add(ambient);
  const hemi = new THREE.HemisphereLight(0xffeddb, 0xdabca2, 1.2);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xd6edff, 2.3);
  sun.position.set(7.5, 10, 2.35);
  sun.castShadow = true;
  const liteMode = new URLSearchParams(location.search).get('lite') === '1';
  sun.shadow.mapSize.set(liteMode ? 1536 : 3072, liteMode ? 1536 : 3072);
  sun.shadow.camera.left = -10.4;
  sun.shadow.camera.right = 10.4;
  sun.shadow.camera.top = 10.4;
  sun.shadow.camera.bottom = -10.4;
  sun.shadow.camera.far = 32;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // Shadowless fill from the camera side: faces turned toward the viewer
  // (Quinn's back, locker doors, the board frame) are as bright as top faces,
  // which is what gives the portfolio pictures their flat, even clay look.
  const frontFill = new THREE.DirectionalLight(0xfff1e0, 1.3);
  frontFill.position.set(0, 4.0, 14);
  frontFill.target.position.set(0, 1.5, 0);
  scene.add(frontFill, frontFill.target);

  const warmFill = new THREE.PointLight(0xffe6c4, 2, 16, 1.8);
  warmFill.position.set(-2.4, 3.8, 2);
  scene.add(warmFill);

  return {
    group,
    props,
    colliders,
    bounds: {
      minX: -width / 2 + 0.6,
      maxX: width / 2 - 0.6,
      minZ: backZ + 0.6,
      maxZ: WALK_MAX_Z,
    },
    // Key story locations consumed by main.js / flow.js
    spots: {
      // The child starts by the door and walks a few steps to the lens.
      avatarStart: new THREE.Vector3(-2.6, 0, 3.1),
      laneStart: new THREE.Vector3(0, 0, LANE_START_Z),
      laneEndZ: LANE_END_Z,
      // Mirror unit rests just in front of the back wall so its dark inner
      // "mirror space" never crosses the wall plane.
      mirrorHome: new THREE.Vector3(0, 0, backZ + 1.25),
      // When summoned it lands on the child's left, turned to face them.
      mirrorSummonOffset: { x: -3.4, z: 0.2, rotY: Math.PI / 2 },
    },
    lights: { warmFill, sun, hemi, ambient, frontFill },
    roomSize: ROOM,
  };
}
