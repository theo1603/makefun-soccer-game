// match.js — the state of one match and the rules that change it: kickoffs,
// goals and celebrations, throw-ins, corners and goal kicks, the clock that
// runs to full time, passing / through balls / shooting / tackling, loose-ball
// pickups, goalkeeper saves, and the running stats (shots, possession).

import { PITCH, GOAL, TEAMS, DIFFICULTIES, clamp, dist } from './config.js';
import { createSquads, resetToFormation, nearestPlayer } from './players.js';
import { createBall, giveBall, kickBall, stepBall } from './ball-physics.js';

export function createMatch({ minutes = 3, difficulty = 1 } = {}) {
  const players = createSquads();
  const state = {
    phase: 'menu',           // menu | play | goal | pause | fulltime
    players,
    ball: createBall(),
    score: [0, 0],
    minutes,
    difficulty,
    elapsed: 0,              // real seconds played
    duration: minutes * 60,  // real seconds in the match
    controlled: null,        // the Ember player you are steering
    stats: [
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
    ],
    excitement: 0,           // crowd level 0..1
    banner: null,            // { text, sub, until } centre-screen message
    goalTimer: 0,
    lastScorerTeam: null,
    confetti: [],
    shotCharge: -1,          // -1 idle, else 0..1 while Space is held
    setPieceFreeze: 0,
    message: '',
    time: 0,
    rng: Math.random,
  };
  kickoff(state, 0);
  state.phase = 'menu';
  return state;
}

export function difficultyOf(state) { return DIFFICULTIES[state.difficulty]; }

// The on-screen clock: a 90-minute match compressed into the chosen length.
export function clockText(state) {
  const scaled = Math.min(90 * 60, (state.elapsed / state.duration) * 90 * 60);
  const m = Math.floor(scaled / 60);
  const s = Math.floor(scaled % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function kickoff(state, team) {
  const { striker, mate } = resetToFormation(state.players, team);
  striker.x = PITCH.cx - TEAMS[team].attackDir * 6;
  striker.y = PITCH.cy;
  mate.x = PITCH.cx - TEAMS[team].attackDir * 52;
  mate.y = PITCH.cy + 46;
  striker.dirX = TEAMS[team].attackDir; striker.dirY = 0;
  giveBall(state.ball, striker);
  state.controlled = nearestPlayer(state.players, 0, state.ball.x, state.ball.y, 'GK');
  if (team === 0) state.controlled = striker;
  state.setPieceFreeze = 0.55;
}

export function startMatch(state) {
  state.score = [0, 0];
  state.elapsed = 0;
  for (const s of state.stats) Object.assign(s, { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 });
  for (const p of state.players) p.stamina = 1;
  kickoff(state, 0);
  state.phase = 'play';
  showBanner(state, 'KICK OFF', `${TEAMS[0].name} vs ${TEAMS[1].name}`, 1.4);
}

export function showBanner(state, text, sub, seconds) {
  state.banner = { text, sub, until: state.time + seconds };
}

// ---- Actions -------------------------------------------------------------

// Pick the teammate a pass should find: best blend of aim direction, openness
// and forward progress. Through balls aim into the space ahead of the runner.
export function pickPassTarget(state, passer, aimX, aimY, through) {
  let best = null, bestScore = -Infinity;
  let fallback = null, fallbackScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    const dx = mate.x - passer.x, dy = mate.y - passer.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    const aimDot = (dx / d) * aimX + (dy / d) * aimY;
    const forward = TEAMS[passer.team].attackDir * dx / PITCH.w;
    const openness = Math.min(120, nearestOpponentDist(state, mate)) / 120;
    const score = aimDot * 2.2 + forward * (through ? 1.6 : 0.7) + openness * 0.7 - d / 900;
    // A pass must always go somewhere: if nobody is inside the aim cone
    // (everyone behind you near their goal), recycle it to the best-placed
    // teammate instead of silently doing nothing.
    if (score > fallbackScore) { fallbackScore = score; fallback = mate; }
    if (aimDot < -0.15) continue;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best ?? fallback;
}

function nearestOpponentDist(state, player) {
  let best = Infinity;
  for (const p of state.players) {
    if (p.team !== player.team) best = Math.min(best, dist(p, player));
  }
  return best;
}

export function doPass(state, passer, aimX, aimY, through, sound) {
  const target = pickPassTarget(state, passer, aimX, aimY, through);
  if (!target) return false;
  const lead = through ? 0.55 : 0.18;
  const tx = target.x + target.vx * lead + (through ? TEAMS[passer.team].attackDir * 70 : 0);
  const ty = target.y + target.vy * lead;
  const d = Math.hypot(tx - state.ball.x, ty - state.ball.y);
  const speed = clamp(d * (through ? 2.5 : 2.15), 330, through ? 880 : 760);
  kickBall(state.ball, passer, tx, ty, speed, through ? 26 : 8);
  state.ball.intendedFor = target;
  state.stats[passer.team].passes++;
  sound?.kick(through ? 0.55 : 0.35);
  // Control follows your pass, classic arcade style.
  if (passer.team === 0) state.controlled = target;
  return true;
}

export function doShoot(state, shooter, aimY, power, sound) {
  const goalX = shooter.team === 0 ? PITCH.right + 10 : PITCH.x - 10;
  const spread = (1 - power) * 26 + power * power * 34;
  const ty = clamp(aimY + (state.rng() * 2 - 1) * spread, GOAL.top - 60, GOAL.bottom + 60);
  const speed = 620 + power * 640;
  const lift = 60 + power * power * 300; // a charged shot visibly rises
  kickBall(state.ball, shooter, goalX, ty, speed, lift);
  state.ball.intendedFor = null;
  state.ball.shotBy = shooter.team;
  state.stats[shooter.team].shots++;
  if (ty > GOAL.top && ty < GOAL.bottom) state.stats[shooter.team].onTarget++;
  sound?.kick(0.55 + power * 0.45);
  state.excitement = Math.min(1, state.excitement + 0.45);
}

// A tackle wins the ball if you are close and roughly facing the carrier;
// mistime it and you lunge past, briefly slow (stamina cost either way).
export function doTackle(state, tackler, sound) {
  const carrier = state.ball.owner;
  tackler.stamina = clamp(tackler.stamina - 0.06, 0.05, 1);
  tackler.kickAnim = 1;
  if (!carrier || carrier.team === tackler.team) { sound?.tackle(); return false; }
  const d = dist(tackler, carrier);
  if (d < 46) {
    giveBall(state.ball, tackler);
    state.stats[tackler.team].tackles++;
    if (tackler.team === 0) state.controlled = tackler;
    sound?.tackle();
    state.excitement = Math.min(1, state.excitement + 0.25);
    return true;
  }
  sound?.tackle();
  return false;
}

// ---- Per-frame rules -----------------------------------------------------

export function updateMatch(state, dt, sound) {
  state.time += dt;
  for (const p of state.players) {
    p.kickAnim = Math.max(0, p.kickAnim - dt * 4.5);
    p.diveAnim = Math.max(0, p.diveAnim - dt * 1.8);
  }
  updateConfetti(state, dt);
  if (state.phase !== 'play' && state.phase !== 'goal') return;

  if (state.phase === 'play') {
    state.elapsed += dt;
    if (state.ball.owner) state.stats[state.ball.owner.team].possession += dt;
    if (state.elapsed >= state.duration) {
      state.phase = 'fulltime';
      sound?.whistle(3);
      showBanner(state, 'FULL TIME', '', 999);
      return;
    }
  }
  if (state.setPieceFreeze > 0) state.setPieceFreeze -= dt;

  const event = stepBall(state.ball, dt);
  if (state.phase === 'goal') {
    // Ball nestles in the net while everyone celebrates.
    state.ball.vx *= 0.9; state.ball.vy *= 0.9;
    state.goalTimer -= dt;
    if (state.goalTimer <= 0) {
      kickoff(state, 1 - state.lastScorerTeam);
      state.phase = 'play';
      sound?.whistle(1);
    }
    return;
  }
  if (!event) {
    tryPickupOrSave(state, dt, sound);
    return;
  }
  if (event === 'goal-left' || event === 'goal-right') {
    onGoal(state, event === 'goal-right' ? 0 : 1, sound);
  } else if (event === 'out-side') {
    awardThrowIn(state, sound);
  } else {
    awardGoalLine(state, event, sound);
  }
}

function onGoal(state, scoringTeam, sound) {
  state.score[scoringTeam]++;
  state.lastScorerTeam = scoringTeam;
  state.phase = 'goal';
  state.goalTimer = 3.0;
  state.excitement = 1;
  const scorer = state.ball.shotBy === scoringTeam ? TEAMS[scoringTeam].name : TEAMS[scoringTeam].name;
  showBanner(state, 'GOAL!', `${scorer}  ${state.score[0]} – ${state.score[1]}`, 2.9);
  sound?.goalRoar();
  sound?.whistle(1);
  spawnConfetti(state, scoringTeam);
  state.ball.owner = null;
}

function awardThrowIn(state, sound) {
  const ball = state.ball;
  const team = 1 - (ball.lastTouch ?? 0);
  ball.y = clamp(ball.y, PITCH.y + 6, PITCH.bottom - 6);
  ball.x = clamp(ball.x, PITCH.x + 30, PITCH.right - 30);
  const taker = nearestPlayer(state.players, team, ball.x, ball.y, 'GK');
  taker.x = ball.x; taker.y = ball.y + (ball.y < PITCH.cy ? 16 : -16);
  giveBall(ball, taker);
  if (team === 0) state.controlled = taker;
  state.setPieceFreeze = 0.7;
  showBanner(state, 'THROW-IN', TEAMS[team].name, 0.9);
  sound?.whistle(1);
}

function awardGoalLine(state, event, sound) {
  const ball = state.ball;
  const defendingTeam = event === 'out-right' ? 1 : 0; // goal under attack
  const attackingTeam = 1 - defendingTeam;
  const corner = ball.lastTouch === defendingTeam;
  if (corner) {
    const team = attackingTeam;
    const cx = event === 'out-right' ? PITCH.right - 18 : PITCH.x + 18;
    const cy = ball.y < PITCH.cy ? PITCH.y + 18 : PITCH.bottom - 18;
    const taker = nearestPlayer(state.players, team, cx, cy, 'GK');
    taker.x = cx; taker.y = cy;
    ball.x = cx; ball.y = cy;
    giveBall(ball, taker);
    if (team === 0) state.controlled = taker;
    showBanner(state, 'CORNER', TEAMS[team].name, 1.0);
  } else {
    const keeper = state.players.find((p) => p.team === defendingTeam && p.role === 'GK');
    ball.x = defendingTeam === 0 ? PITCH.x + 66 : PITCH.right - 66;
    ball.y = PITCH.cy;
    keeper.x = ball.x - TEAMS[defendingTeam].attackDir * 14;
    keeper.y = PITCH.cy;
    giveBall(ball, keeper);
    if (defendingTeam === 0) state.controlled = nearestPlayer(state.players, 0, ball.x, ball.y, 'GK');
    showBanner(state, 'GOAL KICK', TEAMS[defendingTeam].name, 1.0);
  }
  state.setPieceFreeze = 0.8;
  sound?.whistle(1);
}

// Loose ball: the intended receiver traps it, anyone else close enough with a
// slow enough ball collects it, and a keeper in the path of a shot parries it.
function tryPickupOrSave(state, dt, sound) {
  const ball = state.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);

  for (const p of state.players) {
    if (p.role !== 'GK') continue;
    const d = dist(p, ball);
    const reach = 34 * difficultyOf(state).keeper + (p.team === 0 ? 8 : 0);
    if (d < reach && speed > 330 && ball.z < 52 && ball.shotBy !== undefined && ball.shotBy !== p.team) {
      // Parry: deflect wide of the goal, keeper dives.
      p.diveAnim = 1;
      const away = ball.y < PITCH.cy ? -1 : 1;
      ball.vx = -ball.vx * 0.32;
      ball.vy = away * (260 + state.rng() * 160);
      ball.vz = 90;
      ball.lastTouch = p.team;
      ball.shotBy = undefined;
      state.excitement = Math.min(1, state.excitement + 0.5);
      showBanner(state, 'SAVED!', `${TEAMS[p.team].name} keeper`, 0.9);
      sound?.save();
      return;
    }
  }

  let best = null, bestD = Infinity;
  for (const p of state.players) {
    const d = dist(p, ball);
    const trapRadius = ball.intendedFor === p ? 30 : 21;
    const maxSpeed = ball.intendedFor === p ? 900 : 430;
    if (d < trapRadius && speed < maxSpeed && ball.z < 30 && d < bestD) {
      best = p; bestD = d;
    }
  }
  if (best) {
    giveBall(ball, best);
    ball.shotBy = undefined;
    if (best.team === 0 && best.role !== 'GK') state.controlled = best;
    if (best.role === 'GK') {
      // Keeper holds it briefly, then the AI module distributes.
      best.decideIn = 0.9;
    }
  }
}

function spawnConfetti(state, team) {
  const colours = team === 0
    ? ['#ff7a1a', '#ffd23f', '#fff3e0', '#ff4d4d']
    : ['#0e7fd6', '#7fe3ff', '#ffffff', '#e63b7a'];
  for (let i = 0; i < 130; i++) {
    state.confetti.push({
      x: PITCH.cx + (state.rng() * 2 - 1) * 420,
      y: -20 - state.rng() * 160,
      vx: (state.rng() * 2 - 1) * 55,
      vy: 90 + state.rng() * 130,
      size: 5 + state.rng() * 6,
      colour: colours[i % colours.length],
      rot: state.rng() * 6.28,
      vr: (state.rng() * 2 - 1) * 7,
    });
  }
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.x += c.vx * dt + Math.sin(state.time * 3 + c.rot) * 22 * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
  }
  state.confetti = state.confetti.filter((c) => c.y < 760);
}
