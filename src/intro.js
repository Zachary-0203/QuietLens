import gsap from 'gsap';

/**
 * The opening: the game's icon on a soft blur of its colours. Quinn climbs up to the
 * ledge while the bar fills; at 100 he blinks and the icon settles on the title card.
 * The page itself (index.html, #loading) draws the first picture, so it is there at once.
 * Frames: public/intro/000–105 climb, 106–132 blink, 30 a second.
 */
const CLIMB = 105;
const LAST = 132;
const url = (i) => `${import.meta.env.BASE_URL}intro/${String(i).padStart(3, '0')}.webp`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createIntro({ calm = false } = {}) {
  const root = document.getElementById('loading');
  const icon = document.getElementById('load-icon');
  const fill = document.getElementById('load-fill');
  const label = document.getElementById('load-label');
  const logo = document.getElementById('title-logo');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const frames = [];
  let skipped = false;
  let loaded = 0; // frames ready without a gap

  const loading = Promise.all(Array.from({ length: LAST + 1 }, async (_, i) => {
    const r = await fetch(url(i));
    if (!r.ok) throw new Error(`intro ${r.status}`);
    frames[i] = await createImageBitmap(await r.blob());
    while (frames[loaded]) loaded++;
  }));
  loading.catch(() => { skipped = true; }); // no animation is no reason not to play

  root.addEventListener('click', () => { skipped = true; });

  const draw = (i) => {
    if (!frames[i]) return;
    if (!canvas.isConnected) icon.append(canvas);
    ctx.clearRect(0, 0, 768, 768);
    ctx.drawImage(frames[i], 0, 0);
  };
  const show = (t) => {
    fill.style.width = `${t * 100}%`;
    label.textContent = `${Math.round(t * 100)}%`;
    label.style.color = '';
  };
  /** Runs step(0…1) over ms; the climb also waits for its pictures to arrive. */
  const play = (ms, step, limit = () => 1) => new Promise((done) => {
    let t = 0;
    let last = performance.now();
    const tick = (now) => {
      t = Math.max(t, Math.min(limit(), t + Math.min(250, Math.max(0, now - last)) / ms));
      last = now;
      if (skipped) t = 1;
      step(t);
      if (t < 1) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  });

  return {
    /** Any press goes straight to the title page. */
    skip() { skipped = true; },
    /** @param {() => void} onReveal puts the title page underneath, before the blur clears */
    async play(onReveal) {
      const at = () => Math.max(0, Math.min(1, loaded / (CLIMB + 1)));
      if (calm) {
        await play(1500, show);
        await Promise.race([loading.catch(() => {}), wait(4000)]);
        draw(CLIMB);
        if (!skipped) await wait(500);
      } else {
        await play(5600, (t) => { draw(Math.round(t * CLIMB)); show(t); }, at);
        if (!skipped) await play(900, (t) => draw(CLIMB + Math.round(t * (LAST - CLIMB))));
        draw(CLIMB);
        if (!skipped) await wait(400);
      }
      onReveal();
      const a = icon.getBoundingClientRect();
      const b = logo.getBoundingClientRect();
      root.classList.add('leave');
      if (!skipped && !calm && b.width) {
        logo.style.visibility = 'hidden';
        await new Promise((done) => {
          gsap.to(icon, {
            x: b.left + b.width / 2 - a.left - a.width / 2,
            y: b.top + b.height / 2 - a.top - a.height / 2,
            scale: b.width / a.width,
            duration: 1.3,
            ease: 'power2.inOut',
            onComplete: done,
          });
        });
        logo.style.visibility = '';
      } else {
        icon.style.transition = 'opacity .35s ease';
        icon.style.opacity = '0';
        await wait(400);
      }
      root.classList.add('hidden');
      frames.forEach((f) => f?.close?.());
    },
  };
}
