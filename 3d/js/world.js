/*
  ================================================================
   world.js — THE LAND: hills, mountains, the creek, the sea
  ================================================================
  The whole world is one big "height map": for every spot (x, z) a
  math recipe says how high the ground is. Change the recipe and you
  change the land!

    x = east (+) and west (-)      1 unit = 1 meter (about one big step)
    z = south (+) and north (-)
    y = up

  The bird brains in game.js think in their own little units. 50 of
  them make one meter (see U), and each farm's yard is 44 x 34 meters.
*/
import * as THREE from "../lib/three.module.js";

// ---------- Little math helpers ----------
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export function seeded(seed) {
  let a = seed >>> 0;
  return (lo = 1, hi) => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return hi === undefined ? r * lo : lo + r * (hi - lo);
  };
}

// Smooth random bumps ("value noise"). Same answer every time for the same spot.
const PERM = new Uint8Array(512), VAL = new Float32Array(256);
{
  const R = seeded(20261231), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(R(i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  for (let i = 0; i < 256; i++) VAL[i] = R(-1, 1);
}
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const X = xi & 255, Y = yi & 255;
  const a = VAL[PERM[PERM[X] + Y]], b = VAL[PERM[PERM[X + 1] + Y]], c = VAL[PERM[PERM[X] + Y + 1]], d = VAL[PERM[PERM[X + 1] + Y + 1]];
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, oct = 4) {          // bumps on top of bumps on top of bumps
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; }
  return s / n;
}
function ridged(x, y, oct = 5) {              // sharp mountain ridges
  let s = 0, a = 0.5, n = 0, w = 1;
  for (let i = 0; i < oct; i++) { let r = 1 - Math.abs(noise(x, y)) * 1.35; r *= r; s += a * r * w; n += a; w = clamp(r); x = x * 2.1 + 5.3; y = y * 2.1 + 1.7; a *= 0.5; }
  return s / n;
}

// ---------- Where everything is ----------
export const U = 50;                          // game.js units in one meter
export const YARD_W = 44, YARD_H = 34;        // how big each farm's yard is, in meters
export const SIZE = 640, HALF = SIZE / 2;     // the part of the world you can explore
export const SEA = 0;                         // sea level

// (x, z) is the middle of the yard. y is how high up it sits.
export const FARM_SPOTS = {
  backyard: { x: 0, z: 0, y: 8 },
  pond:     { x: -118, z: 72, y: 3.2 },
  meadow:   { x: 112, z: -92, y: 21 },
  lagoon:   { x: 150, z: 128, y: 1.5 },
};
// Other places worth a walk
export const SPOTS = {
  farmhouse: { x: -44, z: -20, y: 8.4, r: 15 },
  redbarn:   { x: 44, z: -24, y: 8.6, r: 16 },
  market:    { x: 20, z: 42, y: 7.2, r: 13 },
  fair:      { x: 62, z: 76, y: 6, r: 30 },
  oldbarn:   { x: -150, z: -128, y: 17, r: 15 },
  lookout:   { x: 30, z: -226, y: 54, r: 9 },
  lighthouse:{ x: 236, z: 66, y: 9, r: 9 },
  camp:      { x: -58, z: -168, y: 16, r: 8 },
  cottage1:  { x: 2, z: 52, y: 7.2, r: 7 },
  cottage2:  { x: 20, z: 64, y: 6.9, r: 7 },
  cottage3:  { x: 38, z: 32, y: 7.4, r: 7 },
  clearing:  { x: -132, z: -84, y: 12, r: 9 },       // where the wild birds live
  range:     { x: -196, z: -92, y: 15, r: 20 },      // the bison range
};
// The creek: starts in the mountains, drops over a waterfall, and runs to the sea.
// Each point is [x, z, how high the water is, how wide the creek is]
export const CREEK = [
  [-2, -262, 47, 2.2], [-14, -236, 44, 2.6], [-22, -214, 42, 3], [-27, -204, 41.5, 3.4], [-29, -199, 41, 3.6],
  [-31, -195, 20, 5.5], [-34, -188, 15.2, 8.5], [-42, -174, 14.6, 4.2], [-58, -150, 13.6, 3.4], [-70, -124, 12.2, 3.2], [-72, -96, 10.6, 3.2],
  [-82, -66, 8.6, 3.4], [-98, -38, 6.2, 3.6], [-124, -14, 3.6, 4.2], [-150, 4, 2, 6], [-176, 22, 1.6, 10],
  [-196, 66, 1.5, 7], [-190, 106, 1.3, 4.5], [-172, 142, 0.9, 4.5], [-156, 182, 0.5, 6], [-140, 232, 0.1, 9], [-126, 300, 0, 16], [-120, 380, 0, 24],
];
export const LAKE = { x: -186, z: 34, rx: 36, rz: 30, y: 1.6 };
// Walking paths. A point with a height (third number) makes the path climb smoothly.
export const PATHS = [
  [[0, 18], [6, 30], [20, 36], [34, 48], [50, 60], [60, 70]],                                     // Backyard -> Market -> Fair
  [[20, 36], [44, 22], [64, -6], [80, -30], [96, -54], [110, -74]],                                // -> Meadow
  [[6, 30], [-20, 38], [-52, 46], [-78, 58], [-98, 72]],                                           // -> Duck Pond
  [[60, 76], [90, 92], [112, 108], [130, 124]],                                                    // -> Lagoon
  [[-20, 38], [-46, 10], [-50, -12], [-60, -34], [-80, -50], [-104, -74], [-126, -100], [-146, -120]],   // -> the Woods & the Old Barn
  [[-44, -14], [-26, -2], [-20, 10], [0, 18]],                                                     // the farmhouse
  [[44, -14], [40, 6], [44, 22]],                                                                  // the red barn
  [[112, -112, 21.5], [104, -132, 24], [86, -148, 29], [62, -156, 34], [52, -172, 39], [70, -188, 44], [62, -206, 49], [46, -216, 53], [30, -222, 54]],   // up to the Lookout
  [[-104, -74], [-92, -110], [-80, -140], [-60, -162]],                                            // the waterfall camp
  [[172, 124], [200, 104], [220, 84], [234, 70]],                                                  // the lighthouse
];

function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1));
  return [Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t), t];
}
// Nearest spot on the creek: how far away, how high the water is, how wide it is
export function creekAt(x, z) {
  let best = 1e9, y = 0, w = 4;
  for (let i = 0; i < CREEK.length - 1; i++) {
    const a = CREEK[i], b = CREEK[i + 1];
    if (Math.min(a[1], b[1]) - z > 90 || z - Math.max(a[1], b[1]) > 90) continue;
    const [d, t] = segDist(x, z, a, b);
    if (d < best) { best = d; y = lerp(a[2], b[2], t); w = lerp(a[3], b[3], t); }
  }
  return { d: best, y, w };
}
export function pathAt(x, z) {
  let best = 1e9, y = null;
  for (const P of PATHS) for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    if (Math.abs(x - (a[0] + b[0]) / 2) > 60 || Math.abs(z - (a[1] + b[1]) / 2) > 60) continue;
    const [d, t] = segDist(x, z, a, b);
    if (d < best) { best = d; y = a.length > 2 && b.length > 2 ? lerp(a[2], b[2], t) : null; }
  }
  return { d: best, y };
}
const coast = (x, z) => x * 0.56 + z * 0.83 - 236 + fbm(x * 0.012, z * 0.012, 3) * 34;      // above 0 = out at sea
const yardDist = (f, x, z) => Math.hypot(Math.max(0, Math.abs(x - f.x) - YARD_W / 2), Math.max(0, Math.abs(z - f.z) - YARD_H / 2));
// Ponds inside yards. These match computePlaces() in hooks.js, so birds swim where you see water.
export const POOLS = {
  pond:   { x: FARM_SPOTS.pond.x + 0.11 * YARD_W, z: FARM_SPOTS.pond.z + 0.07 * YARD_H, rx: YARD_W * 0.3, rz: YARD_H * 0.29, y: FARM_SPOTS.pond.y - 0.32 },
  lagoon: { x: FARM_SPOTS.lagoon.x + 0.12 * YARD_W, z: FARM_SPOTS.lagoon.z + 0.06 * YARD_H, rx: YARD_W * 0.31, rz: YARD_H * 0.28, y: FARM_SPOTS.lagoon.y - 0.32 },
};
const poolK = (p, x, z) => Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz);

// ---------- THE RECIPE: how high is the ground at (x, z)? ----------
function recipe(x, z) {
  // rolling hills
  let h = 9 + fbm(x * 0.0075, z * 0.0075, 4) * 15 + fbm(x * 0.03, z * 0.03, 3) * 2.2;
  h += smooth(40, 230, x) * smooth(60, -140, z) * 13;                       // the meadow's high country
  h += smooth(-60, -220, x) * smooth(40, -120, z) * 7;                      // the woods sit up a bit
  // mountains to the north (and a low range far to the west)
  const wx = x + fbm(x * 0.012, z * 0.012, 2) * 34, wz = z + fbm(x * 0.012 + 9, z * 0.012, 2) * 34;      // wobble, so ridges curve
  const north = smooth(-150, -400, z + fbm(x * 0.01, 3.3, 2) * 30);
  h += north * (30 + ridged(wx * 0.0052, wz * 0.0052, 5) * 125);
  // the high shelf: the creek crosses it, then falls off its cliff. To the east it slopes gently, so you can walk up.
  const gentle = smooth(-5, 45, x), edge = smooth(lerp(-196, -128, gentle), lerp(-203, -208, gentle), z + fbm(x * 0.05, 1.7, 3) * lerp(5, 14, gentle));
  const shelf = edge * smooth(-120, -55, x) * smooth(165, 85, x);
  h = lerp(h, Math.max(h * 0.5 + 24, 44 + gentle * 7 + fbm(x * 0.02, z * 0.02, 3) * 6), shelf);
  h += smooth(-255, -420, x) * ridged(x * 0.009 + 7, z * 0.009, 4) * 60 * smooth(330, 60, z);
  // the sea to the southeast
  const c = coast(x, z);
  h = lerp(h, 1.6, smooth(-95, -18, c));
  h = lerp(h, -9, smooth(-10, 62, c));
  // flatten a place for each farm and landmark
  for (const k in FARM_SPOTS) { const f = FARM_SPOTS[k], d = yardDist(f, x, z); if (d < 42) h = lerp(f.y + fbm(x * 0.05, z * 0.05, 2) * 0.35, h, smooth(3, 42, d)); }
  for (const k in SPOTS) { const s = SPOTS[k], d = Math.hypot(x - s.x, z - s.z); if (d < s.r + 24) h = lerp(s.y, h, smooth(s.r * 0.7, s.r + 24, d)); }
  // paths that climb
  const p = pathAt(x, z);
  if (p.y !== null && p.d < 16) h = lerp(p.y, h, smooth(1.8, 16, p.d));
  else if (p.d < 2.2) h -= 0.1 * (1 - p.d / 2.2);
  // the lake, then the creek's little valley, then the yard ponds
  const lk = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + fbm(x * 0.04, z * 0.04, 2) * 0.12;
  h = lerp(LAKE.y + 0.5, h, smooth(1.0, 1.9, lk));
  h = lerp(LAKE.y - 5, h, smooth(0.35, 1.06, lk));
  const cr = creekAt(x, z);
  if (cr.d < 60) {
    const valley = smooth(cr.w * 0.5, 30 + cr.w, cr.d);
    if (h > cr.y + 0.5) h = lerp(cr.y + 0.55, h, lerp(valley, 1, smooth(20, 40, h - cr.y) * 0.3));
    else if (cr.d < cr.w + 9) h = lerp(cr.y + 0.45, h, smooth(cr.w, cr.w + 9, cr.d));
    h = lerp(cr.y - 0.55 - cr.w * 0.1, h, smooth(cr.w * 0.28, cr.w * 0.62 + 0.5, cr.d));
  }
  for (const k in POOLS) { const q = POOLS[k], r = poolK(q, x, z); if (r < 1.25) h = lerp(q.y - 1.15, h, smooth(0.5, 1.1, r)); }
  return h;
}

// ---------- Measure the whole land once, and remember it ----------
export const GRID = 401, STEP = SIZE / (GRID - 1);
export const heights = new Float32Array(GRID * GRID);
export const mask = new Uint8Array(GRID * GRID * 4);     // R path/dirt, G sand, B forest floor, A how much grass grows
const inYard = (k, x, z, pad = 0) => { const f = FARM_SPOTS[k]; return Math.abs(x - f.x) < YARD_W / 2 + pad && Math.abs(z - f.z) < YARD_H / 2 + pad; };
// How thick the forest is here (0 = open field, 1 = deep woods)
export function forestAt(x, z) {
  let f = smooth(150, 70, Math.hypot((x + 150) * 0.85, z + 125));                             // the Whispering Woods
  f = Math.max(f, smooth(70, 30, Math.hypot(x - 205, z + 20)) * 0.9);                          // a grove to the east
  f = Math.max(f, smooth(75, 35, Math.hypot(x + 40, (z - 160) * 1.1)) * 0.85);                  // and one to the south
  f = Math.max(f, smooth(-120, -165, z) * smooth(-300, -215, z) * smooth(0.05, 0.3, fbm(x * 0.02, z * 0.02, 2) + 0.15));   // pines on the mountain's feet
  f *= smooth(-0.55, 0.05, fbm(x * 0.022 + 4, z * 0.022, 3) + 0.12);
  for (const k in FARM_SPOTS) f *= smooth(4, 26, yardDist(FARM_SPOTS[k], x, z));
  for (const k in SPOTS) f *= smooth(SPOTS[k].r * 0.8, SPOTS[k].r + 7, Math.hypot(x - SPOTS[k].x, z - SPOTS[k].z));
  return f;
}
export function buildLand() {
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) heights[j * GRID + i] = recipe(-HALF + i * STEP, -HALF + j * STEP);
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const x = -HALF + i * STEP, z = -HALF + j * STEP, k = j * GRID + i, h = heights[k];
    const hx = heights[j * GRID + Math.min(GRID - 1, i + 1)] - heights[j * GRID + Math.max(0, i - 1)], hz = heights[Math.min(GRID - 1, j + 1) * GRID + i] - heights[Math.max(0, j - 1) * GRID + i];
    const slope = Math.hypot(hx, hz) / (2 * STEP), n = fbm(x * 0.13, z * 0.13, 2);
    const p = pathAt(x, z), cr = creekAt(x, z), c = coast(x, z);
    let dirt = smooth(2.5, 1.1, p.d + n * 0.7);
    for (const s of ["market", "redbarn", "farmhouse", "fair", "oldbarn", "camp"]) { const S = SPOTS[s]; dirt = Math.max(dirt, (s === "fair" ? 0.62 : 0.5) * smooth(S.r * 0.95, S.r * 0.45, Math.hypot(x - S.x, z - S.z) + n * 3)); }
    let sand = Math.max(smooth(-22, -4, c + n * 6) * smooth(5, 2.4, h), smooth(1.55, 1.12, poolK(POOLS.lagoon, x, z) + n * 0.1));
    { const f = FARM_SPOTS.lagoon; sand = Math.max(sand, smooth(1.32, 0.9, Math.hypot((x - f.x) / 27, (z - f.z) / 22) + n * 0.25) * (0.8 + n * 0.4)); }
    const bank = smooth(cr.w * 0.62 + 2.2, cr.w * 0.5, cr.d + n);
    const lk = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
    dirt = Math.max(dirt, bank * 0.75, smooth(1.16, 1.03, lk) * 0.7, smooth(1.2, 1.04, poolK(POOLS.pond, x, z)) * 0.7);
    for (const f of ["backyard", "meadow"]) {     // birds scratch bare patches by the house, feeder and waterer
      const F = FARM_SPOTS[f];
      for (const [fx, fz, r] of [[0.2, 0.44, 4.6], [0.57, 0.76, 3], [0.79, 0.66, 2.6], [0.8, 0.26, 2.6]]) if (inYard(f, x, z)) dirt = Math.max(dirt, 0.85 * smooth(r, r * 0.3, Math.hypot(x - F.x - (fx - 0.5) * YARD_W, z - F.z - (fz - 0.5) * YARD_H) + n * 1.2));
    }
    const wood = forestAt(x, z);
    let grass = (1 - dirt) * (1 - clamp(sand) * 0.94) * (1 - wood * 0.55) * smooth(0.85, 0.5, slope) * smooth(62, 40, h + n * 8);
    const waterY = Math.max(SEA, cr.d < cr.w ? cr.y : -99, lk < 1.1 ? LAKE.y : -99);
    if (h < waterY + 0.05) grass = 0;
    for (const q of Object.values(POOLS)) if (poolK(q, x, z) < 1.03) grass = 0;
    mask[k * 4] = clamp(dirt) * 255; mask[k * 4 + 1] = clamp(sand) * 255; mask[k * 4 + 2] = clamp(wood) * 255; mask[k * 4 + 3] = clamp(grass) * 255;
  }
}
// How high is the ground right here? (blends the four nearest measured spots)
export function heightAt(x, z) {
  const fx = clamp((x + HALF) / STEP, 0, GRID - 1.001), fz = clamp((z + HALF) / STEP, 0, GRID - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * GRID + i;
  // the ground is made of triangles, so we blend the same way the triangles do
  const a = heights[k], b = heights[k + 1], c = heights[k + GRID], d = heights[k + GRID + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export function normalAt(x, z, out = new THREE.Vector3()) {
  const e = 0.8;
  return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
}
export function maskAt(x, z, ch) {
  const i = Math.round(clamp((x + HALF) / STEP, 0, GRID - 1)), j = Math.round(clamp((z + HALF) / STEP, 0, GRID - 1));
  return mask[(j * GRID + i) * 4 + ch] / 255;
}
// How high is the water here? (-99 means there's no water)
export function waterAt(x, z) {
  for (const k in POOLS) if (poolK(POOLS[k], x, z) < 1.12) return POOLS[k].y;
  if (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.15) return LAKE.y;
  const cr = creekAt(x, z);
  if (cr.d < cr.w * 0.75 + 0.5) return cr.y;
  return heightAt(x, z) < SEA + 0.02 ? SEA : -99;
}
export { recipe, ridged };
