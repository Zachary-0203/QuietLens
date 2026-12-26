/**
 * Headless end-to-end walkthrough of Scenario A.
 * Runs in keyboard demo mode (?mic=0 — headless Chrome has no microphone)
 * with fast speech (?tts=fast), and covers every branch:
 *   sentence 1  read smoothly → "I feel good"
 *   sentence 2  read smoothly → "not sure" → pick word → mirror → scaffold
 *               → after-feeling "still unsure" → encouragement → practise once → move on
 *   sentence 3  stuck (H) → word flagged → wall → P → mirror → scaffold → "relieved"
 *   the rest    read smoothly → good → compare card
 * Usage: node scripts/e2e.mjs   (dev server must be running on :5173)
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync, rmSync } from 'node:fs';

const PAGE_URL = process.env.QL_URL || 'http://localhost:5173/?mic=0&tts=fast&intro=0';
const SHOTS = new URL('../e2e-shots/', import.meta.url).pathname;
rmSync(SHOTS, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--mute-audio'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });

const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});

await page.goto(PAGE_URL, { waitUntil: 'networkidle2' });
await sleep(1500);

let shotN = 0;
const shot = (name) => page.screenshot({ path: `${SHOTS}${String(++shotN).padStart(2, '0')}-${name}.png` });
const press = async (key) => { await page.keyboard.press(key); await sleep(120); };
const state = () =>
  page.evaluate(() => {
    const D = window.__QL_DEBUG__;
    if (!D) return null;
    const q = (s) => document.querySelector(s);
    return {
      stage: D.stage,
      busy: D.busy,
      si: D.flow.sentenceIndex,
      waiting: D.flow.waiting,
      level: D.flow.difficulty.level,
      choice: q('#choice-card.visible') ? [...document.querySelectorAll('#choice-card .cc-opt')].map((b) => b.dataset.id) : null,
      mirror: D.mirrorUI.active
        ? q('#mirror-ui .mu-word') ? 'word' : q('#mirror-ui .mu-opt') ? 'feeling' : q('#mirror-ui .mu-card') ? 'because' : 'other'
        : null,
      shelf: !!q('#bookshelf.visible'),
      compare: !!q('#compare-card.visible'),
      flowers: D.env.flowerCount,
      glow: D.reward.points.visible ? +D.flow.glow.toFixed(2) : 0,
    };
  });
const STAGE = { TITLE: 0, BOOKS: 1, WALK: 2, READING: 3, LISTEN: 4, CHECKIN: 5, FLAGGED: 6, MIRROR: 7, SCAFFOLD: 8, PRACTICE: 9, FINISHED: 10 };

async function waitFor(label, fn, timeoutMs = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await state();
    if (s && (await fn(s))) return s;
    await sleep(200);
  }
  throw new Error(`timeout waiting for ${label} (state: ${JSON.stringify(await state())})`);
}
// The golden light around Quinn is a reward: never there before something was read well.
function noGlow(where, s) { if (s.glow > 0) throw new Error(`light around Quinn at ${where}: ${s.glow}`); }
const waitGlow = (where) => waitFor(`golden light after ${where}`, (s) => s.glow > 0.9, 60000);
const waitIdle = (stage, t) => waitFor(`idle at ${stage}`, (s) => s.stage === stage && !s.busy, t);
const waitKeys = (label, key, t) => waitFor(label, (s) => s.waiting.includes(key), t);
const waitChoice = (label, t) => waitFor(label, (s) => !!s.choice, t);
const waitMirror = (kind, t) => waitFor(`mirror ${kind}`, (s) => s.mirror === kind, t);

/** Pick option `id` on the visible choice card. */
async function choose(id) {
  const s = await waitChoice(`choice ${id}`);
  await sleep(350);
  const idx = s.choice.indexOf(id);
  if (idx < 0) throw new Error(`choice "${id}" not in ${s.choice}`);
  await press(`Digit${idx + 1}`);
  await press('Enter');
  await waitFor(`choice ${id} closed`, (st) => !st.choice, 5000);
}

async function pickFeeling(downs = 0) {
  await waitMirror('feeling', 40000);
  await sleep(500);
  for (let i = 0; i < downs; i++) await press('KeyS');
  await press('Enter');
}
async function pickBecause() {
  await waitMirror('because', 20000);
  await sleep(500);
  await press('Enter');
}

/** Push, let the teacher read, and land on the child's turn. */
async function pushAndListen(label) {
  await waitIdle(STAGE.READING, 60000);
  await press('KeyE');
  await waitKeys(`${label}: child's turn`, 'KeyH', 60000);
}

/** Syllables (E each) → say the word (E) → "ready". */
async function doScaffold() {
  await waitFor('scaffold start', (st) => st.stage === STAGE.SCAFFOLD, 60000);
  await new Promise((r) => setTimeout(r, 1500));
  await shot('word-wall');
  noGlow('word wall', await state());
  for (;;) {
    const s = await waitFor('scaffold step', (st) => st.choice || (st.stage === STAGE.SCAFFOLD && st.waiting.includes('KeyE')), 60000);
    if (s.choice) break;
    await press('KeyE');
    await waitFor('scaffold step done', (st) => !st.waiting.includes('KeyE') || st.choice, 20000).catch(() => {});
  }
  await shot('word-said');
  await choose('ready');
}

console.log('boot:', await state());
await shot('title');

// title → bookshelf; a locked book only shakes
await press('KeyE');
await waitFor('bookshelf', (s) => s.shelf, 10000);
await sleep(700);
await press('KeyD');
await press('Enter');
await sleep(500);
if (!(await state()).shelf) throw new Error('a locked book opened');
await shot('bookshelf');
await press('KeyA');
await press('Enter');
await waitIdle(STAGE.WALK, 10000);

// walk to the board
await page.evaluate(() => window.__QL_DEBUG__.avatar.root.position.set(0.3, 0, 3.1));
await sleep(500);
await press('KeyE');
await waitIdle(STAGE.READING, 15000);
await shot('lane-ready');
noGlow('lane start', await state());

// --- sentence 1: smooth → good -------------------------------------------------
await pushAndListen('s1');
await shot('s1-your-turn');
noGlow('sentence 1', await state());
await press('KeyE');
await choose('good');
await waitIdle(STAGE.READING, 30000);
await waitGlow('sentence 1');
await shot('s1-reward');
console.log('s1 good:', await state());

// --- sentence 2: smooth → not sure → mirror → … → still unsure → practise → move on
await pushAndListen('s2');
await press('KeyE');
await shot('s2-checkin');
await choose('unsure');
await waitMirror('word', 40000);
await sleep(500);
await shot('s2-pick-word');
await press('Enter'); // the suggested (trickiest) word
await pickFeeling(0);
await pickBecause();
await doScaffold();
await pickFeeling(3); // "unsure"
await waitMirror('because', 20000);
await shot('s2-after-negative');
await pickBecause();
await choose('practice');
await waitKeys('practice turn', 'KeyH', 60000);
await shot('s2-practice');
await press('KeyE');
await choose('move');
await waitIdle(STAGE.READING, 60000);
console.log('s2 not sure → practised:', await state());

// --- sentence 3: stuck → flagged wall → mirror → scaffold → relieved -------------
await pushAndListen('s3');
await press('KeyH');
await waitKeys('flagged', 'KeyP', 30000);
await shot('s3-flagged');
await press('KeyR'); // try again first
await waitKeys('retry turn', 'KeyH', 30000);
await press('KeyH');
await waitKeys('flagged again', 'KeyP', 30000);
await press('KeyP');
await pickFeeling(1);
await pickBecause();
await doScaffold();
await pickFeeling(0); // relieved
await pickBecause();
await waitIdle(STAGE.READING, 60000);
await waitGlow('relieved');
await shot('s3-after-positive');
console.log('s3 flagged → relieved:', await state());

// --- the rest: smooth → good ------------------------------------------------------
for (;;) {
  const s = await waitFor('next sentence or finish', (st) => (st.stage === STAGE.READING && !st.busy) || st.compare || st.stage === STAGE.FINISHED, 60000);
  if (s.stage === STAGE.FINISHED) break;
  await pushAndListen(`s${s.si + 1}`);
  await press('KeyE');
  await choose('good');
}
await waitFor('compare card', (s) => s.compare, 90000);
await sleep(1200);
await shot('compare');

// end card: whole story + one face per sentence; the first stumbled sentence
// is selected; A / D step through sentences (the mouse does not change it).
const recapCheck = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const recap = {
  sentences: await page.evaluate(() => document.querySelectorAll('#compare-story .sr').length),
  faces: await page.evaluate(() => document.querySelectorAll('#compare-journey .jn').length),
  stumbleSelected: await recapCheck('#compare-journey .jn.on[data-i="1"]') && await recapCheck('#detail-moved.on'),
};
await page.hover('#compare-journey .jn[data-i="0"]');
await sleep(400);
recap.mouseIgnored = await recapCheck('#compare-journey .jn.on[data-i="1"]');
await press('KeyA');
await sleep(500);
recap.smoothShowsScene = await recapCheck('#detail-scene.on') && await recapCheck('#compare-story .sr.on[data-i="0"]');
await shot('compare-smooth');
await press('KeyD');
await press('KeyD');
await sleep(500);
recap.keysStep = await recapCheck('#detail-moved.on') && await recapCheck('#compare-journey .jn.on[data-i="2"]');
await shot('compare-sentence-3');
console.log('recap:', recap);

const journey = await page.evaluate(() => window.__QL_DEBUG__.flow.journey.map((r) => ({
  n: r.n, level: r.level, text: r.text, checkin: r.checkin, word: r.word,
  before: r.before?.sentence, after: r.after?.sentence, practiced: r.practiced,
})));
console.log('journey:', JSON.stringify(journey, null, 1));
console.log('final:', await state());

// --- "Read it again": E goes back to the shelf, and the same story starts from the beginning ---
await press('KeyE');
await waitFor('shelf after the last page', (s) => s.shelf && !s.compare && s.stage === STAGE.BOOKS, 30000);
await sleep(900);
await shot('again-shelf');
const fresh = await state();
if (fresh.flowers || fresh.si || fresh.level !== 1 || fresh.glow) throw new Error(`not a fresh start: ${JSON.stringify(fresh)}`);
await press('Enter');
await waitIdle(STAGE.WALK, 60000);
await sleep(1500);
await shot('again-walk');
noGlow('second walk', await state());
await page.evaluate(() => window.__QL_DEBUG__.avatar.root.position.set(0.3, 0, 3.1));
await sleep(500);
await press('KeyE');
for (let n = 0; ; n++) {
  const s = await waitFor('second reading: next sentence or finish', (st) => (st.stage === STAGE.READING && !st.busy) || st.stage === STAGE.FINISHED, 360000);
  if (s.stage === STAGE.FINISHED) break;
  await pushAndListen(`again s${s.si + 1}`);
  if (n === 0) await shot('again-s1');
  if (n === 1) { // the mirror and the word wall must work a second time as well
    await press('KeyH');
    await waitKeys('again flagged', 'KeyP', 180000);
    await press('KeyP');
    await pickFeeling(1);
    await shot('again-mirror');
    await pickBecause();
    await doScaffold();
    await pickFeeling(0);
    await pickBecause();
    continue;
  }
  await press('KeyE');
  await choose('good');
}
await waitFor('second compare card', (s) => s.compare, 540000);
await sleep(1200);
await shot('again-compare');
const again = await page.evaluate(() => ({ n: window.__QL_DEBUG__.flow.journey.length, rows: document.querySelectorAll('#compare-story .sr').length }));
console.log('second reading:', again);
console.log(errors.length ? `ERRORS (${errors.length}):\n${errors.join('\n')}` : 'no console/page errors');

await browser.close();
const ok = errors.length === 0
  && again.n === journey.length && again.rows === journey.length
  && journey.length >= 8
  && journey[1].practiced === 1 && /feel unsure/.test(journey[1].after || '')
  && /relieved/.test(journey[2].after || '')
  && recap.sentences === journey.length && recap.faces === journey.length
  && recap.stumbleSelected && recap.mouseIgnored && recap.smoothShowsScene && recap.keysStep;
process.exit(ok ? 0 : 1);
