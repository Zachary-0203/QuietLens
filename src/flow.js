import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, applyReducedMotion } from './config.js';
import { EMOTIONS, emotionFor } from './emotions.js';
import { sfx, speakText, speakSyllable, speakAsChild, stopSpeaking, prefetchSpeech } from './audio.js';
import { micSupported, listen } from './speech.js';
import { checkReading, saidWord } from './readCheck.js';
import { lookupWord, trickiestIndex } from './content/lexicon.js';
import { createDifficulty } from './difficulty.js';

/**
 * The ritual, repeated for every sentence (2026-09-22 review):
 *
 *   push → teacher reads → child reads aloud (mic)
 *     ├─ a word was misread / skipped / hesitated on → it is marked and rises
 *     │  as a wall → P: mirror · R: try again
 *     └─ read smoothly → "Reading that sentence felt…" good / not sure
 *          ├─ good → the room brightens, keep pushing
 *          └─ not sure → mirror → "which word felt tricky?"
 *   mirror (word): name the feeling → because → scaffold (sound + meaning)
 *   → child says the word, as often as they like → the sentence is whole
 *   → mirror again, same sentence: name the feeling now → because
 *     ├─ positive → flowers + sunlight
 *     └─ negative → encouragement + "practise more" until the child moves on
 *
 * Each sentence scores +1 / −1 for adaptive wording by the feeling it ends
 * with (difficulty.js, CONFIG.difficulty.scoreBy).
 * Long sequences are plain async code; keys reach them through `waitFor`.
 */
export const STAGE = {
  TITLE: 0,
  BOOKS: 1,
  WALK: 2,
  READING: 3,
  LISTEN: 4,
  CHECKIN: 5,
  FLAGGED: 6,
  MIRROR: 7,
  SCAFFOLD: 8,
  PRACTICE: 9,
  FINISHED: 10,
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const cleanWord = (t) => t.replace(/[.,!?;:"“”]+/g, '');
const sceneUrl = (path) => (path ? `${import.meta.env.BASE_URL}${path}` : null);

function fract(n) {
  return n - Math.floor(n);
}
export function createFlow({ camera, avatar, controls, mirror, lane, reward, hud, mirrorUI, school, scenario, postfx, env }) {
  const { story, copy } = scenario;
  const params = new URLSearchParams(window.location.search);

  let stage = STAGE.TITLE;
  let busy = false;
  let sentenceIndex = 0;
  let micOn = false;
  // Only a refused microphone switches the game to keys for good. A hiccup of
  // the browser's speech service (network, audio start) is simply tried again;
  // three in a row mean it is not available here.
  let micErrors = 0;
  function micFailed(err) {
    console.warn('[QuietLens] speech recognition:', err.code);
    micErrors++;
    if (err.code !== 'not-allowed' && err.code !== 'service-not-allowed' && micErrors < 3) return new Promise((r) => setTimeout(r, 600));
    micOn = false;
    hud.showCaption(copy.micDeniedCaption, 3600);
    return Promise.resolve();
  }
  const journey = [];

  const LEVEL_PARAM = { easy: 0, normal: 1, hard: 2 };
  const startLevel = LEVEL_PARAM[params.get('level')];
  const difficulty = createDifficulty({
    ...CONFIG.difficulty,
    ...(startLevel !== undefined && { start: startLevel }),
    enabled: CONFIG.difficulty.enabled && params.get('adaptive') !== '0',
  });
  difficulty.onChange((lv) => hud.setLevel(lv, difficulty.levels, difficulty.enabled && stage !== STAGE.TITLE));
  const scorePerPick = (params.get('score') || CONFIG.difficulty.scoreBy) === 'pick';
  function scorePick(valence, label) {
    if (scorePerPick) difficulty.record(valence, label);
  }
  function scoreSentence(rec) {
    if (scorePerPick) return;
    const valence = rec.after ? rec.after.valence : rec.checkin === 'good' ? 1 : -1;
    difficulty.record(valence, `sentence ${rec.n}`);
  }

  // --- keys reach async sequences through one waiter ----------------------------------
  let waiter = null;
  function waitFor(codes) {
    return new Promise((resolve) => { waiter = { codes: new Set(codes), resolve }; });
  }
  function cancelWait() {
    if (!waiter) return;
    const w = waiter;
    waiter = null;
    w.resolve({ code: 'cancel' });
  }
  function dispatch(code, payload) {
    if (!waiter || !waiter.codes.has(code)) return false;
    const w = waiter;
    waiter = null;
    w.resolve({ code, payload });
    return true;
  }
  document.addEventListener('keydown', (e) => {
    if (e.repeat || mirrorUI.active || hud.choiceActive) return;
    if (e.code === 'KeyH' || e.code === 'KeyR') dispatch(e.code);
  });

  // --- particle plumbing -------------------------------------------------------------
  // The ring of golden light around Quinn is a reward (portfolio P7, path C: "Glow
  // turns warm"). There is none at rest; reading well lights it, and it fades once
  // the next sentence is on the board.
  const glow = { level: 0 };
  function lightGlow() {
    gsap.killTweensOf(glow);
    gsap.to(glow, { level: 1, duration: 0.9, ease: 'sine.out' });
  }
  function fadeGlow(duration = 1.4) {
    gsap.killTweensOf(glow);
    if (duration) gsap.to(glow, { level: 0, duration, ease: 'sine.in' });
    else glow.level = 0;
  }
  let auraSuppressed = false; // hidden while the camera is at the mirror
  let mirrorActive = false;

  function updateGlow(now) {
    if (auraSuppressed) { reward.hide(); return; }
    const p = avatar.root.position;
    reward.update(p.x, p.z, glow.level, now * 0.001, CONFIG.reducedMotion ? 0.3 : 1);
  }

  // --- small avatar performances --------------------------------------------------------
  function tweenYaw(target, duration = 0.5) {
    let d = target - avatar.root.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return new Promise((resolve) => {
      gsap.to(avatar.root.rotation, { y: avatar.root.rotation.y + d, duration, ease: 'power2.inOut', onComplete: resolve });
    });
  }
  function flinch() {
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(avatar.bob.rotation, { x: -0.22, duration: 0.12, ease: 'power2.out' });
      tl.to(avatar.bob.rotation, { x: 0, duration: 0.4, ease: 'elastic.out(1, 0.5)' });
    });
  }
  function nod() {
    const tl = gsap.timeline();
    tl.to(avatar.headGroup.rotation, { x: 0.28, duration: 0.16, ease: 'power2.out' });
    tl.to(avatar.headGroup.rotation, { x: 0, duration: 0.3, ease: 'power2.inOut' });
  }

  // --- WALK: one interactable, the board ---------------------------------------------------
  const interactables = [
    {
      id: 'lane-start',
      point: () => school.spots.laneStart,
      label: copy.startPrompt,
      enabled: () => stage === STAGE.WALK,
      action: () => startReading(),
    },
  ];

  function nearestInteractable() {
    let best = null;
    let bestDist = Infinity;
    for (const it of interactables) {
      if (!it.enabled()) continue;
      const p = it.point();
      const d = Math.hypot(avatar.root.position.x - p.x, avatar.root.position.z - p.z);
      if (d <= CONFIG.triggerRadius + 0.4 && d < bestDist) {
        best = it;
        bestDist = d;
      }
    }
    return best;
  }

  // --- title → bookshelf → walk ---------------------------------------------------------------
  async function begin() {
    busy = true;
    applyReducedMotion(hud.reducedMotionChecked);
    sfx.init();
    micOn = hud.micChecked && micSupported();
    hud.hideTitle();
    stage = STAGE.BOOKS;
    // Ask for the microphone now, while the child is choosing a book.
    if (micOn && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then((s) => s.getTracks().forEach((t) => t.stop()))
        .catch(() => {
          micOn = false;
          hud.showCaption(copy.micDeniedCaption, 4000);
        });
    }
    await openShelf();
  }

  /** The shelf, then the classroom. The start of the game, and where the last page leads back to. */
  async function openShelf() {
    stage = STAGE.BOOKS;
    prefetchSpeech(difficulty.pick(story[0]));
    await hud.pickBook({ title: copy.shelfTitle, books: scenario.books, lockedMsg: copy.shelfLocked });
    hud.showCaption('Use W A S D to walk. Press E when a bubble appears.', 4200);
    hud.setObjective(copy.walkObjective);
    hud.setMirrorButton('idle');
    hud.setLevel(difficulty.level, difficulty.levels, difficulty.enabled);
    controls.setMovementEnabled(true);
    lane.showGuide(true);
    stage = STAGE.WALK;
    busy = false;
  }

  async function startReading() {
    busy = true;
    lane.showGuide(false);
    controls.setMovementEnabled(false);
    hud.setPrompt(null);
    hud.setObjective(null);
    sfx.soft();
    const s = school.spots.laneStart;
    await Promise.all([
      new Promise((resolve) => gsap.to(avatar.root.position, { x: s.x, z: s.z, duration: 1.2, ease: 'power2.inOut', onComplete: resolve })),
      tweenYaw(Math.PI, 1.2),
    ]);
    avatar.setCarrying(true);
    lane.showPushBar();
    controls.setLaneMode(true);
    hud.showCaption(copy.firstPushCaption, 3800);
    hud.setObjective(copy.pushObjective);
    stage = STAGE.READING;
    busy = false;
  }

  // --- the child reads aloud -------------------------------------------------------------------
  const stuckAt = (entry, i) => ({ flagged: [{ index: i, reason: 'stuck', word: entry.tokens[i] }] });

  function evaluate(entry, heard) {
    const r = CONFIG.reading;
    return checkReading(entry.tokens, heard.words, {
      arrivals: heard.arrivals,
      alts: heard.alts,
      threshold: r.matchThreshold,
      hesitationMs: r.hesitationMs,
      minWordLen: r.minWordLen,
    });
  }

  /**
   * Mic: listen and compare. Keys always work too — E = "I read it",
   * H = "I got stuck" (trickiest word), click a word = "stuck here".
   * @returns {Promise<{flagged: Array<{index:number, reason:string}>}>}
   */
  async function childReadsAloud(entry, { practice = false } = {}) {
    stage = practice ? STAGE.PRACTICE : STAGE.LISTEN;
    lane.revealSentence(entry);
    hud.setReadPickable((i) => dispatch('Pick', i));
    let silentTries = 0;
    try {
      for (;;) {
        if (micOn && silentTries < 2) {
          hud.setObjective(copy.yourTurnObjective);
          hud.setListen('listening', copy.listeningLabel);
          sfx.listen();
          const session = listen({ expected: entry.tokens, onUpdate: (t) => hud.setHeard(t) });
          const speech = session.promise.then((r) => ({ kind: 'speech', r }), (err) => ({ kind: 'error', err }));
          const keys = waitFor(['KeyE', 'KeyH', 'Pick']).then((k) => ({ kind: 'key', k }));
          const first = await Promise.race([speech, keys]);
          if (first.kind === 'key') {
            session.stop();
            const s = await speech;
            if (first.k.code === 'Pick') return stuckAt(entry, first.k.payload);
            if (first.k.code === 'KeyH') return stuckAt(entry, trickiestIndex(entry.tokens));
            if (s.kind === 'speech' && s.r.words.length) {
              const res = evaluate(entry, s.r);
              if (!res.heardNothing) return res;
            }
            return { flagged: [] };
          }
          cancelWait();
          if (first.kind === 'error') {
            await micFailed(first.err);
            continue;
          }
          micErrors = 0;
          const res = evaluate(entry, first.r);
          if (res.heardNothing) {
            silentTries++;
            hud.showCaption(copy.heardNothingCaption, 2800);
            continue;
          }
          return res;
        }
        hud.setObjective(copy.yourTurnDemoObjective);
        hud.setListen('demo', copy.demoLabel);
        const k = await waitFor(['KeyE', 'KeyH', 'Pick']);
        if (k.code === 'KeyE') return { flagged: [] };
        if (k.code === 'Pick') return stuckAt(entry, k.payload);
        return stuckAt(entry, trickiestIndex(entry.tokens));
      }
    } finally {
      hud.setListen('off');
      hud.setReadPickable(null);
      hud.setObjective(null);
    }
  }

  /** @returns {Promise<boolean|null>} true = said it, false = not yet, null = heard nothing */
  async function childSaysWord(word) {
    if (micOn) {
      hud.setObjective(fill(copy.yourTurnWord, { word }));
      hud.setListen('listening', copy.listeningLabel);
      sfx.listen();
      const session = listen({ expected: [word], onUpdate: (t) => hud.setHeard(t), maxMs: 7000 });
      const speech = session.promise.then((r) => ({ kind: 'speech', r }), (err) => ({ kind: 'error', err }));
      const keys = waitFor(['KeyE']).then(() => ({ kind: 'key' }));
      const first = await Promise.race([speech, keys]);
      hud.setListen('off');
      hud.setObjective(null);
      if (first.kind === 'key') {
        session.stop();
        const s = await speech;
        if (s.kind === 'speech' && s.r.words.length) return saidWord(word, s.r.words, CONFIG.reading.matchThreshold, s.r.alts);
        return true;
      }
      cancelWait();
      if (first.kind === 'error') {
        await micFailed(first.err);
        return childSaysWord(word);
      }
      micErrors = 0;
      if (!first.r.words.length) return null;
      return saidWord(word, first.r.words, CONFIG.reading.matchThreshold, first.r.alts);
    }
    hud.setObjective(fill(copy.yourTurnWordDemo, { word }));
    hud.setListen('demo', copy.demoLabel);
    await waitFor(['KeyE']);
    hud.setListen('off');
    hud.setObjective(null);
    nod();
    await speakAsChild(word);
    return true;
  }

  // --- one sentence, start to finish ------------------------------------------------------------
  async function runSentence() {
    if (busy || stage !== STAGE.READING) return;
    busy = true;
    hud.setObjective(null);
    hud.hideCaption();
    sfx.push();

    const i = sentenceIndex;
    const item = story[i];
    const entry = lane.prepare(difficulty.pick(item));
    lane.prefetch(entry);
    const rec = { n: i + 1, index: i, text: entry.text, level: difficulty.level, checkin: null, word: null, before: null, after: null, tries: 0, practiced: 0 };
    journey.push(rec);

    await lane.pushTo(i + 1, avatar.root, { duration: CONFIG.pushDuration, entry });
    // The push is done: the bar folds away and Quinn's arms drop to his sides until the sentence is read.
    lane.hidePushBar();
    avatar.setCarrying(false);
    fadeGlow();
    lane.setArt(item.art, sceneUrl(item.scene));
    if (story[i + 1]) prefetchSpeech(difficulty.pick(story[i + 1]));

    hud.showReadCaption(entry.tokens);
    await lane.readSentence(entry, { onWord: (w) => hud.litReadWord(w) });
    hud.settleReadCaption();

    let outcome = await childReadsAloud(entry);
    for (;;) {
      if (outcome.flagged.length) {
        const f = outcome.flagged[0];
        const act = await flagWord(entry, f);
        if (act === 'retry') {
          await lane.lowerWall();
          hud.showReadCaption(entry.tokens);
          hud.settleReadCaption();
          outcome = await childReadsAloud(entry);
          continue;
        }
        await wordEpisode(entry, f.index, 'flag', rec);
        break;
      }
      stage = STAGE.CHECKIN;
      const c = await hud.choose({ title: copy.checkinTitle, options: scenario.checkin });
      if (c === 'good') {
        rec.checkin = 'good';
        scorePick(1, 'good');
        env.positive({ strength: 1 });
        sfx.bloom();
        nod();
        lightGlow();
        hud.showCaption(copy.goodCaption, 2600);
        break;
      }
      rec.checkin = 'unsure';
      scorePick(-1, 'not sure');
      await wordEpisode(entry, null, 'unsure', rec);
      break;
    }
    scoreSentence(rec);

    hud.hideReadCaption();
    sentenceIndex++;
    if (sentenceIndex >= story.length) {
      await finish();
      return;
    }
    stage = STAGE.READING;
    // Sentence finished: the bar pops out again and Quinn takes hold of it.
    lane.showPushBar();
    avatar.setCarrying(true);
    hud.setObjective(copy.keepPushingObjective);
    busy = false;
  }

  /** The stumbled word is marked, then rises as the wall. P = mirror, R = retry. */
  async function flagWord(entry, f) {
    stage = STAGE.FLAGGED;
    const word = cleanWord(entry.tokens[f.index]);
    hud.showReadCaption(entry.tokens);
    hud.settleReadCaption();
    hud.markReadWord(f.index, 'flag');
    lane.markWord(entry, f.index, 'flag');
    sfx.thud();
    await wait(900);
    await Promise.all([lane.raiseWall(entry, f.index), flinch()]);
    mirror.group.visible = false;
    hud.showCaption(fill(copy.flaggedCaption, { word }), 0);
    hud.setMirrorButton('armed');
    hud.setObjective(copy.flaggedObjective);
    for (;;) {
      const k = await waitFor(['KeyP', 'KeyR', 'KeyE', 'KeyW']);
      if (k.code === 'KeyE' || k.code === 'KeyW') {
        sfx.thud();
        lane.nudge();
        await flinch();
        continue;
      }
      hud.hideCaption();
      hud.setObjective(null);
      hud.setMirrorButton('idle');
      return k.code === 'KeyP' ? 'mirror' : 'retry';
    }
  }

  // --- the mirror -------------------------------------------------------------------------
  let showProps = null;
  async function summonMirrorPOV() {
    auraSuppressed = true;
    controls.setMovementEnabled(false);
    hud.setPrompt(null);
    hud.setObjective(null);
    hud.hideReadCaption();
    hud.hideCaption();
    hud.setMirrorButton('idle');
    sfx.mirrorSummon();

    const off = school.spots.mirrorSummonOffset;
    const spot = { x: avatar.root.position.x + off.x, z: avatar.root.position.z + off.z, rotY: off.rotY };
    await Promise.all([mirror.summonTo(spot), tweenYaw(-Math.PI / 2, 1.4)]);
    mirror.group.rotation.x = 0;
    mirror.group.rotation.z = 0;
    avatar.root.visible = false;
    mirror.setPOV(true);
    if (lane.wall) lane.wall.visible = false;
    const anchor = mirror.povAnchor();
    await controls.pushCameraTo(anchor.position, anchor.lookAt, 2.0);
    showProps = mirror.hideSlivers(camera, school.props);
    postfx?.setSharp?.(true);
    mirror.setReflectionVisible(false);
    mirrorActive = true;
    await wait(250);
  }

  async function leaveMirrorPOV() {
    mirrorUI.hide();
    mirrorActive = false;
    postfx?.setSharp?.(false);
    showProps?.();
    showProps = null;
    avatar.root.visible = true;
    mirror.setReflectionVisible(true);
    mirror.setPOV(false);
    if (lane.wallActive && lane.wall) lane.wall.visible = true;
    const nest = lane.getMirrorNest();
    mirror.setHome(nest);
    await Promise.all([controls.returnCameraToFollow(2.0), mirror.dismiss(nest), tweenYaw(Math.PI, 1.4)]);
    if (lane.wallActive) mirror.group.visible = false;
    auraSuppressed = false;
  }

  /** Name the feeling → build "because" → hear it back. */
  async function mirrorChoose(phase, word, source) {
    const set = phase === 'before' ? scenario.before : scenario.after;
    const options = set.feelings.map((id) => EMOTIONS[id]).filter(Boolean).slice(0, 4);
    mirror.setReflectionVisible(false);
    const headingKey = phase === 'after' ? 'nameTitleAfter' : source === 'unsure' ? 'nameTitleUnsure' : 'nameTitleBefore';
    const feeling = await mirrorUI.pickFeeling({
      heading: fill(copy[headingKey], { word }),
      options,
      otherLabel: copy.otherLabel,
      otherPlaceholder: copy.otherPlaceholder,
    });
    const emo = emotionFor(feeling.id, feeling.custom ? feeling.label : null);
    mirrorUI.showBlank();
    await wait(350);
    const cards = phase === 'after' && emo.valence < 0 ? set.becauseNegative : set.because;
    const because = await mirrorUI.pickBecause({
      heading: copy.becauseTitle,
      cards,
      otherLabel: copy.otherLabel,
      otherPlaceholder: 'type your own reason',
    });
    const sentence = `I feel ${emo.label} because ${because.text}.`;
    mirrorUI.showSentence({ feeling: emo.label, reason: because.text });
    await speakText(sentence);
    await wait(400);
    return { emotion: emo, because, sentence, valence: emo.valence ?? 0 };
  }

  /** Everything that happens around one tricky word, inside one sentence. */
  async function wordEpisode(entry, idx, source, rec) {
    stage = STAGE.MIRROR;
    await summonMirrorPOV();
    if (idx === null) {
      idx = await mirrorUI.pickWord({ heading: copy.pickWordTitle, tokens: entry.tokens, suggested: trickiestIndex(entry.tokens) });
      mirrorUI.showBlank();
      await wait(250);
    }
    const lex = lookupWord(entry.tokens[idx]);
    const word = lex.word;
    rec.word = word;
    rec.source = source;
    prefetchSpeech(word);
    lex.syllables.forEach((s, k) => prefetchSpeech(lex.say?.[k] || s, 'syllable'));

    const before = await mirrorChoose('before', word, source);
    rec.before = before;
    scorePick(before.valence, before.emotion.label);
    await leaveMirrorPOV();

    stage = STAGE.SCAFFOLD;
    if (!lane.wallActive) {
      hud.showReadCaption(entry.tokens);
      hud.markReadWord(idx, 'flag');
      await lane.raiseWall(entry, idx, { quick: true });
      mirror.group.visible = false;
      hud.hideReadCaption();
    }
    await scaffold(lex, rec);

    sfx.unlock();
    await lane.mergeAndShrink();
    hud.showReadCaption(entry.tokens, { targetIndex: idx, done: true });
    hud.showCaption(copy.reopenedCaption, 3000);
    await lane.readSentence(entry, { onWord: (w) => hud.litReadWord(w), keep: [idx] });
    hud.settleReadCaption();
    await wait(400);

    // Same sentence, straight away: how does it feel now?
    stage = STAGE.MIRROR;
    await summonMirrorPOV();
    const after = await mirrorChoose('after', word, source);
    rec.after = after;
    scorePick(after.valence, after.emotion.label);
    if (after.valence < 0) {
      mirrorUI.showMessage(copy.encourage);
      await speakText(copy.encourage);
      await wait(600);
    }
    await leaveMirrorPOV();

    if (after.valence < 0) {
      env.negative();
      await wait(900);
      await practiceLoop(entry, idx, lex, rec);
    } else {
      env.positive({ strength: 2 });
      lightGlow();
      sfx.bloom();
      hud.showReadCaption(entry.tokens, { targetIndex: idx, done: true });
      hud.settleReadCaption();
      await wait(1200);
    }
  }

  /** Sound + meaning, syllable by syllable, then the child says it as often as they like. */
  async function scaffold(lex, rec) {
    const { word, syllables } = lex;
    await lane.splitIntoSyllables(syllables);
    hud.showSyllableCard(lex);
    hud.setObjective(copy.scaffoldObjective);
    for (let s = 0; s < syllables.length; s++) {
      await waitFor(['KeyE', 'KeyW']);
      lane.litSyllable(s);
      hud.litSyllableChip(s);
      nod();
      sfx.select();
      await speakSyllable(syllables[s], lex.say?.[s]);
    }
    hud.setObjective(null);
    hud.settleSyllableChips();
    await wait(200);
    await speakText(word);
    if (lex.meaning) await speakText(fill(copy.meaningLine, { word, meaning: lex.meaning }));

    for (;;) {
      const ok = await childSaysWord(word);
      rec.tries++;
      if (ok === null) {
        hud.showCaption(copy.heardNothingCaption, 2600);
        continue;
      }
      if (!ok) {
        hud.showCaption(copy.wordAlmost, 2600);
        await speakText(word);
        continue;
      }
      sfx.unlock();
      lane.celebrateSyllables();
      nod();
      hud.showCaption(copy.wordNice, 2000);
      hud.hideSyllableCard();
      const c = await hud.choose({ title: fill(copy.againTitle, { word }), options: copy.againOptions });
      if (c === 'ready') break;
      hud.showSyllableCard(lex);
      await speakText(word);
    }
    hud.hideSyllableCard();
  }

  /** "Practise more" until the child says they feel more confident. */
  async function fadeBoard(opacity, duration) {
    lane.active?.words.forEach((w) => gsap.to(w.sprite.material, { opacity, duration, overwrite: true }));
    await wait(duration * 1000);
  }
  async function practiceLoop(entry, idx, lex, rec) {
    stage = STAGE.PRACTICE;
    hud.hideReadCaption();
    let n = 0;
    for (;;) {
      const c = await hud.choose({ title: fill(copy.practiceTitle, { word: lex.word }), options: copy.practiceOptions });
      if (c === 'move') break;
      const pe = lane.prepare(lex.practice[n % lex.practice.length]);
      n++;
      await fadeBoard(0, 0.45);
      lane.showOnBoard(pe);
      fadeBoard(1, 0.6);
      const ti = pe.words.findIndex((w) => w.bareWord === lex.word);
      hud.showReadCaption(pe.tokens, { targetIndex: ti });
      hud.settleReadCaption();
      await wait(2000);
      hud.showReadCaption(pe.tokens, { targetIndex: ti });
      await lane.readSentence(pe, { onWord: (w) => hud.litReadWord(w) });
      hud.settleReadCaption();
      const out = await childReadsAloud(pe, { practice: true });
      if (out.flagged.length) {
        hud.markReadWord(out.flagged[0].index, 'flag');
        hud.showCaption(copy.practiceAlmost, 2600);
      } else {
        hud.showCaption(copy.practiceNice, 2600);
        env.encourage();
        lightGlow();
        sfx.bloom();
      }
      await wait(2900);
      hud.hideReadCaption();
    }
    rec.practiced = n;
    env.encourage();
    if (n) { await fadeBoard(0, 0.45); return; }
    lane.showOnBoard(entry, { opacity: 1 });
    lane.markWord(entry, idx, 'done');
    hud.showReadCaption(entry.tokens, { targetIndex: idx, done: true });
    hud.settleReadCaption();
    await wait(800);
  }

  // --- finale ---------------------------------------------------------------------------------------
  async function finish() {
    stage = STAGE.FINISHED;
    busy = true;
    hud.hideReadCaption();
    hud.setObjective(null);
    hud.showCaption(copy.finishCaption, 2600);
    lane.setWarm();
    env.celebrate();
    sfx.relieved();
    await wait(2200);

    await summonMirrorPOV();
    hud.setMirrorButton('hidden');
    mirrorUI.showBlank();
    const feelingOf = (pick) => pick && { label: pick.emotion.label, face: pick.emotion.face, sentence: pick.sentence };
    const items = journey.map((r) => {
      const e = r.after?.emotion || (r.checkin === 'good' ? EMOTIONS.good : r.before?.emotion) || EMOTIONS.calm;
      const stumbled = !!(r.before && r.after);
      return {
        n: r.n,
        text: r.text,
        word: r.word,
        face: e.face,
        mood: stumbled ? 'neg' : 'pos',
        stumbled,
        art: story[r.index]?.art,
        scene: sceneUrl(story[r.index]?.scene),
        before: feelingOf(r.before),
        after: feelingOf(r.after),
      };
    });
    hud.showCompare({
      items,
      hint: copy.recapHint,
      goodLine: copy.recapGood,
      note: copy.recapNote,
      replay: copy.replayHint,
      onReplay: backToShelf,
    });
    busy = false;
  }

  /** From the last page back to choosing a story, with the classroom as it was at the start. */
  function backToShelf() {
    if (stage !== STAGE.FINISHED || busy) return;
    busy = true;
    stage = STAGE.BOOKS;
    stopSpeaking();
    sfx.soft();
    cancelWait();
    hud.hideCompare();
    mirrorUI.hide();
    mirrorActive = false;
    postfx?.setSharp?.(false);
    showProps?.();
    showProps = null;
    mirror.reset();
    lane.reset();
    env.reset();
    sentenceIndex = 0;
    journey.length = 0;
    difficulty.reset();
    fadeGlow(0);
    auraSuppressed = false;
    gsap.killTweensOf(avatar.root.position);
    gsap.killTweensOf(avatar.root.rotation);
    avatar.root.visible = true;
    avatar.root.position.copy(school.spots.avatarStart);
    avatar.root.rotation.set(0, Math.PI, 0);
    avatar.setCarrying(false);
    controls.setLaneMode(false);
    controls.setMovementEnabled(false);
    controls.resetCamera();
    hud.hideCaption();
    hud.setObjective(null);
    hud.setMirrorButton('hidden');
    hud.setLevel(difficulty.level, difficulty.levels, false);
    openShelf();
  }

  // --- input routing -----------------------------------------------------------------------------------
  function onE() {
    if (stage === STAGE.TITLE) {
      begin();
      return;
    }
    if (mirrorUI.active || hud.choiceActive) return;
    if (dispatch('KeyE')) return;
    if (busy) return;
    if (stage === STAGE.WALK) {
      const it = nearestInteractable();
      if (it) it.action();
    } else if (stage === STAGE.READING) {
      runSentence();
    }
  }

  /** W / ↑ while in lane mode — same as E for pushing. */
  function onPushKey() {
    if (mirrorUI.active || hud.choiceActive) return;
    if (dispatch('KeyW')) return;
    if (!busy && stage === STAGE.READING) runSentence();
  }

  function onP() {
    if (mirrorUI.active || hud.choiceActive) return;
    if (dispatch('KeyP')) return;
    if (!busy && (stage === STAGE.WALK || stage === STAGE.READING)) {
      sfx.soft();
      hud.showCaption('The mirror comes when a word feels tricky — or when you choose “not sure”.', 3000);
    }
  }

  // --- per-frame -------------------------------------------------------------------------------------------
  const headWorld = new THREE.Vector3();
  const cornerTmp = new THREE.Vector3();

  function updatePrompt() {
    if (busy || stage !== STAGE.WALK) {
      hud.setPrompt(null);
      return;
    }
    const it = nearestInteractable();
    if (!it) {
      hud.setPrompt(null);
      return;
    }
    headWorld.set(avatar.root.position.x, avatar.root.position.y + 2.0, avatar.root.position.z);
    headWorld.project(camera);
    hud.setPrompt(it.label, (headWorld.x * 0.5 + 0.5) * window.innerWidth, (-headWorld.y * 0.5 + 0.5) * window.innerHeight);
  }

  function projectMirrorUI() {
    if (!mirrorActive) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of mirror.glassCorners()) {
      cornerTmp.copy(c).project(camera);
      const sx = (cornerTmp.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-cornerTmp.y * 0.5 + 0.5) * window.innerHeight;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
    mirrorUI.setRect({ left: minX, top: minY, width: maxX - minX, height: maxY - minY });
  }

  function update(now, dt) {
    if (!mirror.summoned && !mirror.travelling) {
      const nest = lane.getMirrorNest();
      mirror.group.position.set(nest.x, nest.y, nest.z);
      mirror.setHome(nest);
    }
    updateGlow(now);
    updatePrompt();
    projectMirrorUI();
    env.update(dt);
  }

  return {
    begin,
    onE,
    onP,
    onPushKey,
    update,
    get glow() { return glow.level; },
    get stage() { return stage; },
    get busy() { return busy; },
    get waiting() { return waiter ? [...waiter.codes] : []; },
    get journey() { return journey; },
    get sentenceIndex() { return sentenceIndex; },
    get micOn() { return micOn; },
    difficulty,
    STAGE,
  };
}
