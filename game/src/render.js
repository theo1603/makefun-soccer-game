// render.js — everything drawn on top of the pitch: the big readable
// scoreboard and match clock, stamina and shot-power bars, the aim reticle,
// centre banners (GOAL!, SAVED!, THROW-IN…), confetti, and the title menu,
// pause and full-time screens with the match stats.

import { VIEW, PITCH, TEAMS, DIFFICULTIES, MATCH_LENGTHS, clamp } from './config.js';
import { drawStands, drawPitch } from './pitch.js';
import { drawPlayer, roundRect } from './players.js';
import { drawBall } from './ball-physics.js';
import { clockText } from './match.js';

export function drawScene(ctx, state, input) {
  drawStands(ctx, state.excitement, state.time);
  drawPitch(ctx);

  // Players sorted by y so lower ones overlap upper ones naturally.
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    drawPlayer(ctx, p, p === state.controlled && state.phase === 'play', state.ball.owner === p, state.time);
  }
  drawBall(ctx, state.ball);

  if (state.phase === 'play' && state.ball.owner?.team === 0) drawAim(ctx, state, input);
  drawConfetti(ctx, state);
  drawScoreboard(ctx, state);
  if (state.phase === 'play' || state.phase === 'goal') drawPlayerBars(ctx, state);
  drawBanner(ctx, state);
  drawControlsHint(ctx, state);

  if (state.phase === 'menu') drawMenu(ctx, state);
  if (state.phase === 'pause') drawPause(ctx, state);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
}

function drawAim(ctx, state, input) {
  if (!input?.pointer.inside) return;
  const { x, y } = input.pointer;
  ctx.strokeStyle = 'rgba(255,233,63,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 19, y); ctx.lineTo(x - 6, y);
  ctx.moveTo(x + 6, y); ctx.lineTo(x + 19, y);
  ctx.moveTo(x, y - 19); ctx.lineTo(x, y - 6);
  ctx.moveTo(x, y + 6); ctx.lineTo(x, y + 19);
  ctx.stroke();
  // Faint dotted line from the carrier to the aim point.
  const c = state.ball.owner;
  ctx.strokeStyle = 'rgba(255,233,63,0.35)';
  ctx.setLineDash([4, 9]);
  ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(x, y); ctx.stroke();
  ctx.setLineDash([]);
}

// The scoreboard: club chips in kit colours, huge score, and the match clock
// in its own box — readable across the room and when the screenshot shrinks.
export function drawScoreboard(ctx, state) {
  const w = 560, x = (VIEW.w - w) / 2, y = 8, h = 52;
  ctx.fillStyle = 'rgba(8,18,28,0.92)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();

  // Kit chips.
  ctx.fillStyle = TEAMS[0].kit;
  roundRect(ctx, x + 14, y + 11, 30, 30, 7); ctx.fill();
  ctx.fillStyle = TEAMS[1].kit;
  roundRect(ctx, x + w - 44, y + 11, 30, 30, 7); ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px system-ui, sans-serif';
  ctx.fillText(TEAMS[0].short, x + 54, y + 36);
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS[1].short, x + w - 54, y + 36);

  ctx.textAlign = 'center';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.fillText(`${state.score[0]} – ${state.score[1]}`, VIEW.w / 2 - 62, y + 39);

  // Clock box.
  const cx = VIEW.w / 2 + 38;
  ctx.fillStyle = '#ffd23f';
  roundRect(ctx, cx, y + 8, 104, 36, 8); ctx.fill();
  ctx.fillStyle = '#17202a';
  ctx.font = 'bold 27px ui-monospace, monospace';
  ctx.fillText(clockText(state), cx + 52, y + 35);

  // Tiny club names under the chips' row ends.
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[0].name.toUpperCase(), x + 54, y + 50);
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS[1].name.toUpperCase(), x + w - 54, y + 50);
}

function drawPlayerBars(ctx, state) {
  const p = state.controlled;
  if (!p) return;
  const x = 22, y = VIEW.h - 66;
  ctx.fillStyle = 'rgba(8,18,28,0.85)';
  roundRect(ctx, x, y, 252, 52, 10); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`#${p.num} ${p.role} — stamina`, x + 12, y + 20);
  // Stamina bar, green to red as it empties.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, x + 12, y + 27, 228, 13, 6); ctx.fill();
  ctx.fillStyle = p.stamina > 0.45 ? '#53d769' : p.stamina > 0.22 ? '#ffd23f' : '#ff5147';
  if (p.stamina > 0.02) { roundRect(ctx, x + 12, y + 27, 228 * p.stamina, 13, 6); ctx.fill(); }

  if (state.shotCharge >= 0) {
    const bx = VIEW.w / 2 - 150, by = VIEW.h - 58;
    ctx.fillStyle = 'rgba(8,18,28,0.88)';
    roundRect(ctx, bx, by, 300, 42, 10); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', VIEW.w / 2, by + 17);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, bx + 12, by + 23, 276, 12, 6); ctx.fill();
    const power = state.shotCharge;
    ctx.fillStyle = power > 0.82 ? '#ff5147' : power > 0.5 ? '#ff9500' : '#ffd23f';
    roundRect(ctx, bx + 12, by + 23, 276 * power, 12, 6); ctx.fill();
  }
}

function drawBanner(ctx, state) {
  if (!state.banner || state.time > state.banner.until) return;
  if (state.phase === 'fulltime') return; // full-time panel carries its own title
  const isGoal = state.banner.text === 'GOAL!';
  const scale = isGoal ? 1 + Math.sin(state.time * 6) * 0.045 : 1;
  ctx.save();
  ctx.translate(VIEW.w / 2, 238);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.font = `900 ${isGoal ? 96 : 54}px system-ui, sans-serif`;
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(8,18,28,0.9)';
  ctx.strokeText(state.banner.text, 0, 0);
  ctx.fillStyle = isGoal ? '#ffd23f' : '#ffffff';
  ctx.fillText(state.banner.text, 0, 0);
  if (state.banner.sub) {
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeText(state.banner.sub, 0, 44);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(state.banner.sub, 0, 44);
  }
  ctx.restore();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

function drawControlsHint(ctx, state) {
  if (state.phase !== 'play') return;
  ctx.fillStyle = 'rgba(8,18,28,0.78)';
  roundRect(ctx, VIEW.w - 486, VIEW.h - 40, 470, 30, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · J pass · K through · SPACE shoot · SHIFT sprint · L tackle', VIEW.w - 251, VIEW.h - 20);
}

function panel(ctx, w, h) {
  const x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  ctx.fillStyle = 'rgba(6,16,24,0.88)';
  roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 20); ctx.stroke();
  return { x, y, w, h };
}

// Clickable menu rows; main.js uses the same geometry for mouse clicks.
export const MENU_ROWS = [
  { id: 'start', y: 408, h: 58 },
  { id: 'length', y: 478, h: 44 },
  { id: 'difficulty', y: 530, h: 44 },
];

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,10,0.42)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const { x, y, w } = panel(ctx, 700, 560);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.fillText('LANTERN LEAGUE', VIEW.w / 2, y + 82);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.fillText('SOCCER', VIEW.w / 2, y + 146);

  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText('Ember Foxes', VIEW.w / 2 - 150, y + 196);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('vs', VIEW.w / 2, y + 196);
  ctx.fillStyle = '#4db2ff';
  ctx.fillText('Tide Herons', VIEW.w / 2 + 150, y + 196);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Pass, press, sprint and shoot your way through a full match.', VIEW.w / 2, y + 232);
  ctx.fillText('WASD move · mouse aims · J pass · K through ball · hold SPACE to shoot', VIEW.w / 2, y + 260);
  ctx.fillText('SHIFT sprint · L tackle · Q switch player · P pause · M mute', VIEW.w / 2, y + 288);

  const rows = [
    { label: '▶  KICK OFF', big: true },
    { label: `Match length:  ${state.minutes} minutes   (click / 1·2·3)` },
    { label: `Difficulty:  ${DIFFICULTIES[state.difficulty].name}   (click / D)` },
  ];
  MENU_ROWS.forEach((row, i) => {
    const rx = VIEW.w / 2 - 270, rw = 540;
    ctx.fillStyle = rows[i].big ? '#ff7a1a' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, rx, row.y, rw, row.h, 12); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = rows[i].big ? '900 30px system-ui, sans-serif' : 'bold 20px system-ui, sans-serif';
    ctx.fillText(rows[i].label, VIEW.w / 2, row.y + row.h / 2 + (rows[i].big ? 11 : 7));
  });
  void x; void w;
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,10,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 520, 300);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.w / 2, VIEW.h / 2 - 62);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[0].short} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].short}   ${clockText(state)}`, VIEW.w / 2, VIEW.h / 2 - 14);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('P or Esc to resume · R to restart · M mute', VIEW.w / 2, VIEW.h / 2 + 38);
  ctx.fillText('WASD move · J pass · K through · SPACE shoot · L tackle', VIEW.w / 2, VIEW.h / 2 + 72);
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,10,0.48)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const { y } = panel(ctx, 720, 520);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.w / 2, y + 76);

  const winner = state.score[0] === state.score[1]
    ? 'Honours even — a draw'
    : `${TEAMS[state.score[0] > state.score[1] ? 0 : 1].name} win the lantern!`;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillText(winner, VIEW.w / 2, y + 118);

  ctx.font = '900 74px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText(String(state.score[0]), VIEW.w / 2 - 130, y + 196);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('–', VIEW.w / 2, y + 192);
  ctx.fillStyle = '#4db2ff';
  ctx.font = '900 74px system-ui, sans-serif';
  ctx.fillText(String(state.score[1]), VIEW.w / 2 + 130, y + 196);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText(TEAMS[0].name, VIEW.w / 2 - 130, y + 226);
  ctx.fillStyle = '#4db2ff';
  ctx.fillText(TEAMS[1].name, VIEW.w / 2 + 130, y + 226);

  // Stats table: shots, on target, passes, tackles, possession share.
  const totalPoss = Math.max(0.001, state.stats[0].possession + state.stats[1].possession);
  const rows = [
    ['Shots', state.stats[0].shots, state.stats[1].shots],
    ['On target', state.stats[0].onTarget, state.stats[1].onTarget],
    ['Passes', state.stats[0].passes, state.stats[1].passes],
    ['Tackles won', state.stats[0].tackles, state.stats[1].tackles],
    ['Possession', `${Math.round((state.stats[0].possession / totalPoss) * 100)}%`,
      `${Math.round((state.stats[1].possession / totalPoss) * 100)}%`],
  ];
  ctx.font = 'bold 21px system-ui, sans-serif';
  rows.forEach(([label, a, b], i) => {
    const ry = y + 272 + i * 36;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(label, VIEW.w / 2, ry);
    ctx.fillStyle = '#ffb37a';
    ctx.fillText(String(a), VIEW.w / 2 - 190, ry);
    ctx.fillStyle = '#9fd4ff';
    ctx.fillText(String(b), VIEW.w / 2 + 190, ry);
  });

  ctx.fillStyle = '#ff7a1a';
  roundRect(ctx, VIEW.w / 2 - 220, y + 452, 440, 50, 12); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText('↻  PLAY AGAIN  (R / click)', VIEW.w / 2, y + 485);
}

export { MATCH_LENGTHS, clamp };
