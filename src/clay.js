import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Soft vinyl-toy look shared by the room and props, so the classroom reads
 * like the same toy set as Quinn: every block has rounded edges, and the
 * matte material carries a faint velvet sheen that lights up the rims.
 */
export function clay(color, rough = 0.72, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: rough,
    metalness: 0,
    sheen: 0.45,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xffffff),
    ...extra,
  });
}

/** A box with rounded edges; the radius is clamped so thin slabs stay valid. */
export function rbox(w, h, d, radius = Infinity, segments = 3) {
  const r = Math.min(radius, Math.min(w, h, d) * 0.45, 0.14);
  return new RoundedBoxGeometry(w, h, d, segments, Math.max(r, 0.004));
}

let blobTex = null;
/**
 * Soft contact shadow: a warm blurred patch where an object meets the floor,
 * so nothing looks as if it floats (the portfolio pictures have one under
 * every prop). Returns a flat mesh to be placed at the object's foot.
 */
export function contactShadow(w, d, strength = 0.28) {
  if (!blobTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) { const t = i / 10; g.addColorStop(t, `rgba(255,255,255,${(Math.pow(Math.cos((t * Math.PI) / 2), 1.6)).toFixed(3)})`); }
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ color: 0x7a4a22, map: blobTex, transparent: true, opacity: strength, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.016;
  m.userData.noAO = true;
  m.name = 'contactShadow';
  return m;
}
