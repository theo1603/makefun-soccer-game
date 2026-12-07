// main.js — boots Lantern League Soccer, runs the frame loop, steers the
// player you control (move, sprint, pass, through ball, charged shot, tackle,
// switch), handles the menu / pause / full-time keys and clicks, feeds the
// crowd noise, and sets up the deterministic ?shot= scenes used for the
// entry's screenshots (real renders of this same code).

import { VIEW, PITCH, GOAL, TEAMS, MATCH_LENGTHS, clamp } from './config.js';
import { createMatch, startMatch, updateMatch, doPass, doShoot, doTackle, clockText } from './match.js';
import { updateAI } from './ai.js';
import { moveToward, nearestPlayer } from './players.js';
import { giveBall } from './ball-physics.js';
import { drawScene, MENU_ROWS } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = new Input(canvas);
const sound = new SoundBank();
const state = createMatch({ minutes: 3, difficulty: 1 });

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - VIEW.w * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - VIEW.h * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

window.addEventListener('pointerdown', () => sound.unlock());
window.addEventListener('keydown', () => sound.unlock());

function aimDirection(from) {
  if (input.pointer.inside) {
    const dx = input.pointer.x - from.x;
    const dy = input.pointer.y - from.y;
    const d = Math.hypot(dx, dy);
    if (d > 24) return { x: dx / d, y: dy / d };
  }
  const move = input.moveVector();
  if (move.x || move.y) return move;
  return { x: from.dirX, y: from.dirY };
}

function updateHuman(dt) {
  const p = state.controlled;
  if (!p || state.phase !== 'play') return;
  const move = input.moveVector();
  const sprinting = input.held('shift') && p.stamina > 0.08;
  if ((move.x || move.y) && state.setPieceFreeze <= 0) {
    const withBall = state.ball.owner === p;
    moveToward(p, p.x + move.x * 120, p.y + move.y * 120, dt, withBall ? 0.96 : 1.04, sprinting);
    p.x = clamp(p.x, PITCH.x + 14, PITCH.right - 14);
    p.y = clamp(p.y, PITCH.y + 14, PITCH.bottom - 14);
  } else {
    p.vx *= 0.7; p.vy *= 0.7;
    p.stamina = clamp(p.stamina + dt * 0.06, 0, 1);
  }

  const hasBall = state.ball.owner === p;
  if (hasBall && state.setPieceFreeze <= 0) {
    const aim = aimDirection(p);
    if (input.wasPressed('j', 'z') || (input.pointer.clicked && input.pointer.button === 0)) {
      doPass(state, p, aim.x, aim.y, false, sound);
      state.shotCharge = -1;
    } else if (input.wasPressed('k', 'x') || (input.pointer.clicked && input.pointer.button === 2)) {
      doPass(state, p, aim.x, aim.y, true, sound);
      state.shotCharge = -1;
    } else if (input.held(' ')) {
      state.shotCharge = clamp((state.shotCharge < 0 ? 0 : state.shotCharge) + dt * 1.5, 0, 1);
    } else if (state.shotCharge >= 0) {
      const aimY = input.pointer.inside ? input.pointer.y : PITCH.cy;
      doShoot(state, p, aimY, Math.max(0.18, state.shotCharge), sound);
      state.shotCharge = -1;
    }
  } else {
    state.shotCharge = -1;
    if (input.wasPressed('l', 'c')) doTackle(state, p, sound);
    if (input.wasPressed('q', 'tab', 'e')) switchPlayer();
  }
  if (hasBall && input.wasPressed('q', 'tab')) switchPlayer();
}

function switchPlayer() {
  const ball = state.ball;
  const candidates = state.players
    .filter((q) => q.team === 0 && q.role !== 'GK' && q !== state.controlled)
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  if (candidates[0]) {
    state.controlled = candidates[0];
    sound.blip();
  }
}

function updateMenu() {
  if (input.wasPressed('enter', ' ')) beginMatch();
  if (input.wasPressed('1')) setLength(0);
  if (input.wasPressed('2')) setLength(1);
  if (input.wasPressed('3')) setLength(2);
  if (input.wasPressed('d')) cycleDifficulty();
  if (input.pointer.clicked) {
    const { x, y } = input.pointer;
    if (x < VIEW.w / 2 - 270 || x > VIEW.w / 2 + 270) return;
    for (const row of MENU_ROWS) {
      if (y >= row.y && y <= row.y + row.h) {
        if (row.id === 'start') beginMatch();
        if (row.id === 'length') setLength((MATCH_LENGTHS.indexOf(state.minutes) + 1) % 3);
        if (row.id === 'difficulty') cycleDifficulty();
      }
    }
  }
}

function setLength(index) {
  state.minutes = MATCH_LENGTHS[index];
  state.duration = state.minutes * 60;
  sound.blip();
}

function cycleDifficulty() {
  state.difficulty = (state.difficulty + 1) % 3;
  sound.blip();
}

function beginMatch() {
  sound.unlock();
  startMatch(state);
  sound.whistle(1);
  sound.select();
  announce();
}

function announce() {
  status.textContent = `${TEAMS[0].name} ${state.score[0]}, ${TEAMS[1].name} ${state.score[1]}, clock ${clockText(state)}`;
}

let last = performance.now();
let announcedScore = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (input.wasPressed('m')) sound.toggleMute();

  if (state.phase === 'menu') {
    state.time += dt;
    updateMenu();
  } else if (state.phase === 'pause') {
    if (input.wasPressed('p', 'escape', 'enter')) state.phase = 'play';
    if (input.wasPressed('r')) beginMatch();
  } else if (state.phase === 'fulltime') {
    state.time += dt;
    if (input.wasPressed('r', 'enter', ' ') || input.pointer.clicked) beginMatch();
  } else {
    if (input.wasPressed('p', 'escape')) {
      state.phase = 'pause';
    } else {
      updateHuman(dt);
      updateAI(state, dt, sound);
      updateMatch(state, dt, sound);
    }
  }

  // Crowd follows the danger: near either goal, or right after a goal.
  const nearGoal = 1 - Math.min(
    Math.abs(state.ball.x - PITCH.x), Math.abs(state.ball.x - PITCH.right),
  ) / (PITCH.w / 2);
  const target = state.phase === 'goal' ? 1 : clamp(nearGoal * 0.75, 0.08, 0.8);
  state.excitement += (target - state.excitement) * Math.min(1, dt * (target > state.excitement ? 2.4 : 0.35));
  if (state.phase === 'play' || state.phase === 'goal') sound.setCrowd(state.excitement);

  const scoreKey = `${state.score[0]}-${state.score[1]}-${state.phase}`;
  if (scoreKey !== announcedScore) { announcedScore = scoreKey; announce(); }

  drawScene(ctx, state, input);
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- Deterministic screenshot scenes (?shot=play|menu|goal|fulltime) -----
// Each one arranges a real match state and renders it with the normal scene
// code; nothing is drawn specially for the camera.
function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function place(team, num, x, y, dirX = 1, dirY = 0) {
  const p = state.players.find((q) => q.team === team && q.num === num);
  p.x = x; p.y = y; p.dirX = dirX; p.dirY = dirY; p.vx = 0; p.vy = 0;
  return p;
}

function setupShot(kind) {
  state.rng = seededRng(20261207);
  state.time = 42.5;
  if (kind === 'menu') {
    state.phase = 'menu';
    arrangeKickoffShapes();
    return;
  }
  startMatch(state);
  state.banner = null;
  if (kind === 'play') {
    state.score = [2, 1];
    state.elapsed = state.duration * (63.2 / 90);
    state.stats[0] = { shots: 7, onTarget: 4, passes: 38, tackles: 5, possession: 96 };
    state.stats[1] = { shots: 5, onTarget: 3, passes: 31, tackles: 6, possession: 84 };
    arrangeAttack();
    state.shotCharge = 0.58;
    input.pointer = { x: PITCH.right - 26, y: GOAL.top + 34, down: false, clicked: false, inside: true, button: 0 };
  } else if (kind === 'goal') {
    state.score = [3, 1];
    state.elapsed = state.duration * (78.4 / 90);
    arrangeAttack();
    state.phase = 'goal';
    state.lastScorerTeam = 0;
    state.goalTimer = 3;
    state.excitement = 1;
    state.ball.owner = null;
    state.ball.x = PITCH.right + 20;
    state.ball.y = PITCH.cy - 26;
    state.ball.z = 14;
    state.banner = { text: 'GOAL!', sub: 'Ember Foxes  3 – 1', until: state.time + 99 };
    for (let i = 0; i < 130; i++) {
      state.confetti.push({
        x: 140 + state.rng() * 1000, y: state.rng() * 420,
        vx: 0, vy: 0, size: 5 + state.rng() * 6,
        colour: ['#ff7a1a', '#ffd23f', '#fff3e0', '#ff4d4d'][i % 4],
        rot: state.rng() * 6.28, vr: 0,
      });
    }
  } else if (kind === 'fulltime') {
    state.score = [3, 2];
    state.elapsed = state.duration;
    state.stats[0] = { shots: 11, onTarget: 6, passes: 64, tackles: 9, possession: 158 };
    state.stats[1] = { shots: 9, onTarget: 5, passes: 57, tackles: 11, possession: 142 };
    arrangeKickoffShapes();
    state.phase = 'fulltime';
    state.banner = null;
  }
}

function arrangeKickoffShapes() {
  for (const p of state.players) { p.x = p.home.x; p.y = p.home.y; }
  const striker = place(0, 9, PITCH.cx - 8, PITCH.cy, 1, 0);
  place(0, 10, PITCH.cx - 58, PITCH.cy + 48, 1, 0);
  giveBall(state.ball, striker);
  state.controlled = striker;
}

// A Foxes attack down the right: carrier at the edge of the box, runners and
// defenders spread so both kits, both goals and the whole pitch read at once.
function arrangeAttack() {
  place(0, 1, 150, PITCH.cy, 1, 0);
  place(0, 2, 330, 250, 1, 0.2);
  place(0, 5, 300, 470, 1, -0.1);
  place(0, 3, 430, 580, 1, -0.3);
  place(0, 8, 560, 300, 1, 0.15);
  place(0, 6, 620, 520, 1, -0.2);
  place(0, 10, 820, 230, 1, 0.35);
  const carrier = place(0, 9, 905, 415, 1, -0.25);
  carrier.stamina = 0.68;
  carrier.runPhase = 1.2;
  carrier.vx = 150; carrier.vy = -40;
  place(1, 1, 1128, 392, -1, 0);
  place(1, 2, 985, 270, -1, 0.3);
  place(1, 5, 1010, 480, -1, -0.2);
  place(1, 3, 900, 590, -1, -0.4);
  place(1, 8, 760, 360, -1, 0.1);
  place(1, 6, 700, 210, -1, 0.3);
  place(1, 10, 520, 430, -1, -0.1);
  place(1, 9, 380, 380, -1, 0);
  giveBall(state.ball, carrier);
  state.controlled = carrier;
}

const shotKind = new URLSearchParams(location.search).get('shot');
if (shotKind) {
  setupShot(shotKind);
  drawScene(ctx, state, input);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

// Exposed for the headless play-test (state inspection only).
window.__lantern = { state, startMatch: () => beginMatch(), input };
