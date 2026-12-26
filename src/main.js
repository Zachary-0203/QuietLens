import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createScene } from './scene.js';
import { createSchool } from './school.js';
import { createControls } from './controls.js';
import { createCartoonCharacter } from './character.js';
import { createEmotionMirror } from './mirror.js';
import { createReadingLane } from './readingLane.js';
import { createPostFX } from './postfx.js';
import { createHUD } from './hud.js';
import { createMirrorUI } from './mirrorUI.js';
import { createEnvironment } from './environment.js';
import { createRewardGlow } from './rewardGlow.js';
import { createFlow } from './flow.js';
import { createIntro } from './intro.js';
import { loadScenario } from './content/index.js';
import { sfx, onEngineChange } from './audio.js';
import { micSupported } from './speech.js';

/*
 * QuietLens — Scenario A (reading aloud).
 * One small cartoon classroom, WASD + E + P (+ H / R). The child pushes a
 * reading board down the lane one sentence at a time, hears it, reads it
 * aloud; a stumbled word becomes a wall, the mirror helps name the feeling
 * and learn the word, and the room answers how the child feels.
 * main.js only assembles the world and runs the loop — see flow.js.
 */

function showBootError(err) {
  console.error(err);
  const label = document.getElementById('load-label');
  if (label) {
    label.textContent = 'Could not start: ' + (err && err.message ? err.message : String(err));
    label.style.color = '#c23b3b';
  }
}

const params = new URLSearchParams(window.location.search);
// The board paints its words on a canvas; a canvas only uses a web font that has
// already loaded, so ask for the board weight now, long before the first sentence.
document.fonts?.load('800 144px "Baloo 2"');
document.fonts?.load('700 40px "Baloo 2"');
const calm = CONFIG.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
const intro = params.get('intro') === '0' ? null : createIntro({ calm });
const scenario = loadScenario();
const hud = createHUD();
hud.setTitleGoal(scenario.copy.titleGoal);
hud.setMicOption({ supported: micSupported(), checked: params.get('mic') !== '0' });

// --- world -------------------------------------------------------------------
let scene, camera, renderer, school;
try {
  ({ scene, camera, renderer } = createScene(document.getElementById('app')));
  school = createSchool(scene);
} catch (err) {
  showBootError(err);
  throw err;
}

let avatar, controls, mirror, lane, reward, postfx, mirrorUI, env, flow;
try {
  avatar = createCartoonCharacter({ grounded: true });
  avatar.root.position.copy(school.spots.avatarStart);
  avatar.root.rotation.y = Math.PI; // face the back of the room (-Z)
  scene.add(avatar.root);

  controls = createControls(camera, avatar.root, school.bounds, school.roomSize);
  school.colliders.forEach((c) => controls.addCollider(c));
  hud.setCaptureHandler((on) => controls.setInputCaptured(on));

  lane = createReadingLane(scene, {
    laneStart: school.spots.laneStart,
    // Longer stories take shorter steps so the board stops short of the back wall.
    pushStep: Math.min(CONFIG.pushStep, CONFIG.laneLength / scenario.story.length),
    ahead: CONFIG.lensAhead,
  });

  const nest = lane.getMirrorNest();
  mirror = createEmotionMirror(scene, new THREE.Vector3(nest.x, nest.y, nest.z), { nestScale: nest.scale });
  mirror.setHome(nest);
  controls.addCollider(mirror.collider);

  reward = createRewardGlow(scene);

  env = createEnvironment(scene, {
    school,
    avatar,
    laneStartZ: school.spots.laneStart.z,
    pushStep: Math.min(CONFIG.pushStep, CONFIG.laneLength / scenario.story.length),
    ahead: CONFIG.lensAhead,
  });

  postfx = createPostFX(renderer, scene, camera);
  window.addEventListener('resize', () => postfx.setSize(window.innerWidth, window.innerHeight));

  mirrorUI = createMirrorUI({ onCapture: (on) => controls.setInputCaptured(on), sfx });

  flow = createFlow({ camera, avatar, controls, mirror, lane, reward, hud, mirrorUI, school, scenario, postfx, env });
} catch (err) {
  showBootError(err);
  throw err;
}

// --- input routing -------------------------------------------------------------
let opening = true; // a press during the opening goes to the title page, not into the game
controls.onEPressed(() => (opening ? intro?.skip() : flow.onE()));
controls.onPPressed(() => flow.onP());
controls.onPush(() => flow.onPushKey());
hud.onMirrorClick(() => flow.onP());

const ENGINE_LABEL = { openai: 'voice: GPT', static: 'voice: GPT (cached)', webspeech: 'voice: browser' };
onEngineChange((e) => hud.setVoiceInfo(ENGINE_LABEL[e] || ''));
// The fps and voice labels are for development only; hide them in the public build.
if (!import.meta.env.DEV) {
  for (const id of ['fps', 'voice-info']) document.getElementById(id)?.style.setProperty('display', 'none');
}

// --- boot ---------------------------------------------------------------------
const showTitle = () => hud.showTitle();
if (intro) {
  intro.play(showTitle).then(() => { opening = false; });
} else {
  document.getElementById('loading').classList.add('hidden');
  opening = false;
  showTitle();
}

if (import.meta.env.DEV) {
  window.__QL_DEBUG__ = {
    THREE, scene, camera, renderer, school, avatar, controls, mirror, lane, reward, flow, scenario, hud, mirrorUI, env,
    get stage() { return flow.stage; },
    get busy() { return flow.busy; },
    get postfx() { return postfx; },
  };
  if (params.get('tune') === '1') {
    import('./tunePanel.js').then(({ startTunePanel }) => startTunePanel({ scene, renderer, school, postfx, env }));
  }
  // Portfolio composition reference: HUD hidden, sentence-3 mirror moment staged.
  if (params.get('photo') === '1') {
    import('./photoMode.js').then(({ startPhotoMode }) =>
      startPhotoMode({ camera, renderer, postfx, avatar, controls, mirror, lane, school })
    );
  }
}

// --- main loop -------------------------------------------------------------------
const clock = new THREE.Clock();
let fpsFrames = 0;
let fpsLast = performance.now();

// Behind the title and ending cards the room is only a soft blur, and blurring a
// moving picture is what costs the most: a dozen redraws a second are plenty there.
const veils = ['title-screen', 'compare-card'].map((id) => document.getElementById(id));
let frameNo = 0;
const veiled = () => !veils[0].classList.contains('hidden') || veils[1].classList.contains('visible');

let lastFrame = 0;
function animate(now) {
  if (lastFrame && !veiled()) postfx.watchFrameTime(now - lastFrame);
  lastFrame = now;
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  const walkSpeed = controls.update(dt);
  const speed = lane.pushing ? 2.4 : walkSpeed; // legs keep walking while the board rolls
  postfx.setFocus(controls.focusDistance);
  avatar.updateAnimation(dt, speed);
  mirror.sync(avatar, dt, speed);
  flow.update(now, dt);

  frameNo++;
  if (!veiled() || frameNo % 5 === 0) postfx.composer.render();

  fpsFrames++;
  if (now - fpsLast > 500) {
    hud.setFPS(Math.round((fpsFrames * 1000) / (now - fpsLast)));
    fpsFrames = 0;
    fpsLast = now;
  }
}
animate(0);
