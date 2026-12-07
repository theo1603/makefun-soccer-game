// players.js — builds the two 8-a-side squads from the formation and draws each
// footballer: shadow, legs that swing while running, shorts, striped shirt in
// the club kit, arms, head, and a shirt number. The player you control wears a
// bright ring and a chevron so you never lose yourself in a crowd.

import { TEAMS, FORMATION, formationSpot, clamp } from './config.js';

let nextId = 1;

export function createSquads() {
  const players = [];
  for (const team of TEAMS) {
    FORMATION.forEach((spot, i) => {
      const home = formationSpot(team.id, spot);
      players.push({
        id: nextId++,
        team: team.id,
        role: spot.role,
        num: spot.num,
        home,
        x: home.x, y: home.y,
        vx: 0, vy: 0,
        dirX: team.attackDir, dirY: 0,
        speed: spot.role === 'GK' ? 215 : 238 + (i % 3) * 12,
        stamina: 1,
        runPhase: Math.random() * 6.28,
        kickAnim: 0,
        diveAnim: 0,
        skin: team.skinTones[i % team.skinTones.length],
        hair: ['#241a12', '#4a2c14', '#111111', '#7a4a21'][i % 4],
        decideIn: Math.random() * 0.3,
        targetX: home.x, targetY: home.y,
      });
    });
  }
  return players;
}

export function resetToFormation(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.home.x; p.y = p.home.y;
    p.vx = 0; p.vy = 0;
    p.dirX = TEAMS[p.team].attackDir; p.dirY = 0;
    p.kickAnim = 0; p.diveAnim = 0;
  }
  // The kickoff team's striker stands on the centre spot with the ball.
  const striker = players.find((p) => p.team === kickoffTeam && p.role === 'ST');
  const mate = players.find((p) => p.team === kickoffTeam && p.num === 10);
  return { striker, mate };
}

export function nearestPlayer(players, team, x, y, excludeRole) {
  let best = null, bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === excludeRole) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// Move a player toward a target point at a speed factor, updating facing,
// run animation and stamina. Returns the distance still to cover.
export function moveToward(p, tx, ty, dt, factor, sprinting) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.6; p.vy *= 0.6; return d; }
  const tired = 0.72 + 0.28 * p.stamina;
  const sp = p.speed * factor * tired * (sprinting ? 1.42 : 1);
  const vx = (dx / d) * Math.min(sp, d / Math.max(dt, 0.001));
  const vy = (dy / d) * Math.min(sp, d / Math.max(dt, 0.001));
  p.vx = vx; p.vy = vy;
  p.x += vx * dt; p.y += vy * dt;
  p.dirX = dx / d; p.dirY = dy / d;
  p.runPhase += dt * (sprinting ? 15 : 11) * factor;
  if (sprinting) p.stamina = clamp(p.stamina - dt * 0.16, 0.05, 1);
  else p.stamina = clamp(p.stamina + dt * 0.045, 0, 1);
  return d;
}

export function drawPlayer(ctx, p, isControlled, isCarrier, time) {
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.keeperKit : team.kit;
  const kitDark = p.role === 'GK' ? '#b8860b' : team.kitDark;
  const moving = Math.hypot(p.vx, p.vy) > 24;
  const swing = moving ? Math.sin(p.runPhase) * 7 : 0;
  const bob = moving ? Math.abs(Math.sin(p.runPhase)) * 2.2 : Math.sin(time * 2 + p.id) * 0.6;
  const dive = p.diveAnim > 0 ? Math.sin(Math.min(1, p.diveAnim) * Math.PI) : 0;

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 15, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isControlled) {
    ctx.strokeStyle = '#ffe93f';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 15, 17, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Chevron above the head.
    ctx.fillStyle = '#ffe93f';
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y - 34 - bob);
    ctx.lineTo(p.x + 8, p.y - 34 - bob);
    ctx.lineTo(p.x, p.y - 25 - bob);
    ctx.closePath(); ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y - bob);
  if (dive > 0) ctx.rotate(dive * 1.15 * (p.dirY >= 0 ? 1 : -1));

  // Legs with socks and boots, swinging opposite each other.
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const legSwing = side * swing + (p.kickAnim > 0 && side === 1 ? -p.kickAnim * 12 : 0);
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(side * 4.5, 4);
    ctx.lineTo(side * 5.5 + legSwing * 0.5, 13);
    ctx.stroke();
    ctx.strokeStyle = team.socks;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 5.5 + legSwing * 0.5, 11);
    ctx.lineTo(side * 6 + legSwing, 16);
    ctx.stroke();
    ctx.fillStyle = '#191919';
    ctx.beginPath();
    ctx.ellipse(side * 6 + legSwing + 2, 17, 4.6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shorts.
  ctx.fillStyle = team.shorts;
  roundRect(ctx, -9, -3, 18, 10, 3);
  ctx.fill();

  // Arms.
  ctx.strokeStyle = kitDark;
  ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    const armSwing = -side * swing * 0.7 + (dive > 0 ? side * -10 : 0);
    ctx.beginPath();
    ctx.moveTo(side * 9, -13);
    ctx.lineTo(side * 13, -3 + armSwing * 0.4);
    ctx.stroke();
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(side * 13, -3 + armSwing * 0.4);
    ctx.lineTo(side * 14, 2 + armSwing * 0.5);
    ctx.stroke();
    ctx.strokeStyle = kitDark;
    ctx.lineWidth = 5;
  }

  // Shirt with a chest stripe in the darker club colour.
  ctx.fillStyle = kit;
  roundRect(ctx, -10.5, -19, 21, 18, 5);
  ctx.fill();
  ctx.fillStyle = kitDark;
  ctx.fillRect(-10.5, -12, 21, 4.5);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(p.num), 0, -13.5 + 8);

  // Head and hair.
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(0, -26, 7.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath(); ctx.arc(0, -28.5, 7.2, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();

  ctx.restore();
  ctx.lineCap = 'butt';

  if (isCarrier && !isControlled) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(p.x - 6, p.y - 40);
    ctx.lineTo(p.x + 6, p.y - 40);
    ctx.lineTo(p.x, p.y - 33);
    ctx.closePath(); ctx.fill();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
