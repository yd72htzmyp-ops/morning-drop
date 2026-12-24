/*
 * All the tunable data lives here: routine, levels, XP, ranks and badges.
 * The routine is only the DEFAULT. It is copied into the saved state on first
 * launch and can be edited in the app (Settings > Edit routine).
 *
 * Move fields
 *   kind     'reps' or 'time'
 *   reps     reps (per side if `sides`, of each if `variants`)
 *   total    true when `reps` is a left+right total, e.g. shoulder taps
 *   beats    what one cycle is made of: [word, seconds] pairs. Each becomes a falling block
 *            that says what to do and lasts as long as you do it. For reps one cycle is
 *            one rep; for timed moves the cycle repeats until the time is up.
 *            Halves and wholes land on the 120 BPM music.
 *   seconds  length of one hold; `min` is the earliest it may be ended by hand
 *   sets     number of holds (default 1)
 *   hold     true when a level's "+10 sec on every hold" applies
 *   cue      one-line form cue; {load} becomes the jug or the backpack
 */
export const DEFAULT_ROUTINE = {
  posture: [
    { id: 'catcow', name: 'Cat-cow', kind: 'time', seconds: 60, beats: [['ROUND', 3], ['ARCH', 3]], cue: 'Round the back up, then let it arch.' },
    { id: 'child1', name: "Child's pose", kind: 'time', seconds: 45, hold: true, beats: [['INHALE', 4], ['EXHALE', 4]], cue: 'Hips to heels, arms long, breathe into your back.' },
    { id: 'needle', name: 'Thread the needle', kind: 'time', seconds: 30, sides: true, hold: true, beats: [['INHALE', 4], ['EXHALE', 4]], cue: 'Slide the arm under, shoulder melts to the floor.' },
    { id: 'lunge', name: 'Low lunge', kind: 'time', seconds: 30, sides: true, hold: true, beats: [['INHALE', 4], ['EXHALE', 4]], cue: 'Squeeze the back glute, push hips forward.' },
    { id: 'cobra', name: 'Cobra', kind: 'time', seconds: 45, hold: true, beats: [['INHALE', 4], ['EXHALE', 4]], cue: 'Chest up, shoulders down, elbows soft.' },
    { id: 'ytw', name: 'Y-T-W raises', kind: 'reps', reps: 8, variants: ['Y', 'T', 'W'], beats: [['UP', 1], ['DOWN', 1]], cue: 'Thumbs up, squeeze the shoulder blades.' },
    { id: 'birddog', name: 'Bird dog', kind: 'reps', reps: 8, sides: true, beats: [['REACH', 1], ['BACK', 1]], cue: 'Reach long. Keep your hips dead level.' },
    { id: 'chintuck', name: 'Chin tucks', kind: 'reps', reps: 10, beats: [['TUCK', 1], ['HOLD', 3], ['RELAX', 1]], cue: 'Slide the head straight back. Make a double chin.' },
    { id: 'child2', name: "Child's pose", kind: 'time', seconds: 30, hold: true, beats: [['INHALE', 4], ['EXHALE', 4]], cue: 'Let everything go. Slow breaths.' },
    { id: 'plank1', name: 'Plank', kind: 'time', seconds: 45, hold: true, beats: [['INHALE', 3], ['EXHALE', 3]], cue: 'Straight line. Squeeze glutes, ribs down.' }
  ],
  circuit: [
    { id: 'crunch', name: 'Weighted crunch', kind: 'reps', reps: 12, beats: [['UP', 1], ['DOWN', 1]], cue: '{load} on your chest. Curl the ribs to the hips.' },
    { id: 'deadbug', name: 'Dead bug', kind: 'reps', reps: 10, sides: true, beats: [['LOWER', 3], ['BACK', 1]], cue: 'Lower back glued to the floor.' },
    { id: 'revcrunch', name: 'Reverse crunch', kind: 'reps', reps: 12, beats: [['CURL', 1], ['LOWER', 3]], cue: 'Curl the hips off the floor, no swinging.' },
    { id: 'legraise', name: 'Leg raises', kind: 'reps', reps: 10, beats: [['UP', 1], ['LOWER', 3]], cue: 'Stop lowering when your back starts to lift.' },
    { id: 'hollow', name: 'Hollow body hold', kind: 'time', seconds: 30, min: 20, hold: true, beats: [['INHALE', 3], ['EXHALE', 3]], cue: 'Lower back down, shoulders and legs up.' },
    { id: 'sideplank', name: 'Side plank', kind: 'time', seconds: 45, sides: true, hold: true, beats: [['INHALE', 3], ['EXHALE', 3]], cue: 'Hips high, elbow under the shoulder.' },
    { id: 'taps', name: 'Plank shoulder taps', kind: 'reps', reps: 20, total: true, beats: [['TAP', 1.5]], cue: 'Feet wide. Hips stay still.' }
  ],
  finisher: [
    { id: 'climbers', name: 'Mountain climbers', kind: 'time', seconds: 30, beats: [['LEFT', 0.5], ['RIGHT', 0.5]], cue: 'Fast knees, flat back.' },
    { id: 'twists', name: 'Russian twists', kind: 'reps', reps: 20, total: true, beats: [['TURN', 1.5]], cue: '{load} in both hands. Turn your chest, not just your arms.' },
    { id: 'plank2', name: 'Plank', kind: 'time', seconds: 60, hold: true, beats: [['INHALE', 3], ['EXHALE', 3]], cue: 'Last big one. Do not let the hips drop.' },
    { id: 'vacuum', name: 'Stomach vacuum', kind: 'time', seconds: 20, min: 15, sets: 3, hold: true, beats: [['PULL IN', 3], ['HOLD', 2]], cue: 'Breathe all the way out, pull the navel in.' },
    { id: 'knees', name: 'Knees to chest', kind: 'time', seconds: 30, hold: true, beats: [['INHALE', 4], ['EXHALE', 4]], cue: 'Hug them in. You did it.' }
  ]
};

export const PARTS = { posture: 'Posture', circuit: 'Abs', finisher: 'Finisher' };

/* Levels stack: each entry is applied on top of all the ones before it. */
export const LEVELS = [
  { summary: '2 rounds', rounds: 2, rest: 45, load: 'Gallon jug' },
  { summary: '3 rounds', rounds: 3 },
  { summary: '+2 reps on every rep move, +10 sec on every hold', addReps: 2, addHold: 10 },
  { summary: 'Backpack loaded with books replaces the jug', load: 'Backpack of books' },
  {
    summary: 'Hollow body rocks, leg raises to a heel hover',
    patch: {
      hollow: { name: 'Hollow body rocks', seconds: 30, min: 0, hold: false, beats: [['FORWARD', 1], ['BACK', 1]], cue: 'Stay a banana. Rock from the shoulders.' },
      legraise: { cue: 'Lower until your heels hover above the floor.' }
    }
  },
  { summary: '4 rounds, 60 sec rest', rounds: 4, rest: 60 }
];
export const MAX_LEVEL = LEVELS.length;
export const DAYS_PER_LEVEL = 14;

/* A session with at least this share of its moves done is FULL. */
export const FULL_SHARE = 0.8;

export const XP = {
  move: 10,        // every completed move
  comboStep: 1,    // extra per move already in the combo...
  comboCap: 10,    // ...up to this much
  full: 100,       // FULL session bonus
  noSkip: 50,      // FULL session without one skip
  minimum: 20,     // MINIMUM check-in bonus
  minimumShare: 0.5 // MINIMUM sessions earn half the move XP
};

/* Player rank by player level (separate from the workout level). */
export const RANKS = [[1, 'Rookie'], [5, 'Grinder'], [10, 'Machine'], [18, 'Shredded'], [28, 'Legend']];

/* `test` receives the figures built in logic.js badgeFacts(). */
export const BADGES = [
  { id: 'first', icon: '1', name: 'First drop', how: 'Finish your first check-in', test: f => f.sessions >= 1 },
  { id: 'week', icon: '7', name: 'First week', how: '7-day streak', test: f => f.best >= 7 },
  { id: 'streak30', icon: '30', name: 'Unbroken', how: '30-day streak', test: f => f.best >= 30 },
  { id: 'streak100', icon: '100', name: 'Triple digits', how: '100-day streak', test: f => f.best >= 100 },
  { id: 'full10', icon: 'x10', name: 'Ten full', how: '10 full sessions', test: f => f.full >= 10 },
  { id: 'full50', icon: 'x50', name: 'Fifty full', how: '50 full sessions', test: f => f.full >= 50 },
  { id: 'clean', icon: 'MAX', name: 'Full combo', how: 'A full session with no skips', test: f => f.clean >= 1 },
  { id: 'month', icon: '★', name: 'Perfect month', how: 'A calendar month with nothing missed', test: f => f.perfectMonths >= 1 },
  { id: 'rough', icon: '5AM', name: 'Rough mornings', how: 'Show up for 5 minimum days', test: f => f.minimum >= 5 },
  { id: 'comeback', icon: '↺', name: 'Never miss twice', how: 'Train right after a missed day', test: f => f.comebacks >= 1 },
  { id: 'boss1', icon: 'KO', name: 'Boss slayer', how: 'Beat a weekly boss', test: f => f.bosses >= 1 },
  { id: 'boss6', icon: 'KO6', name: 'Cleared the board', how: 'Beat 6 weekly bosses', test: f => f.bosses >= 6 },
  { id: 'quests', icon: '3/3', name: 'Quest hunter', how: 'All 3 quests on 10 days', test: f => f.questDays >= 10 },
  { id: 'lvl2', icon: 'L2', name: 'Level 2', how: 'Reach level 2', test: f => f.maxLevel >= 2 },
  { id: 'lvl3', icon: 'L3', name: 'Level 3', how: 'Reach level 3', test: f => f.maxLevel >= 3 },
  { id: 'lvl4', icon: 'L4', name: 'Level 4', how: 'Reach level 4', test: f => f.maxLevel >= 4 },
  { id: 'lvl5', icon: 'L5', name: 'Level 5', how: 'Reach level 5', test: f => f.maxLevel >= 5 },
  { id: 'lvl6', icon: 'L6', name: 'Every level', how: 'Reach level 6', test: f => f.maxLevel >= 6 }
];

/* Progress photos: due after 3 weeks, nagging after 4. */
export const PHOTO_DUE_DAYS = 21;
export const PHOTO_LATE_DAYS = 28;
export const PHOTO_POSES = ['Front relaxed', 'Front flexed', 'Side'];
