/**
 * Quinn's face as small SVG icons — a real bowl-cut that covers the whole
 * crown (dark indigo, fringe above the eyes), matching the 3D character.
 * The hair path must arc UP over the head (SVG sweep=0), not sit as a
 * thin hairline that reads as bald.
 */
const SKIN = '#f6d3b8';
const HAIR = '#3a3566';
const INK = '#3a3350';
const BLUSH = '#f4a39a';

/** Soft 3D shading for the clay heads (glossy plum cap, rounded skin). '@@' becomes a unique id per use. */
const shading = `<defs>
    <radialGradient id="qh@@" cx="0.38" cy="0.22" r="0.85"><stop offset="0" stop-color="#6b6296"/><stop offset="0.45" stop-color="#453d72"/><stop offset="1" stop-color="#2b2550"/></radialGradient>
    <radialGradient id="qs@@" cx="0.45" cy="0.42" r="0.62"><stop offset="0" stop-color="#fbdcc4"/><stop offset="0.65" stop-color="#f5ccb0"/><stop offset="1" stop-color="#e3a98b"/></radialGradient>
    <radialGradient id="qe@@" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="#f8d3ba"/><stop offset="1" stop-color="#e2a688"/></radialGradient>
  </defs>`;

function hairCap() {
  return `${shading}
    <ellipse cx="11.4" cy="38.5" rx="4" ry="4.8" fill="url(#qe@@)"/>
    <ellipse cx="52.6" cy="38.5" rx="4" ry="4.8" fill="url(#qe@@)"/>
    <path d="M12.6 33 C 12.6 48, 21 57, 32 57 C 43 57, 51.4 48, 51.4 33 C 51.4 24, 43 19, 32 19 C 21 19, 12.6 24, 12.6 33 Z" fill="url(#qs@@)"/>
    <path d="M12.6 27 C 11.8 34, 12.8 40.5, 16.6 44.6 C 16.8 41, 17.6 38.6, 18.6 36.6 C 16.6 34, 16.2 31, 16.4 27 Z" fill="url(#qh@@)"/>
    <path d="M51.4 27 C 52.2 34, 51.2 40.5, 47.4 44.6 C 47.2 41, 46.4 38.6, 45.4 36.6 C 47.4 34, 47.8 31, 47.6 27 Z" fill="url(#qh@@)"/>
    <!-- glossy bowl-cut cap: a full dome whose soft hem sits above the eyes -->
    <path d="M12 23.5 C 12 12, 21 6, 32 6 C 43 6, 52 12, 52 23.5 C 52 30.5, 43.5 34.6, 32 34.6 C 20.5 34.6, 12 30.5, 12 23.5 Z" fill="url(#qh@@)"/>
    <ellipse cx="25" cy="13.5" rx="9" ry="4" fill="#fff" opacity="0.1" transform="rotate(-14 25 13.5)"/>
    <ellipse cx="21.4" cy="46" rx="3.6" ry="2" fill="${BLUSH}" opacity="0.7"/>
    <ellipse cx="42.6" cy="46" rx="3.6" ry="2" fill="${BLUSH}" opacity="0.7"/>`;
}

function base(inner, { tilt = 0 } = {}) {
  return `<svg viewBox="4 2 58 58" width="100%" height="100%" aria-hidden="true">
  <g transform="rotate(${tilt} 32 36)">
    ${hairCap()}
    ${inner}
  </g>
</svg>`;
}

const eyesOpen = (dy = 0, r = 2.4) =>
  `<circle cx="25" cy="${40 + dy}" r="${r}" fill="${INK}"/><circle cx="39" cy="${40 + dy}" r="${r}" fill="${INK}"/>`;
const eyesClosed = (curve = 1) =>
  `<path d="M21 41 q4 ${3 * curve} 8 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>
   <path d="M35 41 q4 ${3 * curve} 8 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`;

export const FACES = {
  neutral: base(`${eyesOpen()}<path d="M27 50 q5 3 10 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`),

  worried: base(`
    <path d="M20 34.5 q5 -2.4 10 0" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
    <path d="M34 34.5 q5 -2.4 10 0" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
    ${eyesOpen(1, 2.5)}
    <path d="M27 51 q5 -2.6 10 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`),

  nervous: base(`
    ${eyesOpen(0, 2.1)}
    <path d="M25 50 q2.5 -2 5 0 t5 0 t5 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    <path d="M50 22 q3 4 0 7 q-3 -3 0 -7z" fill="#7cc4ec"/>`),

  scared: base(`
    <circle cx="25" cy="40" r="3.8" fill="#fff"/><circle cx="39" cy="40" r="3.8" fill="#fff"/>
    <circle cx="25" cy="40" r="2.1" fill="${INK}"/><circle cx="39" cy="40" r="2.1" fill="${INK}"/>
    <ellipse cx="32" cy="51" rx="3.2" ry="3.6" fill="${INK}"/>
    <path d="M19 33.5 q6 -2.4 11 -0.4" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
    <path d="M34 33 q6 -2 11 0.5" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>`, { tilt: -3 }),

  confused: base(`
    <path d="M20 35 q5 -0.8 10 1" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
    <path d="M34 33.2 q5 -2.5 10 -0.5" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
    ${eyesOpen(1)}
    <path d="M26 50 q6 -0.8 11 2" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    <text x="50" y="16" font-size="14" font-weight="800" fill="#b894e0" font-family="Baloo 2, sans-serif">?</text>`, { tilt: 5 }),

  relieved: base(`
    ${eyesClosed(1)}
    <path d="M26 50 q6 5 12 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    <path d="M50 42 q4 1 6 -2" stroke="#8fd9c0" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.9"/>
    <path d="M51 47 q4 1 6 -2" stroke="#8fd9c0" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.6"/>`),

  proud: base(`
    ${eyesOpen(-1, 2.2)}
    <path d="M23 49 q9 8 18 0" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M52 12 l1.8 4.2 4.2 1.8 -4.2 1.8 -1.8 4.2 -1.8 -4.2 -4.2 -1.8 4.2 -1.8z" fill="#f5c451"/>
    <path d="M12 18 l1.2 2.8 2.8 1.2 -2.8 1.2 -1.2 2.8 -1.2 -2.8 -2.8 -1.2 2.8 -1.2z" fill="#f5c451" opacity="0.8"/>`, { tilt: -2 }),

  unsure: base(`
    <path d="M20 35.5 q5 -1.2 10 0" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
    <path d="M34 33 q5 -2.6 10 -0.6" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
    ${eyesOpen(1, 2.2)}
    <path d="M26 50.5 q3 -1.6 6 0 t6 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`, { tilt: 3 }),

  calm: base(`
    ${eyesClosed(0.8)}
    <path d="M27 50 q5 3 10 0" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`),

  other: base(`
    ${eyesOpen()}
    <path d="M28 50 h8" stroke="${INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    <circle cx="49" cy="14" r="6" fill="#fff6e8" stroke="#cbb9e8" stroke-width="2"/>
    <!-- three dots drawn as circles so they sit exactly in the bubble's centre (cy=14) -->
    <circle cx="46.9" cy="14" r="0.85" fill="#4a3b52"/><circle cx="49" cy="14" r="0.85" fill="#4a3b52"/><circle cx="51.1" cy="14" r="0.85" fill="#4a3b52"/>`),
};

let uses = 0;
export function faceSVG(expr) {
  // gradient ids must be unique on the page: the same face can be in two cards at once
  return (FACES[expr] || FACES.neutral).replaceAll('@@', `-${++uses}`);
}

function miniHead(x) {
  // the same clay head as the faces, in small
  return `<g transform="translate(${x - 21.5} 18) scale(0.67)">${hairCap()}
    ${eyesOpen(0, 2.6)}<path d="M27 50 q5 3.4 10 0" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
}

export const CARD_ART = {
  word: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <rect x="14" y="26" width="92" height="30" rx="8" fill="#ffd9ad"/>
    <rect x="22" y="36" width="18" height="10" rx="3" fill="#e8623c" opacity="0.9"/>
    <rect x="44" y="36" width="26" height="10" rx="3" fill="#e8623c" opacity="0.7"/>
    <rect x="74" y="36" width="22" height="10" rx="3" fill="#e8623c" opacity="0.5"/>
    <text class="floaty" x="96" y="24" font-size="22" font-weight="800" fill="#b894e0" font-family="Baloo 2, sans-serif">?</text>
    <text class="floaty d2" x="14" y="22" font-size="16" font-weight="800" fill="#b894e0" font-family="Baloo 2, sans-serif">?</text>
  </svg>`,
  watching: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    ${miniHead(24)}${miniHead(60)}${miniHead(96)}
  </svg>`,
  wrong: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <rect x="18" y="28" width="84" height="26" rx="8" fill="#ffd9ad"/>
    <rect x="28" y="37" width="64" height="8" rx="3" fill="#7a6a84" opacity="0.6"/>
    <g class="floaty" stroke="#e8623c" stroke-width="5" stroke-linecap="round">
      <line x1="50" y1="14" x2="70" y2="34"/><line x1="70" y1="14" x2="50" y2="34"/>
    </g>
  </svg>`,
  myself: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    ${miniHead(60)}
    <rect x="47" y="58" width="26" height="16" rx="7" fill="#cbb9e8"/>
    <path class="floaty" d="M92 18 l2.2 5 5 2.2 -5 2.2 -2.2 5 -2.2 -5 -5 -2.2 5 -2.2z" fill="#f5c451"/>
    <path class="floaty d2" d="M24 22 l1.6 3.6 3.6 1.6 -3.6 1.6 -1.6 3.6 -1.6 -3.6 -3.6 -1.6 3.6 -1.6z" fill="#f5c451"/>
  </svg>`,
  help: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <path class="floaty" d="M14 50 q14 -22 34 -8 q6 4 10 2" stroke="#f6d3b8" stroke-width="12" fill="none" stroke-linecap="round"/>
    <path class="floaty d2" d="M106 50 q-14 -22 -34 -8 q-6 4 -10 2" stroke="#e8c39a" stroke-width="12" fill="none" stroke-linecap="round"/>
    <circle cx="60" cy="40" r="7" fill="#4ecfa5"/>
  </svg>`,
  know: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <rect class="snap" x="16" y="30" width="24" height="16" rx="4" fill="#7cc4ec"/>
    <rect class="snap d1" x="48" y="30" width="24" height="16" rx="4" fill="#4ecfa5"/>
    <rect class="snap from-right" x="80" y="30" width="24" height="16" rx="4" fill="#f5c451"/>
    <path class="spark" d="M60 62 l2.2 4.6 5 .8 -3.8 3.2 1.2 4.8 -4.6 -2.6 -4.6 2.6 1.2 -4.8 -3.8 -3.2 5 -.8z" fill="#f5c451"/>
  </svg>`,
  gone: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <rect class="crumble" x="20" y="20" width="22" height="16" rx="3" fill="#e8623c"/>
    <rect class="crumble d1" x="46" y="20" width="22" height="16" rx="3" fill="#e8623c" opacity="0.8"/>
    <rect class="crumble d2" x="72" y="20" width="22" height="16" rx="3" fill="#e8623c" opacity="0.6"/>
    <rect x="30" y="46" width="60" height="6" rx="3" fill="#8fe0a8"/>
    <path d="M60 58 l0 12 m-6 -6 l6 6 6 -6" stroke="#2ba883" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  meaning: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <path d="M60 24 q-18 -8 -38 -4 v40 q20 -4 38 4z" fill="#fff6e8" stroke="#cbb9e8" stroke-width="2.5"/>
    <path d="M60 24 q18 -8 38 -4 v40 q-20 -4 -38 4z" fill="#fff6e8" stroke="#cbb9e8" stroke-width="2.5"/>
    <rect x="30" y="32" width="20" height="4" rx="2" fill="#7a6a84" opacity="0.5"/>
    <rect x="30" y="41" width="16" height="4" rx="2" fill="#7a6a84" opacity="0.5"/>
    <text class="floaty" x="72" y="50" font-size="24" font-weight="800" fill="#b894e0" font-family="Baloo 2, sans-serif">?</text>
  </svg>`,
  silly: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    ${miniHead(60)}
    <path class="floaty" d="M80 26 q4 6 0 10 q-4 -4 0 -10z" fill="#7cc4ec"/>
    <path class="floaty d2" d="M36 30 q3 4 0 7 q-3 -3 0 -7z" fill="#7cc4ec" opacity="0.8"/>
    <ellipse cx="53" cy="47" rx="3" ry="1.6" fill="#f4a39a" opacity="0.9"/>
    <ellipse cx="67" cy="47" rx="3" ry="1.6" fill="#f4a39a" opacity="0.9"/>
  </svg>`,
  forget: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <path d="M30 50 q-12 0 -12 -11 q0 -11 13 -10 q3 -12 17 -11 q10 -8 22 0 q14 -3 18 9 q12 1 12 12 q0 11 -12 11z" fill="#e7e2f0"/>
    <rect class="crumble" x="38" y="34" width="12" height="8" rx="2" fill="#7a6a84" opacity="0.7"/>
    <rect class="crumble d1" x="54" y="34" width="12" height="8" rx="2" fill="#7a6a84" opacity="0.5"/>
    <rect class="crumble d2" x="70" y="34" width="12" height="8" rx="2" fill="#7a6a84" opacity="0.3"/>
  </svg>`,
  hard: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <path class="floaty" d="M18 44 q10 -22 22 0 t22 0 q6 -16 14 -4 q8 14 16 -6 q6 -12 12 4" stroke="#e8623c" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="60" cy="62" r="4" fill="#cbb9e8"/>
  </svg>`,
  other: `<svg viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true">
    <rect x="20" y="26" width="80" height="28" rx="10" fill="#fff6e8" stroke="#cbb9e8" stroke-width="3"/>
    <!-- three dots centred in the pill (centre y=40) -->
    <g class="floaty" fill="#4a3b52"><circle cx="55" cy="40" r="2.1"/><circle cx="60" cy="40" r="2.1"/><circle cx="65" cy="40" r="2.1"/></g>
  </svg>`,
};

export function cardArt(id) {
  return (CARD_ART[id] || CARD_ART.other).replaceAll('@@', `-${++uses}`);
}
