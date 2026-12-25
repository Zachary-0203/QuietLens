import { faceSVG } from './faceIcons.js';

/**
 * DOM HUD manager: loading, title, bookshelf, E prompt above the avatar's
 * head, captions, the word-by-word reading caption (words are clickable =
 * "I got stuck here"), the listening pill, choice cards (sentence check-in,
 * say-it-again, practise-more), the mirror button, the syllable scaffold
 * card, the reading-level pill and the final compare card.
 */
export function createHUD() {
  const el = (id) => document.getElementById(id);

  const loading = el('loading');
  const loadFill = el('load-fill');
  const titleScreen = el('title-screen');
  const titleGoal = el('title-goal');
  const ePrompt = el('e-prompt');
  const ePromptLabel = el('e-prompt-label');
  const caption = el('caption');
  const readCaption = el('read-caption');
  const objective = el('objective');
  const mirrorBtn = el('mirror-btn');
  const syllableCard = el('syllable-card');
  const sylChips = el('syl-chips');
  const sylMeta = el('syl-meta');
  const compareCard = el('compare-card');
  const compareStory = el('compare-story');
  const compareHint = el('compare-hint');
  const compareArc = el('compare-arc');
  const compareJourney = el('compare-journey');
  const becauseBefore = el('because-before');
  const becauseAfter = el('because-after');
  const compareNote = el('compare-note');
  const detailScene = el('detail-scene');
  const detailSceneArt = el('detail-scene-art');
  const detailSceneLine = el('detail-scene-line');
  const detailMoved = el('detail-moved');
  const detailMovedArt = el('detail-moved-art');
  const replayLabel = el('replay-label');
  const reducedMotionCheckbox = el('reduced-motion');
  const micCheckbox = el('use-mic');
  const micRow = el('use-mic-row');
  const fps = el('fps');
  const voiceInfo = el('voice-info');
  const listenPill = el('listen-pill');
  const listenState = el('lp-state');
  const listenHeard = el('lp-heard');
  const choiceCard = el('choice-card');
  const levelPill = el('level-pill');
  const shelf = el('bookshelf');

  let captionTimer = null;
  let readWords = [];
  let onReadPick = null;
  let capture = null;
  let choiceActive = false;

  readCaption.addEventListener('click', (e) => {
    const span = e.target.closest('.w');
    if (!span || !onReadPick) return;
    onReadPick(Number(span.dataset.i));
  });

  const digitIndex = (e) => {
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    return m ? Number(m[1]) - 1 : -1;
  };
  const isConfirm = (e) => e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space' || e.code === 'NumpadEnter';

  let compareKeys = null;
  return {
    setCaptureHandler(fn) { capture = fn; },

    // --- loading -------------------------------------------------------------
    setLoadProgress(p) {
      if (loadFill) loadFill.style.width = `${Math.round(p * 100)}%`;
    },
    hideLoading() {
      loading.classList.add('hidden');
    },

    // --- title ---------------------------------------------------------------
    setTitleGoal(html) { if (html) titleGoal.innerHTML = html; },
    showTitle() { titleScreen.classList.remove('hidden'); },
    hideTitle() { titleScreen.classList.add('hidden'); },
    get reducedMotionChecked() { return reducedMotionCheckbox.checked; },
    setMicOption({ supported, checked }) {
      micCheckbox.checked = supported && checked;
      micCheckbox.disabled = !supported;
      micRow.classList.toggle('disabled', !supported);
      if (!supported) micRow.title = 'This browser cannot listen — use Chrome, Edge or Safari for the microphone.';
    },
    get micChecked() { return micCheckbox.checked && !micCheckbox.disabled; },

    // --- bookshelf (only one book can be opened) --------------------------------
    pickBook({ title, books, lockedMsg }) {
      shelf.querySelector('.shelf-title').textContent = title;
      const row = shelf.querySelector('.shelf-books');
      row.innerHTML = '';
      const els = books.map((b, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'book' + (b.available ? '' : ' locked');
        btn.style.setProperty('--book', b.color);
        btn.innerHTML = `<span class="book-emoji">${b.emoji}</span><span class="book-title">${b.title}</span>${b.available ? '' : '<span class="book-lock">🔒</span>'}<span class="book-num">${i + 1}</span>`;
        row.appendChild(btn);
        return btn;
      });
      let sel = Math.max(0, books.findIndex((b) => b.available));
      const paint = () => els.forEach((b, i) => b.classList.toggle('selected', i === sel));
      paint();
      shelf.classList.add('visible');
      capture?.(true);
      return new Promise((resolve) => {
        const choose = (i) => {
          if (!books[i].available) {
            els[i].classList.remove('shake');
            void els[i].offsetWidth;
            els[i].classList.add('shake');
            this.showCaption(lockedMsg, 2200);
            return;
          }
          document.removeEventListener('keydown', onKey, true);
          els[i].classList.add('chosen');
          setTimeout(() => {
            shelf.classList.remove('visible');
            capture?.(false);
            resolve(books[i]);
          }, 450);
        };
        const onKey = (e) => {
          const d = digitIndex(e);
          if (e.code === 'KeyD' || e.code === 'ArrowRight') sel = Math.min(books.length - 1, sel + 1);
          else if (e.code === 'KeyA' || e.code === 'ArrowLeft') sel = Math.max(0, sel - 1);
          else if (d >= 0 && d < books.length) sel = d;
          else if (isConfirm(e)) { e.preventDefault(); e.stopPropagation(); choose(sel); return; }
          else return;
          e.preventDefault();
          e.stopPropagation();
          paint();
        };
        document.addEventListener('keydown', onKey, true);
        els.forEach((b, i) => {
          b.addEventListener('mousemove', (e) => { if (!e.movementX && !e.movementY) return;  sel = i; paint(); });
          b.addEventListener('click', (e) => { e.preventDefault(); sel = i; paint(); choose(i); });
        });
      });
    },

    // --- E prompt above avatar head -------------------------------------------
    setPrompt(label, screenX, screenY) {
      if (!label) {
        ePrompt.classList.remove('visible');
        return;
      }
      ePromptLabel.textContent = label;
      ePrompt.style.left = `${screenX}px`;
      ePrompt.style.top = `${screenY}px`;
      ePrompt.classList.add('visible');
    },

    // --- captions --------------------------------------------------------------
    showCaption(text, durationMs = 3200) {
      caption.textContent = text;
      caption.classList.add('visible');
      clearTimeout(captionTimer);
      if (durationMs > 0) {
        captionTimer = setTimeout(() => caption.classList.remove('visible'), durationMs);
      }
    },
    hideCaption() {
      clearTimeout(captionTimer);
      caption.classList.remove('visible');
    },

    // --- reading caption (mirrors the 3D board, word by word) -------------------
    showReadCaption(tokens, { targetIndex = -1, done = false } = {}) {
      readCaption.innerHTML = '';
      readWords = tokens.map((t, i) => {
        const span = document.createElement('span');
        span.className = 'w' + (i === targetIndex ? ' target' + (done ? ' done' : '') : '');
        span.dataset.i = String(i);
        span.textContent = t;
        readCaption.appendChild(span);
        if (i < tokens.length - 1) readCaption.appendChild(document.createTextNode(' '));
        return span;
      });
      readCaption.classList.add('visible');
      caption.classList.add('raised');
    },
    litReadWord(i) {
      readWords.forEach((w, k) => {
        w.classList.toggle('now', k === i);
        if (k < i) w.classList.add('lit');
      });
      if (readWords[i]) readWords[i].classList.add('lit');
    },
    settleReadCaption({ upTo } = {}) {
      readWords.forEach((w, k) => {
        w.classList.remove('now');
        if (upTo === undefined || k < upTo) w.classList.add('lit');
      });
    },
    /** @param {'flag'|'done'|null} kind */
    markReadWord(i, kind) {
      const w = readWords[i];
      if (!w) return;
      w.classList.remove('flag', 'target', 'done');
      if (kind === 'flag') w.classList.add('flag');
      if (kind === 'done') w.classList.add('target', 'done');
    },
    /** While on, clicking a word means "I got stuck here". */
    setReadPickable(fn) {
      onReadPick = fn;
      readCaption.classList.toggle('pickable', !!fn);
    },
    hideReadCaption() {
      readCaption.classList.remove('visible', 'pickable');
      readCaption.innerHTML = '';
      readWords = [];
      onReadPick = null;
      caption.classList.remove('raised');
    },

    // --- listening pill -----------------------------------------------------------
    /** @param {'off'|'listening'|'demo'} state */
    setListen(state, label = '') {
      listenPill.classList.toggle('visible', state !== 'off');
      listenPill.classList.toggle('demo', state === 'demo');
      listenPill.classList.toggle('live', state === 'listening');
      listenState.textContent = label;
      if (state !== 'listening') listenHeard.textContent = '';
    },
    setHeard(text) {
      listenHeard.textContent = text ? `“${text}”` : '';
    },

    // --- choice card (keyboard: A/D or 1/2, E to pick; mouse works too) ----------
    choose({ title, subtitle = '', options }) {
      choiceCard.querySelector('.cc-title').textContent = title;
      choiceCard.querySelector('.cc-sub').textContent = subtitle;
      const row = choiceCard.querySelector('.cc-opts');
      row.innerHTML = '';
      const els = options.map((o, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cc-opt';
        b.dataset.id = o.id;
        b.innerHTML = `<span class="cc-num">${i + 1}</span><span class="cc-face">${faceSVG(o.face)}</span><span class="cc-label">${o.label}</span><span class="cc-hint">${o.hint || ''}</span>`;
        row.appendChild(b);
        return b;
      });
      let sel = 0;
      const paint = () => els.forEach((b, i) => b.classList.toggle('selected', i === sel));
      paint();
      choiceCard.classList.add('visible');
      choiceActive = true;
      capture?.(true);
      return new Promise((resolve) => {
        const finish = (i) => {
          document.removeEventListener('keydown', onKey, true);
          els[i].classList.add('chosen');
          setTimeout(() => {
            choiceCard.classList.remove('visible');
            choiceActive = false;
            capture?.(false);
            resolve(options[i].id);
          }, 320);
        };
        const onKey = (e) => {
          if (e.repeat) return;
          const d = digitIndex(e);
          if (['KeyD', 'ArrowRight', 'KeyS', 'ArrowDown'].includes(e.code)) sel = (sel + 1) % els.length;
          else if (['KeyA', 'ArrowLeft', 'KeyW', 'ArrowUp'].includes(e.code)) sel = (sel - 1 + els.length) % els.length;
          else if (d >= 0 && d < els.length) sel = d;
          else if (isConfirm(e)) { e.preventDefault(); e.stopPropagation(); finish(sel); return; }
          else return;
          e.preventDefault();
          e.stopPropagation();
          paint();
        };
        document.addEventListener('keydown', onKey, true);
        els.forEach((b, i) => {
          b.addEventListener('mousemove', (e) => { if (!e.movementX && !e.movementY) return;  sel = i; paint(); });
          b.addEventListener('click', (e) => { e.preventDefault(); finish(i); });
        });
      });
    },
    get choiceActive() { return choiceActive; },

    // --- objective pill ---------------------------------------------------------
    setObjective(text) {
      if (!text) {
        objective.classList.remove('visible');
        return;
      }
      objective.textContent = text;
      objective.classList.add('visible');
    },

    // --- reading level ------------------------------------------------------------
    setLevel(level, levels, enabled) {
      levelPill.classList.toggle('visible', enabled);
      const dots = Array.from({ length: levels }, (_, i) => `<i class="${i <= level ? 'on' : ''}"></i>`).join('');
      levelPill.innerHTML = `<span>wording</span>${dots}`;
      levelPill.classList.remove('bump');
      void levelPill.offsetWidth;
      levelPill.classList.add('bump');
    },

    // --- mirror button -----------------------------------------------------------
    /** @param {'hidden'|'idle'|'armed'} state */
    setMirrorButton(state) {
      mirrorBtn.classList.toggle('visible', state !== 'hidden');
      mirrorBtn.classList.toggle('armed', state === 'armed');
    },
    onMirrorClick(fn) {
      mirrorBtn.addEventListener('click', (e) => {
        e.preventDefault();
        mirrorBtn.blur();
        fn();
      });
    },

    // --- syllable scaffold card: always both sound and meaning ------------------------
    showSyllableCard({ syllables, phonetic, meaning }) {
      sylChips.innerHTML = '';
      syllables.forEach((s, i) => {
        const chip = document.createElement('span');
        chip.className = 'syl';
        chip.textContent = s;
        sylChips.appendChild(chip);
        if (i < syllables.length - 1) {
          const dot = document.createElement('span');
          dot.className = 'dot';
          dot.textContent = '·';
          sylChips.appendChild(dot);
        }
      });
      const parts = [];
      if (phonetic) parts.push(`<span class="syl-sound">🔊 ${phonetic}</span>`);
      if (meaning) parts.push(`<span class="syl-mean">💡 means <b>${meaning}</b></span>`);
      sylMeta.innerHTML = parts.join('');
      syllableCard.classList.add('visible');
    },
    litSyllableChip(i) {
      const chips = sylChips.querySelectorAll('.syl');
      chips.forEach((c, k) => {
        c.classList.toggle('lit', k === i);
        if (k < i) c.classList.add('done');
      });
    },
    settleSyllableChips() {
      sylChips.querySelectorAll('.syl').forEach((c) => {
        c.classList.remove('lit');
        c.classList.add('done');
      });
    },
    hideSyllableCard() {
      syllableCard.classList.remove('visible');
    },

    // --- compare card ------------------------------------------------------------------
    /**
     * End card: the whole story on top, one face per sentence below it, and a
     * detail area for the selected sentence (A / D or ← / →).
     * Smooth sentences show their scene; stumbled ones show how the feeling moved.
     * `items`: { n, text, word, face, mood: 'pos'|'neg', stumbled, art, scene, before, after }
     */
    hideCompare() {
      compareCard.classList.remove('visible');
      if (compareKeys) document.removeEventListener('keydown', compareKeys, true);
      compareKeys = null;
    },

    showCompare({ items = [], hint, goodLine, note, replay, onReplay }) {
      if (replay) replayLabel.textContent = replay;
      compareHint.textContent = hint || '';
      compareNote.textContent = note || '';

      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const markWord = (text, word) => {
        const safe = esc(text);
        if (!word) return safe;
        const re = new RegExp(`\\b(${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`, 'i');
        return safe.replace(re, '<span class="sr-word">$1</span>');
      };
      compareStory.innerHTML = items
        .map((it, i) => `<span class="sr ${it.mood}" data-i="${i}">${markWord(it.text, it.stumbled ? it.word : null)}</span>`)
        .join(' ');
      compareJourney.innerHTML = items
        .map((it, i) => `<div class="jn ${it.mood}" data-i="${i}"><div class="jn-face">${faceSVG(it.face)}</div><span class="jn-n">${it.n}</span>${it.stumbled && it.word ? `<span class="jn-word">${esc(it.word)}</span>` : ''}</div>`)
        .join('');

      const quote = (s, label) => (s ? `“${esc(s).replace(esc(label), `<b>${esc(label)}</b>`)}”` : '');
      let current = -1;
      const select = (i) => {
        if (i === current || !items[i]) return;
        current = i;
        const it = items[i];
        compareStory.querySelectorAll('.sr').forEach((s) => s.classList.toggle('on', Number(s.dataset.i) === i));
        compareJourney.querySelectorAll('.jn').forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === i));
        detailScene.classList.remove('on');
        detailMoved.classList.remove('on');
        void detailScene.offsetWidth;
        const art = it.scene ? `<img src="${esc(it.scene)}" alt="" />` : esc(it.art || '');
        if (it.stumbled && it.before && it.after) {
          detailMovedArt.innerHTML = art;
          compareArc.innerHTML = `
            <div class="arc-node before"><div class="arc-face">${faceSVG(it.before.face)}</div><span>${esc(it.before.label)}</span></div>
            <div class="arc-arrow">→</div>
            <div class="arc-node after"><div class="arc-face">${faceSVG(it.after.face)}</div><span>${esc(it.after.label)}</span></div>`;
          becauseBefore.innerHTML = quote(it.before.sentence, it.before.label);
          becauseAfter.innerHTML = quote(it.after.sentence, it.after.label);
          detailMoved.classList.add('on');
        } else {
          detailSceneArt.innerHTML = art;
          detailSceneLine.textContent = goodLine || '';
          detailScene.classList.add('on');
        }
      };
      if (compareKeys) document.removeEventListener('keydown', compareKeys, true);
      compareKeys = (e) => {
        if (!compareCard.classList.contains('visible')) return;
        if (e.code === 'KeyE' || e.code === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) onReplay?.();
          return;
        }
        const step = { KeyD: 1, ArrowRight: 1, KeyA: -1, ArrowLeft: -1 }[e.code];
        if (!step) return;
        e.preventDefault();
        e.stopPropagation();
        select((current + step + items.length) % items.length);
      };
      document.addEventListener('keydown', compareKeys, true);
      el('replay-hint').onclick = () => onReplay?.();

      const firstStumble = items.findIndex((it) => it.stumbled);
      select(firstStumble >= 0 ? firstStumble : 0);
      compareCard.classList.add('visible');
    },

    // --- fps / voice --------------------------------------------------------------------
    setFPS(value) {
      if (fps) fps.textContent = String(value) + ' fps';
    },
    setVoiceInfo(text) {
      if (voiceInfo) voiceInfo.textContent = text;
    },
  };
}
