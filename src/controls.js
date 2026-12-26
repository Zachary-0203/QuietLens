import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG } from './config.js';
import { shiftLens } from './lensShift.js';

/**
 * Keyboard-only avatar controls + locked-angle cinematic camera.
 * Rotation never changes while walking (no lookAt chase). The camera
 * dollies in/out from a room-centered aim so the whole classroom stays
 * in frame and the child walks through the shot — like the samsy.ninja
 * reference. Circle-vs-AABB collision against furniture/walls (PRD §13).
 */
export function createControls(camera, avatarRoot, bounds, roomSize) {
  const move = { forward: false, back: false, left: false, right: false };
  const velocity = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const AVATAR_RADIUS = 0.38;
  const DAMPING = 11;

  let movementEnabled = false;
  let carrying = false;
  let cameraFollow = true;
  // Lane mode (reading): free walking is off, W / E both mean "push".
  let laneMode = false;
  // While the mirror UI owns the keyboard (menus, typing) ignore everything.
  let inputCaptured = false;
  const colliders = []; // {minX, maxX, minZ, maxZ}

  const eListeners = [];
  const pListeners = [];
  const pushListeners = [];

  const midX = (bounds.minX + bounds.maxX) * 0.5;
  const midZ = (bounds.minZ + bounds.maxZ) * 0.5;
  const spanX = Math.max(0.001, bounds.maxX - bounds.minX);
  const spanZ = Math.max(0.001, bounds.maxZ - bounds.minZ);

  // The rig must never leave the room, or the frame fills with the wall it is
  // standing behind (and the sky-coloured void above it).
  const cage = roomSize
    ? {
        minX: -roomSize.width / 2 + 1.0,
        maxX: roomSize.width / 2 - 1.0,
        minZ: roomSize.backZ + 1.2,
        maxZ: roomSize.frontZ - 1.0,
        minY: 1.3,
        maxY: roomSize.height - 0.8,
      }
    : null;

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const lockedQuat = new THREE.Quaternion();
  const lookDir = new THREE.Vector3();
  const slideLens = shiftLens(camera);
  const focusSmoothed = new THREE.Vector3(midX, CONFIG.camLookHeight, midZ);
  const destFocus = new THREE.Vector3();
  const destPos = new THREE.Vector3();
  const chestPos = new THREE.Vector3();
  let destDist = CONFIG.camMaxDistance;
  let distSmoothed = CONFIG.camMaxDistance;
  let focusDistance = CONFIG.camMaxDistance;
  let focusTarget = null; // optional world point for DOF (mirror glass, etc.)
  let camTween = null;

  function onKeyDown(event) {
    if (inputCaptured) return;
    switch (event.code) {
      case 'KeyW': case 'ArrowUp':
        if (laneMode) {
          if (!event.repeat) pushListeners.forEach((fn) => fn());
        } else {
          move.forward = true;
        }
        break;
      case 'KeyS': case 'ArrowDown': if (!laneMode) move.back = true; break;
      case 'KeyA': case 'ArrowLeft': if (!laneMode) move.left = true; break;
      case 'KeyD': case 'ArrowRight': if (!laneMode) move.right = true; break;
      case 'KeyE':
        if (!event.repeat) eListeners.forEach((fn) => fn());
        break;
      case 'KeyP':
        if (!event.repeat) pListeners.forEach((fn) => fn());
        break;
    }
  }
  function onKeyUp(event) {
    if (inputCaptured) return;
    switch (event.code) {
      case 'KeyW': case 'ArrowUp': move.forward = false; break;
      case 'KeyS': case 'ArrowDown': move.back = false; break;
      case 'KeyA': case 'ArrowLeft': move.left = false; break;
      case 'KeyD': case 'ArrowRight': move.right = false; break;
    }
  }
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);

  function resolveCollisions(pos) {
    for (const box of colliders) {
      if (box.disabled) continue;
      // Closest point on AABB to the avatar's center.
      const cx = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < AVATAR_RADIUS * AVATAR_RADIUS) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = AVATAR_RADIUS - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          // Center inside the box: push out along the smallest penetration axis.
          const left = pos.x - box.minX;
          const rightP = box.maxX - pos.x;
          const near = pos.z - box.minZ;
          const far = box.maxZ - pos.z;
          const m = Math.min(left, rightP, near, far);
          if (m === left) pos.x = box.minX - AVATAR_RADIUS;
          else if (m === rightP) pos.x = box.maxX + AVATAR_RADIUS;
          else if (m === near) pos.z = box.minZ - AVATAR_RADIUS;
          else pos.z = box.maxZ + AVATAR_RADIUS;
        }
      }
    }
  }

  function applyLockedAim() {
    euler.set(CONFIG.camPitch, CONFIG.camYaw, 0, 'YXZ');
    lockedQuat.setFromEuler(euler);
    lookDir.set(0, 0, -1).applyQuaternion(lockedQuat);
    euler.set(0, CONFIG.camYaw, 0, 'YXZ');
    lockedQuat.setFromEuler(euler);
    camera.quaternion.copy(lockedQuat);
  }

  function poseFor(avatarPos) {
    destFocus.set(
      midX + (avatarPos.x - midX) * CONFIG.camLateralFollow,
      CONFIG.camLookHeight,
      midZ + (avatarPos.z - midZ) * CONFIG.camDepthFollow
    );

    const depthT = THREE.MathUtils.clamp((bounds.maxZ - avatarPos.z) / spanZ, 0, 1);
    const sideT = Math.abs(avatarPos.x - midX) / (spanX * 0.5);
    destDist = THREE.MathUtils.lerp(CONFIG.camMaxDistance, CONFIG.camMinDistance, depthT);
    destDist += Math.min(1, sideT) * CONFIG.camSideZoomOut;

    applyLockedAim();
    destPos.copy(destFocus).addScaledVector(lookDir, -destDist);
    clampToRoom(destPos);
    return destPos;
  }

  function clampToRoom(p) {
    if (!cage) return p;
    p.x = THREE.MathUtils.clamp(p.x, cage.minX, cage.maxX);
    p.y = THREE.MathUtils.clamp(p.y, cage.minY, cage.maxY);
    p.z = THREE.MathUtils.clamp(p.z, cage.minZ, cage.maxZ);
    return p;
  }

  function snapToFollow() {
    poseFor(avatarRoot.position);
    focusSmoothed.copy(destFocus);
    distSmoothed = destDist;
    camera.position.copy(destPos);
    camera.quaternion.copy(lockedQuat);
    chestPos.set(avatarRoot.position.x, CONFIG.camLookHeight, avatarRoot.position.z);
    focusDistance = camera.position.distanceTo(chestPos);
  }

  function updateFollow(dt) {
    poseFor(avatarRoot.position);
    const posDamp = 1 - Math.exp(-CONFIG.camFollowDamping * dt);
    const zoomDamp = 1 - Math.exp(-CONFIG.camZoomDamping * dt);
    focusSmoothed.lerp(destFocus, posDamp);
    distSmoothed += (destDist - distSmoothed) * zoomDamp;

    applyLockedAim();
    camera.position.copy(focusSmoothed).addScaledVector(lookDir, -distSmoothed);
    clampToRoom(camera.position);

    chestPos.set(avatarRoot.position.x, CONFIG.camLookHeight, avatarRoot.position.z);
    focusDistance = camera.position.distanceTo(chestPos);
  }

  function killCamTween() {
    if (camTween) {
      camTween.kill();
      camTween = null;
    }
  }

  function update(dt) {
    let speed = 0;
    if (movementEnabled) {
      wish.set(0, 0, 0);
      if (move.forward) wish.z -= 1;
      if (move.back) wish.z += 1;
      if (move.left) wish.x -= 1;
      if (move.right) wish.x += 1;
      if (wish.lengthSq() > 0) wish.normalize();

      const maxSpeed = CONFIG.walkSpeed * (carrying ? CONFIG.carrySpeedFactor : 1);
      velocity.x += (wish.x * maxSpeed - velocity.x) * Math.min(1, DAMPING * dt);
      velocity.z += (wish.z * maxSpeed - velocity.z) * Math.min(1, DAMPING * dt);
    } else {
      velocity.x += (0 - velocity.x) * Math.min(1, DAMPING * dt);
      velocity.z += (0 - velocity.z) * Math.min(1, DAMPING * dt);
    }

    avatarRoot.position.x += velocity.x * dt;
    avatarRoot.position.z += velocity.z * dt;

    avatarRoot.position.x = THREE.MathUtils.clamp(avatarRoot.position.x, bounds.minX, bounds.maxX);
    avatarRoot.position.z = THREE.MathUtils.clamp(avatarRoot.position.z, bounds.minZ, bounds.maxZ);
    resolveCollisions(avatarRoot.position);
    avatarRoot.position.y = 0;

    speed = Math.hypot(velocity.x, velocity.z);
    if (speed > 0.25) {
      const target = Math.atan2(velocity.x, velocity.z);
      let delta = target - avatarRoot.rotation.y;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      avatarRoot.rotation.y += delta * Math.min(1, 12 * dt);
    }

    if (cameraFollow) updateFollow(dt);
    else if (focusTarget) {
      focusDistance = camera.position.distanceTo(focusTarget);
    } else {
      chestPos.set(avatarRoot.position.x, CONFIG.camLookHeight, avatarRoot.position.z);
      focusDistance = camera.position.distanceTo(chestPos);
    }

    return speed;
  }

  /** Smooth cinematic push-in; returns a promise (PRD §5 mirror camera). */
  function pushCameraTo(position, lookAt, duration = CONFIG.camPush) {
    cameraFollow = false;
    focusTarget = lookAt.clone();
    focusDistance = position.distanceTo(lookAt);
    killCamTween();
    const dur = CONFIG.reducedMotion ? Math.min(duration, 0.35) : duration;
    const look = lookAt.clone();
    slideLens(0, dur);
    camera.up.set(0, 1, 0);
    return new Promise((resolve) => {
      camTween = gsap.to(camera.position, {
        x: position.x, y: position.y, z: position.z,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: () => {
          camera.up.set(0, 1, 0);
          camera.lookAt(look);
          focusDistance = camera.position.distanceTo(look);
        },
        onComplete: () => {
          camTween = null;
          camera.up.set(0, 1, 0);
          camera.lookAt(look);
          focusDistance = camera.position.distanceTo(look);
          resolve();
        },
      });
    });
  }

  /** Smoothly hand the camera back to the locked follow rig. */
  function returnCameraToFollow(duration = CONFIG.camPush) {
    focusTarget = null;
    const dur = CONFIG.reducedMotion ? Math.min(duration, 0.35) : duration;
    poseFor(avatarRoot.position);
    killCamTween();
    const fromP = camera.position.clone();
    const toP = destPos.clone();
    const fromQ = camera.quaternion.clone();
    const toQ = lockedQuat.clone();
    const proxy = { t: 0 };
    slideLens(1, dur);
    return new Promise((resolve) => {
      camTween = gsap.to(proxy, {
        t: 1,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: () => {
          camera.position.lerpVectors(fromP, toP, Math.min(1, proxy.t * 1.45));
          camera.quaternion.slerpQuaternions(fromQ, toQ, THREE.MathUtils.smoothstep(proxy.t, 0.5, 1));
        },
        onComplete: () => {
          camTween = null;
          focusSmoothed.copy(destFocus);
          distSmoothed = destDist;
          cameraFollow = true;
          resolve();
        },
      });
    });
  }

  /** Drop any camera move in progress and stand behind the child again. */
  function resetCamera() {
    killCamTween();
    focusTarget = null;
    cameraFollow = true;
    camera.up.set(0, 1, 0);
    snapToFollow();
  }

  snapToFollow();

  return {
    resetCamera,
    update,
    snapToFollow,
    pushCameraTo,
    returnCameraToFollow,
    addCollider(box) { colliders.push(box); return box; },
    onEPressed(fn) { eListeners.push(fn); },
    onPPressed(fn) { pListeners.push(fn); },
    onPush(fn) { pushListeners.push(fn); },
    setMovementEnabled(on) { movementEnabled = on; },
    setLaneMode(on) {
      laneMode = on;
      move.forward = move.back = move.left = move.right = false;
    },
    setInputCaptured(on) {
      inputCaptured = on;
      if (on) move.forward = move.back = move.left = move.right = false;
    },
    get laneMode() { return laneMode; },
    setCarrying(on) { carrying = on; },
    get isMoving() { return Math.hypot(velocity.x, velocity.z) > 0.25; },
    get focusDistance() { return focusDistance; },
  };
}
