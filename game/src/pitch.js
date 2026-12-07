// pitch.js — draws the stadium: floodlit stands with a crowd that bounces when
// a goal goes in, mown stripes, every line marking (touchlines, halfway line,
// centre circle and spot, penalty and six-yard boxes, penalty spots, corner
// arcs) and both goals with nets. Pure drawing; no game state lives here.

import { VIEW, PITCH, GOAL } from './config.js';

const LINE = 'rgba(255,255,255,0.92)';

// Deterministic pseudo-random from an index, so the crowd is the same every
// frame (no flicker) without storing thousands of dots.
function hash(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function drawStands(ctx, excitement, time) {
  // Night sky / stadium bowl behind the pitch.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, '#0a1626');
  sky.addColorStop(0.55, '#10263a');
  sky.addColorStop(1, '#0b1d16');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Floodlight glows in the four corners.
  for (const [fx, fy] of [[70, 60], [VIEW.w - 70, 60], [70, VIEW.h - 40], [VIEW.w - 70, VIEW.h - 40]]) {
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 190);
    glow.addColorStop(0, 'rgba(255,244,200,0.55)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 190, fy - 190, 380, 380);
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2); ctx.fill();
  }

  drawCrowdBand(ctx, 0, 64, VIEW.w, 46, excitement, time, 0);
  drawCrowdBand(ctx, 0, VIEW.h - 52, VIEW.w, 52, excitement, time, 9000);
  drawCrowdBand(ctx, 0, 110, 78, VIEW.h - 162, excitement, time, 20000);
  drawCrowdBand(ctx, VIEW.w - 78, 110, 78, VIEW.h - 162, excitement, time, 30000);

}

function drawCrowdBand(ctx, x, y, w, h, excitement, time, seed) {
  ctx.fillStyle = '#16283d';
  ctx.fillRect(x, y, w, h);
  const cols = Math.floor(w / 13);
  const rows = Math.floor(h / 12);
  const bounce = excitement * 5;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = seed + r * 401 + c;
      const hue = hash(i) * 360;
      const jump = bounce > 0.3 ? Math.abs(Math.sin(time * 9 + hash(i + 7) * 6.28)) * bounce : 0;
      // Muted clothing tones so the crowd reads as people in shadow, not confetti.
      ctx.fillStyle = `hsl(${hue} 32% ${26 + hash(i + 3) * 22}%)`;
      ctx.beginPath();
      ctx.arc(x + 7 + c * 13, y + 7 + r * 12 - jump, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawPitch(ctx) {
  // Mown stripes, alternating greens, running goal to goal.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#2e9e4f' : '#35b259';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Apron of darker grass between pitch edge and boards.
  ctx.strokeStyle = '#1f7a3a';
  ctx.lineWidth = 16;
  ctx.strokeRect(PITCH.x - 8, PITCH.y - 8, PITCH.w + 16, PITCH.h + 16);

  // Advertising boards on the apron, invented sponsors, drawn last so the
  // apron stroke cannot clip them.
  ctx.fillStyle = '#123a5c';
  ctx.fillRect(PITCH.x - 14, PITCH.y - 15, PITCH.w + 28, 14);
  ctx.fillRect(PITCH.x - 14, PITCH.bottom + 1, PITCH.w + 28, 14);
  ctx.fillStyle = '#bfe3ff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const boards = ['LANTERN COLA', 'FOX & TIDE', 'EMBER AIR', 'HERON BANK', 'MOONLIGHT BOOTS'];
  for (let i = 0; i < 5; i++) {
    const bx = PITCH.x + (i + 0.5) * (PITCH.w / 5);
    ctx.fillText(boards[i], bx, PITCH.y - 4);
    ctx.fillText(boards[(i + 2) % 5], bx, PITCH.bottom + 12);
  }

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Halfway line, centre circle, centre spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.cx, PITCH.y);
  ctx.lineTo(PITCH.cx, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 86, 0, Math.PI * 2);
  ctx.stroke();
  spot(ctx, PITCH.cx, PITCH.cy);

  drawBox(ctx, 1);  // left penalty area
  drawBox(ctx, -1); // right penalty area

  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0], [PITCH.right, PITCH.y, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI], [PITCH.x, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }

  drawGoal(ctx, PITCH.x, -1);
  drawGoal(ctx, PITCH.right, 1);
}

function spot(ctx, x, y) {
  ctx.fillStyle = LINE;
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
}

function drawBox(ctx, side) {
  // side 1 = box opening right from the left goal line; -1 mirrors it.
  const gx = side === 1 ? PITCH.x : PITCH.right;
  const penW = 150, penH = 300, sixW = 58, sixH = 170;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(side === 1 ? gx : gx - penW, PITCH.cy - penH / 2, penW, penH);
  ctx.strokeRect(side === 1 ? gx : gx - sixW, PITCH.cy - sixH / 2, sixW, sixH);
  spot(ctx, gx + side * 104, PITCH.cy);
  // Penalty arc outside the box.
  ctx.beginPath();
  ctx.arc(gx + side * 104, PITCH.cy, 62, side === 1 ? -0.93 : Math.PI - 0.93, side === 1 ? 0.93 : Math.PI + 0.93);
  ctx.stroke();
}

function drawGoal(ctx, goalX, outDir) {
  const backX = goalX + outDir * GOAL.depth;
  // Net: pale translucent box with a mesh.
  ctx.fillStyle = 'rgba(240,248,255,0.30)';
  ctx.fillRect(Math.min(goalX, backX), GOAL.top, GOAL.depth, GOAL.mouth);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const nx = goalX + (outDir * GOAL.depth * i) / 5;
    ctx.beginPath(); ctx.moveTo(nx, GOAL.top); ctx.lineTo(nx, GOAL.bottom); ctx.stroke();
  }
  for (let i = 1; i < 9; i++) {
    const ny = GOAL.top + (GOAL.mouth * i) / 9;
    ctx.beginPath(); ctx.moveTo(goalX, ny); ctx.lineTo(backX, ny); ctx.stroke();
  }
  // Posts and crossbar: thick white, unmissable at a glance.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(goalX, GOAL.top);
  ctx.lineTo(backX, GOAL.top);
  ctx.lineTo(backX, GOAL.bottom);
  ctx.lineTo(goalX, GOAL.bottom);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const py of [GOAL.top, GOAL.bottom]) {
    ctx.beginPath(); ctx.arc(goalX, py, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineCap = 'butt';
}
