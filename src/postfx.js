import { makeOutputPass } from './outputPassQL.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { CONFIG } from './config.js';

export function createPostFX(renderer, scene, camera) {
  const params = new URLSearchParams(location.search);
  // Own render target: the mirror's portal needs a stencil buffer.
  const pr = renderer.getPixelRatio();
  const target = new THREE.WebGLRenderTarget(window.innerWidth * pr, window.innerHeight * pr, {
    type: THREE.HalfFloatType,
    stencilBuffer: true,
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));

  // three.js redraws the shadow map on every scene render, and the AO pass is a
  // second one: draw it once per frame only.
  renderer.shadowMap.autoUpdate = false;
  const composerRender = composer.render.bind(composer);
  composer.render = (...args) => {
    renderer.shadowMap.needsUpdate = true;
    composerRender(...args);
  };

  // Soft contact shadows where props meet the floor and walls — the
  // "toy on a table" depth of the Quinn character sheet.
  const gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.6;
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.0, scale: 1.0, samples: 8 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 0.5, normalPhi: 1, radius: 8, rings: 2, samples: 8 });
  // One smoothing pass leaves grey specks along edges (wall corners, shoes, the
  // slab), so the shading is smoothed twice, the second time with another pattern.
  const pd = gtao.pdMaterial;
  const firstSmooth = gtao.pdRenderTarget.clone();
  const gtaoRenderPass = gtao.renderPass.bind(gtao);
  gtao.renderPass = (r, material, target, ...rest) => {
    if (material !== pd) { gtaoRenderPass(r, material, target, ...rest); return; }
    const raw = pd.uniforms.tDiffuse.value;
    pd.uniforms.index.value = 0;
    gtaoRenderPass(r, pd, firstSmooth, ...rest);
    pd.uniforms.tDiffuse.value = firstSmooth.texture;
    pd.uniforms.index.value = 1;
    gtaoRenderPass(r, pd, target, ...rest);
    pd.uniforms.tDiffuse.value = raw;
  };
  // AO is soft by nature, so a half-resolution buffer looks the same at a quarter of the cost.
  const AO_SCALE = 0.5;
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => {
    const aw = Math.max(1, Math.round(w * AO_SCALE));
    const ah = Math.max(1, Math.round(h * AO_SCALE));
    gtaoSetSize(aw, ah);
    firstSmooth.setSize(aw, ah);
  };
  gtao.setSize(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio());
  // Light beams, sparkles and glows are see-through: they must not occlude.
  const gtaoRender = gtao.render.bind(gtao);
  gtao.render = (...args) => {
    const hidden = [];
    const lids = [];
    scene.traverse((o) => {
      // AO-only lids (the mirror glass): drawn for this pass alone.
      if (o.userData.aoOnly) { o.visible = true; lids.push(o); return; }
      if (!o.visible || !(o.isMesh || o.isPoints || o.isSprite)) return;
      // Things that only exist inside the mirror's portal take no part in AO.
      if (o.userData.noAO) { o.visible = false; hidden.push(o); return; }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const glow = (m) => m && (m.blending === THREE.AdditiveBlending || (m.transparent && m.opacity < 0.3));
      if (o.isPoints || o.isSprite || mats.some(glow)) {
        o.visible = false;
        hidden.push(o);
      }
    });
    gtaoRender(...args);
    for (const o of hidden) o.visible = true;
    for (const o of lids) o.visible = false;
  };
  const lite = params.get('lite') === '1'; // low-spec mode: no AO, no bloom, no SMAA
  if (params.get('ao') !== '0' && !lite) composer.addPass(gtao);

  // Gentle cinematic DOF: the child stays sharp, near/far props soften.
  // Kept mild so the classroom stays readable for a young audience.
  const bokeh = new BokehPass(scene, camera, {
    focus: 6.5,
    aperture: 0.00009,
    maxblur: 0.008,
  });
  // Full-screen and costly on Retina for a blur this subtle; opt in with ?dof=1.
  bokeh.enabled = params.get('dof') === '1';
  composer.addPass(bokeh);

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.34, // strength
    0.5, // radius
    1.3 // threshold — composer buffers are linear, so only genuinely
    // over-bright emissive pixels (particles, stone glow) qualify. Flat
    // artwork like the wall posters must stay under this.
  );
  // Glow is blurry by nature: start its mip chain at half the usual size.
  const bloomSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => bloomSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  bloom.enabled = !lite;
  composer.addPass(bloom);

  // Composer buffers are linear; without this final pass the image reaches
  // the screen untone-mapped and unencoded, which reads as dark and muddy.
  const output = makeOutputPass();
  output.uniforms.exposure.value = renderer.toneMappingExposure;
  composer.addPass(output);
  // Edge smoothing on the final, tone-mapped image (frame tubes, text, props).
  if (!lite) composer.addPass(new SMAAPass(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio()));

  function setSize(w, h) {
    composer.setSize(w, h);
  }

  // Keep the game smooth on a large or busy screen: when frames stay slow for a
  // couple of seconds, draw the 3D picture with a few fewer pixels (the text and
  // cards are HTML and stay sharp). Long gaps are a paused tab, not slow drawing.
  // If fewer pixels do not help, drawing was not the cause: go straight back to
  // the sharp picture and leave it alone for a minute.
  const setRatio = (pr) => { renderer.setPixelRatio(pr); composer.setPixelRatio(pr); };
  let slowSum = 0, slowN = 0;
  let trial = null; // { from, avg } while a lower resolution is being tried
  let restUntil = 0;
  function watchFrameTime(ms) {
    if (ms > 250 || document.hidden) return;
    slowSum += ms;
    if (++slowN < 120) return;
    const avg = slowSum / slowN;
    slowSum = slowN = 0;
    if (trial) {
      if (avg > trial.avg * 0.85) { setRatio(trial.from); restUntil = performance.now() + 60000; }
      trial = null;
      return;
    }
    const pr = renderer.getPixelRatio();
    if (avg > 21 && pr > 1 && performance.now() > restUntil) {
      trial = { from: pr, avg };
      setRatio(Math.max(1, pr - 0.25));
    }
  }

  function setFocus(distance) {
    bokeh.uniforms.focus.value = distance;
    const reduced = CONFIG.reducedMotion;
    bokeh.uniforms.aperture.value = reduced || sharpMode ? 0.00001 : 0.00009;
    bokeh.uniforms.maxblur.value = reduced || sharpMode ? 0.001 : 0.008;
  }

  let sharpMode = false;
  function setSharp(on) {
    sharpMode = !!on;
    if (on) {
      bokeh.uniforms.aperture.value = 0.00001;
      bokeh.uniforms.maxblur.value = 0.0;
      bloom.strength = 0.12;
    } else {
      bokeh.uniforms.aperture.value = CONFIG.reducedMotion ? 0.00001 : 0.00009;
      bokeh.uniforms.maxblur.value = CONFIG.reducedMotion ? 0.001 : 0.008;
      bloom.strength = 0.34;
    }
  }

  return { composer, gtao, bloom, bokeh, output, setSize, setFocus, setSharp, watchFrameTime };
}
