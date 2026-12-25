import * as THREE from 'three';
import gsap from 'gsap';
import { clay, contactShadow } from './clay.js';
import { quinnMeshes } from './quinnMesh.js';
import { faceZ, faceNormal } from './quinnParts.js';

/**
 * Quinn — vinyl-toy avatar built 1:1 from the character sheet: big round head
 * (~40% of height), plum bowl cut with a fringe swept from a parting on
 * Quinn's left, low-set oval eyes, thick brows, button nose, lilac hoodie worn
 * as one garment (hood, rolled neck, sleeves, ribbed hem), dark-teal shorts,
 * bare legs, chunky cream high-tops with a coral pentagon on the outer side.
 *
 * The soft forms are sculpted as continuous clay in quinnParts.js (baked into
 * quinnMesh.js); this file assembles them into a rig and animates it.
 *
 * Animation states: idle, walk, carry-idle, carry-walk — carrying pins both
 * arms forward so the stone reads as held firmly against the chest (PRD §8).
 *
 * Coordinates: root origin is on the floor between the feet, Quinn faces +Z.
 * Total height ≈ 1.66 (hair top).
 */
const PALETTE = {
  skin: 0xf4b674,
  hair: 0x5f507c,
  hoodie: 0xb286c6,
  shorts: 0x4d6a74,
  shoe: 0xfbe9cb,
  badge: 0xf08a72,
  gold: 0xf7e3b4,
  eye: 0x1a1724,
  mouth: 0x7c4436,
};

const HIP_Y = 0.5; // hoodie hem / hip pivot — upper body bends here
const HEAD_Y = 1.31; // head centre

export function createCartoonCharacter({ grounded = false } = {}) {
  const root = new THREE.Group();
  root.name = 'Quinn';
  const parts = quinnMeshes();
  // The shadow map draws a coarse, invisible copy of each sculpted part instead
  // of the fine one: same silhouette on the floor for a tenth of the triangles.
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const part = (name, material) => {
    const m = new THREE.Mesh(parts[name], material);
    m.userData.fine = true;
    if (grounded) {
      const s = new THREE.Mesh(parts[`${name}_shadow`], shadowOnly);
      s.userData.noAO = true;
      m.add(s);
    }
    return m;
  };

  const mat = (color, roughness = 0.72, extra = {}) => clay(color, roughness, { vertexColors: true, ...extra });
  const plain = (color, roughness = 0.72, extra = {}) => clay(color, roughness, extra);

  const skin = mat(PALETTE.skin, 0.66);
  const hair = mat(PALETTE.hair, 0.78, { sheen: 0.4, sheenColor: new THREE.Color(0x9a8cb8) });
  const hoodie = mat(PALETTE.hoodie, 0.78, { sheen: 0.5, sheenColor: new THREE.Color(0xf3dcff) });
  const shorts = mat(PALETTE.shorts, 0.85, { sheen: 0.2 });
  const shoe = mat(PALETTE.shoe, 0.66);
  const browMat = plain(0x352a47, 0.78);
  const badge = plain(PALETTE.badge, 0.6);
  const gold = plain(PALETTE.gold, 0.5, { emissive: 0x4a3a20, emissiveIntensity: 0.25 });

  // Upper body bends at the hips (pick-up / place) and bobs while walking.
  const bob = new THREE.Group();
  bob.position.y = HIP_Y;
  root.add(bob);
  const up = (y) => y - HIP_Y; // world-landmark → bob-local Y

  // --- hoodie: one garment ----------------------------------------------------
  const torso = part('hoodie', hoodie);
  torso.position.y = -HIP_Y;
  bob.add(torso);

  // Interlocking rings on Quinn's left chest (QuietLens mark)
  const logo = new THREE.Group();
  logo.position.set(0.088, up(0.775), 0.162);
  logo.rotation.set(-0.16, 0.34, 0);
  const ringGeo = new THREE.TorusGeometry(0.036, 0.0048, 8, 36);
  [-1, 1].forEach((s) => {
    const ring = new THREE.Mesh(ringGeo, gold);
    ring.position.x = s * 0.0235;
    logo.add(ring);
  });
  bob.add(logo);

  // --- head -------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.y = up(HEAD_Y);
  bob.add(headGroup);
  headGroup.add(part('skin', skin), part('hair', hair));

  const Z = new THREE.Vector3(0, 0, 1);
  /** Lay a small feature on the face at (x, y), facing outward. */
  const onFace = (obj, x, y, lift = 0) => {
    const n = faceNormal(x, y);
    obj.position.set(x, y, faceZ(x, y)).addScaledVector(n, lift);
    obj.quaternion.setFromUnitVectors(Z, n);
    headGroup.add(obj);
    return obj;
  };
  /** A soft tapering stroke that hugs the face through the given points. */
  const stroke = (pts, r, material, taper = 0.55) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, faceZ(x, y) + r * 0.25)));
    const seg = 28, ring = 10;
    const geo = new THREE.TubeGeometry(curve, seg, r, ring, false);
    const pos = geo.attributes.position;
    const c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const k = Math.sqrt(Math.max(1 - Math.pow(Math.abs(2 * t - 1), 6), 0.0001)) * (taper + (1 - taper) * Math.sin(Math.PI * t));
      curve.getPointAt(t, c);
      for (let j = 0; j <= ring; j++) {
        const q = i * (ring + 1) + j;
        v.fromBufferAttribute(pos, q).sub(c).multiplyScalar(k).add(c);
        pos.setXYZ(q, v.x, v.y, v.z);
      }
    }
    const m = new THREE.Mesh(geo, material);
    headGroup.add(m);
    return m;
  };

  const eyeMat = new THREE.MeshPhysicalMaterial({ color: PALETTE.eye, roughness: 0.22, clearcoat: 0.6 });
  const hiMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyeGeo = new THREE.SphereGeometry(0.037, 24, 18);
  const hiGeo = new THREE.SphereGeometry(0.0072, 10, 8);
  [-1, 1].forEach((s) => {
    onFace(new THREE.Mesh(eyeGeo, eyeMat), s * 0.118, -0.108, -0.006).scale.set(0.86, 1.3, 0.5);
    onFace(new THREE.Mesh(hiGeo, hiMat), s * 0.118 + 0.012, -0.09, 0.0105);
    // brows: short thick arcs, just clear of the fringe
    stroke([[s * 0.08, -0.018], [s * 0.114, 0.0], [s * 0.156, -0.016]], 0.0165, browMat, 0.7);
  });
  // small warm smile
  stroke([[-0.048, -0.216], [-0.025, -0.232], [0, -0.237], [0.025, -0.232], [0.048, -0.216]], 0.0052, plain(PALETTE.mouth, 0.6), 0.75);

  // --- sleeves + hands ----------------------------------------------------------
  const SHOULDER_X = 0.205;
  const SHOULDER_Y = up(0.868);
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * SHOULDER_X, SHOULDER_Y, 0);
    pivot.add(part('sleeve', hoodie), part(side < 0 ? 'handL' : 'handR', skin));
    return pivot;
  }
  const shoulderL = makeArm(-1);
  const shoulderR = makeArm(1);
  bob.add(shoulderL, shoulderR);

  const REST_Z_L = -0.4; // arms hang a little away from the body, as on the sheet
  const REST_Z_R = 0.4;
  shoulderL.rotation.z = REST_Z_L;
  shoulderR.rotation.z = REST_Z_R;

  // --- shorts, legs, shoes --------------------------------------------------------
  // The hip block spans both legs; each leg (shorts leg + shin + shoe) swings from its hip.
  const hipBlock = part('hip', shorts);
  root.add(hipBlock);
  const LEG_X = 0.121;
  const shinGeo = new THREE.CylinderGeometry(0.076, 0.072, 0.2, 28);
  const pentGeo = new THREE.CylinderGeometry(0.04, 0.042, 0.012, 5);
  pentGeo.rotateX(Math.PI / 2);
  const skinPlain = plain(PALETTE.skin, 0.66);

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * LEG_X, HIP_Y, 0);
    hip.add(part('shortLeg', shorts));
    const shin = new THREE.Mesh(shinGeo, skinPlain);
    shin.position.set(0, 0.26 - HIP_Y, -0.03);
    hip.add(shin);
    const foot = new THREE.Group();
    foot.position.y = -HIP_Y;
    foot.rotation.y = side * 0.13; // toes turned out a little
    foot.add(part('shoe', shoe));
    // coral pentagon on the outer side
    const pent = new THREE.Mesh(pentGeo, badge);
    pent.position.set(side * 0.106, 0.105, -0.03);
    pent.rotation.set(0, (side * Math.PI) / 2, 0);
    foot.add(pent);
    hip.add(foot);
    return { hip, foot };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  root.add(legL.hip, legR.hip);

  if (grounded) {
    const foot = contactShadow(1.0, 0.8, 0.29);
    root.add(foot);
  }

  // Fixed chest attachment for the carried stone (PRD §8, §15)
  const carryPoint = new THREE.Group();
  carryPoint.position.set(0, up(0.95), 0.5);
  bob.add(carryPoint);

  root.traverse((obj) => {
    if (obj.isMesh && obj.name !== 'contactShadow') {
      obj.castShadow = !obj.userData.fine;
      obj.receiveShadow = false;
    }
  });

  let walkPhase = 0;
  let carrying = false;

  function setCarrying(on) {
    carrying = on;
    const targets = on
      ? { lx: -1.5, lz: 0.34, rx: -1.5, rz: -0.34 }
      : { lx: 0, lz: REST_Z_L, rx: 0, rz: REST_Z_R };
    gsap.to(shoulderL.rotation, { x: targets.lx, z: targets.lz, duration: 0.35, ease: 'power2.out' });
    gsap.to(shoulderR.rotation, { x: targets.rx, z: targets.rz, duration: 0.35, ease: 'power2.out' });
  }

  /** Short bend/reach for pick-up and placement (PRD §8.2, ~0.6–1.2s). */
  function playBend(duration = 0.7) {
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(bob.rotation, { x: 0.55, duration: duration * 0.45, ease: 'power2.out' });
      tl.to(bob.rotation, { x: 0, duration: duration * 0.55, ease: 'power2.inOut' });
    });
  }

  function updateAnimation(dt, speed) {
    const moving = speed > 0.15;
    if (moving) walkPhase += dt * (7 + speed * 2);
    else walkPhase *= 0.85;

    const swing = moving ? Math.sin(walkPhase) * (carrying ? 0.4 : 0.55) : 0;
    legL.hip.rotation.x = swing;
    legR.hip.rotation.x = -swing;
    // Feet flex a touch against the stride
    legL.foot.rotation.x = -swing * 0.25;
    legR.foot.rotation.x = swing * 0.25;

    if (!carrying) {
      shoulderL.rotation.x = -swing * 0.7;
      shoulderR.rotation.x = swing * 0.7;
    }

    const t = performance.now() * 0.001;
    const bobAmount = moving ? Math.abs(Math.sin(walkPhase)) * (carrying ? 0.02 : 0.03) : 0;
    const idleBreath = moving ? 0 : Math.sin(t * 1.6) * 0.008;
    bob.position.y = HIP_Y + bobAmount + idleBreath;
    // Subtle head life: tiny idle tilt, slight nod cadence while walking
    headGroup.rotation.z = moving ? 0 : Math.sin(t * 0.9) * 0.025;
    headGroup.rotation.x = moving ? Math.sin(walkPhase * 2) * 0.02 : 0;
  }

  return {
    root,
    bob,
    headGroup,
    carryPoint,
    setCarrying,
    playBend,
    updateAnimation,
    headHeight: 1.66,
    get carrying() { return carrying; },
  };
}
