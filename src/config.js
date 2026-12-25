/**
 * Central tunables, exposed per PRD §7 (trigger radius configurable),
 * §10 (durations), §12/§13 (reduced motion + performance tiers).
 */
export const CONFIG = {
  // Interaction
  triggerRadius: 1.8, // ~1.5–2 avatar body widths, PRD §7

  // Reading lane (Scenario A): one push = one sentence.
  pushStep: 1.2, // world units the child + lens travel per push
  lensAhead: 0.95, // lens sits this far in front of the child
  pushDuration: 1.5,
  // The lane is this long no matter how many sentences the story has;
  // pushStep shrinks for longer stories so the board never hits the back wall.
  laneLength: 6.0,

  // Reading aloud (the child's turn). Tolerance lives here.
  reading: {
    // How close a heard word must be to the written one (0–1). Lower = more
    // forgiving. Sound-alike words and alternative recogniser guesses also pass.
    matchThreshold: 0.6,
    // Silence longer than this between two words counts as hesitation.
    hesitationMs: 4000,
    // Words shorter than this are never flagged (recognisers drop "a", "on"…).
    minWordLen: 3,
    // Stop listening after this much silence once the child has started.
    silenceMs: 2600,
    // Give up if nothing at all is heard for this long.
    noSpeechMs: 9000,
    // Extra time after the last word is heard, so a trailing word is not cut.
    endGraceMs: 700,
  },

  // Adaptive difficulty: two negative in a row → simpler wording,
  // two positive in a row → richer wording. Mixed keeps the level.
  // scoreBy 'sentence': one score per sentence — the feeling the child ends
  // it with. 'pick' (or ?score=pick): every feeling pick scores on its own,
  // so a stumbled sentence (two mirror picks) can never alternate with the next.
  difficulty: { enabled: true, start: 1, levels: 3, scoreBy: 'sentence' },
  // Mirror point-of-view: camera distance from the glass when summoned.
  mirrorPovDistance: 2.75,
  mirrorPovHeight: 2.05,

  // Movement
  walkSpeed: 3.4,
  carrySpeedFactor: 0.87, // ~13% slower while carrying, PRD §8.4

  // Locked-angle cinematic camera (samsy.ninja-style): rotation never
  // changes while walking. The rig only dollies in/out so the whole
  // classroom stays in frame; the avatar walks through the shot.
  camPitch: -0.16,
  camYaw: 0,
  camLookHeight: 1.25,
  camLateralFollow: 0.58, // enough that the child never reaches the frame edge
  camDepthFollow: 0.60,
  camMinDistance: 4.0, // deep in the room — the rig has dollied all the way in
  camMaxDistance: 5.9, // child near the front — rig sits back
  camSideZoomOut: 0.9,
  camFollowDamping: 2.2,
  camZoomDamping: 1.7,
  // Kept for any leftover callers; the follow rig no longer uses it.
  camOffset: { x: 0, y: 2.2, z: 7.4 },

  // Durations (seconds), PRD §10
  camPush: 1.6, // scene cuts at 0.5× speed
  pickPlace: 0.8, // 0.6–1.2
  establishParticles: 2.0, // 1.5–2.5
  worriedToRelieved: 3.2, // 2.5–4.0
  sentenceForm: 2.5, // 2.0–3.0
  sentenceHold: 3.6, // long enough for a child to read

  // Reduced motion (PRD §12): lower particle count, vibration, camera motion
  reducedMotion: false,
};

export function applyReducedMotion(on) {
  CONFIG.reducedMotion = on;
}
