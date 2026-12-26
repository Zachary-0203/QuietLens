/**
 * Scenario A — reading aloud, friction → pride (proposal §4, 情景 A).
 *
 * Everything the level says or shows lives here as data (proposal §3.6:
 * content must be swappable). flow.js never hardcodes a word, a feeling or
 * a reason — it reads this file.
 *
 * Story text: pause marks "-" / "--" / "---" (short / medium / long breath)
 * are only heard, never shown on the board. Each sentence has three wordings
 * [easy, normal, hard]; the story stays the same, only how it is told
 * changes with the child's picks (CONFIG.difficulty).
 *
 * `art` is the emoji fallback; an optional `scene: 'scenes/1.jpg'` (a file
 * in public/) replaces it with a picture above the board and on the end card.
 */
export const scenarioA = {
  id: 'A',
  title: 'The New Boy',

  books: [
    { id: 'new-boy', title: 'The New Boy', emoji: '🗺️', color: '#7cb4dd', available: true },
    { id: 'kite', title: 'The Lost Kite', emoji: '🪁', color: '#f3a07f' },
    { id: 'robot', title: 'Rainy Day Robot', emoji: '🤖', color: '#9fcf8a' },
    { id: 'garden', title: "Grandma's Garden", emoji: '🌻', color: '#f5c451' },
    { id: 'boat', title: 'The Brave Little Boat', emoji: '⛵', color: '#b894e0' },
  ],

  story: [
    {
      art: '🏫',
      scene: 'scenes/1.jpg',
      levels: [
        'On Monday, -- a new boy came to our class.',
        'On Monday, -- a new boy came to our school.',
        'On Monday morning, -- a new boy arrived at our school.',
      ],
    },
    {
      art: '🗺️',
      scene: 'scenes/2.jpg',
      levels: [
        'He held his map upside down.',
        'He held his map upside down in the long hallway.',
        'He held his map upside down in the enormous hallway.',
      ],
    },
    {
      art: '❓',
      scene: 'scenes/3.jpg',
      levels: [
        'He looked lost -- when he could not find his room.',
        'The boy looked - bewildered -- when he could not find - his classroom.',
        'The boy looked utterly - bewildered -- when he could not locate - his classroom.',
      ],
    },
    {
      art: '😳',
      scene: 'scenes/4.jpg',
      levels: [
        'His face went red.',
        'His cheeks turned red, -- and he stared - at the floor.',
        'His cheeks turned crimson, -- and he stared anxiously - at the floor.',
      ],
    },
    {
      art: '🚶',
      scene: 'scenes/5.jpg',
      levels: [
        'I walked over to him.',
        'I took a deep breath -- and walked over to him.',
        'I took a courageous breath -- and approached him.',
      ],
    },
    {
      art: '👉',
      scene: 'scenes/6.jpg',
      levels: [
        'I showed him the way.',
        'I pointed at the map -- and showed him the way.',
        'I pointed at the map -- and patiently explained - the way.',
      ],
    },
    {
      art: '😊',
      scene: 'scenes/7.jpg',
      levels: [
        'He gave me a big smile.',
        'He gave me - a grateful smile.',
        'He gave me - an enormously grateful smile.',
      ],
    },
    {
      art: '🍱',
      scene: 'scenes/8.jpg',
      levels: [
        'At lunch, -- we were friends.',
        'By lunchtime, -- we were friends.',
        'By lunchtime, -- we were inseparable friends.',
      ],
    },
  ],

  // After every sentence the child says how it felt. "Not sure" calls the mirror.
  checkin: [
    { id: 'good', label: 'I feel good', hint: 'I can keep going', face: 'proud' },
    { id: 'unsure', label: "I'm not sure", hint: 'something felt tricky', face: 'confused' },
  ],

  // First mirror pass — the friction moment. At most 4 + "something else".
  before: {
    feelings: ['worried', 'nervous', 'scared', 'confused'],
    because: [
      { id: 'sound', text: "I don't know how to say this word", art: 'word', need: 'sound' },
      { id: 'meaning', text: "I don't know what it means", art: 'meaning', need: 'meaning' },
      { id: 'laugh', text: 'others might laugh at me', art: 'watching', need: 'both' },
      { id: 'wrong', text: 'I might read it wrong', art: 'wrong', need: 'sound' },
      { id: 'silly', text: 'I feel silly for not knowing it', art: 'silly', need: 'both' },
    ],
  },

  // Second mirror pass — right after the word is learned, same sentence.
  after: {
    feelings: ['relieved', 'proud', 'calm', 'unsure'],
    because: [
      { id: 'myself', text: 'I read it by myself', art: 'myself' },
      { id: 'know', text: 'I know this word now', art: 'know' },
      { id: 'gone', text: 'the wall is gone', art: 'gone' },
    ],
    becauseNegative: [
      { id: 'forget', text: 'I might forget it again', art: 'forget' },
      { id: 'hard', text: 'it still feels hard to say', art: 'hard' },
      { id: 'laugh', text: 'others might still laugh', art: 'watching' },
    ],
  },

  copy: {
    titleGoal: 'Push the story forward, one sentence at a time.<br />Listen, then read it out loud.<br />If a word stops you, the mirror is nearby.',
    shelfTitle: 'Pick a story to read',
    shelfLocked: 'This one is still being written — try another.',
    walkObjective: 'Walk to the reading board',
    startPrompt: 'Start reading',
    pushObjective: 'Press E to push forward',
    keepPushingObjective: 'Keep pushing — press E',
    firstPushCaption: 'Every push brings one sentence. Listen first, then it is your turn.',
    yourTurnObjective: 'Your turn — read it out loud',
    yourTurnDemoObjective: 'Your turn — read it out loud (E = I read it · H = I got stuck)',
    listeningLabel: 'listening…',
    demoLabel: 'mic is off',
    heardNothingCaption: "I didn't hear you — try reading it again.",
    micDeniedCaption: 'The microphone is off, so we will use keys instead.',
    checkinTitle: 'Reading that sentence felt…',
    goodCaption: 'Lovely reading. The room feels brighter.',
    flaggedCaption: '“{word}” made you stop. That is okay.',
    flaggedObjective: 'P — look in the mirror · R — try the sentence again',
    pickWordTitle: 'Which word felt tricky?',
    nameTitleBefore: '“{word}” made you pause. Right now, this feels like…',
    nameTitleUnsure: 'You were not sure about “{word}”. Right now, this feels like…',
    nameTitleAfter: 'You can read “{word}” now. And now, this feels like…',
    becauseTitle: '…because…',
    otherLabel: 'something else',
    otherPlaceholder: 'type your own word',
    scaffoldObjective: 'Listen — press E for each part',
    meaningLine: '{word} - means - {meaning}.',
    yourTurnWord: 'Your turn — say “{word}”',
    yourTurnWordDemo: 'Your turn — say “{word}” (E = I said it)',
    wordNice: 'Yes! You said it.',
    wordAlmost: 'Almost — listen once more, then try again.',
    againTitle: 'You said “{word}”!',
    againOptions: [
      { id: 'again', label: 'Say it again', hint: 'one more time', face: 'calm' },
      { id: 'ready', label: "I'm ready to move on", hint: 'back to the story', face: 'proud' },
    ],
    reopenedCaption: 'The wall let go. The sentence is whole again.',
    encourage: 'Some words need a few more tries — that is how reading grows. You are doing well.',
    practiceTitle: 'Want to practise “{word}” a little more?',
    practiceOptions: [
      { id: 'practice', label: 'Practise more', hint: 'a new sentence with the word', face: 'calm' },
      { id: 'move', label: 'I feel more confident — move on', hint: 'back to the story', face: 'proud' },
    ],
    practiceNice: 'Smooth! That word is getting easier.',
    practiceAlmost: 'Good try — it is getting closer.',
    finishCaption: 'The story is finished.',
    recapHint: 'A / D — look back at each sentence',
    recapGood: 'You read this one smoothly — and it felt good.',
    recapNote: 'Both sentences are yours — you picked every word.',
    replayHint: 'Read it again',
  },
};
