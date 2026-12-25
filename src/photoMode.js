import * as THREE from 'three';
import { clay, rbox } from './clay.js';

/**
 * Dev-only photo mode (?photo=1): a clean composition reference for the
 * portfolio cover. Stages the moment right after the mirror is summoned at
 * sentence 3 — board pushed three steps, mirror popped out of the board's
 * nest and standing beside it, Quinn turned to look at it — with every HUD
 * element hidden, an empty glass and an empty board face.
 *
 * Photo-only staging (never in the game): the mirror lands ~2 m ahead of
 * Quinn at 75% size, turned ~12° from the camera toward him; the board, at
 * 85%, swings about its nest end onto a 45° diagonal toward the viewer
 * (&swing=<degrees>), a small gap right of the mirror, its bottom-left
 * corner showing the empty nest as a shallow socket; a plant stands left of
 * the mirror and two blocks and a ball sit by the board's wheel. The camera
 * sits on the board side of Quinn: the only side where Quinn reads
 * lower-left and the board right.
 *
 * Keys (Shift = fine steps):
 *   A / D  ← →   orbit around the aim point
 *   W / S  ↑ ↓   dolly in / out
 *   Q / E        lower / raise the camera
 *   R / F        aim higher / lower
 *   Z / X        narrower / wider lens
 *   G            glass: dusk (active mirror) / cream (idle mirror)
 *   1            reset the framing
 *   C            log the current pose
 *   P            save a 2:3 screenshot at 2× pixel ratio → cover/<shot>.png
 *                (&shot=<name>, default blockout-v4)
 */

const SENTENCE = 3;
const ASPECT = 2 / 3;
const SAVE_PIXEL_RATIO = 2;
const SHOT_NAME = new URLSearchParams(location.search).get('shot') || 'blockout-v4';

const deg = THREE.MathUtils.degToRad;

// Staging relative to Quinn's feet, in the room's axes (Quinn looks toward -X).
// The mirror stands ~2 m ahead of Quinn, its glass turned ~12° from the
// camera toward him (83° here; 90° would face +X).
const MIRROR_SPOT = { x: -1.97, z: -0.35, rotY: deg(83.1), scale: 0.75 };
// Quinn's head turns toward the mirror's right half so his cheek and ear edge
// show; much further and he looks past the glass.
const HEAD_TURN = -0.45;
const BOARD_SWING = deg(Number(new URLSearchParams(location.search).get('swing')) || 45);
const BOARD_SCALE = 0.85;
const BOARD_GAP = 0.15; // mirror's right edge → board's nest end
// Negative: the nest end stands just behind the glass plane, so perspective
// keeps the nest inside the 2:3 frame next to a mirror this large.
const BOARD_FORWARD = -0.2;
// Decorative props: [original x, z] → new offset from Quinn's feet, or hidden.
const PROP_MOVES = [
  { from: [-6.85, 5.1], to: [-2.33, 1.35] }, // front-left plant → left of the mirror
  { from: [5.3, -2.5], to: [-1.33, -1.74], block: true }, // coral block, by the board's wheel
  { from: [6.1, -1.4], to: [-1.12, -2.03], block: true }, // blue block
  { from: [6.0, -0.3], to: [-0.94, -1.64] }, // pink ball
  { from: [5.5, -3.4], hide: true }, // yellow block
];

/** Empty mirror socket on the board face: a shallow well with a thin wooden rim. */
function makeEmptyNest({ width, height }) {
  const g = new THREE.Group();
  const rim = 0.045;
  const wood = clay(0xb07548, 0.62);
  [
    [width, rim, 0, (height - rim) / 2],
    [width, rim, 0, -(height - rim) / 2],
    [rim, height - rim * 2, -(width - rim) / 2, 0],
    [rim, height - rim * 2, (width - rim) / 2, 0],
  ].forEach(([w, h, x, y]) => {
    const bar = new THREE.Mesh(rbox(w, h, 0.05), wood);
    bar.position.set(x, y, 0.025);
    bar.castShadow = true;
    g.add(bar);
  });
  const innerW = width - rim * 2;
  const innerH = height - rim * 2;
  const well = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), new THREE.MeshBasicMaterial({ color: 0xe8dcc8 }));
  well.position.z = 0.003;
  g.add(well);
  const shade = new THREE.MeshBasicMaterial({ color: 0xd8c8ae });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(innerW, 0.035), shade);
  top.position.set(0, innerH / 2 - 0.0175, 0.005);
  g.add(top);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(0.035, innerH - 0.035), shade);
  left.position.set(-innerW / 2 + 0.0175, -0.0175, 0.005);
  g.add(left);
  return g;
}

function stageBoard(board, mirror) {
  board.rotation.set(0, 0, 0);
  board.updateMatrixWorld(true);
  board.scale.setScalar(1);
  board.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(board);
  const halfW = board.position.x - box.min.x;
  board.scale.setScalar(BOARD_SCALE);

  const g = mirror.group;
  const up = new THREE.Vector3(0, 1, 0);
  const across = new THREE.Vector3(1, 0, 0).applyAxisAngle(up, g.rotation.y);
  const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(up, g.rotation.y);
  const mirrorHalf = (mirror.width / 2 + 0.2) * g.scale.x;
  const pivot = g.position.clone()
    .addScaledVector(across, mirrorHalf + BOARD_GAP)
    .addScaledVector(normal, BOARD_FORWARD)
    .setY(0);
  board.rotation.y = BOARD_SWING;
  const toLeftEnd = new THREE.Vector3(-halfW * BOARD_SCALE, 0, 0).applyAxisAngle(up, BOARD_SWING);
  board.position.set(pivot.x - toLeftEnd.x, 0, pivot.z - toLeftEnd.z);

  const nest = makeEmptyNest({ width: 0.78, height: 0.88 });
  nest.position.set(-halfW + 0.65, 1.235 + 0.14 + 0.44, 0.04);
  board.add(nest);
  return nest;
}

/** Move decorative props (matched by their room position) to new spots near Quinn. */
function moveProps(group, feet) {
  for (const { from, to, hide, block } of PROP_MOVES) {
    const prop = group.children.find((o) => Math.abs(o.position.x - from[0]) < 0.05 && Math.abs(o.position.z - from[1]) < 0.05);
    if (!prop) continue;
    if (hide) {
      prop.visible = false;
      continue;
    }
    prop.position.set(feet.x + to[0], prop.position.y, feet.z + to[1]);
    // The game's 0.24 m toy blocks are rounded almost into balls; square them up.
    if (block) prop.geometry = rbox(0.24, 0.24, 0.24, 0.035);
  }
}

// Camera pose relative to Quinn's feet: 2.4 m behind his right shoulder, just
// above his head, tilted down so the ceiling stays out of frame.
const DEFAULT_POSE = { yaw: 0.04, dist: 7.9, height: 2.05, aimY: -0.56, aimX: -5.28, aimZ: -0.74, fov: 68 };

export async function startPhotoMode({ camera, renderer, postfx, avatar, controls, mirror, lane, school }) {
  const style = document.createElement('style');
  style.textContent = `
    body.photo-mode > *:not(#app) { display: none !important; }
    body.photo-mode #app { display: flex; align-items: center; justify-content: center; }
  `;
  document.head.appendChild(style);
  document.body.classList.add('photo-mode');

  // Game keys (E, P, W…) must not start the story underneath the photo.
  controls.setInputCaptured(true);
  controls.setMovementEnabled(false);

  function layout() {
    let h = window.innerHeight;
    let w = Math.round(h * ASPECT);
    if (w > window.innerWidth) {
      w = window.innerWidth;
      h = Math.round(w / ASPECT);
    }
    renderer.setSize(w, h);
    postfx.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  layout();
  window.addEventListener('resize', layout);

  // --- stage the moment ------------------------------------------------------
  const start = school.spots.laneStart;
  avatar.root.position.set(start.x, 0, start.z);
  avatar.root.rotation.y = Math.PI;
  avatar.setCarrying(true);
  await lane.pushTo(SENTENCE, avatar.root, { duration: 0.01 });

  const feet = avatar.root.position.clone();
  const spot = { x: feet.x + MIRROR_SPOT.x, z: feet.z + MIRROR_SPOT.z, rotY: MIRROR_SPOT.rotY };
  avatar.root.rotation.y = Math.atan2(spot.x - feet.x, spot.z - feet.z);
  mirror.group.visible = true;
  mirror.setReflectionVisible(false);
  await mirror.summonTo(spot);
  mirror.group.rotation.x = 0;
  mirror.group.rotation.z = 0;
  mirror.group.scale.setScalar(MIRROR_SPOT.scale);
  avatar.headGroup.rotation.y = HEAD_TURN;
  stageBoard(lane.board, mirror);
  moveProps(school.group, feet);

  let dusk = true;
  mirror.setPOV(dusk, 0);
  mirror.setReflectionVisible(false);

  // --- camera rig --------------------------------------------------------------
  const pose = { ...DEFAULT_POSE };
  const aim = new THREE.Vector3();
  await controls.pushCameraTo(camera.position.clone(), feet.clone().setY(1), 0.01);

  function applyPose() {
    aim.set(feet.x + pose.aimX, pose.aimY, feet.z + pose.aimZ);
    camera.position.set(
      aim.x + Math.cos(pose.yaw) * pose.dist,
      pose.height,
      aim.z + Math.sin(pose.yaw) * pose.dist
    );
    camera.up.set(0, 1, 0);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(aim);
  }
  applyPose();

  function describe() {
    const r = (n) => Math.round(n * 1000) / 1000;
    return {
      pose: Object.fromEntries(Object.entries(pose).map(([k, v]) => [k, r(v)])),
      camera: camera.position.toArray().map(r),
      aim: aim.toArray().map(r),
    };
  }

  async function save() {
    const prevRatio = renderer.getPixelRatio();
    const size = renderer.getSize(new THREE.Vector2());
    renderer.setPixelRatio(SAVE_PIXEL_RATIO);
    postfx.composer.setPixelRatio(SAVE_PIXEL_RATIO);
    postfx.setSize(size.x, size.y);
    postfx.composer.render();
    const blob = await new Promise((resolve) => renderer.domElement.toBlob(resolve, 'image/png'));
    renderer.setPixelRatio(prevRatio);
    postfx.composer.setPixelRatio(prevRatio);
    postfx.setSize(size.x, size.y);
    const name = encodeURIComponent(SHOT_NAME);
    const res = await fetch(`/__photo/save?name=${name}`, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: blob });
    const out = await res.json();
    console.info('[photo] saved', out, describe());
    return out;
  }

  const KEYS = {
    KeyA: (s) => { pose.yaw -= 0.03 * s; },
    ArrowLeft: (s) => { pose.yaw -= 0.03 * s; },
    KeyD: (s) => { pose.yaw += 0.03 * s; },
    ArrowRight: (s) => { pose.yaw += 0.03 * s; },
    KeyW: (s) => { pose.dist = Math.max(0.8, pose.dist - 0.12 * s); },
    ArrowUp: (s) => { pose.dist = Math.max(0.8, pose.dist - 0.12 * s); },
    KeyS: (s) => { pose.dist += 0.12 * s; },
    ArrowDown: (s) => { pose.dist += 0.12 * s; },
    KeyQ: (s) => { pose.height = Math.max(0.3, pose.height - 0.06 * s); },
    KeyE: (s) => { pose.height += 0.06 * s; },
    KeyR: (s) => { pose.aimY += 0.05 * s; },
    KeyF: (s) => { pose.aimY -= 0.05 * s; },
    KeyZ: (s) => { pose.fov = Math.max(15, pose.fov - 1 * s); },
    KeyX: (s) => { pose.fov = Math.min(90, pose.fov + 1 * s); },
  };

  document.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.25 : 1;
    if (KEYS[e.code]) {
      e.preventDefault();
      KEYS[e.code](step);
      applyPose();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Digit1') {
      Object.assign(pose, DEFAULT_POSE);
      applyPose();
    } else if (e.code === 'KeyG') {
      dusk = !dusk;
      mirror.setPOV(dusk, 0.4);
      mirror.setReflectionVisible(false);
    } else if (e.code === 'KeyC') {
      console.info('[photo] pose', describe());
    } else if (e.code === 'KeyP') {
      save();
    }
  });

  const api = {
    save,
    describe,
    setPose(p) { Object.assign(pose, p); applyPose(); },
    ready: true,
  };
  window.__QL_PHOTO__ = api;
  return api;
}
