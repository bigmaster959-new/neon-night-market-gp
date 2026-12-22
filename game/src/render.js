// render.js — all of the drawing, in code: rain-slick asphalt with neon
// reflections, market stalls and glowing signs, lantern strings, the
// track with lit edges, eight distinct karts with drift sparks and
// boost flames, and the HUD (position, lap counter, item slot, live
// standings, minimap) plus title, countdown and results screens.

import { BOUNDS, BOOST_PADS, NEON, ROAD_HALF, SAMPLES, pointAt } from './track.js';
import { ITEMS } from './karts.js';

const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Pre-rendered road ribbon: left edge forward, right edge back.
let roadPath = null, edgeLeft = null, edgeRight = null;
function buildRoadPaths() {
  roadPath = new Path2D();
  edgeLeft = new Path2D();
  edgeRight = new Path2D();
  const n = SAMPLES.length;
  for (let i = 0; i <= n; i++) {
    const s = SAMPLES[i % n];
    const lx = s.x + s.nx * ROAD_HALF, ly = s.y + s.ny * ROAD_HALF;
    if (i === 0) { roadPath.moveTo(lx, ly); edgeLeft.moveTo(lx, ly); }
    else { roadPath.lineTo(lx, ly); edgeLeft.lineTo(lx, ly); }
  }
  for (let i = n; i >= 0; i--) {
    const s = SAMPLES[i % n];
    const rx = s.x - s.nx * ROAD_HALF, ry = s.y - s.ny * ROAD_HALF;
    roadPath.lineTo(rx, ry);
    if (i === n) edgeRight.moveTo(rx, ry); else edgeRight.lineTo(rx, ry);
  }
  roadPath.closePath();
}

function drawGround(ctx, cam, view) {
  ctx.fillStyle = '#14101f';
  ctx.fillRect(cam.x - view.w / 2 - 60, cam.y - view.h / 2 - 60, view.w + 120, view.h + 120);
  // Paving slabs of the market square, faintly lit.
  ctx.strokeStyle = 'rgba(120,90,200,0.10)';
  ctx.lineWidth = 2;
  const step = 120;
  const x0 = Math.floor((cam.x - view.w / 2) / step) * step;
  const y0 = Math.floor((cam.y - view.h / 2) / step) * step;
  ctx.beginPath();
  for (let x = x0; x < cam.x + view.w / 2 + step; x += step) {
    ctx.moveTo(x, cam.y - view.h / 2 - 60); ctx.lineTo(x, cam.y + view.h / 2 + 60);
  }
  for (let y = y0; y < cam.y + view.h / 2 + step; y += step) {
    ctx.moveTo(cam.x - view.w / 2 - 60, y); ctx.lineTo(cam.x + view.w / 2 + 60, y);
  }
  ctx.stroke();
}

function drawRoad(ctx, dressing, time) {
  if (!roadPath) buildRoadPaths();
  // Wet shoulder glow under the tarmac.
  ctx.strokeStyle = 'rgba(255,46,136,0.16)';
  ctx.lineWidth = ROAD_HALF * 2 + 46;
  ctx.lineJoin = 'round';
  ctx.stroke(roadPath);
  ctx.fillStyle = '#23202e';
  ctx.fill(roadPath);
  // Puddles catching the neon.
  for (const p of dressing.puddles) {
    ctx.save();
    ctx.globalAlpha = 0.20 + 0.06 * Math.sin(time * 2 + p.x);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]);
  ctx.beginPath();
  SAMPLES.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Lit edges: magenta one side, cyan the other, with a white kerb line.
  for (const [path, color] of [[edgeLeft, '#ff2e88'], [edgeRight, '#00e5ff']]) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.28; ctx.lineWidth = 17; ctx.stroke(path);
    ctx.globalAlpha = 1; ctx.lineWidth = 6; ctx.stroke(path);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.stroke(path);
  }
  drawStartLine(ctx);
  drawBoostPads(ctx, time);
}

function drawStartLine(ctx) {
  const a = pointAt(0, -ROAD_HALF), b = pointAt(0, ROAD_HALF);
  const rows = 2, cols = 10;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const f0 = c / cols, f1 = (c + 1) / cols;
      const p = (f, back) => {
        const q = pointAt(-back * 15, -ROAD_HALF + f * ROAD_HALF * 2);
        return [q.x, q.y];
      };
      ctx.fillStyle = (r + c) % 2 ? '#f5f5f5' : '#15151c';
      ctx.beginPath();
      const corners = [p(f0, r), p(f1, r), p(f1, r + 1), p(f0, r + 1)];
      ctx.moveTo(corners[0][0], corners[0][1]);
      corners.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath(); ctx.fill();
    }
  }
  // The main gate arch over the line.
  ctx.save();
  ctx.strokeStyle = '#ffe600'; ctx.lineWidth = 7;
  ctx.shadowColor = '#ffe600'; ctx.shadowBlur = 18;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.restore();
}

function drawBoostPads(ctx, time) {
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.65 + 0.35 * Math.sin(time * 7);
    ctx.fillStyle = `rgba(0,229,255,${0.35 * pulse})`;
    roundRect(ctx, -34, -30, 68, 60, 10); ctx.fill();
    ctx.fillStyle = `rgba(255,230,0,${pulse})`;
    for (const off of [-16, 6]) {
      ctx.beginPath();
      ctx.moveTo(off - 8, -20); ctx.lineTo(off + 12, 0); ctx.lineTo(off - 8, 20);
      ctx.lineTo(off - 2, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawStalls(ctx, dressing, cam, view) {
  for (const st of dressing.stalls) {
    if (Math.abs(st.x - cam.x) > view.w / 2 + 220 ||
        Math.abs(st.y - cam.y) > view.h / 2 + 220) continue;
    ctx.save();
    ctx.translate(st.x, st.y);
    // Keep stall signs readable: flip stalls facing away from the camera.
    ctx.rotate(Math.cos(st.angle) < 0 ? st.angle + Math.PI : st.angle);
    // Wet reflection smear under the stall.
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.ellipse(0, st.h * 0.9, st.w * 0.62, st.h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Stall body and striped awning.
    ctx.fillStyle = st.roof;
    roundRect(ctx, -st.w / 2, -st.h / 2, st.w, st.h, 7); ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f2ead8' : st.color;
      ctx.fillRect(-st.w / 2 + (st.w / 6) * i, -st.h / 2, st.w / 6, 15);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
    roundRect(ctx, -st.w / 2, -st.h / 2, st.w, st.h, 7); ctx.stroke();
    // Neon sign with the stall's name.
    ctx.shadowColor = st.color; ctx.shadowBlur = 14;
    ctx.fillStyle = st.color;
    ctx.font = `bold ${Math.min(21, st.w / st.word.length - 1)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(st.word, 0, 9);
    ctx.restore();
  }
}

function drawLanterns(ctx, dressing, cam, view, time) {
  for (const row of dressing.lanterns) {
    const mid = row[3];
    if (Math.abs(mid.x - cam.x) > view.w / 2 + 200 ||
        Math.abs(mid.y - cam.y) > view.h / 2 + 200) continue;
    ctx.strokeStyle = 'rgba(255,240,200,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    row.forEach((l, i) => (i === 0 ? ctx.moveTo(l.x, l.y) : ctx.lineTo(l.x, l.y)));
    ctx.stroke();
    for (const l of row) {
      const sway = Math.sin(time * 1.6 + l.x * 0.05) * 3;
      ctx.save();
      ctx.shadowColor = l.color; ctx.shadowBlur = 16;
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.ellipse(l.x + sway, l.y + 8, l.r, l.r * 1.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(l.x + sway - l.r * 0.3, l.y + 4, l.r * 0.34, l.r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

export function drawItemBoxes(ctx, boxes, time) {
  for (const box of boxes) {
    if (box.timer > 0) continue;
    const bob = Math.sin(time * 3.2 + box.x * 0.04) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(time * 1.8 + box.x);
    ctx.shadowColor = '#ffe600'; ctx.shadowBlur = 18;
    const grad = ctx.createLinearGradient(-17, -17, 17, 17);
    grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.5, '#ffd60a');
    grad.addColorStop(1, '#ff7a1a');
    ctx.fillStyle = grad;
    roundRect(ctx, -17, -17, 34, 34, 8); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    roundRect(ctx, -17, -17, 34, 34, 8); ctx.stroke();
    ctx.fillStyle = '#7a2b00';
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
}

export function drawHazards(ctx, bananas, shells, time) {
  for (const b of bananas) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.font = '30px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ffe600'; ctx.shadowBlur = 10;
    ctx.fillText('🍌', 0, 0);
    ctx.restore();
  }
  for (const sh of shells) {
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(time * 9);
    ctx.shadowColor = '#b26bff'; ctx.shadowBlur = 20;
    ctx.fillStyle = '#b26bff';
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-4, -4, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// One kart, drawn nose-up in local space then rotated to its heading:
// chunky body, four wheels, driver helmet in team colours, name plate,
// drift sparks (gold, then magenta at full charge) and boost flames.
export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Reflection and shadow on the wet street.
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.ellipse(0, 14, 30, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(2, 7, 27, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  if (kart.boost > 0 || kart.star > 0) {
    const flame = 26 + Math.random() * 20;
    ctx.save();
    ctx.rotate(kart.angle);
    const grad = ctx.createLinearGradient(-24, 0, -24 - flame, 0);
    grad.addColorStop(0, '#fff3b0');
    grad.addColorStop(0.4, kart.star > 0 ? '#ffe600' : '#ff7a1a');
    grad.addColorStop(1, 'rgba(255,46,136,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-22, -9); ctx.lineTo(-24 - flame, 0); ctx.lineTo(-22, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  ctx.rotate(kart.angle);
  ctx.scale(1.22, 1.22);
  if (kart.star > 0) {
    ctx.shadowColor = '#ffe600'; ctx.shadowBlur = 26;
  }
  // Wheels, front pair steering with the driver.
  for (const [wx, wy] of [[16, -18], [16, 18], [-16, -19], [-16, 19]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (wx > 0) ctx.rotate(kart.steerVis * 0.45);
    ctx.fillStyle = '#15151c';
    roundRect(ctx, -9, -6, 18, 12, 4); ctx.fill();
    ctx.fillStyle = '#45455a';
    ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Chassis: wide floor pan, side pods, short rounded nose.
  const body = ctx.createLinearGradient(-26, 0, 30, 0);
  body.addColorStop(0, kart.trim); body.addColorStop(0.4, kart.color);
  body.addColorStop(1, kart.color);
  ctx.fillStyle = body;
  roundRect(ctx, -24, -17, 46, 34, 12); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -13); ctx.quadraticCurveTo(34, -8, 34, 0);
  ctx.quadraticCurveTo(34, 8, 20, 13); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
  roundRect(ctx, -24, -17, 46, 34, 12); ctx.stroke();
  // Racing stripe down the nose.
  ctx.fillStyle = kart.trim;
  ctx.fillRect(8, -4, 24, 8);
  // Seat back and rear wing on two struts.
  ctx.fillStyle = 'rgba(20,16,31,0.92)';
  roundRect(ctx, -20, -11, 13, 22, 6); ctx.fill();
  ctx.fillStyle = kart.trim;
  roundRect(ctx, -31, -21, 8, 42, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, -31, -21, 8, 42, 3); ctx.stroke();
  // Driver: shoulders, arms to the wheel, glossy helmet with a stripe.
  ctx.strokeStyle = kart.trim; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(4, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, 8); ctx.lineTo(4, 6); ctx.stroke();
  ctx.strokeStyle = '#14101f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(6, 0, 6, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.ellipse(-9, 0, 8.5, 9.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.arc(-8, 0, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-15.5, -2.4, 15, 4.8);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(-11, -3.4, 2.1, 0, Math.PI * 2); ctx.fill();
  // Twin exhausts.
  ctx.fillStyle = '#8a8aa0';
  ctx.beginPath(); ctx.arc(-26, -7, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-26, 7, 3, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  // Drift sparks at the rear wheels.
  if (kart.drift > 0.05) {
    const full = kart.drift >= 0.99;
    ctx.save();
    ctx.fillStyle = full ? '#ff2e88' : '#ffd60a';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    for (let i = 0; i < 7; i++) {
      const back = 20 + Math.random() * 26;
      const side = (Math.random() - 0.5) * 34;
      const sx = kart.x - Math.cos(kart.angle) * back - Math.sin(kart.angle) * side;
      const sy = kart.y - Math.sin(kart.angle) * back + Math.cos(kart.angle) * side;
      ctx.beginPath(); ctx.arc(sx, sy, 2.4 + Math.random() * 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Name plate (player gets a bouncing arrow instead of just a name).
  ctx.save();
  ctx.font = `bold 14px ${FONT}`;
  ctx.textAlign = 'center';
  const label = kart.isPlayer ? '▼ 你' : kart.name;
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,214,10,0.92)' : 'rgba(16,12,28,0.72)';
  roundRect(ctx, kart.x - w / 2, kart.y - 52, w, 20, 9); ctx.fill();
  ctx.fillStyle = kart.isPlayer ? '#40260f' : '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, kart.x, kart.y - 41);
  ctx.restore();
}

export function drawWorld(ctx, state, view) {
  const { cam, dressing, karts, boxes, bananas, shells, time } = state;
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  const worldView = { w: view.w / cam.zoom, h: view.h / cam.zoom };
  drawGround(ctx, cam, worldView);
  drawStalls(ctx, dressing, cam, worldView);
  drawRoad(ctx, dressing, time);
  drawItemBoxes(ctx, boxes, time);
  drawHazards(ctx, bananas, shells, time);
  const sorted = [...karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  drawLanterns(ctx, dressing, cam, worldView, time);
  ctx.restore();
  // Vignette to seat the neon.
  const vg = ctx.createRadialGradient(
    view.w / 2, view.h / 2, view.h * 0.42, view.w / 2, view.h / 2, view.h * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(5,2,14,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, view.w, view.h);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(14,10,28,0.78)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,46,136,0.55)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

export function drawMinimap(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const sx = (v) => x + 12 + (v - BOUNDS.minX) / (BOUNDS.maxX - BOUNDS.minX) * (w - 24);
  const sy = (v) => y + 12 + (v - BOUNDS.minY) / (BOUNDS.maxY - BOUNDS.minY) * (h - 24);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  SAMPLES.forEach((s, i) => (i === 0 ? ctx.moveTo(sx(s.x), sy(s.y)) : ctx.lineTo(sx(s.x), sy(s.y))));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#ff2e88'; ctx.lineWidth = 2; ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = kart.isPlayer ? 2.5 : 1;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

export function drawHUD(ctx, state, view) {
  const player = state.karts[0];
  ctx.textBaseline = 'middle';
  // Position and lap, top-left.
  panel(ctx, 18, 16, 196, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe600';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(`${player.position}`, 34, 52);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText('/ 8 名', 34 + ctx.measureText(`${player.position}`).width + 26, 58);
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillStyle = '#00e5ff';
  ctx.fillText(`第 ${Math.min(player.lap, state.laps)} / ${state.laps} 圈`, 34, 92);

  // Item slot, top-centre.
  const ix = view.w / 2 - 44;
  panel(ctx, ix, 16, 88, 88);
  ctx.textAlign = 'center';
  if (player.roulette > 0) {
    const icons = Object.values(ITEMS).map((i) => i.icon);
    ctx.font = '44px serif';
    ctx.fillText(icons[(state.time * 14 | 0) % icons.length], view.w / 2, 58);
  } else if (player.item) {
    ctx.font = '46px serif';
    ctx.fillText(ITEMS[player.item].icon, view.w / 2, 52);
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = '#ffe600';
    ctx.fillText(`${ITEMS[player.item].label} · E`, view.w / 2, 90);
  } else {
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText('?', view.w / 2, 60);
  }

  // Race clock, top-right.
  panel(ctx, view.w - 186, 16, 168, 52);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(formatTime(state.raceTime), view.w - 102, 43);

  // Live standings, right side.
  const rows = [...state.karts].sort((a, b) => a.position - b.position);
  panel(ctx, view.w - 216, 82, 198, 8 * 27 + 16);
  ctx.textAlign = 'left';
  rows.forEach((kart, i) => {
    const y = 82 + 24 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,214,10,0.25)';
      roundRect(ctx, view.w - 208, y - 12, 182, 24, 7); ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(view.w - 192, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `${kart.isPlayer ? '900' : 'bold'} 16px ${FONT}`;
    ctx.fillText(`${i + 1}. ${kart.name}`, view.w - 178, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = `13px ${FONT}`;
    ctx.fillText(kart.finished ? '完赛' : `圈${Math.min(kart.lap, state.laps)}`, view.w - 34, y);
    ctx.textAlign = 'left';
  });

  drawMinimap(ctx, state, 18, view.h - 196, 232, 178);

  // Speed and drift charge, bottom-right.
  panel(ctx, view.w - 216, view.h - 118, 198, 100);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText(`${Math.round(Math.abs(player.speed) * 0.36)}`, view.w - 140, view.h - 84);
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('km/h', view.w - 72, view.h - 76);
  const barX = view.w - 198, barY = view.h - 54, barW = 162;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, barX, barY, barW, 14, 7); ctx.fill();
  if (player.drift > 0 || player.boost > 0) {
    const f = player.boost > 0 ? 1 : player.drift;
    ctx.fillStyle = player.drift >= 0.99 || player.boost > 0 ? '#ff2e88' : '#ffd60a';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    roundRect(ctx, barX, barY, barW * f, 14, 7); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(player.boost > 0 ? '加速中！' : '漂移蓄力（空格）', view.w - 117, view.h - 29);

  // Centre banner (final lap, position changes, item callouts).
  if (state.banner && state.bannerTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.bannerTimer);
    ctx.textAlign = 'center';
    ctx.font = `900 54px ${FONT}`;
    ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 24;
    ctx.fillStyle = '#fff';
    ctx.fillText(state.banner, view.w / 2, view.h * 0.3);
    ctx.restore();
  }

  // Ink splat over the player's screen.
  if (player.inked > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, player.inked);
    ctx.fillStyle = '#0a0a12';
    const blobs = [[0.3, 0.35, 130], [0.62, 0.28, 100], [0.5, 0.6, 150],
      [0.78, 0.55, 90], [0.2, 0.7, 95], [0.45, 0.42, 80]];
    for (const [fx, fy, r] of blobs) {
      ctx.beginPath();
      ctx.ellipse(view.w * fx, view.h * fy, r, r * 0.72, fx * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function formatTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function drawTitle(ctx, state, view) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,4,20,0.42)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bob = Math.sin(state.time * 2.2) * 5;
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#00e5ff';
  ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 18;
  ctx.fillText('NEON NIGHT MARKET GP', view.w / 2, view.h * 0.2 + bob);
  ctx.font = `900 92px ${FONT}`;
  ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 34;
  const grad = ctx.createLinearGradient(0, view.h * 0.24, 0, view.h * 0.42);
  grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.55, '#ffd60a');
  grad.addColorStop(1, '#ff2e88');
  ctx.fillStyle = grad;
  ctx.fillText('霓虹夜市大奖赛', view.w / 2, view.h * 0.335 + bob);
  ctx.shadowBlur = 0;
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText('第八名发车 · 3 圈 · 漂移蓄力 · 道具逆袭，冲过终点拿第一！',
    view.w / 2, view.h * 0.46);
  // Controls card.
  panel(ctx, view.w / 2 - 330, view.h * 0.52, 660, 150);
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillStyle = '#ffe600';
  ctx.fillText('WASD / 方向键驾驶　空格漂移蓄力　E 使用道具　M 静音', view.w / 2, view.h * 0.52 + 42);
  ctx.fillStyle = '#fff';
  ctx.font = `19px ${FONT}`;
  ctx.fillText('🍄 加速菇　🍌 香蕉皮　🖤 墨汁　⭐ 无敌星　🔮 霓虹壳', view.w / 2, view.h * 0.52 + 84);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('排名越靠后，道具箱开出的道具越强', view.w / 2, view.h * 0.52 + 120);
  const pulse = 0.72 + 0.28 * Math.sin(state.time * 4.5);
  ctx.globalAlpha = pulse;
  ctx.font = `900 34px ${FONT}`;
  ctx.fillStyle = '#7cff4f';
  ctx.shadowColor = '#7cff4f'; ctx.shadowBlur = 20;
  ctx.fillText('按 Enter 开始比赛', view.w / 2, view.h * 0.84);
  ctx.restore();
}

export function drawCountdown(ctx, state, view) {
  const n = Math.ceil(state.countdown);
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Start lights.
  for (let i = 0; i < 3; i++) {
    const lit = state.countdown <= 3 - i;
    ctx.fillStyle = lit ? '#ff2e4d' : 'rgba(255,255,255,0.18)';
    ctx.shadowColor = '#ff2e4d'; ctx.shadowBlur = lit ? 22 : 0;
    ctx.beginPath();
    ctx.arc(view.w / 2 + (i - 1) * 62, view.h * 0.2, 21, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = `900 130px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 36;
  ctx.fillText(state.countdown > 0.05 ? `${n}` : 'GO!', view.w / 2, view.h * 0.35);
  ctx.font = `bold 26px ${FONT}`;
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe600';
  ctx.fillText('你排在第 8 位发车 — 准备逆袭！', view.w / 2, view.h * 0.58);
  ctx.restore();
}

export function drawResults(ctx, state, view) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,4,20,0.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  const rows = [...state.karts].sort((a, b) => a.position - b.position);
  const player = state.karts[0];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 64px ${FONT}`;
  ctx.shadowColor = player.position === 1 ? '#ffe600' : '#ff2e88';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#fff';
  ctx.fillText(player.position === 1 ? '🏆 冠军！夜市之王' : `完赛 · 第 ${player.position} 名`,
    view.w / 2, view.h * 0.14);
  ctx.shadowBlur = 0;
  const w = 560, x = view.w / 2 - w / 2, y = view.h * 0.22;
  panel(ctx, x, y, w, 8 * 46 + 58);
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textAlign = 'left';
  ctx.fillText('名次', x + 30, y + 30);
  ctx.fillText('车手', x + 110, y + 30);
  ctx.fillText('车队', x + 250, y + 30);
  ctx.textAlign = 'right';
  ctx.fillText('成绩', x + w - 30, y + 30);
  rows.forEach((kart, i) => {
    const ry = y + 74 + i * 46;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,214,10,0.28)';
      roundRect(ctx, x + 14, ry - 20, w - 28, 40, 10); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.font = `900 26px ${FONT}`;
    ctx.fillStyle = i === 0 ? '#ffe600' : '#fff';
    ctx.fillText(`${i + 1}`, x + 36, ry);
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(x + 92, ry, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(kart.name, x + 114, ry);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = `19px ${FONT}`;
    ctx.fillText(kart.team, x + 250, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#00e5ff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : '未完赛', x + w - 30, ry);
  });
  const pulse = 0.72 + 0.28 * Math.sin(state.time * 4.5);
  ctx.globalAlpha = pulse;
  ctx.textAlign = 'center';
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#7cff4f';
  ctx.shadowColor = '#7cff4f'; ctx.shadowBlur = 18;
  ctx.fillText('按 Enter 再来一局', view.w / 2, y + 8 * 46 + 96);
  ctx.restore();
}
