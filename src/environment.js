import * as THREE from 'three';
import { clay } from './clay.js';
import { sculpt, smin } from './sculpt.js';
import gsap from 'gsap';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The classroom answers the child's picks (2026-09-22 review, point 6):
 *   positive → sunlight warms, a sunbeam pours in, flowers sprout along the rug;
 *   negative → the room dims and cools a little, a soft cloud hovers over the
 *              child — it reflects the feeling, it never punishes;
 *   encourage → the cloud thins out and the sun peeks back.
 * A single mood value (−1 … 1) eases the lights every frame.
 */

const toon = (color, rough = 0.8) => clay(color, rough);
const PETALS = [0xf6cf57, 0xd2aef0, 0xf58d84, 0xfffaf0, 0x86bfe8, 0xf9b3cc];

/** One tall toy flower (portfolio style): slim stem, two leaves, a flat head of petals. One mesh. */
const flowerMat = clay(0xffffff, 0.62, { vertexColors: true });
function makeFlower(color) {
  const parts = [];
  const add = (geo, hex) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const c = new THREE.Color(hex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g);
  };
  const M = new THREE.Matrix4();
  const green = 0x6cb350, leafGreen = 0x86c95f;
  const H = 0.5;
  const stem = new THREE.CapsuleGeometry(0.0165, H - 0.02, 4, 12);
  stem.translate(0, H / 2, 0);
  add(stem, green);
  [[1, 0.17], [-1, 0.27]].forEach(([s, y]) => {
    const leaf = new THREE.SphereGeometry(1, 16, 12);
    leaf.applyMatrix4(M.compose(
      new THREE.Vector3(s * 0.062, y + 0.03, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * 0.55)),
      new THREE.Vector3(0.068, 0.02, 0.034)
    ));
    add(leaf, leafGreen);
  });
  // the head leans a little toward the viewer
  const tilt = new THREE.Matrix4().makeRotationX(0.42);
  tilt.setPosition(0, H, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(1, 16, 12);
    petal.applyMatrix4(M.compose(
      new THREE.Vector3(Math.cos(a) * 0.072, 0, Math.sin(a) * 0.072),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)),
      new THREE.Vector3(0.052, 0.017, 0.034)
    ));
    petal.applyMatrix4(tilt);
    add(petal, color);
  }
  const eye = new THREE.SphereGeometry(1, 18, 14);
  eye.applyMatrix4(M.makeScale(0.038, 0.026, 0.038)).applyMatrix4(tilt);
  add(eye, color === 0xf6cf57 ? 0xf59a4a : 0xffcf4d);
  const mesh = new THREE.Mesh(mergeGeometries(parts), flowerMat);
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

function makeCloud() {
  const g = new THREE.Group();
  // one soft lump, sculpted like the rest of the toys (no visible overlaps)
  const mat = clay(0xc9c5d8, 0.8, { transparent: true, opacity: 0, vertexColors: true });
  const puffs = [[0, 0, 0, 0.24], [0.24, -0.05, 0.02, 0.18], [-0.24, -0.06, 0, 0.17], [0.1, 0.13, -0.04, 0.17], [-0.12, 0.1, 0.05, 0.15]];
  const geo = sculpt((x, y, z) => {
    let d = 1;
    for (const [px, py, pz, r] of puffs) d = smin(d, Math.hypot(x - px, y - py, z - pz) - r, 0.06);
    return Math.max(d, -(y + 0.17)); // flat underside
  }, { min: [-0.5, -0.24, -0.32], max: [0.5, 0.38, 0.32], cell: 0.026, ao: 0.7 });
  const puff = new THREE.Mesh(geo, mat);
  puff.userData.noAO = true;
  g.add(puff);
  g.scale.setScalar(0.85);
  // A few slow drops — a rainy mood, not a storm.
  const dropMat = new THREE.MeshBasicMaterial({ color: 0x8fb4e8, transparent: true, opacity: 0 });
  const drops = [];
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.05, 2, 6), dropMat);
    d.position.set((i / 5 - 0.5) * 0.5, -0.2, ((i * 37) % 7) / 7 * 0.2 - 0.1);
    d.userData.phase = i * 0.37;
    g.add(d);
    drops.push(d);
  }
  return { group: g, mat, dropMat, drops };
}

export function createEnvironment(scene, { school, avatar, laneStartZ = 3, pushStep = 0.825, ahead = 0.95 }) {
  const { sun, hemi, warmFill } = school.lights;
  const base = {
    sun: sun.intensity,
    hemi: hemi.intensity,
    warm: warmFill.intensity,
    sunColor: sun.color.clone(),
    warmColor: warmFill.color.clone(),
  };
  const warmSun = new THREE.Color(0xffe0a0);
  const coolSun = new THREE.Color(0xc8d4ec);

  let mood = 0;
  let moodTarget = 0;
  let t = 0;

  // Sunbeam from the right-hand windows onto the reading lane.
  const paneTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.filter = 'blur(6px)';
    x.fillStyle = '#fff';
    [[18, 18], [140, 18], [18, 140], [140, 140]].forEach(([px, py]) => {
      x.beginPath();
      x.roundRect(px, py, 98, 98, 10);
      x.fill();
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const beamMat = new THREE.MeshBasicMaterial({
    map: paneTex,
    color: 0xfff1b8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  // One window on the wall, so ONE patch of light: a soft four-pane cross on the
  // floor to the right of the rug. It fades out completely between good moments
  // and comes back level with Quinn, so it is always where the child is reading.
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.6), beamMat);
  beam.position.set(3.1, 0.03, 0);
  beam.rotation.set(-Math.PI / 2, 0, 0.32);
  scene.add(beam);

  // Flowers line both edges of the rug, as in the portfolio. The board rolls
  // over them (its wheels run at x ±1.7) and each pair stands halfway between
  // two board stops, so the word wall never rises through one.
  const spots = [];
  const steps = Math.ceil((laneStartZ + 4.6) / pushStep);
  for (let k = -1; k < steps; k++) {
    const z = laneStartZ - ahead + 0.14 - (k - 0.5) * pushStep;
    [-1, 1].forEach((side) => {
      const j = ((k * 7 + side * 3) % 5) * 0.014;
      spots.push({ x: side * (1.05 + Math.abs(j)), z: z + side * 0.11 });
      if (pushStep > 0.6) spots.push({ x: side * (1.36 - Math.abs(j) * 0.5), z: z - side * 0.11 });
    });
  }
  const flowers = [];
  let bloomed = 0;

  function sprout(n) {
    // the next ones to open are always beside the child, where they are seen
    const from = avatar.root.position.z - 0.45;
    const next = spots
      .filter((p) => !p.used)
      .sort((a, b) => Math.abs(a.z - from) - Math.abs(b.z - from))
      .slice(0, n);
    next.forEach((p, k) => {
      p.used = true;
      const f = makeFlower(PETALS[bloomed % PETALS.length]);
      bloomed++;
      f.position.set(p.x, 0, p.z);
      f.scale.setScalar(0.001);
      scene.add(f);
      flowers.push(f);
      const s = 0.9 + ((bloomed * 17) % 10) / 30;
      gsap.to(f.scale, { x: s, y: s, z: s, duration: 0.9, delay: k * 0.18, ease: 'back.out(2.2)' });
    });
  }

  const cloud = makeCloud();
  cloud.group.visible = false;
  scene.add(cloud.group);
  let cloudOn = false;

  function setCloud(on) {
    cloudOn = on;
    if (on) cloud.group.visible = true;
    gsap.to(cloud.mat, { opacity: on ? 0.96 : 0, duration: 1.4, onComplete: () => { if (!cloudOn) cloud.group.visible = false; } });
    gsap.to(cloud.dropMat, { opacity: on ? 0.7 : 0, duration: 1.4 });
  }

  function pulseBeam(level, hold = 3.5) {
    gsap.killTweensOf(beamMat);
    if (beamMat.opacity < 0.02) beam.position.z = avatar.root.position.z - 1.0;
    gsap.to(beamMat, { opacity: Math.min(0.55, level * 2.6), duration: 1.2, ease: 'sine.out' });
    gsap.to(beamMat, { opacity: 0, duration: 2.2, delay: hold, ease: 'sine.inOut' });
  }

  return {
    /** Resting light levels the mood multiplies; the tune panel edits these. */
    base,
    /** A good moment. Strength 1 = sentence check-in, 2 = word conquered. */
    positive({ strength = 1 } = {}) {
      moodTarget = Math.min(1, Math.max(moodTarget, 0) + 0.3 * strength);
      setCloud(false);
      pulseBeam(0.12 + 0.05 * strength);
      sprout(strength >= 2 ? 4 : 2);
    },
    negative() {
      moodTarget = Math.max(-0.7, Math.min(moodTarget, 0) - 0.5);
      setCloud(true);
    },
    encourage() {
      moodTarget = Math.max(moodTarget, 0.15);
      setCloud(false);
      pulseBeam(0.09, 2.5);
      sprout(1);
    },
    celebrate() {
      moodTarget = 1;
      setCloud(false);
      pulseBeam(0.2, 6);
      sprout(8);
    },
    /** A fresh classroom: no flowers, no cloud, plain daylight. */
    reset() {
      flowers.forEach((f) => { gsap.killTweensOf(f.scale); scene.remove(f); f.children[0].geometry.dispose(); });
      flowers.length = 0;
      bloomed = 0;
      spots.forEach((p) => { p.used = false; });
      mood = moodTarget = 0;
      setCloud(false);
      gsap.killTweensOf(beamMat);
      beamMat.opacity = 0;
    },
    update(dt) {
      t += dt;
      mood += (moodTarget - mood) * Math.min(1, dt * 0.9);
      const m = mood;
      sun.intensity = base.sun * (1 + 0.32 * m);
      hemi.intensity = base.hemi * (1 + 0.18 * m);
      warmFill.intensity = base.warm * (1 + 0.6 * Math.max(0, m) - 0.25 * Math.max(0, -m));
      sun.color.copy(base.sunColor).lerp(m >= 0 ? warmSun : coolSun, Math.abs(m) * 0.6);
      if (cloud.group.visible) {
        // beside Quinn, below the sentence, so it never hides a word
        cloud.group.position.set(avatar.root.position.x - 0.92, 1.2 + Math.sin(t * 1.2) * 0.05, avatar.root.position.z);
        cloud.drops.forEach((d) => {
          const f = (t * 0.9 + d.userData.phase) % 1;
          d.position.y = -0.18 - f * 0.9;
          d.scale.setScalar(1 - f * 0.6);
        });
      }
      flowers.forEach((f, i) => { f.rotation.z = Math.sin(t * 1.4 + i) * 0.05; });
    },
    get mood() { return mood; },
    get flowerCount() { return flowers.length; },
  };
}
