// Dev-only render tuning panel (open with ?tune=1). Live-edits lights, tone
// mapping, fog, AO and bloom so the real-time look can be matched to the
// portfolio pictures by eye, then "copy values" prints a snippet to paste back.
import GUI from 'lil-gui';
import * as THREE from 'three';

export function startTunePanel({ scene, renderer, school, postfx, env }) {
  const gui = new GUI({ title: 'QuietLens render tune' });
  const { sun, hemi, warmFill } = school.lights;
  const ambient = school.lights.ambient;
  const base = env.base; // the mood system multiplies these every frame
  const state = {
    exposure: renderer.toneMappingExposure,
    ambient: ambient ? ambient.intensity : 0,
    hemi: base.hemi,
    sun: base.sun,
    fill: base.warm,
    sunColor: '#' + base.sunColor.getHexString(),
    frontFill: school.lights.frontFill.intensity,
    shoulder: postfx.output.uniforms.shoulder.value,
    fogNear: scene.fog ? scene.fog.near : 0,
    fogFar: scene.fog ? scene.fog.far : 0,
    aoBlend: postfx.gtao.blendIntensity,
    aoRadius: 0.45,
    bloomStrength: postfx.bloom.strength,
    bloomThreshold: postfx.bloom.threshold,
    shadowBias: sun.shadow.bias,
    copy() {
      const out = JSON.stringify(
        { ...state, copy: undefined }, null, 2
      );
      console.log(out);
      navigator.clipboard?.writeText(out).catch(() => {});
    },
  };
  const L = gui.addFolder('Light');
  L.add(state, 'exposure', 0.5, 1.6, 0.01).onChange((v) => { renderer.toneMappingExposure = v; postfx.output.uniforms.exposure.value = v; });
  if (ambient) L.add(state, 'ambient', 0, 2, 0.01).onChange((v) => (ambient.intensity = v));
  L.add(state, 'hemi', 0, 2, 0.01).onChange((v) => (base.hemi = v));
  L.add(state, 'sun', 0, 6, 0.05).onChange((v) => (base.sun = v));
  L.add(state, 'fill', 0, 30, 0.5).onChange((v) => (base.warm = v));
  L.add(state, 'frontFill', 0, 3, 0.05).onChange((v) => (school.lights.frontFill.intensity = v));
  L.add(state, 'shoulder', 0.7, 1.0, 0.01).name('highlight shoulder').onChange((v) => (postfx.output.uniforms.shoulder.value = v));
  L.addColor(state, 'sunColor').onChange((v) => base.sunColor.set(v));
  L.add(state, 'shadowBias', -0.005, 0, 0.0001).onChange((v) => (sun.shadow.bias = v));
  if (scene.fog) {
    const F = gui.addFolder('Fog');
    F.add(state, 'fogNear', 0, 120, 1).onChange((v) => (scene.fog.near = v));
    F.add(state, 'fogFar', 10, 240, 1).onChange((v) => (scene.fog.far = v));
  }
  const P = gui.addFolder('Post');
  P.add(state, 'aoBlend', 0, 1, 0.01).onChange((v) => (postfx.gtao.blendIntensity = v));
  P.add(state, 'aoRadius', 0.1, 1.5, 0.01).onChange((v) =>
    postfx.gtao.updateGtaoMaterial({ radius: v, distanceExponent: 1.6, thickness: 1.0, scale: 1.0, samples: 24 })
  );
  P.add(state, 'bloomStrength', 0, 1, 0.01).onChange((v) => (postfx.bloom.strength = v));
  P.add(state, 'bloomThreshold', 0.5, 2, 0.01).onChange((v) => (postfx.bloom.threshold = v));
  gui.add(state, 'copy').name('copy values to clipboard');
  return gui;
}
