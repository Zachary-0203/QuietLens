import { faceSVG, cardArt } from './faceIcons.js';

/**
 * What appears *inside the glass* when the mirror is the whole view.
 *
 * A DOM layer projected onto the mirror's glass rectangle (see flow.js →
 * setRect). Two pickers — feeling palette (Scenario A step 2) and "because"
 * cards (step 3) — plus the assembled sentence. Keyboard first (A/D or W/S
 * / digits / E / Enter), mouse also works. "Something else" always exists and
 * opens a text box; while typing, every game key is ignored.
 *
 * The mirror never asks "how do you feel?" — titles are statements the child
 * completes (proposal §3.1, non-interrogative).
 */
export function createMirrorUI({ onCapture, sfx } = {}) {
  const root = document.getElementById('mirror-ui');
  const title = root.querySelector('.mu-title');
  const body = root.querySelector('.mu-body');
  const hint = root.querySelector('.mu-hint');

  /**
   * Cover-page heading: the quoted word in gold, and the second sentence on its
   * own line (“bewildered” made you pause. / Right now, this feels like…).
   */
  function setTitle(heading) {
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    let html = esc(heading || '');
    html = html.replace(/(“[^”]+”)/, '<span class="mu-key">$1</span>');
    html = html.replace(/\. (?=\S)/, '.<br>');
    title.innerHTML = html;
  }

  let active = false;
  let handler = null; // current keydown handler for the open picker
  let typing = false;

  function setRect({ left, top, width, height }) {
    // Sit on the same layer as the mirror, but larger than the glass so
    // options and cards can spill past the wooden frame instead of clipping.
    const padX = width * 0.16;
    const padY = height * 0.08;
    root.style.left = `${left - padX}px`;
    root.style.top = `${top - padY}px`;
    root.style.width = `${width + padX * 2}px`;
    root.style.height = `${height + padY * 2}px`;
    root.style.fontSize = `${Math.max(12, Math.min(30, height / 34))}px`;
    // the glass itself, for layout that must stay inside it (1em = glass height / 34)
    root.style.setProperty('--gw', `${width}px`);
    root.style.setProperty('--gy', `${padY}px`);
  }

  function show() {
    active = true;
    root.classList.add('visible');
    onCapture?.(true);
  }

  function hide() {
    active = false;
    typing = false;
    handler = null;
    root.classList.remove('visible');
    body.innerHTML = '';
    title.textContent = '';
    hint.innerHTML = '';
    onCapture?.(false);
  }

  document.addEventListener('keydown', (e) => {
    if (!active || !handler) return;
    handler(e);
  }, true);

  const isConfirm = (e) => e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space' || e.code === 'NumpadEnter';

  function digitIndex(e) {
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    return m ? Number(m[1]) - 1 : -1;
  }

  /**
   * Feeling palette: vertical list of Quinn's faces + words + "something else".
   * @returns {Promise<{id:string,label:string,custom?:boolean}>}
   */
  function pickFeeling({ heading, options, otherLabel, otherPlaceholder, onPreview }) {
    show();
    setTitle(heading);
    hint.innerHTML = '<kbd>W</kbd><kbd>S</kbd> choose &nbsp; <kbd>E</kbd> pick';
    body.innerHTML = '';
    const list = document.createElement('div');
    list.className = 'mu-list';
    body.appendChild(list);

    const items = [...options, { id: 'other', label: otherLabel, hint: 'type your own word', face: 'other', isOther: true }];
    const rows = items.map((opt, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'mu-opt' + (opt.isOther ? ' mu-other' : '');
      row.innerHTML = `
        <span class="mu-num">${i + 1}</span>
        <span class="mu-face">${faceSVG(opt.face)}</span>
        <span class="mu-text"><span class="mu-label">${opt.label}</span><span class="mu-sub">${opt.hint || ''}</span></span>`;
      if (opt.isOther) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'mu-input';
        input.maxLength = 24;
        input.placeholder = otherPlaceholder || 'type your own word';
        input.autocomplete = 'off';
        input.spellcheck = false;
        row.appendChild(input);
      }
      list.appendChild(row);
      return row;
    });

    let sel = 0;
    const paint = () => {
      rows.forEach((r, i) => r.classList.toggle('selected', i === sel));
      onPreview?.(items[sel].isOther ? 'other' : items[sel].id);
    };
    paint();

    return new Promise((resolve) => {
      const finish = (i, customLabel) => {
        sfx?.confirm?.();
        handler = null;
        typing = false;
        const opt = items[i];
        rows.forEach((r, k) => r.classList.toggle('chosen', k === i));
        const label = customLabel || opt.label;
        setTimeout(() => resolve(opt.isOther ? { id: 'other', label, custom: true } : { id: opt.id, label }), 260);
      };
      const openOther = () => {
        const row = rows[rows.length - 1];
        row.classList.add('typing');
        const input = row.querySelector('input');
        typing = true;
        setTimeout(() => input.focus(), 30);
        hint.innerHTML = '<kbd>Enter</kbd> use my word &nbsp; <kbd>Esc</kbd> back';
        input.onkeydown = (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            const v = input.value.trim().toLowerCase();
            if (v) finish(rows.length - 1, v);
          } else if (e.key === 'Escape') {
            typing = false;
            row.classList.remove('typing');
            input.blur();
            hint.innerHTML = '<kbd>W</kbd><kbd>S</kbd> choose &nbsp; <kbd>E</kbd> pick';
          }
        };
      };
      const choose = (i) => {
        if (items[i].isOther) openOther();
        else finish(i);
      };

      rows.forEach((r, i) => {
        r.addEventListener('mousemove', (e) => { if (!e.movementX && !e.movementY) return; 
          if (typing) return;
          sel = i;
          sfx?.select?.();
          paint();
        });
        r.addEventListener('click', (e) => {
          if (typing && i === rows.length - 1) return; // clicking inside the text box
          e.preventDefault();
          sel = i;
          paint();
          choose(i);
        });
      });

      handler = (e) => {
        if (typing) return; // the input owns the keyboard
        const d = digitIndex(e);
        if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          sel = (sel + 1) % rows.length;
          sfx?.select?.();
          paint();
        } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          sel = (sel - 1 + rows.length) % rows.length;
          sfx?.select?.();
          paint();
        } else if (d >= 0 && d < rows.length) {
          sel = d;
          sfx?.select?.();
          paint();
        } else if (isConfirm(e)) {
          e.preventDefault();
          choose(sel);
        } else {
          return;
        }
        e.preventDefault();
      };
    });
  }

  /**
   * "Because" cards: a horizontal cover-flow. Centre card is big; neighbours
   * peek in from the sides. "Something else" is always the last card.
   * @returns {Promise<{id:string,text:string,custom?:boolean}>}
   */
  function pickBecause({ heading, cards, otherLabel, otherPlaceholder }) {
    show();
    setTitle(heading);
    hint.innerHTML = '<kbd>A</kbd><kbd>D</kbd> look &nbsp; <kbd>E</kbd> pick';
    body.innerHTML = '';
    const stage = document.createElement('div');
    stage.className = 'mu-carousel';
    body.appendChild(stage);

    const items = [...cards, { id: 'other', text: otherLabel, art: 'other', isOther: true }];
    const els = items.map((c, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mu-card' + (c.isOther ? ' mu-other' : '');
      card.innerHTML = `
        <span class="mu-card-art">${cardArt(c.art)}</span>
        <span class="mu-card-text">${c.text}</span>
        <span class="mu-num">${i + 1}</span>`;
      if (c.isOther) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'mu-input';
        input.maxLength = 48;
        input.placeholder = otherPlaceholder || 'type your own reason';
        input.autocomplete = 'off';
        input.spellcheck = false;
        card.appendChild(input);
      }
      stage.appendChild(card);
      return card;
    });

    let sel = 0;
    const paint = () => {
      els.forEach((el, i) => {
        const d = i - sel;
        el.classList.toggle('selected', d === 0);
        // Neighbours peek from both sides; centre card is wide and centred.
        // Keep neighbours fully on-stage so their rounded corners are never sliced.
        const x = d * 42; // and inside the glass
        const scale = d === 0 ? 1 : 0.86;
        el.style.transform = `translate(-50%, -50%) translateX(${x}%) scale(${scale})`;
        el.style.opacity = Math.abs(d) > 1 ? 0 : d === 0 ? 1 : 0.62;
        el.style.zIndex = String(10 - Math.abs(d));
        el.style.pointerEvents = Math.abs(d) > 1 ? 'none' : 'auto';
      });
    };
    paint();

    return new Promise((resolve) => {
      const finish = (i, customText) => {
        sfx?.confirm?.();
        handler = null;
        typing = false;
        els.forEach((el, k) => el.classList.toggle('chosen', k === i));
        const c = items[i];
        const text = customText || c.text;
        setTimeout(() => resolve(c.isOther ? { id: 'other', text, custom: true } : { id: c.id, text }), 260);
      };
      const openOther = () => {
        const el = els[els.length - 1];
        el.classList.add('typing');
        const input = el.querySelector('input');
        typing = true;
        setTimeout(() => input.focus(), 30);
        hint.innerHTML = '<kbd>Enter</kbd> use my words &nbsp; <kbd>Esc</kbd> back';
        input.onkeydown = (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            const v = input.value.trim();
            if (v) finish(els.length - 1, v.replace(/[.!?]+$/, '').toLowerCase());
          } else if (e.key === 'Escape') {
            typing = false;
            el.classList.remove('typing');
            input.blur();
            hint.innerHTML = '<kbd>A</kbd><kbd>D</kbd> look &nbsp; <kbd>E</kbd> pick';
          }
        };
      };
      const choose = (i) => {
        if (items[i].isOther) openOther();
        else finish(i);
      };

      els.forEach((el, i) => {
        el.addEventListener('click', (e) => {
          if (typing && i === els.length - 1) return;
          e.preventDefault();
          if (sel !== i) {
            sel = i;
            sfx?.select?.();
            paint();
            return; // first click centres, second picks
          }
          choose(i);
        });
      });

      handler = (e) => {
        if (typing) return;
        const d = digitIndex(e);
        if (e.code === 'KeyD') {
          sel = Math.min(els.length - 1, sel + 1);
          sfx?.select?.();
          paint();
        } else if (e.code === 'KeyA') {
          sel = Math.max(0, sel - 1);
          sfx?.select?.();
          paint();
        } else if (d >= 0 && d < els.length) {
          sel = d;
          sfx?.select?.();
          paint();
        } else if (isConfirm(e)) {
          e.preventDefault();
          choose(sel);
        } else {
          return;
        }
        e.preventDefault();
      };
    });
  }

  /**
   * "Which word felt tricky?" — the words of the sentence as chips.
   * @returns {Promise<number>} index into `tokens`
   */
  function pickWord({ heading, tokens, suggested = 0 }) {
    show();
    setTitle(heading);
    hint.innerHTML = '<kbd>A</kbd><kbd>D</kbd> choose &nbsp; <kbd>E</kbd> pick';
    body.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'mu-words';
    body.appendChild(wrap);
    const els = tokens.map((t, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mu-word';
      b.textContent = t.replace(/[.,!?;:]+$/, '');
      wrap.appendChild(b);
      b.dataset.i = String(i);
      return b;
    });
    let sel = Math.max(0, Math.min(tokens.length - 1, suggested));
    const paint = () => els.forEach((b, i) => b.classList.toggle('selected', i === sel));
    paint();
    return new Promise((resolve) => {
      const finish = (i) => {
        sfx?.confirm?.();
        handler = null;
        els[i].classList.add('chosen');
        setTimeout(() => resolve(i), 260);
      };
      els.forEach((b, i) => {
        b.addEventListener('mousemove', (e) => { if (!e.movementX && !e.movementY) return;  sel = i; sfx?.select?.(); paint(); });
        b.addEventListener('click', (e) => { e.preventDefault(); finish(i); });
      });
      handler = (e) => {
        if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'KeyS' || e.code === 'ArrowDown') {
          sel = (sel + 1) % els.length;
        } else if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyW' || e.code === 'ArrowUp') {
          sel = (sel - 1 + els.length) % els.length;
        } else if (isConfirm(e)) {
          e.preventDefault();
          finish(sel);
          return;
        } else {
          return;
        }
        sfx?.select?.();
        paint();
        e.preventDefault();
      };
    });
  }

  /** A kind line in the glass (encouragement). */
  function showMessage(html) {
    show();
    handler = null;
    title.textContent = '';
    hint.innerHTML = '';
    body.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'mu-sentence mu-message';
    p.innerHTML = html;
    body.appendChild(p);
    requestAnimationFrame(() => p.classList.add('in'));
    return p;
  }

  /** The assembled sentence, shown low in the glass while particles spell it above. */
  function showSentence({ feeling, reason }) {
    show();
    handler = null;
    title.textContent = '';
    hint.innerHTML = '';
    body.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'mu-sentence';
    p.innerHTML = `I feel <b class="mu-feel">${feeling}</b> because <b class="mu-reason">${reason}</b>.`;
    body.appendChild(p);
    requestAnimationFrame(() => p.classList.add('in'));
    return p;
  }

  /** Quiet intermission (particles only) — keeps the layer sized but empty. */
  function showBlank() {
    show();
    handler = null;
    title.textContent = '';
    hint.innerHTML = '';
    body.innerHTML = '';
  }

  return {
    setRect,
    pickFeeling,
    pickBecause,
    pickWord,
    showMessage,
    showSentence,
    showBlank,
    hide,
    get active() { return active; },
    get typing() { return typing; },
  };
}
