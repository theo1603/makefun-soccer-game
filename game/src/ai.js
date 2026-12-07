// ai.js — how everyone you are not steering plays. Teammates hold a shifted
// formation and make runs; the nearest opponents press the carrier while the
// rest drop into shape; the Herons' carrier dribbles, looks for a pass, and
// shoots in range; both keepers track the ball across their goal and come
// off their line when it gets close. Difficulty scales speed and pressing.

import { PITCH, GOAL, TEAMS, clamp, dist } from './config.js';
import { moveToward, nearestPlayer } from './players.js';
import { doPass, doShoot, doTackle, difficultyOf } from './match.js';

export function updateAI(state, dt, sound) {
  if (state.phase !== 'play') {
    // During a goal celebration the scorers bounce toward the corner flag.
    if (state.phase === 'goal') celebrate(state, dt);
    return;
  }
  const diff = difficultyOf(state);
  const ball = state.ball;
  const carrier = ball.owner;

  for (const p of state.players) {
    if (p === state.controlled && p.team === 0) continue;
    if (p.role === 'GK') { updateKeeper(state, p, dt, sound); continue; }
    if (p === carrier) { updateCarrier(state, p, dt, sound); continue; }

    const target = offBallTarget(state, p, carrier, diff);
    const urgent = target.urgent;
    moveToward(p, target.x, target.y, dt, urgent ? 1.02 : 0.78, urgent && p.stamina > 0.25);

    // Pressing defender lunges when close enough to win it.
    if (carrier && carrier.team !== p.team && p.team === 1 && dist(p, carrier) < 40) {
      p.decideIn -= dt;
      if (p.decideIn <= 0) {
        p.decideIn = 0.55 / diff.press;
        if (state.rng() < 0.42 * diff.press) doTackle(state, p, sound);
      }
    }
    // Your teammates also step in if an opponent dribbles into them.
    if (carrier && carrier.team === 1 && p.team === 0 && dist(p, carrier) < 34) {
      p.decideIn -= dt;
      if (p.decideIn <= 0) {
        p.decideIn = 0.8;
        if (state.rng() < 0.35) doTackle(state, p, sound);
      }
    }
  }
}

function offBallTarget(state, p, carrier, diff) {
  const ball = state.ball;
  const myTeamHasBall = carrier && carrier.team === p.team;
  const theyHaveBall = carrier && carrier.team !== p.team;

  // Formation shape slides toward the ball, more when attacking.
  const slide = myTeamHasBall ? 0.34 : 0.22;
  let tx = p.home.x + (ball.x - PITCH.cx) * slide;
  let ty = p.home.y + (ball.y - PITCH.cy) * 0.30;

  if (myTeamHasBall && p.team === 0) {
    // Your teammates offer angles and the striker runs in behind.
    if (p.role === 'ST') {
      tx = Math.max(tx, ball.x + 190);
      ty = PITCH.cy + (p.home.y < PITCH.cy ? -70 : 70);
    } else if (p.role === 'MF') {
      tx += 60;
      ty += p.home.y < PITCH.cy ? -46 : 46;
    }
  }

  if (theyHaveBall) {
    // Nearest one (two on Legend) press; the next screens the passing lane.
    const pressers = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK' && q !== state.controlled)
      .sort((a, b) => dist(a, carrier) - dist(b, carrier));
    const rank = pressers.indexOf(p);
    const pressCount = p.team === 1 ? (diff.press > 1.1 ? 2 : 1) : 1;
    if (rank >= 0 && rank < pressCount) {
      return { x: carrier.x, y: carrier.y, urgent: true };
    }
    if (rank === pressCount) {
      // Goal-side screen between carrier and our goal.
      const goalX = p.team === 0 ? PITCH.x : PITCH.right;
      tx = carrier.x + (goalX - carrier.x) * 0.28;
      ty = carrier.y + (PITCH.cy - carrier.y) * 0.28;
      return { x: tx, y: ty, urgent: false };
    }
    // Everyone else drops goal-side of their home spot.
    tx -= TEAMS[p.team].attackDir * 46;
  }

  if (!carrier) {
    // Loose ball: nearest from each side chases, the rest hold shape.
    const chaser = nearestPlayer(state.players, p.team, ball.x, ball.y, 'GK');
    if (chaser === p && !(p.team === 0 && state.controlled === p)) {
      const lead = 0.22;
      return { x: ball.x + ball.vx * lead, y: ball.y + ball.vy * lead, urgent: true };
    }
  }

  return {
    x: clamp(tx, PITCH.x + 18, PITCH.right - 18),
    y: clamp(ty, PITCH.y + 18, PITCH.bottom - 18),
    urgent: false,
  };
}

// The Herons' ball carrier: dribble at goal, veer away from pressure, pass
// when closed down, shoot when the angle opens.
function updateCarrier(state, p, dt, sound) {
  const diff = difficultyOf(state);
  const goalX = PITCH.x; // Herons attack left
  const toGoal = Math.hypot(p.x - goalX, p.y - PITCH.cy);
  p.decideIn -= dt;

  const nearestFoe = Math.min(...state.players
    .filter((q) => q.team !== p.team)
    .map((q) => dist(q, p)));

  if (p.decideIn <= 0) {
    p.decideIn = 0.32;
    const inRange = toGoal < 330;
    const angleOpen = Math.abs(p.y - PITCH.cy) < 190;
    if (inRange && angleOpen && state.rng() < 0.72 * diff.shot) {
      const aimY = PITCH.cy + (state.rng() < 0.5 ? -1 : 1) * (34 + state.rng() * 30);
      doShoot(state, p, aimY, clamp(1.15 - toGoal / 520, 0.35, 0.92), sound);
      return;
    }
    if (nearestFoe < 86 && state.rng() < 0.78) {
      const through = state.rng() < 0.3;
      if (doPass(state, p, -0.85, (PITCH.cy - p.y) / 400, through, sound)) return;
    }
    if (state.rng() < 0.16) {
      if (doPass(state, p, -0.6, state.rng() * 2 - 1, false, sound)) return;
    }
  }

  // Dribble: toward goal, bending away from the closest defender and the
  // touchlines, sprinting when there is grass ahead.
  let tx = goalX + 30;
  let ty = PITCH.cy + clamp((p.y - PITCH.cy) * 0.55, -120, 120);
  const foe = state.players
    .filter((q) => q.team !== p.team && q.role !== 'GK')
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (foe && dist(foe, p) < 120) {
    ty += p.y < foe.y ? -95 : 95;
  }
  ty = clamp(ty, PITCH.y + 42, PITCH.bottom - 42);
  const sprint = nearestFoe > 130 && p.stamina > 0.3;
  moveToward(p, tx, ty, dt, 0.94 * diff.aiSpeed, sprint);
}

function updateKeeper(state, p, dt, sound) {
  const ball = state.ball;
  const ownGoalX = p.team === 0 ? PITCH.x : PITCH.right;
  const dir = TEAMS[p.team].attackDir;

  if (ball.owner === p) {
    // Hold, then distribute to a wide teammate.
    p.decideIn -= dt;
    moveToward(p, ownGoalX + dir * 58, PITCH.cy, dt, 0.6, false);
    if (p.decideIn <= 0 && state.setPieceFreeze <= 0) {
      const wide = state.players
        .filter((q) => q.team === p.team && q.role === 'MF')
        .sort((a, b) => Math.abs(b.y - PITCH.cy) - Math.abs(a.y - PITCH.cy))[0];
      if (wide) {
        doPass(state, p, dir, (wide.y - p.y) / 300, false, sound);
        state.ball.intendedFor = wide;
      }
    }
    return;
  }

  // Track the ball's line across the mouth, stepping out as it nears.
  const ballDist = Math.abs(ball.x - ownGoalX);
  const out = clamp(150 - ballDist * 0.22, 26, 92);
  const tx = ownGoalX + dir * out;
  const ty = clamp(
    PITCH.cy + (ball.y - PITCH.cy) * clamp(1.15 - ballDist / 700, 0.35, 0.92),
    GOAL.top - 26, GOAL.bottom + 26,
  );
  const danger = ballDist < 300 && (!ball.owner || ball.owner.team !== p.team);
  moveToward(p, tx, ty, dt, danger ? 1.25 : 0.8, false);
  p.dirX = dir;
  p.dirY = clamp((ball.y - p.y) / 200, -0.6, 0.6);
}

function celebrate(state, dt) {
  const team = state.lastScorerTeam;
  for (const p of state.players) {
    if (p.team === team && p.role !== 'GK') {
      const cornerX = team === 0 ? PITCH.right - 60 : PITCH.x + 60;
      moveToward(p, cornerX, PITCH.y + 70 + (p.num % 4) * 26, dt, 0.85, true);
      p.y -= Math.abs(Math.sin(state.time * 7 + p.id)) * 26 * dt;
    } else {
      moveToward(p, p.home.x, p.home.y, dt, 0.45, false);
    }
  }
}
