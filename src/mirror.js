import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clay, contactShadow } from './clay.js';
import gsap from 'gsap';
import { createCartoonCharacter } from './character.js';
import { CONFIG } from './config.js';

/**
 * The Emotion Mirror. It nests in the reading whiteboard's bottom-left
 * corner (small scale) until the child presses P — then it pops out, grows,
 * and the camera pushes into the glass (3rd → 1st person). Afterwards it
 * shrinks back into the nest.
 *
 * Everything positional is computed in the mirror's local frame so the
 * reflection, clip planes and text anchors stay correct at any spot/rotation.
 */
export function createEmotionMirror(scene, homePosition, { nestScale = 0.22 } = {}) {
  const group = new THREE.Group();
  group.position.copy(homePosition);
  group.scale.setScalar(nestScale);
  // At rest the mirror does not exist in the scene: it only appears (popping
  // out of the board's corner) when summoned, and vanishes again once tucked back.
  group.visible = false;
  let shown = false; // popped out of the nest and in the scene
  let home = {
    x: homePosition.x,
    y: homePosition.y || 0,
    z: homePosition.z,
    rotY: 0,
    scale: nestScale,
  };

  // Tall and narrow like the portfolio cover mirror (was 3.0 wide).
  const W = 2.3;
  const H = 3.3;
  const BASE = 0.42; // glass bottom edge above the floor: room for the thick lower rail and the feet
  const cy = H / 2 + BASE;
  const OVERLAP = 0.07;
  const GLASS_Z = -0.05;
  const WELL_BACK = -1.15;

  const wood = clay(0xd4a363, 0.6);
  const innerX = W / 2 - OVERLAP; // half-width of the visible glass
  const T = H + BASE; // top edge of the glass rectangle

  // The frame is ONE thick rounded piece, as on the portfolio cover: broad
  // shoulders that flow in an ogee up to the crown, round lower corners and an
  // arched opening, with a stepped inner lip round the glass.
  /** Outline of the glass opening grown by g. */
  const opening = (P, g) => {
    const x = innerX + g, y0 = BASE + 0.05 - g, y1 = T - 0.05 + g;
    const rb = 0.3 + g, rx = 0.82 + g * 0.6, ry = 0.62 + g * 0.6;
    P.moveTo(-x + rb, y0);
    P.lineTo(x - rb, y0);
    P.absarc(x - rb, y0 + rb, rb, -Math.PI / 2, 0, false);
    P.lineTo(x, y1 - ry);
    P.bezierCurveTo(x, y1 - ry * 0.42, x - rx * 0.4, y1 - 0.06, x - rx, y1 - 0.02);
    P.quadraticCurveTo(0, y1 + 0.025, -x + rx, y1 - 0.02);
    P.bezierCurveTo(-x + rx * 0.4, y1 - 0.06, -x, y1 - ry * 0.42, -x, y1 - ry);
    P.lineTo(-x, y0 + rb);
    P.absarc(-x + rb, y0 + rb, rb, Math.PI, Math.PI * 1.5, false);
    return P;
  };
  /** Outline of the whole mirror, pulled in by g. */
  const outline = (P, g) => {
    const x = 1.43 - g, y0 = 0.1 + g, rb = 0.36 - g * 0.5;
    P.moveTo(-x + rb, y0);
    P.lineTo(x - rb, y0);
    P.absarc(x - rb, y0 + rb, rb, -Math.PI / 2, 0, false);
    P.lineTo(x, T - 0.5);
    P.bezierCurveTo(x, T - 0.1 - g, x - 0.24, T + 0.12 - g, 0.88, T + 0.24 - g);
    P.bezierCurveTo(0.62, T + 0.35 - g, 0.52, T + 0.7 - g, 0, T + 0.7 - g);
    P.bezierCurveTo(-0.52, T + 0.7 - g, -0.62, T + 0.35 - g, -0.88, T + 0.24 - g);
    P.bezierCurveTo(-x + 0.24, T + 0.12 - g, -x, T - 0.1 - g, -x, T - 0.5);
    P.lineTo(-x, y0 + rb);
    P.absarc(-x + rb, y0 + rb, rb, Math.PI, Math.PI * 1.5, false);
    return P;
  };
  // A path that ends exactly where it began would double that point, and the
  // bevel folds into a crease there.
  const clean = (path) => {
    const q = path.getPoints(28).filter((v, k, all) => k === 0 || v.distanceTo(all[k - 1]) > 1e-3);
    if (q[0].distanceTo(q[q.length - 1]) < 1e-3) q.pop();
    return q;
  };
  const slab = (outer, hole, z0, z1, b, segs = 6) => {
    const shape = new THREE.Shape(clean(outer));
    shape.holes.push(new THREE.Path(clean(hole)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: z1 - z0 - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: segs, curveSegments: 28,
    });
    geo.translate(0, 0, z0 + b);
    return toCreasedNormals(geo, 0.6); // round bevels shade as one smooth surface
  };
  const FRONT = 0.2; // front face of the frame
  const frame = new THREE.Mesh(slab(outline(new THREE.Shape(), 0.07), opening(new THREE.Path(), 0.15), -0.06, FRONT, 0.07), wood);
  group.add(frame);
  // inner lip: one step down toward the glass
  const lip = new THREE.Mesh(slab(opening(new THREE.Shape(), 0.12), opening(new THREE.Path(), 0.03), GLASS_Z, 0.1, 0.03, 4), clay(0xcd9a5a, 0.62));
  group.add(lip);

  // three faceted gold gems in the crown
  {
// Each facet has its own fixed gold, the same on all three, as painted on the
    // cover (lit from the upper left): room light would tint every gem differently.
    const gem = new THREE.MeshBasicMaterial({ vertexColors: true });
    const gemGeo = new THREE.OctahedronGeometry(1, 0).toNonIndexed();
    {
      const p = gemGeo.attributes.position;
      const col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i += 3) {
        const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2);
        const y = p.getY(i) + p.getY(i + 1) + p.getY(i + 2);
        const c = new THREE.Color(y > 0 ? (x < 0 ? 0xffe27a : 0xf6c945) : (x < 0 ? 0xdca42c : 0xb67d1c));
        for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
      }
      gemGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    [[-0.4, 0.27, 0.115, 0.145], [0, 0.31, 0.18, 0.235], [0.4, 0.27, 0.115, 0.145]].forEach(([gx, gy, gw, gh]) => {
      const d = new THREE.Mesh(gemGeo, gem);
      d.name = 'gem'; // no cast shadow: the tips would draw dark notches on the lip
      d.scale.set(gw, gh, 0.09);
      d.position.set(gx, T + gy, FRONT - 0.005);
      group.add(d);
    });
  }

  const ground = contactShadow(3.4, 1.0, 0.29);
  group.add(ground);

  // two small rounded block feet
  const footMat = clay(0xc9954f, 0.62);
  [-1, 1].forEach((s) => {
    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.24, 0.52, 6, 0.1), footMat);
    foot.position.set(s * 1.0, 0.115, 0.05);
    group.add(foot);
  });

  // One flat, unlit plum for every inner face and no ambient occlusion on them
  // (see the AO cap below): the well keeps its depth for the reflection, but it
  // reads as a flat pane of glass, not as a box.
  // The well is a portal: its inner faces (and the reflection standing in it)
  // are drawn only where the glass opening is on screen (stencil = 1). From
  // outside, the mirror is therefore a thin framed pane like the cover's, not
  // a deep box, while the reflection still has room to stand "inside".
  const PORTAL = {
    stencilWrite: true, // three.js: this switches the stencil test on
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  };
  const wellMat = new THREE.MeshBasicMaterial({ color: 0x6c5871, ...PORTAL });
  const portalMask = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
    })
  );
  portalMask.position.set(0, cy, GLASS_Z + 0.001);
  portalMask.renderOrder = -10; // marks the opening before anything inside is drawn
  portalMask.userData.noAO = true;
  group.add(portalMask);
  const wellD = -GLASS_Z - WELL_BACK;
  const wellBack = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wellMat);
  wellBack.position.set(0, cy, WELL_BACK);
  group.add(wellBack);
  const wellFloor = new THREE.Mesh(new THREE.PlaneGeometry(W, wellD), wellMat);
  wellFloor.rotation.x = -Math.PI / 2;
  wellFloor.position.set(0, BASE, GLASS_Z - wellD / 2);
  group.add(wellFloor);
  const wellCeil = new THREE.Mesh(new THREE.PlaneGeometry(W, wellD), wellMat);
  wellCeil.rotation.x = Math.PI / 2;
  wellCeil.position.set(0, T, GLASS_Z - wellD / 2);
  group.add(wellCeil);
  const wellL = new THREE.Mesh(new THREE.PlaneGeometry(wellD, H), wellMat);
  wellL.rotation.y = Math.PI / 2;
  wellL.position.set(-W / 2, cy, GLASS_Z - wellD / 2);
  group.add(wellL);
  const wellR = wellL.clone();
  wellR.position.x = W / 2;
  wellR.rotation.y = -Math.PI / 2;
  group.add(wellR);
  const wellFaces = [wellBack, wellFloor, wellCeil, wellL, wellR];
  wellFaces.forEach((m) => { m.userData.noAO = true; });
  // Thin solid back behind the glass (the deep well is only visible through the opening).
  // …and it is skipped inside the opening, where the portal's inner faces are drawn instead.
  const shellMat = clay(0xc4965a, 0.7, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
  const shell = new THREE.Group();
  const SD = 0.14; // a thin back, flush with the frame
  const shellBox = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline(new THREE.Shape(), 0.05), { depth: SD - 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 24 }),
    shellMat
  );
  shellBox.position.set(0, 0, GLASS_Z - 0.004 - SD + 0.03);
  shell.add(shellBox);
  group.add(shell);

  const wellLight = new THREE.PointLight(0xfff3e4, 1.15, 2.6, 2);
  wellLight.position.set(0, cy, -0.45);
  group.add(wellLight);

  // Seen only by the ambient-occlusion pass: a flat lid over the well, so AO
  // draws no dark corners inside it.
  const aoCap = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0x6c5871 }));
  aoCap.position.set(0, cy, GLASS_Z + 0.002);
  aoCap.visible = false;
  aoCap.userData.aoOnly = true;
  group.add(aoCap);

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({
      color: 0xf2f6f8,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
    })
  );
  glass.position.set(0, cy, GLASS_Z);
  glass.renderOrder = 2;
  group.add(glass);

  const reflection = createCartoonCharacter();
  const REFLECTION_FAR = 0.72;
  const REFLECTION_NEAR = 1.42;
  // Sit higher in the well so POV framing centres Quinn (not feet-at-bottom).
  const REFLECTION_Y_IDLE = 0.64;
  const REFLECTION_Y_POV = 0.81;
  reflection.root.scale.setScalar(REFLECTION_FAR);
  reflection.root.position.set(0, REFLECTION_Y_IDLE, -0.58);
  reflection.root.rotation.y = 0;
  reflection.root.visible = false;
  let reflectionForcedHidden = false;
  group.add(reflection.root);

  const clipLocals = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), W / 2 - 0.04),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), W / 2 - 0.04),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.04 - (BASE - 0.16)),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), T - 0.08),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), -GLASS_Z - 0.02),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -WELL_BACK - 0.04),
  ];
  const clipPlanes = clipLocals.map((p) => p.clone());
  function updateClipPlanes() {
    group.updateWorldMatrix(true, false);
    clipLocals.forEach((local, i) => {
      clipPlanes[i].copy(local).applyMatrix4(group.matrixWorld);
    });
  }
  updateClipPlanes();
  reflection.root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
      o.material = o.material.clone();
      o.material.clippingPlanes = clipPlanes;
      Object.assign(o.material, PORTAL);
      o.userData.noAO = true;
      o.material.clipShadows = true;
      if (o.material.emissive && o.material.color) {
        o.material.emissive.copy(o.material.color).multiplyScalar(0.12);
        o.material.emissiveIntensity = 0.35;
      }
    }
  });

  const reflectionIds = new Set();
  reflection.root.traverse((o) => { if (o.isMesh) reflectionIds.add(o.id); });
  group.traverse((o) => {
    if (o.isMesh && o !== glass && o !== aoCap && o !== portalMask && o.name !== 'gem' && o.name !== 'contactShadow' && !wellFaces.includes(o) && !reflectionIds.has(o.id)) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });

  scene.add(group);

  // Solid footprint for walking collisions — moved whenever the mirror moves.
  const collider = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, disabled: false };
  function updateCollider() {
    const s = group.scale.x;
    // Nesting keeps a tiny footprint so the tucked mirror doesn't block the lane.
    if (s < 0.4) {
      collider.disabled = true;
      collider.minX = group.position.x;
      collider.maxX = group.position.x;
      collider.minZ = group.position.z;
      collider.maxZ = group.position.z;
      return;
    }
    collider.disabled = false;
    const halfW = (W / 2 + 0.4) * s;
    const halfD = 0.9 * s;
    const c = Math.abs(Math.cos(group.rotation.y));
    const sAbs = Math.abs(Math.sin(group.rotation.y));
    const ex = halfW * c + halfD * sAbs;
    const ez = halfW * sAbs + halfD * c;
    collider.minX = group.position.x - ex;
    collider.maxX = group.position.x + ex;
    collider.minZ = group.position.z - ez;
    collider.maxZ = group.position.z + ez;
  }
  updateCollider();

  const scaleState = { enlargeMul: 1 };
  let forceReflection = false;
  let travelling = false;
  let summoned = false;

  /**
   * First-person mirror view: the well deepens to a dusk tone so light
   * particles and text read clearly on it (proposal §3.3 "readable in the
   * dark mirror space"), and the reflection steps back a little to leave the
   * upper glass free for the particle text.
   */
  // Deeper dusk so white particle text stays high-contrast.
  const WELL_CREAM = new THREE.Color(0x73607a); // the glass is plum at rest too, as in the portfolio
  const WELL_DUSK = new THREE.Color(0x6c5871);
  function setPOV(on, duration = 1.8) {
    forceReflection = on;
    gsap.to(scaleState, { enlargeMul: on ? 0.9 : 1, duration, ease: 'power2.inOut' });
    const c = on ? WELL_DUSK : WELL_CREAM;
    gsap.to(wellMat.color, { r: c.r, g: c.g, b: c.b, duration, ease: 'power2.inOut' });
    gsap.to(wellLight, { intensity: on ? 1.35 : 1.15, duration });
    gsap.to(reflection.root.position, {
      y: on ? REFLECTION_Y_POV : REFLECTION_Y_IDLE,
      duration,
      ease: 'power2.inOut',
    });
  }

  function setReflectionVisible(on) {
    reflectionForcedHidden = !on;
    if (!on) reflection.root.visible = false;
  }

  const localTmp = new THREE.Vector3();
  function toLocal(worldPos) {
    return group.worldToLocal(localTmp.copy(worldPos));
  }

  function isInReflectionZone(pos) {
    const l = toLocal(pos);
    return Math.abs(l.x) <= W * 0.62 && l.z > 0.35 && l.z < 8.0;
  }

  function distanceScale(pos) {
    const l = toLocal(pos);
    const dist = Math.hypot(l.x, l.z);
    const t = THREE.MathUtils.smoothstep(dist, 1.5, 7.0);
    return THREE.MathUtils.lerp(REFLECTION_NEAR, REFLECTION_FAR, t);
  }

  function sync(avatar, dt, speed) {
    updateClipPlanes();
    const inView = !reflectionForcedHidden && !travelling && (forceReflection || isInReflectionZone(avatar.root.position));
    reflection.root.visible = inView;
    if (!inView) return;

    const s = distanceScale(avatar.root.position) * scaleState.enlargeMul;
    reflection.root.scale.setScalar(s);

    reflection.updateAnimation(dt, speed);
    const l = toLocal(avatar.root.position);
    const targetX = THREE.MathUtils.clamp(l.x * 0.55, -(W / 2 - 0.2), W / 2 - 0.2);
    if (summoned) reflection.root.position.x = 0;
    else reflection.root.position.x += (targetX - reflection.root.position.x) * Math.min(1, 6 * dt);
    const localYaw = avatar.root.rotation.y - group.rotation.y;
    const mirroredYaw = Math.PI - localYaw;
    let d = mirroredYaw - reflection.root.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    reflection.root.rotation.y += d * Math.min(1, 5 * dt);
  }

  /** Glide + optional scale (nest ↔ full size). */
  function glideTo({ x, z, y = 0, rotY = 0, scale = 1 }, duration = 1.15) {
    travelling = true;
    collider.disabled = true;
    const dur = CONFIG.reducedMotion ? Math.min(duration, 0.4) : duration;
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onUpdate: updateCollider,
        onComplete: () => {
          travelling = false;
          collider.disabled = false;
          updateCollider();
          resolve();
        },
      });
      const lift = Math.max(0.55, y + 0.35);
      tl.to(group.position, { y: lift, duration: dur * 0.28, ease: 'power2.out' }, 0);
      tl.to(group.position, { x, duration: dur * 0.75, ease: 'power2.inOut' }, dur * 0.12);
      // It swings about a metre towards the child on the way, so that its frame
      // never cuts through the word wall while it turns.
      const z0 = group.position.z;
      const swing = { t: 0 };
      const late = scale < 0.5 ? 1 : 1.6;
      tl.to(swing, {
        t: 1,
        duration: dur * 0.75,
        ease: 'power2.inOut',
        onUpdate: () => { group.position.z = z0 + (z - z0) * swing.t + Math.sin(Math.PI * Math.pow(swing.t, late)); },
      }, dur * 0.12);
      tl.to(group.rotation, { y: rotY, duration: dur * 0.7, ease: 'power2.inOut' }, dur * 0.18);
      tl.to(group.scale, { x: scale, y: scale, z: scale, duration: dur * 0.7, ease: 'power2.inOut' }, dur * 0.1);
      tl.to(group.position, { y, duration: dur * 0.32, ease: scale < 0.5 ? 'power2.inOut' : 'bounce.out' }, dur * 0.7);
      tl.fromTo(group.rotation, { z: 0 }, { z: 0.06, duration: dur * 0.28, yoyo: true, repeat: 1, ease: 'sine.inOut' }, dur * 0.12);
      tl.set(group.rotation, { z: 0 });
    });
  }

  function setHome(pose) {
    home = { ...home, ...pose };
  }

  /** Pop out of the board's corner (scale 0 → nest size) before travelling. */
  function popOut() {
    group.position.set(home.x, home.y ?? 0, home.z);
    group.rotation.y = home.rotY ?? 0;
    group.scale.setScalar(0.001);
    group.visible = true;
    shown = true;
    const dur = CONFIG.reducedMotion ? 0.01 : 0.32;
    return new Promise((resolve) => {
      gsap.to(group.scale, { x: nestScale, y: nestScale, z: nestScale, duration: dur, ease: 'back.out(2.2)', onComplete: resolve });
    });
  }

  /** Shrink into the board's corner, then remove from the scene. */
  function popIn() {
    const dur = CONFIG.reducedMotion ? 0.01 : 0.22;
    return new Promise((resolve) => {
      gsap.to(group.scale, {
        x: 0.001, y: 0.001, z: 0.001, duration: dur, ease: 'power2.in',
        onComplete: () => {
          group.visible = false;
          shown = false;
          group.scale.setScalar(nestScale);
          resolve();
        },
      });
    });
  }

  async function summonTo({ x, z, rotY }) {
    summoned = true;
    if (!shown) await popOut();
    group.visible = true;
    await glideTo({ x, z, y: 0, rotY, scale: 1 }, 2.4);
  }

  async function dismiss(pose) {
    summoned = false;
    const target = pose || home;
    await glideTo({
      x: target.x,
      y: target.y ?? 0,
      z: target.z,
      rotY: target.rotY ?? 0,
      scale: target.scale ?? nestScale,
    }, 2.1);
    await popIn();
  }

  /** Gone at once, as before the first summon. */
  function reset() {
    [group.position, group.rotation, group.scale].forEach((o) => gsap.killTweensOf(o));
    summoned = shown = travelling = false;
    group.visible = false;
    group.scale.setScalar(nestScale);
    group.rotation.set(0, 0, 0);
    reflectionForcedHidden = false;
    setPOV(false, 0.01);
    updateCollider();
  }

  const worldPos = (local) => group.localToWorld(local.clone());

  /** Camera pose that looks straight at the glass — no pitch, no keystone. */
  function povAnchor() {
    // a touch higher and further back than the glass needs, so the crown and its
    // three gems stay in view, as on the portfolio cover
    const y = cy + 0.16;
    return {
      position: worldPos(new THREE.Vector3(0, y, 3.6)),
      lookAt: worldPos(new THREE.Vector3(0, y, GLASS_Z)),
    };
  }

  /**
   * Props that would only show as a thin sliver beside the frame look like a
   * mistake: leave them out while the camera is at the glass. Returns an undo.
   */
  function hideSlivers(camera, props) {
    camera.updateMatrixWorld(true);
    const spanX = (box) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 8; i++) {
        const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
        lo = Math.min(lo, v.x); hi = Math.max(hi, v.x);
      }
      return [lo, hi];
    };
    const [ml, mr] = spanX(new THREE.Box3().setFromObject(frame));
    const hidden = props.filter((o) => {
      const [l, r] = spanX(new THREE.Box3().setFromObject(o));
      const shown = Math.max(0, Math.min(r, ml) - l) + Math.max(0, r - Math.max(l, mr));
      return shown > 0 && shown < (r - l) * 0.6;
    });
    hidden.forEach((o) => { o.visible = false; });
    return () => hidden.forEach((o) => { o.visible = true; });
  }

  /** Glass corners in world space (for projecting the DOM overlay onto the glass). */
  function glassCorners() {
    return [
      worldPos(new THREE.Vector3(-W / 2, BASE, GLASS_Z)),
      worldPos(new THREE.Vector3(W / 2, BASE, GLASS_Z)),
      worldPos(new THREE.Vector3(W / 2, T, GLASS_Z)),
      worldPos(new THREE.Vector3(-W / 2, T, GLASS_Z)),
    ];
  }

  /**
   * Place text points (mirror-local x/y around 0) in the upper part of the
   * glass, just in front of the glass plane, so particle text always sits on
   * the mirror space and never clips the frame.
   */
  function placeText(localPoints, { y = 2.81 } = {}) {
    return localPoints.map((p) => worldPos(new THREE.Vector3(p.x, y + p.y, 0.12)));
  }

  return {
    group,
    reflection,
    collider,
    setPOV,
    setReflectionVisible,
    setHome,
    sync,
    summonTo,
    dismiss,
    povAnchor,
    reset,
    hideSlivers,
    glassCorners,
    /** Stencil settings for anything that lives inside the mirror (its particles). */
    portalStencil: PORTAL,
    placeText,
    getReflectionChest() {
      return reflection.root.localToWorld(new THREE.Vector3(0, 0.55, 0));
    },
    getReflectionHeadTop() {
      return reflection.root.localToWorld(new THREE.Vector3(0, 1.62, 0));
    },
    getReflectionRingBand() {
      const lo = new THREE.Vector3(0, 0.16, 0);
      const hi = new THREE.Vector3(0, 0.95, 0);
      reflection.root.localToWorld(lo);
      reflection.root.localToWorld(hi);
      return { yMin: lo.y, yMax: hi.y, scale: reflection.root.scale.y };
    },
    isInReflectionZone,
    get interactPoint() { return worldPos(new THREE.Vector3(0, 0, 2.3)); },
    get summoned() { return summoned; },
    get travelling() { return travelling; },
    width: W,
    height: H,
  };
}
