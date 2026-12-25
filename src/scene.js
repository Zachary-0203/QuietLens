import * as THREE from 'three';

export function createScene(container) {
  if (!container) {
    throw new Error('The page did not load fully. Please reload it in Chrome or Safari on a computer.');
  }
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) {
    throw new Error('This browser cannot show 3D. Please open this page in Chrome or Safari on a computer.');
  }

  const scene = new THREE.Scene();
  // Warm, bright, child-friendly interior tone (PRD §6). The camera lives
  // inside the room, so this only ever shows through open doorways.
  scene.background = new THREE.Color(0xf6e7d3);
  scene.fog = new THREE.Fog(0xf9ecd8, 70, 140);

  const camera = new THREE.PerspectiveCamera(
    58,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );
  camera.position.set(0, 2.2, 7.4);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  // 1.5× keeps 60-ish fps on an M2 at full screen; the HTML HUD stays at native sharpness. ?dpr=2 for full.
  // ?lite=1 (slow laptops): 1× pixels here, and postfx.js / school.js drop AO, bloom, edge smoothing and shadow size.
  const q = new URLSearchParams(location.search);
  const maxDpr = q.get('lite') === '1' ? 1 : Number(q.get('dpr')) || 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.localClippingEnabled = true; // mirror reflection is clipped to the glass
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { scene, camera, renderer };
}
