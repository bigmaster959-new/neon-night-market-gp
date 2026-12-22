// karts.js — the eight racers: arcade kart physics with drift-charged
// boosts, AI drivers who follow racing lines and use items, and the
// comeback-weighted item roll. A kart's state is plain data; main.js
// owns the race around it and render.js draws it.

import { ROAD_HALF, TRACK_LENGTH, nearestOnTrack, pointAt } from './track.js';

export const RACERS = [
  { name: '你', team: '霓虹车队', color: '#ffd60a', trim: '#ff2e88', skill: 1 },
  { name: '珍珠', team: '珍珠奶茶车队', color: '#ff8fab', trim: '#ffffff', skill: 0.985 },
  { name: '烤串侠', team: '炭火联盟', color: '#ff7a1a', trim: '#40260f', skill: 0.975 },
  { name: '娃娃机长', team: '抓娃娃机长', color: '#00e5ff', trim: '#12303e', skill: 0.965 },
  { name: '臭豆腐王', team: '深夜食堂', color: '#7cff4f', trim: '#0f3524', skill: 0.955 },
  { name: '糖葫芦', team: '冰糖世家', color: '#ff2e4d', trim: '#ffe600', skill: 0.945 },
  { name: '凉皮姐', team: '麻酱门派', color: '#b26bff', trim: '#ffffff', skill: 0.935 },
  { name: '章鱼哥', team: '丸子工坊', color: '#4dd0e1', trim: '#ff7a1a', skill: 0.925 },
];

export const ITEMS = {
  mushroom: { icon: '🍄', label: '加速菇' },
  banana: { icon: '🍌', label: '香蕉皮' },
  ink: { icon: '🖤', label: '墨汁' },
  star: { icon: '⭐', label: '无敌星' },
  shell: { icon: '🔮', label: '霓虹壳' },
};

// Comeback odds: the further back you run, the better the roll. The
// leader mostly gets bananas to defend with; eighth place pulls stars
// and homing shells often enough to matter.
export function rollItem(position, rnd = Math.random) {
  const table = [
    ['banana', 'banana', 'mushroom', 'banana', 'mushroom', 'ink'],
    ['banana', 'mushroom', 'mushroom', 'ink', 'banana', 'shell'],
    ['mushroom', 'ink', 'shell', 'mushroom', 'banana', 'star'],
    ['mushroom', 'shell', 'ink', 'star', 'mushroom', 'shell'],
    ['shell', 'star', 'mushroom', 'ink', 'shell', 'star'],
    ['star', 'shell', 'mushroom', 'star', 'ink', 'shell'],
    ['star', 'shell', 'star', 'mushroom', 'shell', 'ink'],
    ['star', 'shell', 'star', 'shell', 'mushroom', 'star'],
  ];
  const row = table[Math.min(7, Math.max(0, position - 1))];
  return row[(rnd() * row.length) | 0];
}

export function makeKart(index, gridSlot) {
  const info = RACERS[index];
  // Two columns on the start straight, player last: eighth on the grid.
  const row = gridSlot >> 1, col = gridSlot % 2;
  const start = pointAt(-70 - row * 64, col === 0 ? -42 : 42);
  return {
    index, name: info.name, team: info.team,
    color: info.color, trim: info.trim, skill: info.skill,
    isPlayer: index === 0,
    x: start.x, y: start.y, angle: start.angle,
    vx: 0, vy: 0, speed: 0,
    sampleHint: start.index, s: ((-70 - row * 64) % TRACK_LENGTH + TRACK_LENGTH) % TRACK_LENGTH,
    lateral: col === 0 ? -42 : 42, offroad: false,
    lap: 1, progress: -70 - row * 64, lastS: null, crossed: false,
    position: gridSlot + 1, finished: false, finishTime: 0,
    item: null, itemTimer: 0, roulette: 0,
    drift: 0, driftDir: 0, boost: 0, spin: 0, star: 0, inked: 0, slow: 0,
    aiOffset: (Math.random() - 0.5) * 70, aiWander: Math.random() * 9,
    aiItemDelay: 2 + Math.random() * 5, stuck: 0,
    wheelSpin: 0, steerVis: 0,
  };
}

const TOP_SPEED = 430;      // world units per second on the straight
const BOOST_SPEED = 610;
const ACCEL = 300;
const REVERSE = -120;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// One physics step. `input` is {gas, brake, steer (-1..1), drift}.
// Drift: hold drift while steering at speed to charge; release to fire
// the boost — a short gold burst, or a long magenta one at full charge.
export function stepKart(kart, input, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let forward = kart.vx * fx + kart.vy * fy;
  let lateralV = -kart.vx * fy + kart.vy * fx;

  const near = nearestOnTrack(kart.x, kart.y, kart.sampleHint);
  kart.sampleHint = near.index;
  kart.s = near.s;
  kart.lateral = near.lateral;
  kart.offroad = Math.abs(near.lateral) > ROAD_HALF;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11 * (kart.spin > 0.35 ? 1 : kart.spin / 0.35);
    forward *= Math.max(0, 1 - dt * 3.2);
    lateralV *= Math.max(0, 1 - dt * 3.2);
    kart.drift = 0;
  } else {
    const drifting = input.drift && Math.abs(input.steer) > 0.15 &&
      forward > 190 && !kart.offroad;
    if (drifting) {
      if (kart.drift === 0) kart.driftDir = Math.sign(input.steer);
      kart.drift = Math.min(1, kart.drift + dt / 1.15);
    } else if (kart.drift > 0) {
      // Released: cash the charge in as boost.
      if (kart.drift > 0.32) kart.boost = Math.max(kart.boost, 0.45 + kart.drift * 1.15);
      kart.drift = 0;
    }

    let top = TOP_SPEED * (kart.isPlayer ? 1 : kart.skill);
    if (kart.offroad) top *= 0.52;
    if (kart.slow > 0) { kart.slow -= dt; top *= 0.45; }
    if (kart.boost > 0) { kart.boost -= dt; top = BOOST_SPEED; }
    if (kart.star > 0) { kart.star -= dt; top = Math.max(top, 520); }

    if (input.gas) forward += ACCEL * dt * (kart.boost > 0 ? 1.7 : 1);
    else forward -= forward * 0.55 * dt;
    if (input.brake) forward -= (forward > 10 ? 520 : 190) * dt;
    forward = Math.max(REVERSE, Math.min(top, forward));
    if (!input.gas && !input.brake && Math.abs(forward) < 4) forward = 0;

    // Steering bites harder at speed, and a drift turns the nose in.
    const grip = Math.min(1, Math.abs(forward) / 170);
    let turn = input.steer * 2.45 * grip * dt * Math.sign(forward || 1);
    if (kart.drift > 0) turn += kart.driftDir * 1.15 * dt;
    kart.angle += turn;
    kart.steerVis = input.steer;

    // Lateral slip bleeds off fast on tarmac, slowly while drifting.
    const bleed = kart.drift > 0 ? 2.1 : 9;
    lateralV *= Math.max(0, 1 - bleed * dt);
    if (kart.drift > 0) lateralV += kart.driftDir * 120 * dt;
  }
  if (kart.inked > 0) kart.inked -= dt;

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * forward - nfy * lateralV;
  kart.vy = nfy * forward + nfx * lateralV;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = forward;
  kart.wheelSpin += forward * dt * 0.09;

  // Stall walls: far off the road the market pushes you back, but you
  // slide along the stalls instead of sticking nose-first into them.
  const after = nearestOnTrack(kart.x, kart.y, kart.sampleHint);
  if (Math.abs(after.lateral) > ROAD_HALF + 86) {
    const p = pointAt(after.s, Math.sign(after.lateral) * (ROAD_HALF + 86));
    kart.x = p.x; kart.y = p.y;
    const smp = pointAt(after.s, 0);
    const nx = -Math.sin(smp.angle) * Math.sign(after.lateral);
    const ny = Math.cos(smp.angle) * Math.sign(after.lateral);
    const outward = kart.vx * nx + kart.vy * ny;
    if (outward > 0) { kart.vx -= nx * outward * 1.4; kart.vy -= ny * outward * 1.4; }
    // Nose buried in the stalls: swing the heading back along the
    // street so holding the gas drives you out instead of grinding.
    const tangent = smp.angle;
    const alt = tangent + Math.PI;
    const pick = Math.abs(wrapAngle(tangent - kart.angle)) <
      Math.abs(wrapAngle(alt - kart.angle)) ? tangent : alt;
    kart.angle += wrapAngle(pick - kart.angle) * Math.min(1, dt * 3.2);
  }
  updateProgress(kart, after.s);
}

// Lap and total-progress bookkeeping from the arc distance s. Crossing
// the line forwards starts a new lap; progress is what ranks the field.
function updateProgress(kart, s) {
  if (kart.lastS === null) { kart.lastS = s; return; }
  let delta = s - kart.lastS;
  if (delta < -TRACK_LENGTH / 2) { delta += TRACK_LENGTH; if (kart.crossed) kart.lap++; kart.crossed = true; }
  if (delta > TRACK_LENGTH / 2) { delta -= TRACK_LENGTH; if (kart.lap > 1) kart.lap--; }
  kart.progress += delta;
  kart.lastS = s;
}

// AI driver: aim at a point up the road on a wandering racing line,
// brake for curvature, drift the hairpin, and keep it interesting with
// gentle rubber-banding around the player's progress.
export function aiInput(kart, player, dt, time) {
  kart.aiWander += dt;
  const lookAhead = 130 + Math.abs(kart.speed) * 0.55;
  const wobble = Math.sin(kart.aiWander * 0.7 + kart.index * 2.1) * 26;
  const target = pointAt(kart.s + lookAhead, kart.aiOffset * 0.6 + wobble);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const ahead = pointAt(kart.s + 240, 0);
  let cruise = 1 - Math.min(0.42, ahead.curve * 0.85);
  const gap = kart.progress - player.progress;
  if (gap > 700) cruise *= 0.93;        // leader eases off a touch
  else if (gap < -700) cruise *= 1.06;  // straggler finds pace
  const gas = kart.speed < TOP_SPEED * kart.skill * cruise;
  const brake = ahead.curve > 0.62 && kart.speed > 300;
  const drift = ahead.curve > 0.5 && kart.speed > 260 && Math.abs(steer) > 0.4;

  // Occasionally re-pick a line so the pack does not run on rails.
  if (Math.random() < dt * 0.05) kart.aiOffset = (Math.random() - 0.5) * 80;
  return { gas, brake, steer, drift };
}

// Kart-to-kart contact: a soft shove apart; a star kart spins rivals
// exactly once per touch, and a boosting kart barges through.
export function collideKarts(a, b, onSpin) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (d2 > 46 * 46 || d2 === 0) return;
  const d = Math.sqrt(d2), push = (46 - d) / 2;
  const ux = dx / d, uy = dy / d;
  a.x -= ux * push; a.y -= uy * push;
  b.x += ux * push; b.y += uy * push;
  const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
  if (rel < 0) {
    a.vx += ux * rel * 0.6; a.vy += uy * rel * 0.6;
    b.vx -= ux * rel * 0.6; b.vy -= uy * rel * 0.6;
  }
  if (a.star > 0 && b.star <= 0 && b.spin <= 0) { b.spin = 0.95; onSpin?.(b, a); }
  if (b.star > 0 && a.star <= 0 && a.spin <= 0) { a.spin = 0.95; onSpin?.(a, b); }
}
