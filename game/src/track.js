// track.js — the night-market circuit: a closed neon loop through market
// streets. The centreline is a Catmull-Rom spline through hand-placed
// control points (a neon straight, S-bends, a tight hairpin around the
// lantern arch, and a sweeping return), sampled once into points with
// tangents, normals and arc length. Everything else — road edges, item
// boxes, stalls, signs, the minimap — is derived from those samples, so
// physics, AI and rendering all agree on where the road is.

export const ROAD_HALF = 96; // half the drivable width, in world units

// Control points, counter-clockwise. The start/finish straight runs along
// the bottom past the main gate; the hairpin at the top-left wraps the
// lantern arch; the right side is a fast downhill sweep.
const CONTROL = [
  [0, 620], [520, 640], [980, 560], [1240, 330], [1180, 40],
  [880, -140], [560, -60], [300, -260], [330, -560], [80, -760],
  [-300, -700], [-560, -820], [-900, -640], [-960, -300], [-720, -90],
  [-860, 220], [-640, 480], [-320, 560],
];

const SAMPLES_PER_SPAN = 36;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SPAN; j++) {
      pts.push(catmull(p0, p1, p2, p3, j / SAMPLES_PER_SPAN));
    }
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    let tx = nx - px, ty = ny - py;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    if (i > 0) length += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    samples.push({ x, y, tx, ty, nx: -ty, ny: tx, s: length });
  }
  const total = length + Math.hypot(
    pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  // Curvature ahead of each sample, for AI braking and drift hints.
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 14) % samples.length];
    a.curve = Math.abs(Math.atan2(
      a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty));
  }
  return { samples, total };
}

const built = buildSamples();
export const SAMPLES = built.samples;
export const TRACK_LENGTH = built.total;
export const SAMPLE_COUNT = SAMPLES.length;

// Point on the centreline at arc distance s (wraps), pushed sideways by
// `lateral` along the normal. Returns position plus heading angle.
export function pointAt(s, lateral = 0) {
  const wrapped = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  // Binary search for the sample at or before s.
  let lo = 0, hi = SAMPLE_COUNT - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SAMPLES[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = SAMPLES[lo], b = SAMPLES[(lo + 1) % SAMPLE_COUNT];
  const segLen = ((b.s - a.s) + TRACK_LENGTH) % TRACK_LENGTH || 1;
  const f = Math.min(1, (wrapped - a.s) / segLen);
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f;
  return {
    x: x + nx * lateral, y: y + ny * lateral,
    angle: Math.atan2(a.ty, a.tx), index: lo, curve: a.curve,
  };
}

// Nearest centreline sample to (x, y), searching a window around `hint`
// (a kart never teleports, so its last index is always close). Returns
// the sample index, arc distance s, signed lateral offset and distance.
export function nearestOnTrack(x, y, hint = 0) {
  let best = hint, bestD2 = Infinity;
  for (let k = -40; k <= 90; k++) {
    const i = ((hint + k) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    const dx = x - SAMPLES[i].x, dy = y - SAMPLES[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const smp = SAMPLES[best];
  const lateral = (x - smp.x) * smp.nx + (y - smp.y) * smp.ny;
  const along = (x - smp.x) * smp.tx + (y - smp.y) * smp.ty;
  return {
    index: best,
    s: (smp.s + along + TRACK_LENGTH) % TRACK_LENGTH,
    lateral, dist: Math.sqrt(bestD2), curve: smp.curve,
  };
}

// Item boxes sit in rows across the road at four spots: after the start
// straight, before the S-bends, at the hairpin exit and on the sweep.
export const ITEM_ROWS = [0.06, 0.34, 0.58, 0.84].map((f) => f * TRACK_LENGTH);
export function itemBoxSpots() {
  const spots = [];
  for (const s of ITEM_ROWS) {
    for (const lateral of [-52, 0, 52]) {
      const p = pointAt(s, lateral);
      spots.push({ x: p.x, y: p.y, s, lateral, timer: 0 });
    }
  }
  return spots;
}

// A boost pad strip on the fast sweep rewards the brave line, and a
// shortcut alley cuts the S-bends: narrow, stall-lined, but shorter.
export const BOOST_PADS = [0.78, 0.805].map((f) => {
  const p = pointAt(f * TRACK_LENGTH, -30);
  return { x: p.x, y: p.y, angle: p.angle, s: f * TRACK_LENGTH };
});

// Market dressing placed deterministically from the samples: stalls with
// awnings and neon signs outside the road, lantern strings overhead.
// Seeded so every run (and every screenshot) shows the same market.
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SIGN_WORDS = [
  '珍珠奶茶', '烤串', '臭豆腐', '糖葫芦', '夜市大排档', '抓娃娃', '章鱼小丸子',
  '凉皮', '烧烤', '水果捞', '麻辣烫', '鸡蛋仔', '夜市', '霓虹', '大奖赛',
  '蚵仔煎', '刈包', '盐酥鸡', '冬瓜茶', '胡椒饼',
];
export const NEON = ['#ff2e88', '#00e5ff', '#ffe600', '#7cff4f', '#ff7a1a', '#b26bff'];

export function buildDressing() {
  const rnd = mulberry(20261223);
  const stalls = [], lanterns = [], puddles = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 7) {
    const smp = SAMPLES[i];
    for (const side of [-1, 1]) {
      if (rnd() < 0.42) continue;
      const off = ROAD_HALF + 92 + rnd() * 96;
      stalls.push({
        x: smp.x + smp.nx * side * off + (rnd() - 0.5) * 30,
        y: smp.y + smp.ny * side * off + (rnd() - 0.5) * 30,
        angle: Math.atan2(smp.ty, smp.tx) + (rnd() - 0.5) * 0.5,
        w: 74 + rnd() * 46, h: 46 + rnd() * 26,
        color: NEON[(rnd() * NEON.length) | 0],
        word: SIGN_WORDS[(rnd() * SIGN_WORDS.length) | 0],
        roof: ['#3a1440', '#12303e', '#40260f', '#2a1040', '#0f3524'][(rnd() * 5) | 0],
      });
    }
    if (i % 21 === 0) {
      // A string of lanterns strung across the road.
      const row = [];
      for (let k = -3; k <= 3; k++) {
        row.push({
          x: smp.x + smp.nx * k * 34, y: smp.y + smp.ny * k * 34,
          color: NEON[((i / 21 | 0) + k + 6) % NEON.length],
          r: 7 + rnd() * 3,
        });
      }
      lanterns.push(row);
    }
    if (rnd() < 0.5) {
      puddles.push({
        x: smp.x + smp.nx * (rnd() - 0.5) * ROAD_HALF * 1.7,
        y: smp.y + smp.ny * (rnd() - 0.5) * ROAD_HALF * 1.7,
        rx: 16 + rnd() * 34, ry: 6 + rnd() * 11,
        color: NEON[(rnd() * NEON.length) | 0],
      });
    }
  }
  return { stalls, lanterns, puddles };
}

// World bounds, for the minimap and camera clamping.
export const BOUNDS = (() => {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const s of SAMPLES) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };
})();
