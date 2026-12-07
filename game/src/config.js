// config.js — every shared number for Lantern League Soccer: canvas size, pitch
// geometry, the two original clubs and their kits, formations, and difficulty.
// Other modules import from here so the pitch the physics uses is always the
// pitch the renderer draws.

export const VIEW = { w: 1280, h: 720 };

// The playing rectangle inside the stands. Goals sit on its left and right edges.
export const PITCH = { x: 96, y: 118, w: 1088, h: 520 };
PITCH.right = PITCH.x + PITCH.w;
PITCH.bottom = PITCH.y + PITCH.h;
PITCH.cx = PITCH.x + PITCH.w / 2;
PITCH.cy = PITCH.y + PITCH.h / 2;

// Goal mouth: centred vertically, deep enough to read as a net from across the room.
export const GOAL = { mouth: 148, depth: 34, top: PITCH.cy - 74, bottom: PITCH.cy + 74 };

// Two invented clubs. Ember Foxes (you, attacking right) wear ember orange with
// cream shorts; Tide Herons wear deep teal-blue with navy shorts. The kits are
// far apart in hue and value so the teams read instantly even shrunk small.
export const TEAMS = [
  {
    id: 0, name: 'Ember Foxes', short: 'EMB', attackDir: 1,
    kit: '#ff7a1a', kitDark: '#c24e00', shorts: '#fff3e0', socks: '#c24e00',
    keeperKit: '#ffd23f', skinTones: ['#f2c79b', '#c68642', '#8d5524', '#ffdbac'],
  },
  {
    id: 1, name: 'Tide Herons', short: 'TID', attackDir: -1,
    kit: '#0e7fd6', kitDark: '#075a99', shorts: '#10243e', socks: '#0e7fd6',
    keeperKit: '#e63b7a', skinTones: ['#ffdbac', '#e0ac69', '#a0662c', '#f2c79b'],
  },
];

// 8-a-side formation in normalised pitch space (x: own goal 0 -> far goal 1,
// y: top touchline 0 -> bottom 1). One keeper, three defenders, three in
// midfield, one striker: enough shape for passing triangles and pressing,
// few enough that every player stays big and readable.
export const FORMATION = [
  { role: 'GK', x: 0.035, y: 0.50, num: 1 },
  { role: 'DF', x: 0.20, y: 0.18, num: 2 },
  { role: 'DF', x: 0.16, y: 0.50, num: 5 },
  { role: 'DF', x: 0.20, y: 0.82, num: 3 },
  { role: 'MF', x: 0.42, y: 0.24, num: 8 },
  { role: 'MF', x: 0.38, y: 0.55, num: 6 },
  { role: 'MF', x: 0.42, y: 0.80, num: 10 },
  { role: 'ST', x: 0.62, y: 0.50, num: 9 },
];

export const DIFFICULTIES = [
  { name: 'Rookie', aiSpeed: 0.82, press: 0.7, keeper: 0.75, shot: 0.8 },
  { name: 'Pro', aiSpeed: 0.97, press: 1.0, keeper: 1.0, shot: 1.0 },
  { name: 'Legend', aiSpeed: 1.1, press: 1.3, keeper: 1.25, shot: 1.15 },
];

export const MATCH_LENGTHS = [2, 3, 5]; // real minutes, shown as a 90-minute clock

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a, b, t) => a + (b - a) * t;

// Convert a normalised formation spot to pixels for a team (mirrored for TID).
export function formationSpot(teamId, spot) {
  const fx = teamId === 0 ? spot.x : 1 - spot.x;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + spot.y * PITCH.h };
}
