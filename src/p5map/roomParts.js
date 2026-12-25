import * as THREE from 'three';
import { clay, rbox } from '../clay.js';

/**
 * Small cartoon school room (PRD §6): warm lighting, rounded proportions,
 * soft toy-like materials. Decorative only — no E prompts on any of it.
 * Returns walkable bounds, static colliders, and key story locations.
 */

// The room is deliberately longer than the walkable area: the camera rig
// lives inside the extra front stretch (backZ..frontZ), so every pixel of
// the frame is filled by floor / walls / ceiling instead of sky-coloured
// background. Story geometry hangs off backZ, so its layout is unchanged.
const _ROOM_UNUSED = { width: 15.5, depth: 16, height: 5.2, backZ: -6, frontZ: 10 };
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
  return canvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#d9a86b';
    ctx.fillRect(0, 0, s, s);
    const plank = s / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#d3a163' : '#deae72';
      ctx.fillRect(0, i * plank, s, plank - 2);
      ctx.fillStyle = 'rgba(120, 80, 40, 0.12)';
      ctx.fillRect(0, i * plank + plank - 2, s, 2);
      // subtle grain
      ctx.strokeStyle = 'rgba(150, 100, 50, 0.05)';
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        const y = i * plank + Math.random() * plank;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.3, y + 4, s * 0.6, y - 4, s, y);
        ctx.stroke();
      }
    }
  }, 6, 4.5);
}

function posterTexture(title, emoji, bg) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);
    // Warm off-white rather than pure white: keeps the unlit poster clearly
    // readable without pushing it into the bloom pass.
    ctx.fillStyle = '#f4eee1';
    ctx.fillRect(12, 12, s - 24, s - 24);
    ctx.font = '90px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(emoji, s / 2, s * 0.55);
    ctx.fillStyle = '#4a4a5a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(title, s / 2, s * 0.82);
  });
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

function makeBookshelf(width = 2.2, height = 2.2) {
  const depth = 0.56;
  const thick = 0.09;
  const g = new THREE.Group();
  const wood = toon(0xa8724c, 0.7);
  const dark = toon(0x6a4028, 0.92);

  const back = new THREE.Mesh(rbox(width - 0.02, height - 0.02, 0.06), dark);
  back.position.set(0, height / 2, -depth / 2 + 0.03);
  g.add(back);

  const sideGeo = rbox(thick, height, depth);
  const left = new THREE.Mesh(sideGeo, wood);
  left.position.set(-width / 2 + thick / 2, height / 2, 0);
  const right = new THREE.Mesh(sideGeo, wood);
  right.position.set(width / 2 - thick / 2, height / 2, 0);
  g.add(left, right);

  const capGeo = rbox(width, thick, depth);
  const top = new THREE.Mesh(capGeo, wood);
  top.position.set(0, height - thick / 2, 0);
  const bot = new THREE.Mesh(capGeo, wood);
  bot.position.set(0, thick / 2, 0);
  g.add(top, bot);

  const innerW = width - thick * 2;
  const rows = 3;
  const cavity = height - thick * 2;
  const rowH = cavity / rows;
  for (let row = 1; row < rows; row++) {
    const board = new THREE.Mesh(rbox(innerW, 0.055, depth - 0.04), wood);
    board.position.set(0, thick + row * rowH, 0.01);
    g.add(board);
  }

  const shelfColors = [0xf3777f, 0x76b9e6, 0xf5c451, 0x8fce7a, 0xb894e0, 0xf19b60, 0xe8d9a0];
  for (let row = 0; row < rows; row++) {
    const shelfY = thick + row * rowH + 0.03;
    let x = -innerW / 2 + 0.04;
    const end = innerW / 2 - 0.04;
    while (x < end - 0.08) {
      const bw = 0.08 + Math.random() * 0.07;
      const bh = rowH - 0.16 - Math.random() * 0.1;
      const bd = 0.28 + Math.random() * 0.16;
      const book = new THREE.Mesh(
        rbox(bw, bh, bd),
        toon(shelfColors[Math.floor(Math.random() * shelfColors.length)], 0.62)
      );
      const jut = 0.08 + Math.random() * 0.08;
      book.position.set(x + bw / 2, shelfY + bh / 2, -depth / 2 + 0.1 + bd / 2 + jut);
      book.rotation.z = (Math.random() - 0.5) * 0.05;
      g.add(book);
      x += bw + 0.018;
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function makeLockers(count = 5) {
  const g = new THREE.Group();
  const colors = [0x76b9e6, 0x8fce7a, 0xf5c451, 0xf3777f, 0xb894e0];
  for (let i = 0; i < count; i++) {
    const locker = new THREE.Mesh(rbox(0.62, 1.7, 0.5), toon(colors[i % colors.length], 0.55));
    locker.position.set(i * 0.66, 0.85, 0);
    g.add(locker);
    const vent = new THREE.Mesh(rbox(0.4, 0.06, 0.02), toon(0xffffff, 0.4));
    vent.position.set(i * 0.66, 1.35, 0.26);
    g.add(vent);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), toon(0xfff3dd, 0.3));
    handle.position.set(i * 0.66 + 0.2, 0.9, 0.26);
    g.add(handle);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function makePlant() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.3, 12), toon(0xd97f5f, 0.7));
  pot.position.y = 0.15;
  g.add(pot);
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), toon(0x67b45e, 0.8));
    const a = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.14, 0.45 + Math.random() * 0.25, Math.sin(a) * 0.14);
    leaf.scale.set(0.8, 1.4, 0.8);
    g.add(leaf);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

/**
 * Long runner rug down the middle of the room — the reading path. Soft
 * stripes across it mark the push steps without shouting "level grid".
 */
function makeRunner(width = 2.4, length = 7.6) {
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(256, (ctx, s) => {
        ctx.fillStyle = '#f3c48f';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#eeb377';
        ctx.fillRect(0, 0, s, 14);
        ctx.fillRect(0, s - 14, s, 14);
        ctx.fillStyle = 'rgba(233, 131, 138, 0.55)';
        ctx.fillRect(0, s * 0.5 - 6, s, 12);
        ctx.fillStyle = 'rgba(184, 148, 224, 0.35)';
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(s * 0.18 + i * s * 0.13, s * 0.5, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }, 1, 6),
      roughness: 0.95,
    })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.012;
  rug.receiveShadow = true;
  return rug;
}

export { canvasTexture, woodFloorTexture, posterTexture, windowTexture, makeDesk, makeBookshelf, makeLockers, makePlant, makeRunner, toon };
