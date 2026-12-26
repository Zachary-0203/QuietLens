// Architect's "shift lens": the camera looks straight ahead, so every upright edge
// stays upright, and the picture is slid down instead of the camera being tipped.
import gsap from 'gsap';
const PITCH = 0.16;
export function shiftLens(camera) {
  const state = { k: 1 };
  const original = camera.updateProjectionMatrix.bind(camera);
  camera.updateProjectionMatrix = () => {
    original();
    const e = camera.projectionMatrix.elements;
    e[9] -= e[5] * Math.tan(PITCH) * state.k;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };
  camera.updateProjectionMatrix();
  return (k, duration) => {
    gsap.killTweensOf(state);
    gsap.to(state, { k, duration, ease: 'power2.inOut', onUpdate: camera.updateProjectionMatrix });
  };
}
