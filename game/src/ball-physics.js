// ball-physics.js — the ball itself: rolling friction, a rising-and-falling
// height (z) so shots visibly lift and drop, spin, bounces off the goal posts,
// and the drawing of a ball that reads at speed (white with dark patches,
// a shadow that shrinks as it rises, and a short motion trail).

import { PITCH, GOAL, clamp } from './config.js';

export function createBall() {
  return {
    x: PITCH.cx, y: PITCH.cy, vx: 0, vy: 0,
    z: 0, vz: 0,            // height above the grass and its velocity
    owner: null,            // player dribbling it, or null when loose
    lastTouch: null,        // team id that touched it last (for set pieces)
    intendedFor: null,      // teammate a pass is travelling to
    spin: 0,
    trail: [],
    looseTimer: 0,
  };
}

// Give the ball to a player: it then sits at their feet, nudged ahead as they run.
export function giveBall(ball, player) {
  ball.owner = player;
  ball.lastTouch = player.team;
  ball.intendedFor = null;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.x = player.x + player.dirX * 15;
  ball.y = player.y + player.dirY * 15 + 8;
}

// Kick the ball loose toward a point with a given speed and lift.
export function kickBall(ball, from, tx, ty, speed, lift) {
  const dx = tx - ball.x, dy = ty - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.lastTouch = from.team;
  ball.looseTimer = 0;
  from.kickAnim = 1;
}

// Advance a loose ball. Returns an event string when something the match cares
// about happens: 'goal-left' / 'goal-right' (ball crossed that goal line inside
// the mouth), 'out-side', 'out-left', 'out-right', or null.
export function stepBall(ball, dt) {
  if (ball.owner) {
    const p = ball.owner;
    const ahead = 15 + Math.hypot(p.vx, p.vy) * 0.045;
    ball.x = p.x + p.dirX * ahead;
    ball.y = p.y + p.dirY * ahead + 9;
    ball.z = 0; ball.vz = 0;
    ball.spin += Math.hypot(p.vx, p.vy) * dt * 0.06;
    pushTrail(ball);
    return null;
  }

  ball.looseTimer += dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Height: gravity pulls a lifted shot back down; it bounces once, softly.
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 130 ? -ball.vz * 0.42 : 0;
      ball.vx *= 0.86; ball.vy *= 0.86;
    }
  }

  // Rolling friction: a pass travels, then dies at the receiver's feet.
  const friction = ball.z > 2 ? 0.12 : 0.85;
  const decay = Math.exp(-friction * dt);
  ball.vx *= decay; ball.vy *= decay;
  if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = 0; ball.vy = 0; }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.05;
  pushTrail(ball);

  bounceOffPosts(ball);

  const inMouth = ball.y > GOAL.top + 4 && ball.y < GOAL.bottom - 4 && ball.z < 46;
  if (ball.x < PITCH.x - 6) return inMouth ? 'goal-left' : 'out-left';
  if (ball.x > PITCH.right + 6) return inMouth ? 'goal-right' : 'out-right';
  if (ball.y < PITCH.y - 8 || ball.y > PITCH.bottom + 8) return 'out-side';
  return null;
}

function bounceOffPosts(ball) {
  for (const [px, py] of [
    [PITCH.x, GOAL.top], [PITCH.x, GOAL.bottom],
    [PITCH.right, GOAL.top], [PITCH.right, GOAL.bottom],
  ]) {
    const dx = ball.x - px, dy = ball.y - py;
    const d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 13 && ball.z < 40) {
      const nx = dx / d, ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 1.72 * dot * nx;
        ball.vy -= 1.72 * dot * ny;
        ball.x = px + nx * 13;
        ball.y = py + ny * 13;
      }
    }
  }
}

function pushTrail(ball) {
  ball.trail.push({ x: ball.x, y: ball.y - ball.z * 0.55 });
  if (ball.trail.length > 9) ball.trail.shift();
}

export function drawBall(ctx, ball) {
  const lift = ball.z * 0.55;
  // Trail, only while it is really moving.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    ball.trail.forEach((t, i) => {
      ctx.fillStyle = `rgba(255,255,255,${0.05 + i * 0.025})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4 + i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // Shadow stays on the grass and shrinks as the ball rises.
  const shadowScale = clamp(1 - ball.z / 130, 0.35, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 7, 10 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  const r = 10.5 + ball.z * 0.03;
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#20303c';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(ball.x, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Dark patches rotating with the spin.
  ctx.fillStyle = '#20303c';
  for (let i = 0; i < 5; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 5;
    const px = ball.x + Math.cos(a) * r * 0.58;
    const py = by + Math.sin(a) * r * 0.58;
    ctx.beginPath(); ctx.arc(px, py, r * 0.27, 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(ball.x, by, r * 0.3, 0, Math.PI * 2); ctx.fill();
  // Highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(ball.x - r * 0.35, by - r * 0.4, r * 0.22, 0, Math.PI * 2); ctx.fill();
}
