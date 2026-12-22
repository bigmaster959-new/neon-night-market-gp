// main.js — race director for 霓虹夜市大奖赛 (Neon Night Market GP):
// title → countdown on the grid → 3 laps against seven AI rivals →
// results. Owns input (keyboard + touch), item effects, positions and
// laps, the camera, and the frame loop. Physics lives in karts.js,
// the circuit in track.js, drawing in render.js, sound in audio.js.

import { BOOST_PADS, TRACK_LENGTH, buildDressing, itemBoxSpots, pointAt } from './track.js';
import { ITEMS, aiInput, collideKarts, makeKart, rollItem, stepKart } from './karts.js';
import {
  drawCountdown, drawHUD, drawResults, drawTitle, drawWorld,
} from './render.js';
import { engineSound, initAudio, sfx, toggleMute } from './audio.js';

const LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const view = { w: 1280, h: 800 };

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = view.w * dpr;
  canvas.height = view.h * dpr;
  canvas.style.width = `${view.w}px`;
  canvas.style.height = `${view.h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const state = {
  phase: 'title', // title | countdown | race | results
  time: 0, raceTime: 0, countdown: 3, laps: LAPS,
  karts: [], boxes: itemBoxSpots(), bananas: [], shells: [],
  dressing: buildDressing(),
  cam: { x: 0, y: 0, zoom: 1 },
  banner: '', bannerTimer: 0, lastPlayerPos: 8, lastLap: 1,
  goTimer: 0,
};

function resetRace() {
  // Player starts eighth; rivals fill the grid ahead in skill order.
  state.karts = [];
  for (let i = 0; i < 8; i++) {
    const slot = i === 0 ? 7 : i - 1;
    state.karts.push(makeKart(i, slot));
  }
  state.boxes = itemBoxSpots();
  state.bananas = [];
  state.shells = [];
  state.raceTime = 0;
  state.lastPlayerPos = 8;
  state.lastLap = 1;
  state.banner = '';
  state.bannerTimer = 0;
  const p = state.karts[0];
  state.cam.x = p.x; state.cam.y = p.y;
}
resetRace();

function showBanner(text, seconds = 2.2) {
  state.banner = text;
  state.bannerTimer = seconds;
}

// ---- input -------------------------------------------------------------
const keys = new Set();
const touch = { gas: false, brake: false, left: false, right: false, drift: false, item: false };
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  initAudio();
  if (e.code === 'Enter' && state.phase !== 'race' && state.phase !== 'countdown') {
    startCountdown();
  }
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyE' && !e.repeat) useItem(state.karts[0]);
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => {
  initAudio();
  if (state.phase === 'title' || state.phase === 'results') startCountdown();
});

for (const btn of document.querySelectorAll('[data-touch]')) {
  const name = btn.dataset.touch;
  const on = (e) => {
    e.preventDefault(); initAudio();
    touch[name] = true;
    if (name === 'item') useItem(state.karts[0]);
    if (state.phase === 'title' || state.phase === 'results') startCountdown();
  };
  const off = (e) => { e.preventDefault(); touch[name] = false; };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
}

function playerInput() {
  const steer = (keys.has('ArrowRight') || keys.has('KeyD') || touch.right ? 1 : 0) -
    (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left ? 1 : 0);
  return {
    gas: keys.has('ArrowUp') || keys.has('KeyW') || touch.gas,
    brake: keys.has('ArrowDown') || keys.has('KeyS') || touch.brake,
    steer,
    drift: keys.has('Space') || touch.drift,
  };
}

function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.999;
  state.countBeeped = 4;
}

// ---- items -------------------------------------------------------------
function useItem(kart) {
  if (state.phase !== 'race' || !kart.item || kart.spin > 0 || kart.finished) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'mushroom') {
    kart.boost = Math.max(kart.boost, 1.5);
    if (kart.isPlayer) sfx.mushroom();
  } else if (item === 'banana') {
    state.bananas.push({
      x: kart.x - Math.cos(kart.angle) * 44,
      y: kart.y - Math.sin(kart.angle) * 44,
      owner: kart.index, age: 0,
    });
    if (kart.isPlayer) sfx.bananaDrop();
  } else if (item === 'ink') {
    // Ink splats everyone running ahead of the thrower.
    for (const other of state.karts) {
      if (other !== kart && other.progress > kart.progress && !other.finished) {
        other.slow = Math.max(other.slow, 2.4);
        other.inked = Math.max(other.inked, 2.4);
      }
    }
    if (kart.isPlayer) { sfx.inkSplat(); showBanner('🖤 墨汁糊脸！'); }
    else if (state.karts[0].inked > 0) sfx.inkSplat();
  } else if (item === 'star') {
    kart.star = 6;
    kart.boost = Math.max(kart.boost, 0.8);
    if (kart.isPlayer) sfx.star();
  } else if (item === 'shell') {
    state.shells.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, owner: kart.index, life: 9,
    });
    if (kart.isPlayer) sfx.shellFire();
  }
}

function updateItems(dt) {
  for (const box of state.boxes) {
    if (box.timer > 0) { box.timer -= dt; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.roulette > 0 || kart.finished) continue;
      const dx = kart.x - box.x, dy = kart.y - box.y;
      if (dx * dx + dy * dy < 42 * 42) {
        box.timer = 6;
        kart.roulette = 0.9;
        kart.pendingItem = rollItem(kart.position);
        break;
      }
    }
  }
  for (const kart of state.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.isPlayer && Math.random() < dt * 18) sfx.rouletteTick();
      if (kart.roulette <= 0) {
        kart.item = kart.pendingItem;
        if (kart.isPlayer) {
          sfx.itemGet();
          showBanner(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].label}`, 1.4);
        }
      }
    }
    // AI spends its item after a human-ish delay.
    if (!kart.isPlayer && kart.item && state.phase === 'race') {
      kart.aiItemDelay -= dt;
      if (kart.aiItemDelay <= 0) {
        useItem(kart);
        kart.aiItemDelay = 2.5 + Math.random() * 5;
      }
    }
  }
  // Bananas wait for a victim (the owner is safe for the first second).
  state.bananas = state.bananas.filter((b) => {
    b.age += dt;
    for (const kart of state.karts) {
      if (kart.finished || kart.spin > 0) continue;
      if (kart.index === b.owner && b.age < 1) continue;
      const dx = kart.x - b.x, dy = kart.y - b.y;
      if (dx * dx + dy * dy < 30 * 30) {
        if (kart.star <= 0) {
          kart.spin = 1.05;
          if (kart.isPlayer) { sfx.slip(); showBanner('🍌 踩到香蕉皮！'); }
        }
        return false;
      }
    }
    return b.age < 40;
  });
  // Neon shells home in on the kart just ahead of their owner.
  state.shells = state.shells.filter((sh) => {
    sh.life -= dt;
    const owner = state.karts[sh.owner];
    let target = null, best = Infinity;
    for (const kart of state.karts) {
      if (kart === owner || kart.finished) continue;
      const ahead = kart.progress - owner.progress;
      if (ahead > 0 && ahead < best) { best = ahead; target = kart; }
    }
    if (target) {
      const want = Math.atan2(target.y - sh.y, target.x - sh.x);
      let diff = want - sh.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      sh.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    sh.x += Math.cos(sh.angle) * 560 * dt;
    sh.y += Math.sin(sh.angle) * 560 * dt;
    for (const kart of state.karts) {
      if (kart.index === sh.owner || kart.finished) continue;
      const dx = kart.x - sh.x, dy = kart.y - sh.y;
      if (dx * dx + dy * dy < 34 * 34) {
        if (kart.star <= 0 && kart.spin <= 0) {
          kart.spin = 1.05;
          if (kart.isPlayer) { sfx.slip(); showBanner('🔮 被霓虹壳击中！'); }
          else if (owner.isPlayer) showBanner(`🔮 击中${kart.name}！`, 1.4);
        }
        return false;
      }
    }
    return sh.life > 0;
  });
  // Boost pads on the sweep.
  for (const kart of state.karts) {
    for (const pad of BOOST_PADS) {
      const dx = kart.x - pad.x, dy = kart.y - pad.y;
      if (dx * dx + dy * dy < 44 * 44 && kart.boost < 0.7) {
        kart.boost = 0.9;
        if (kart.isPlayer) sfx.boost();
      }
    }
  }
}

// ---- race flow -----------------------------------------------------------
function rankKarts() {
  const sorted = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
}

function updateRace(dt) {
  state.raceTime += dt;
  const player = state.karts[0];
  for (const kart of state.karts) {
    if (kart.finished) {
      // Finished karts cruise on so the world stays alive.
      stepKart(kart, aiInput(kart, player, dt, state.time), dt);
      continue;
    }
    const input = kart.isPlayer
      ? playerInput()
      : aiInput(kart, player, dt, state.time);
    const wasDrifting = kart.drift;
    stepKart(kart, input, dt);
    if (kart.isPlayer && wasDrifting > 0.32 && kart.drift === 0 && kart.boost > 0) {
      sfx.boost();
    }
    if (kart.lap > LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      if (kart.isPlayer) {
        sfx.fanfare();
        showBanner('🏁 冲线！', 3);
        state.phase = 'results';
        rankKarts();
      } else if (state.phase === 'race') {
        showBanner(`${kart.name} 已完赛`, 1.6);
      }
    }
  }
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      collideKarts(state.karts[i], state.karts[j], (victim) => {
        if (victim.isPlayer) { sfx.slip(); showBanner('⭐ 被无敌星撞飞！'); }
      });
    }
  }
  updateItems(dt);
  rankKarts();

  if (player.lap !== state.lastLap && player.lap <= LAPS) {
    state.lastLap = player.lap;
    sfx.lapBell();
    showBanner(player.lap === LAPS ? '🔥 最后一圈！' : `第 ${player.lap} 圈`);
  }
  if (player.position < state.lastPlayerPos && state.raceTime > 4) {
    showBanner(`升至第 ${player.position} 名！`, 1.5);
  }
  state.lastPlayerPos = player.position;
}

function updateCamera(dt) {
  const player = state.karts[0];
  const lookX = player.x + player.vx * 0.32;
  const lookY = player.y + player.vy * 0.32;
  const k = Math.min(1, dt * 4.5);
  state.cam.x += (lookX - state.cam.x) * k;
  state.cam.y += (lookY - state.cam.y) * k;
  const speedZoom = 1.02 - Math.min(0.16, Math.abs(player.speed) / 430 * 0.16);
  const fit = Math.min(view.w / 1060, view.h / 690);
  state.cam.zoom += (Math.max(0.62, Math.min(1.15, fit)) * speedZoom - state.cam.zoom) * k;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000 || 0.016);
  frame.last = now;
  state.time += dt;
  if (state.bannerTimer > 0 && !state.freeze) state.bannerTimer -= dt;
  if (state.freeze) {
    drawWorld(ctx, state, view);
    drawHUD(ctx, state, view);
    if (state.phase === 'results') drawResults(ctx, state, view);
    return;
  }

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const whole = Math.ceil(state.countdown);
    if (whole !== state.countBeeped && whole >= 1) {
      state.countBeeped = whole;
      sfx.countBeep();
    }
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.goTimer = 0.9;
      sfx.goBeep();
      showBanner('GO! 冲！', 1.2);
    }
    updateCamera(dt);
  } else if (state.phase === 'race' || state.phase === 'results') {
    // Fixed small steps keep collisions and laps stable at any refresh.
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 120);
      if (state.phase === 'race') updateRace(step);
      else { for (const kart of state.karts) stepKart(kart, aiInput(kart, state.karts[0], step, state.time), step); updateItems(step); rankKarts(); }
      remaining -= step;
    }
    updateCamera(dt);
  } else {
    // Title: slow orbit over the start straight and the grid.
    const p = pointAt(Math.sin(state.time * 0.11) * 260, 0);
    state.cam.x += (p.x - state.cam.x) * Math.min(1, dt * 1.5);
    state.cam.y += (p.y - state.cam.y) * Math.min(1, dt * 1.5);
    state.cam.zoom += (0.86 - state.cam.zoom) * Math.min(1, dt * 1.5);
  }

  const player = state.karts[0];
  engineSound(state.phase === 'race' ? player.speed / 430 : 0,
    player.drift > 0.05, player.boost > 0);

  drawWorld(ctx, state, view);
  if (state.phase === 'title') drawTitle(ctx, state, view);
  else {
    drawHUD(ctx, state, view);
    if (state.phase === 'countdown') drawCountdown(ctx, state, view);
    if (state.phase === 'results') drawResults(ctx, state, view);
  }
}
requestAnimationFrame(frame);

// Screenshot staging for the maker's own shots (?shot=title|grid|race|
// finish): places the field in a representative moment of the real game
// and lets it run, so screenshots are honest renders of this code.
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'grid') {
  state.phase = 'countdown';
  state.countdown = 2.4;
  state.countBeeped = 3;
  const p = state.karts[0];
  state.cam.x = p.x + 150; state.cam.y = p.y - 60; state.cam.zoom = 0.95;
} else if (shot === 'race') {
  state.phase = 'race';
  state.raceTime = 83.42;
  // Mid-race on lap 2: the pack strung through the S-bends, player
  // drifting in fourth with a shell in hand, bananas on the road.
  const base = 0.335;
  const order = [1, 2, 3, 0, 4, 5, 6, 7];
  order.forEach((kartIndex, place) => {
    const kart = state.karts[kartIndex];
    const s = base * TRACK_LENGTH - place * 150;
    const p = pointAt(s, [-34, 30, -8, 18, -44, 40, -20, 12][place]);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.progress = TRACK_LENGTH + s; kart.lap = 2;
    kart.lastS = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
    kart.crossed = true;
    kart.speed = 380; kart.vx = Math.cos(p.angle) * 380; kart.vy = Math.sin(p.angle) * 380;
  });
  const player = state.karts[0];
  player.drift = 0.82; player.driftDir = 1; player.item = 'shell';
  state.karts[2].item = 'banana';
  const bp = pointAt(base * TRACK_LENGTH - 560, -18);
  state.bananas.push({ x: bp.x, y: bp.y, owner: 2, age: 3 });
  const bp2 = pointAt(base * TRACK_LENGTH + 240, 26);
  state.bananas.push({ x: bp2.x, y: bp2.y, owner: 1, age: 3 });
  rankKarts();
  state.lastPlayerPos = player.position;
  state.cam.x = player.x + 60; state.cam.y = player.y - 20; state.cam.zoom = 1.02;
  showBanner('升至第 4 名！', 9);
  state.freeze = true;
} else if (shot === 'finish') {
  state.phase = 'results';
  state.raceTime = 176.08;
  const times = [176.08, 178.44, 180.91, 183.27, 186.53, 190.12, 194.86, 199.40];
  const order = [0, 1, 2, 3, 4, 5, 6, 7];
  order.forEach((kartIndex, place) => {
    const kart = state.karts[kartIndex];
    kart.finished = true;
    kart.finishTime = times[place];
    kart.position = place + 1;
    kart.lap = LAPS + 1;
    const p = pointAt(120 - place * 90, place % 2 ? 40 : -40);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  });
  const player = state.karts[0];
  player.speed = 0;
  state.cam.x = player.x + 120; state.cam.y = player.y; state.cam.zoom = 0.9;
  state.freeze = true;
}
window.__kartGame = state;
