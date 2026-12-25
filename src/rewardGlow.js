import * as THREE from 'three';

/**
 * The reward: about sixty round motes of golden light on both sides of Quinn,
 * as on the portfolio card "Glow turns warm" (P7, path C). Pale gold core, gold
 * halo, mixed sizes. They float beside him and never cover him.
 */
const COUNT = 60;
const rand = (i, s) => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function createRewardGlow(scene) {
  const home = [];
  for (let i = 0; i < COUNT; i++) {
    const side = i % 2 ? 1 : -1;
    home.push({
      x: side * (0.44 + 0.56 * Math.pow(rand(i, 1), 0.8)),
      // stratified, so no part of him is left dark
      y: 0.08 + 1.5 * ((Math.floor(i / 2) + rand(i, 2)) / (COUNT / 2)),
      z: (rand(i, 3) - 0.5) * 0.7,
      phase: rand(i, 4) * Math.PI * 2,
      speed: 0.5 + rand(i, 5) * 0.6,
    });
  }
  const positions = new Float32Array(COUNT * 3);
  const sizes = new Float32Array(COUNT);
  home.forEach((_, i) => { sizes[i] = 0.1 + 0.13 * Math.pow(rand(i, 6), 1.6); });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uHeight: { value: 720 },
      uLevel: { value: 0 },
      uCore: { value: new THREE.Color(0xffe899) },
      uHalo: { value: new THREE.Color(0xf6b23c) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uHeight;
      uniform float uLevel;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * (0.4 + 0.6 * uLevel) * projectionMatrix[1][1] * uHeight * 0.5 / -mv.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLevel;
      uniform vec3 uCore;
      uniform vec3 uHalo;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float core = 1.0 - smoothstep(0.30, 0.42, r);
        float halo = pow(1.0 - r, 1.5) * 0.85;
        gl_FragColor = vec4(mix(uHalo, uCore, core), max(core, halo) * uLevel);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  points.userData.noAO = true;
  points.renderOrder = 5;
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    material.uniforms.uHeight.value = target ? target.height : renderer.getDrawingBufferSize(size).y;
    material.uniformsNeedUpdate = true;
  };
  scene.add(points);

  return {
    points,
    hide() { points.visible = false; },
    /** Keep the light around (x, z); level 0–1, motion 0–1 (calm mode moves less). */
    update(x, z, level, seconds, motion = 1) {
      points.visible = level > 0.01;
      if (!points.visible) return;
      home.forEach((h, i) => {
        const t = seconds * h.speed + h.phase;
        positions[i * 3] = x + h.x * (0.8 + 0.2 * level) + Math.sin(t * 0.9) * 0.035 * motion;
        positions[i * 3 + 1] = h.y + Math.sin(t) * 0.06 * motion;
        positions[i * 3 + 2] = z + h.z + Math.cos(t * 0.8) * 0.03 * motion;
      });
      geometry.attributes.position.needsUpdate = true;
      material.uniforms.uLevel.value = level;
    },
  };
}
