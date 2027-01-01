/*
  ================================================================
   birdshape.js — SCULPTING A BIRD
  ================================================================
  How do you make a smooth 3D bird out of code?

   1. We describe it with squishy balls: a body ball, a breast ball, a
      long stretchy neck, a head ball (see SHAPES below).
   2. We melt the balls together, like clay, and wrap a skin around them.
   3. We stick on the parts that aren't clay: wings, tail feathers,
      comb, beak, eyes, legs and toes.
   4. birdpaint.js then paints every spot using the bird's genes.

  y = up, z = forward (the way the bird is facing), x = its left and right.
*/
import * as THREE from "../lib/three.module.js";
import { clamp, lerp, smooth, seeded, TAU } from "./world.js";

// The bird's bones. Each bone moves the part of the skin that's attached to it.
export const B = { body: 0, n0: 1, n1: 2, n2: 3, n3: 4, head: 5, jaw: 6, wingL: 7, wingR: 8, tail: 9, thighL: 10, shinL: 11, footL: 12, thighR: 13, shinR: 14, footR: 15, lid: 16 };
const PARENT = [-1, 0, 1, 2, 3, 4, 5, 0, 0, 0, 0, 10, 11, 0, 13, 14, 5];

// ================================================================
//  THE SHAPES.  ball: [y, z, half-width, half-height, half-length, tilt]
//  neck: points from the chest up to the head: [y, z, thickness]
// ================================================================
const SHAPES = {
  hen: {
    scale: 0.62, balls: [[0.5, -0.03, 0.165, 0.175, 0.255, 0.16], [0.49, 0.13, 0.145, 0.165, 0.14, 0], [0.6, -0.22, 0.105, 0.1, 0.13, 0.5], [0.385, -0.08, 0.145, 0.12, 0.16, 0]],
    neck: [[0.56, 0.13, 0.115], [0.68, 0.19, 0.082], [0.8, 0.215, 0.058], [0.855, 0.23, 0.054]], head: [0.87, 0.245, 0.05, 0.056, 0.066], beak: [0.862, 0.3, 0.02, 0.021, 0.062],
    leg: { hip: [0.075, 0.36, -0.02], hock: [0.2, -0.065], foot: [0.018, 0.005], r: 0.0125, toe: 0.1 }, wing: { y: 0.545, z0: 0.15, z1: -0.25, h: 0.105, drop: 0.03 }, tailAt: [0.64, -0.3], row: 0.05, cols: 9,
  },
  rooster: {
    scale: 0.66, balls: [[0.54, -0.03, 0.155, 0.17, 0.25, 0.3], [0.56, 0.13, 0.145, 0.17, 0.14, 0.2], [0.58, -0.22, 0.095, 0.09, 0.12, 0.3], [0.42, -0.06, 0.13, 0.11, 0.14, 0]],
    neck: [[0.63, 0.13, 0.12], [0.77, 0.17, 0.088], [0.9, 0.19, 0.06], [0.965, 0.21, 0.055]], head: [0.98, 0.225, 0.05, 0.056, 0.066], beak: [0.972, 0.28, 0.02, 0.021, 0.066],
    leg: { hip: [0.078, 0.4, -0.02], hock: [0.235, -0.07], foot: [0.018, 0.005], r: 0.0145, toe: 0.11 }, wing: { y: 0.585, z0: 0.16, z1: -0.22, h: 0.1, drop: 0.06 }, tailAt: [0.64, -0.28], row: 0.05, cols: 9,
  },
  duck: {
    scale: 0.66, balls: [[0.3, -0.03, 0.165, 0.14, 0.27, 0.06], [0.3, 0.16, 0.138, 0.135, 0.13, 0], [0.34, -0.25, 0.09, 0.07, 0.13, 0.35], [0.23, -0.05, 0.13, 0.09, 0.17, 0]],
    neck: [[0.37, 0.17, 0.088], [0.46, 0.21, 0.058], [0.54, 0.225, 0.05], [0.6, 0.24, 0.05]], head: [0.625, 0.26, 0.052, 0.055, 0.076], bill: [0.608, 0.325, 0.03, 0.016, 0.085],
    leg: { hip: [0.08, 0.2, -0.03], hock: [0.11, -0.045], foot: [0.016, 0.01], r: 0.014, toe: 0.1, web: true }, wing: { y: 0.345, z0: 0.14, z1: -0.26, h: 0.085, drop: -0.03 }, tailAt: [0.38, -0.35], row: 0.042, cols: 10,
  },
  goose: {
    scale: 0.92, balls: [[0.42, -0.04, 0.18, 0.165, 0.32, 0.06], [0.42, 0.18, 0.15, 0.155, 0.15, 0], [0.46, -0.31, 0.095, 0.08, 0.14, 0.3], [0.33, -0.05, 0.14, 0.11, 0.19, 0]],
    neck: [[0.5, 0.2, 0.095], [0.66, 0.27, 0.056], [0.8, 0.285, 0.046], [0.9, 0.3, 0.046]], head: [0.93, 0.325, 0.045, 0.05, 0.072], bill: [0.915, 0.385, 0.026, 0.024, 0.08],
    leg: { hip: [0.09, 0.3, -0.02], hock: [0.17, -0.045], foot: [0.018, 0.01], r: 0.017, toe: 0.12, web: true }, wing: { y: 0.47, z0: 0.18, z1: -0.33, h: 0.105, drop: -0.02 }, tailAt: [0.49, -0.42], row: 0.05, cols: 10,
  },
  swan: {
    scale: 1, balls: [[0.38, -0.06, 0.2, 0.17, 0.35, 0.08], [0.37, 0.19, 0.155, 0.155, 0.16, 0], [0.43, -0.37, 0.1, 0.08, 0.15, 0.35], [0.28, -0.06, 0.16, 0.11, 0.22, 0]],
    neck: [[0.44, 0.22, 0.092], [0.58, 0.34, 0.056], [0.78, 0.34, 0.044], [0.98, 0.25, 0.04], [1.09, 0.28, 0.043]], head: [1.1, 0.325, 0.042, 0.046, 0.076], bill: [1.082, 0.385, 0.024, 0.02, 0.09],
    leg: { hip: [0.095, 0.24, -0.02], hock: [0.13, -0.04], foot: [0.018, 0.01], r: 0.017, toe: 0.125, web: true }, wing: { y: 0.45, z0: 0.2, z1: -0.38, h: 0.12, drop: -0.07 }, tailAt: [0.47, -0.49], row: 0.052, cols: 10,
  },
  quail: {
    scale: 0.58, balls: [[0.28, -0.02, 0.14, 0.14, 0.2, 0.2], [0.3, 0.1, 0.12, 0.13, 0.11, 0], [0.27, -0.17, 0.08, 0.07, 0.11, 0.1]],
    neck: [[0.36, 0.1, 0.092], [0.42, 0.13, 0.067], [0.455, 0.145, 0.06]], head: [0.465, 0.155, 0.053, 0.055, 0.062], beak: [0.457, 0.205, 0.015, 0.016, 0.034],
    leg: { hip: [0.055, 0.18, 0], hock: [0.09, -0.03], foot: [0.012, 0.008], r: 0.009, toe: 0.062 }, wing: { y: 0.305, z0: 0.12, z1: -0.17, h: 0.08, drop: 0.03 }, tailAt: [0.28, -0.26], row: 0.04, cols: 8,
  },
  guinea: {
    scale: 0.66, balls: [[0.5, -0.06, 0.185, 0.19, 0.25, 0.12], [0.49, 0.1, 0.15, 0.165, 0.15, 0], [0.45, -0.24, 0.11, 0.1, 0.13, -0.3], [0.38, -0.07, 0.15, 0.12, 0.17, 0]],
    neck: [[0.58, 0.12, 0.105], [0.7, 0.18, 0.05], [0.8, 0.195, 0.03], [0.85, 0.205, 0.03]], head: [0.865, 0.222, 0.033, 0.04, 0.053], beak: [0.857, 0.265, 0.016, 0.018, 0.042],
    leg: { hip: [0.075, 0.36, 0], hock: [0.2, -0.045], foot: [0.016, 0.01], r: 0.0125, toe: 0.092 }, wing: { y: 0.52, z0: 0.13, z1: -0.25, h: 0.115, drop: 0.05 }, tailAt: [0.43, -0.34], row: 0.046, cols: 10,
  },
  pheasant: {
    scale: 0.66, balls: [[0.47, -0.03, 0.14, 0.145, 0.25, 0.2], [0.49, 0.12, 0.125, 0.145, 0.13, 0], [0.47, -0.22, 0.085, 0.075, 0.13, 0.2], [0.37, -0.06, 0.12, 0.1, 0.14, 0]],
    neck: [[0.57, 0.13, 0.09], [0.69, 0.18, 0.056], [0.79, 0.2, 0.045], [0.84, 0.21, 0.045]], head: [0.855, 0.225, 0.042, 0.047, 0.057], beak: [0.847, 0.272, 0.016, 0.017, 0.044],
    leg: { hip: [0.065, 0.34, -0.01], hock: [0.2, -0.055], foot: [0.016, 0.008], r: 0.0115, toe: 0.092 }, wing: { y: 0.505, z0: 0.14, z1: -0.22, h: 0.095, drop: 0.03 }, tailAt: [0.49, -0.31], row: 0.044, cols: 9,
  },
  turkey: {
    scale: 0.92, balls: [[0.62, -0.06, 0.22, 0.225, 0.3, 0.24], [0.64, 0.14, 0.195, 0.22, 0.17, 0], [0.62, -0.28, 0.14, 0.12, 0.15, 0.3], [0.47, -0.06, 0.18, 0.14, 0.19, 0]],
    neck: [[0.76, 0.18, 0.12], [0.92, 0.25, 0.058], [1.04, 0.27, 0.04], [1.11, 0.285, 0.038]], head: [1.13, 0.305, 0.038, 0.043, 0.058], beak: [1.12, 0.352, 0.016, 0.018, 0.045],
    leg: { hip: [0.1, 0.44, 0], hock: [0.26, -0.065], foot: [0.022, 0.01], r: 0.018, toe: 0.135 }, wing: { y: 0.66, z0: 0.18, z1: -0.3, h: 0.14, drop: 0.07 }, tailAt: [0.64, -0.4], row: 0.06, cols: 10,
  },
  flamingo: {
    scale: 0.98, balls: [[1, -0.05, 0.145, 0.135, 0.23, 0.12], [1, 0.1, 0.12, 0.125, 0.12, 0], [0.99, -0.24, 0.08, 0.07, 0.14, -0.1]],
    neck: [[1.05, 0.14, 0.072], [1.06, 0.29, 0.037], [1.22, 0.35, 0.028], [1.4, 0.27, 0.0255], [1.52, 0.26, 0.026]], head: [1.55, 0.3, 0.033, 0.037, 0.05], bent: true,
    leg: { hip: [0.055, 0.9, -0.01], hock: [0.48, -0.03], foot: [0.016, 0.01], r: 0.0115, toe: 0.085, web: true }, wing: { y: 1.03, z0: 0.11, z1: -0.26, h: 0.095, drop: 0 }, tailAt: [0.99, -0.35], row: 0.045, cols: 9,
  },
  peafowl: {
    scale: 0.94, balls: [[0.6, -0.05, 0.15, 0.155, 0.28, 0.16], [0.62, 0.13, 0.13, 0.15, 0.14, 0], [0.62, -0.27, 0.1, 0.085, 0.14, 0.2], [0.49, -0.07, 0.13, 0.11, 0.16, 0]],
    neck: [[0.7, 0.15, 0.095], [0.86, 0.22, 0.056], [1, 0.235, 0.042], [1.08, 0.245, 0.04]], head: [1.1, 0.262, 0.036, 0.04, 0.053], beak: [1.092, 0.306, 0.015, 0.017, 0.045],
    leg: { hip: [0.07, 0.46, 0], hock: [0.27, -0.06], foot: [0.018, 0.01], r: 0.014, toe: 0.11 }, wing: { y: 0.63, z0: 0.16, z1: -0.29, h: 0.11, drop: 0.03 }, tailAt: [0.64, -0.38], row: 0.048, cols: 10,
  },
  baby: {
    scale: 0.5, balls: [[0.2, -0.01, 0.112, 0.112, 0.135, 0.1], [0.19, 0.05, 0.095, 0.1, 0.09, 0]],
    neck: [[0.24, 0.04, 0.078], [0.29, 0.06, 0.058], [0.33, 0.075, 0.056]], head: [0.342, 0.085, 0.074, 0.071, 0.076], beak: [0.326, 0.15, 0.015, 0.015, 0.036],
    leg: { hip: [0.045, 0.12, 0], hock: [0.06, -0.018], foot: [0.01, 0.006], r: 0.0075, toe: 0.05 }, wing: { y: 0.205, z0: 0.06, z1: -0.09, h: 0.05, drop: 0.01 }, tailAt: [0.21, -0.14], row: 0.03, cols: 8,
  },
};
const clone = (o) => JSON.parse(JSON.stringify(o));
// Which shape to use for a bird, adjusted by its genes
export function specFor(L, { baby, male }) {
  const sp = L.species; let s;
  if (baby) {
    s = clone(SHAPES.baby); s.sp = sp; s.baby = true;
    if (sp === "duck" || sp === "goose") { s.beak = null; s.bill = [0.318, 0.148, 0.022, 0.011, 0.045]; s.leg.web = true; }
    if (sp === "flamingo") { s.leg.hip[1] = 0.16; s.leg.hock[0] = 0.09; for (const b of s.balls) b[0] += 0.05; for (const n of s.neck) n[0] += 0.05; s.head[0] += 0.05; s.beak[0] += 0.05; s.wing.y += 0.05; s.tailAt[0] += 0.05; }
    s.scale *= { quail: 0.55, goose: 1.35, turkey: 1.25, flamingo: 1.3, peafowl: 1.15 }[sp] || 1;
    return s;
  }
  const key = sp === "chicken" ? (male ? "rooster" : "hen") : sp === "goose" ? (L.swan ? "swan" : "goose") : SHAPES[sp] ? sp : "hen";
  s = clone(SHAPES[key]); s.sp = sp; s.male = male;
  if (sp === "chicken") {
    const low = male ? 0.03 : 0.05; for (const q of [...s.balls, ...s.neck, s.head, s.beak, s.tailAt]) q[0] -= low; s.wing.y -= low; s.leg.hip[0] = s.leg.hip[0]; s.leg.hip[1] -= low; s.leg.hock[0] *= 0.82;
    const f = (L.fluffy || 0) + (L.silkie ? 0.2 : 0);           // fluffy breeds are rounder and lower to the ground
    s.balls.forEach((b, i) => { b[2] *= 1 + f * 0.6; b[3] *= 1 + f * (i === 3 ? 0.9 : 0.35); b[4] *= 1 + f * 0.15; });
    for (const n of s.neck) n[2] *= 1 + f * 0.4;
    if (L.rumpless) s.balls[2] = [0.55, -0.2, 0.11, 0.11, 0.1, 0];
    if (L.size < 0.6) s.head = s.head.map((v, i) => (i > 1 ? v * 1.16 : v));     // little bantams have bigger heads for their size
  }
  if (sp === "duck" && L.upright > 0.05) tip(s, L.upright * 0.95);
  if (sp === "duck" && L.caruncle) { s.balls[0][4] *= 1.12; s.balls[0][2] *= 1.06; }
  if (sp === "goose" && L.dewlap) s.dewlap = true;
  return s;
}
function tip(s, a) {       // stand a duck up tall, like an Indian Runner
  const py = s.leg.hip[1] + 0.04, pz = s.leg.hip[2], c = Math.cos(a), n = Math.sin(a), rot = (y, z) => [py + (y - py) * c + (z - pz) * n, pz + (z - pz) * c - (y - py) * n];
  for (const b of s.balls) { [b[0], b[1]] = rot(b[0], b[1]); b[5] += a; }
  s.neck.forEach((p) => { [p[0], p[1]] = rot(p[0], p[1]); });
  const base = s.neck[0]; for (let i = 1; i < s.neck.length; i++) { const k = i / (s.neck.length - 1), d = Math.hypot(s.neck[i][0] - s.neck[i - 1][0], s.neck[i][1] - s.neck[i - 1][1]); s.neck[i][1] = lerp(s.neck[i][1], base[1] + 0.02 + 0.03 * k, 0.85); s.neck[i][0] = s.neck[i - 1][0] + d * 1.15; }
  const e = s.neck[s.neck.length - 1], dh = [e[0] + 0.025 - s.head[0], e[1] + 0.025 - s.head[1]]; s.head[0] += dh[0]; s.head[1] += dh[1]; s.bill[0] += dh[0]; s.bill[1] += dh[1];
  [s.tailAt[0], s.tailAt[1]] = rot(s.tailAt[0], s.tailAt[1]); s.tip = a; s.leg.hip[1] += 0.03 * a; s.leg.hock[0] += 0.015 * a;
}

// ================================================================
//  CLAY: how far is a point from the bird's skin?  (less than 0 = inside)
// ================================================================
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function clay(s) {
  const balls = s.balls.map(([y, z, rx, ry, rz, t]) => ({ y, z, rx, ry, rz, c: Math.cos(t), n: Math.sin(t) }));
  const segs = []; let L = 0; const N = s.neck;
  for (let i = 0; i < N.length - 1; i++) { const a = N[i], b = N[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, b, l, at: L }); L += l; }
  const [hy, hz, hw, hh, hl] = s.head, R = { u: 0, w: 0, h: 0, off: [0, 0], dir: [0, 1], dB: 0 };
  const ell = (x, y, z, rx, ry, rz) => { const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
  const body = (x, y, z) => { let d = 9; for (const b of balls) { const py = y - b.y, pz = z - b.z, qy = py * b.c - pz * b.n, qz = py * b.n + pz * b.c; d = smin(d, ell(x, qy, qz, b.rx, b.ry, b.rz), 0.075); } return d; };
  const neckD = (x, y, z, want) => {
    let d = 9;
    for (const g of segs) {
      const dy = g.b[0] - g.a[0], dz = g.b[1] - g.a[1], t = clamp(((y - g.a[0]) * dy + (z - g.a[1]) * dz) / (g.l * g.l)), cy = g.a[0] + dy * t, cz = g.a[1] + dz * t, e = Math.hypot(x, y - cy, z - cz) - lerp(g.a[2], g.b[2], t);
      if (want && e < d) { R.u = (g.at + t * g.l) / L; R.off[0] = y - cy; R.off[1] = z - cz; R.dir[0] = dy / g.l; R.dir[1] = dz / g.l; }
      d = want ? Math.min(d, e) : smin(d, e, 0.02);
    }
    return d;
  };
  const headD = (x, y, z) => ell(x, y - hy, z - hz, hw, hh, hl);
  const f = (x, y, z) => smin(body(x, y, z), smin(neckD(x, y, z), headD(x, y, z), 0.03), 0.07);
  // Extra facts about a spot on the skin: is it neck or body? How far along?
  const info = (x, y, z) => { const n = neckD(x, y, z, true), h = headD(x, y, z), b = body(x, y, z); R.h = smooth(0.012, -0.012, h - n); R.w = smooth(-0.045, 0.045, b - Math.min(n, h)); return R; };
  return { f, body, info, L, top: Math.max(hy + hh, balls[0].y + balls[0].ry) + 0.05 };
}
// Wrap a skin around the clay ("surface nets")
function skin(s, C, h) {
  const f = C.f, x1 = Math.max(...s.balls.map((b) => b[2])) * 1.2 + h * 2, zs = [...s.balls.flatMap((b) => [b[1] - b[4] - b[3] * 0.5, b[1] + b[4] + b[3] * 0.5]), ...s.neck.flatMap((n) => [n[1] - n[2], n[1] + n[2]]), s.head[1] + s.head[4], s.head[1] - s.head[4]], ys = [...s.balls.map((b) => b[0] - Math.max(b[3], b[4] * Math.abs(Math.sin(b[5])) + b[3])), s.neck[0][0]];
  const o = [-x1, Math.min(...ys) - h * 2, Math.min(...zs) - h * 2], e = [x1, C.top + h * 2, Math.max(...zs) + h * 2], n = [0, 1, 2].map((i) => Math.ceil((e[i] - o[i]) / h) + 1), [nx, ny, nz] = n;
  const V = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, k)] = f(o[0] + i * h, o[1] + j * h, o[2] + k * h);
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = V[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let px = 0, py = 0, pz = 0, cnt = 0;
    for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); px += lerp(a & 1, b & 1, t); py += lerp((a >> 1) & 1, (b >> 1) & 1, t); pz += lerp(a >> 2, b >> 2, t); cnt++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + px / cnt) * h, o[1] + (j + py / cnt) * h, o[2] + (k + pz / cnt) * h);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = V[at(i, j, k)] < 0, quad = (p, q, r, t, flip) => { if (p < 0 || q < 0 || r < 0 || t < 0) return; flip ? idx.push(p, q, r, p, r, t) : idx.push(p, r, q, p, t, r); };
    if (a !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], a);
    if (a !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], a);
    if (a !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], a);
  }
  // pull every point exactly onto the skin, and find which way is "out"
  const nor = new Float32Array(pos.length), ee = 0.004;
  for (let q = 0; q < pos.length; q += 3) for (let it = 0; it < 2; it++) {
    let x = pos[q], y = pos[q + 1], z = pos[q + 2]; const d = f(x, y, z), gx = f(x + ee, y, z) - f(x - ee, y, z), gy = f(x, y + ee, z) - f(x, y - ee, z), gz = f(x, y, z + ee) - f(x, y, z - ee), l = Math.hypot(gx, gy, gz) || 1;
    nor[q] = gx / l; nor[q + 1] = gy / l; nor[q + 2] = gz / l; if (!it) { pos[q] -= (gx / l) * d; pos[q + 1] -= (gy / l) * d; pos[q + 2] -= (gz / l) * d; }
  }
  return { pos, nor, idx };
}

// ================================================================
//  BUILDING THE WHOLE BIRD
// ================================================================
// mode (the third number in F) tells the shader what it's painting:
//  0 body feathers, 1 one single feather, 2 skin (comb), 3 scaly legs, 4 beak, 5 eye, 6 peacock eye feather, 7 baby fluff
export const MODE = { body: 0, plume: 1, skin: 2, scale: 3, horn: 4, eye: 5, pea: 6, down: 7 };
class Builder {
  constructor() { this.pos = []; this.nor = []; this.F = []; this.si = []; this.sw = []; this.idx = []; this.info = []; this.morph = null; }
  get n() { return this.pos.length / 3; }
  v(p, n, F, bones, info) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.F.push(F[0], F[1], F[2], F[3] || 0);
    const b = typeof bones === "number" ? [[bones, 1]] : bones; for (let i = 0; i < 4; i++) { this.si.push(b[i] ? b[i][0] : 0); this.sw.push(b[i] ? b[i][1] : 0); }
    this.info.push(info); return this.n - 1;
  }
}
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const q1 = new THREE.Quaternion();
// A tube or egg shape made of rings: each ring is [x, y, z, half-width, half-height]
function loft(b, bone, rings, mode, info, sides = 8, seed = 0) {
  const X = V3(), Y = V3(), D = V3(), base = b.n, tot = rings.length;
  rings.forEach((r, i) => {
    const p = rings[Math.max(0, i - 1)], q = rings[Math.min(tot - 1, i + 1)]; D.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    X.set(1, 0, 0).addScaledVector(D, -D.x); if (X.lengthSq() < 0.01) X.set(0, 0, 1).addScaledVector(D, -D.z); X.normalize(); Y.crossVectors(D, X).normalize();
    const slope = ((q[3] + q[4]) - (p[3] + p[4])) * 0.5 / (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1);
    for (let k = 0; k <= sides; k++) { const a = (k / sides) * TAU, c = Math.cos(a), n = Math.sin(a), nn = V3().addScaledVector(X, c / Math.max(r[3], 1e-4)).addScaledVector(Y, n / Math.max(r[4], 1e-4)).normalize().addScaledVector(D, -slope).normalize(); b.v(V3(r[0], r[1], r[2]).addScaledVector(X, c * r[3]).addScaledVector(Y, n * r[4]), nn, [k / sides * 6, i / (tot - 1) * 6, mode, seed], bone, { ...info, t: i / (tot - 1) }); }
    if (i < tot - 1) for (let k = 0; k < sides; k++) { const o = base + i * (sides + 1) + k; b.idx.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2); }
  });
}
function egg(b, bone, c, r, mode, info, seg = 9, rotX = 0) {
  const base = b.n, rows = Math.max(5, Math.round(seg * 0.75)), e = q1.setFromAxisAngle(V3(1, 0, 0), rotX).clone();
  for (let i = 0; i <= rows; i++) for (let k = 0; k <= seg; k++) {
    const th = (i / rows) * Math.PI, ph = (k / seg) * TAU, d = V3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)), p = V3(d.x * r[0], d.y * r[1], d.z * r[2]).applyQuaternion(e), n = V3(d.x / r[0], d.y / r[1], d.z / r[2]).normalize().applyQuaternion(e);
    b.v(p.add(V3(...c)), n, mode === MODE.eye ? [d.z, d.y, mode, 0] : [k / seg * 7, i / rows * 5, mode, 0], bone, { ...info, t: i / rows });
    if (i < rows && k < seg) { const o = base + i * (seg + 1) + k; b.idx.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); }
  }
}
// One feather. It starts at "root", points along "dir", and bends by "curl".
function plume(b, bone, root, dir, face, len, width, o = {}) {
  const rows = o.rows || 4, d = dir.clone().normalize(), side = V3().crossVectors(d, face).normalize(), p = root.clone(), base = b.n, n = V3(), mode = o.mode || MODE.plume, seed = o.seed || 0;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows; if (i) { d.applyAxisAngle(side, (o.curl || 0) / rows); if (o.swirl) d.applyAxisAngle(face, o.swirl / rows); p.addScaledVector(d, len / rows); }
    n.crossVectors(side, d).normalize();
    const w = width * (o.shape === "point" ? Math.min(1, t * 4 + 0.35) * Math.pow(1 - t, 0.75) + 0.03 : o.shape === "sickle" ? Math.min(1, t * 6 + 0.4) * Math.pow(1 - t * t, 0.8) + 0.02 : o.shape === "pea" ? 0.35 + 0.65 * smooth(0.45, 0.85, t) * (t > 0.99 ? 0.55 : 1) : Math.min(1, t * 3.5 + 0.3) * (t > 0.62 ? Math.sqrt(Math.max(0.04, 1 - Math.pow((t - 0.62) / 0.385, 2))) : 1));
    for (const s of [-1, 1]) b.v(p.clone().addScaledVector(side, w * s), n.clone().addScaledVector(side, s * 0.3).normalize(), [s, t, mode, seed], bone, { ...o.info, t, s });
    if (i < rows) { const k = base + i * 2; b.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
}
// ---------- Parts sculpted in Blender ----------
// Faces, combs, beaks, wattles and feet. They were all made to fit one hen's head, in millimeters, and get stretched to fit
// every other bird. (Birds far away, or if these can't load, use the simple shapes below.)
const bits = {};
export async function loadBits() {
  try {
    const [list, buf] = await Promise.all([fetch("tex/birdbits.json").then((r) => r.json()), fetch("tex/birdbits.bin").then((r) => r.arrayBuffer())]);
    for (const k in list) { const S = (bits[k] = {}); for (const q in list[k]) { const [t, at, n] = list[k][q]; S[q] = new { h: Int16Array, b: Int8Array, B: Uint8Array, H: Uint16Array }[t](buf, at, n); } }
  } catch (e) { console.warn("no sculpted bird parts, so using the simple ones", e); }
}
// Stick one on. at: where it goes, k: how much to stretch it (left-right, up-down, front-back), flip: -1 for the left side, bend: move a point a little more
function stick(b, name, bone, at, k, mode, info, flip = 1, bend = null) {
  const A = bits[name], base = b.n, N = A.p.length / 3, p = V3(), n = V3(), sx = k[0] * flip;
  for (let i = 0; i < N; i++) {
    p.set(A.p[i * 3] / 200, A.p[i * 3 + 1] / 200, A.p[i * 3 + 2] / 200); if (bend) bend(p); p.set(at[0] + p.x * sx * 0.001, at[1] + p.y * k[1] * 0.001, at[2] + p.z * k[2] * 0.001);
    n.set(A.n[i * 3] / sx, A.n[i * 3 + 1] / k[1], A.n[i * 3 + 2] / k[2]).normalize(); const t = A.t[i] / 255;
    b.v(p, n, [A.uv[i * 2] / 2000, mode === MODE.horn ? t : A.uv[i * 2 + 1] / 2000, mode, 0], bone, { ...info, t, ao: A.ao[i] / 255 });
  }
  for (let i = 0; i < A.ix.length; i += 3) { const q = A.ix[i], r = A.ix[i + 1], u = A.ix[i + 2]; flip > 0 ? b.idx.push(base + q, base + r, base + u) : b.idx.push(base + q, base + u, base + r); }
}
const wingSign = { L: 1, R: -1 };

export function buildShape(L, opt) {
  const s = specFor(L, opt), C = clay(s), b = new Builder(), R = seeded(4242), lod = opt.lod || 0, sp = s.sp, baby = s.baby, male = s.male, chicken = sp === "chicken" && !baby;
  const NL = C.L, nb = s.neck[0], yc = s.balls[0][0], row = s.row, cols = s.cols, fluff = baby || L.silkie ? MODE.down : MODE.body;
  const neckAt = (u) => { let d = u * NL; for (let i = 0; i < s.neck.length - 1; i++) { const a = s.neck[i], q = s.neck[i + 1], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (d <= l || i === s.neck.length - 2) { const t = clamp(d / l); return [lerp(a[0], q[0], t), lerp(a[1], q[1], t), lerp(a[2], q[2], t)]; } d -= l; } };
  // Facts about a spot on the skin that the painter and the feathers need
  const facts = (x, y, z) => {
    const r = C.info(x, y, z), w = r.w, u = r.u, h = r.h * w;
    const sN = (1 - u) * NL - h * ((z - s.head[1]) * 0.8 + 0.02), sB = NL + (nb[1] - z) * 0.72 + (nb[0] - y) * 0.69, aB = Math.atan2(Math.abs(x), y - yc) / Math.PI, fB = Math.atan2(Math.abs(x), (y - yc) * 0.72 - (z - s.balls[0][1]) * 0.69) / Math.PI;
    const back = [r.dir[1], -r.dir[0]], aN = Math.atan2(Math.abs(x), r.off[0] * back[0] + r.off[1] * back[1]) / Math.PI;
    return { part: "skin", x, y, z, u, w, h, s: lerp(sB, sN, w), a: lerp(aB, aN, w), f: lerp(fB, aN, w), dir: [r.dir[0], r.dir[1]] };
  };
  const bonesAt = (k) => {
    if (k.w < 0.001) return 0; const f = Math.min(3.999, k.u * 4), i = Math.floor(f), fr = f - i, out = new Map(), add = (q, w) => w > 0.001 && out.set(q, (out.get(q) || 0) + w), nw = k.w * (1 - k.h);
    add(0, 1 - k.w); add(B.head, k.w * k.h);
    if (fr < 0.5) { add(i === 0 ? 0 : i, nw * (0.5 - fr)); add(i + 1, nw * (0.5 + fr)); } else { add(i + 1, nw * (1.5 - fr)); add(i + 2, nw * (fr - 0.5)); }
    return [...out].sort((p, q) => q[1] - p[1]).slice(0, 4);
  };
  // --- 1. the body ---
  const M = skin(s, C, (baby ? 0.016 : lod ? 0.046 : 0.0235) * (s.scale > 0.85 && !lod ? 1.12 : 1));
  const surf = [];
  for (let i = 0; i < M.pos.length; i += 3) {
    const x = M.pos[i], y = M.pos[i + 1], z = M.pos[i + 2], k = facts(x, y, z), bare = chicken && L.naked && k.w > 0.3 && k.u > (L.naked === 2 ? 0.02 : 0.25) && k.h < 0.6 || (sp === "turkey" && !baby && k.w > 0.5 && k.u > 0.3) || (sp === "guinea" && !baby && k.w > 0.6 && k.u > 0.62);
    k.bare = bare; surf.push(k);
    b.v(V3(x, y, z), V3(M.nor[i], M.nor[i + 1], M.nor[i + 2]), [k.f * cols, k.s / row, bare ? MODE.skin : fluff, 0], bonesAt(k), k);
  }
  b.idx.push(...M.idx);
  const nrm = (i) => V3(M.nor[i * 3], M.nor[i * 3 + 1], M.nor[i * 3 + 2]), pt = (i) => V3(M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]);
  const flowAt = (k, n) => { const f = V3(0, -0.69, -0.72).lerp(V3(0, -k.dir[0], -k.dir[1]), k.w); return f.addScaledVector(n, -f.dot(n)).normalize(); };
  const bodyX = (y, z) => { let x = 0.34; for (let i = 0; i < 26; i++) { const d = C.body(x, y, z); if (d < 0.001) break; x -= Math.max(0.002, d * 0.8); if (x < 0.02) break; } return x; };

  if (!lod) {
    // --- 2. loose feathers that stick out a little, so the edges look soft ---
    const cnt = baby ? 620 : L.silkie ? 1000 : 230 + 300 * (L.fluffy || 0) + (L.frizzle ? 130 : 0), lift = L.frizzle ? 0.55 + 0.5 * L.frizzle : L.silkie ? 0.5 : baby ? 0.5 : 0.1 + (L.fluffy || 0) * 0.45;
    for (let i = 0; i < cnt; i++) {
      const q = Math.floor(R(surf.length)), k = surf[q]; if (k.h > 0.55 || k.bare || (k.y < yc - 0.1 && R() < 0.5)) continue;
      const n = nrm(q), f = flowAt(k, n), len = row * (L.silkie ? 1.5 : baby ? 1.05 : 1.55) * lerp(1, 0.75, k.w), d = f.clone().addScaledVector(n, lift * R(0.6, 1.3)).add(V3(R(-0.2, 0.2), R(-0.15, 0.15), R(-0.15, 0.15)));
      plume(b, bonesAt(k), pt(q).addScaledVector(n, -0.006), d, n, len, len * (L.silkie ? 0.1 : baby ? 0.085 : 0.36) * lerp(1, 0.62, k.w), { rows: L.frizzle ? 4 : L.silkie || baby ? 2 : 4, curl: L.frizzle ? 1.9 : -lift * 0.3, shape: L.silkie || baby ? "point" : "round", mode: L.silkie || baby ? MODE.down : MODE.plume, seed: R(), info: { ...k } });
    }
  }
  // --- 3. wings ---
  const W = s.wing, tipA = s.tip || 0, wrot = (p) => { if (!tipA) return p; const py = s.leg.hip[1] + 0.01, pz = s.leg.hip[2], y = p.y - py, z = p.z - pz; p.y = py + y * Math.cos(tipA) + z * Math.sin(tipA); p.z = pz + z * Math.cos(tipA) - y * Math.sin(tipA); return p; };
  const wl = W.z0 - W.z1, piv = {};
  for (const S of ["L", "R"]) {
    const g = wingSign[S], bone = S === "L" ? B.wingL : B.wingR, NI = lod ? 4 : 9, NJ = lod ? 3 : 6, base = b.n, P = [];
    const spot = (i, j) => { const z = W.z0 - wl * i * 0.82, h = W.h * Math.sqrt(clamp(1 - Math.pow((i - 0.42) / 0.62, 2))) * (1 - 0.12 * i), p = wrot(V3(0, W.y - W.drop * i - j * h, z)); let x = bodyX(p.y, p.z); for (let q = 0; q < 14 && x < 0.062 && p.y > yc; q++) { p.y -= 0.006; x = bodyX(p.y, p.z); } p.x = Math.max(x, 0.05) + 0.004 + 0.02 * (1 - j * j) * Math.sqrt(clamp(1 - Math.pow(i * 2 - 1, 2) * 0.9)); return p; };
    for (let i = 0; i <= NI; i++) for (let j = 0; j <= NJ; j++) { const p = spot(i / NI, (j / NJ) * 2 - 1); P.push(p); }
    for (let i = 0; i <= NI; i++) for (let j = 0; j <= NJ; j++) {
      const A = (a, c) => P[clamp(a, 0, NI) * (NJ + 1) + clamp(c, 0, NJ)], n = V3().crossVectors(A(i, j + 1).clone().sub(A(i, j - 1)), A(i + 1, j).clone().sub(A(i - 1, j))).normalize(); if (n.x < 0) n.negate();
      const p = A(i, j), q = V3(p.x * g, p.y, p.z); n.x *= g;
      b.v(q, n, [(j / NJ) * 5.5 + 0.5, (i / NI) * wl * 0.82 / (row * 0.72), fluff, 0], bone, { part: "wing", i: i / NI, j: (j / NJ) * 2 - 1, y: p.y, z: p.z, s: i / NI, a: 0.5 });
      if (i < NI && j < NJ) { const o = base + i * (NJ + 1) + j; g > 0 ? b.idx.push(o, o + NJ + 1, o + 1, o + 1, o + NJ + 1, o + NJ + 2) : b.idx.push(o, o + 1, o + NJ + 1, o + 1, o + NJ + 2, o + NJ + 1); }
    }
    const sh = spot(0.08, 0); piv[bone] = [sh.x * g * 0.9, sh.y, sh.z];
    if (!baby) {                                            // the long flight feathers
      const nf = lod ? 4 : 11;
      for (let k = 0; k < nf; k++) {
        const t = k / (nf - 1), r0 = spot(0.42 + 0.2 * (1 - t), lerp(0.92, -0.5, t)), out = V3(1, 0.1 + 0.25 * (1 - t), 0), d = wrot(V3(0, -W.drop * 0.5 - lerp(0.16, 0, t) * 0.3 + 0.04, -1).add(V3(0, s.leg.hip[1] + 0.01, s.leg.hip[2]))).sub(V3(0, s.leg.hip[1] + 0.01, s.leg.hip[2]));
        r0.x += 0.003 + t * 0.013; r0.x *= g; out.x *= g;
        plume(b, bone, r0, d.add(V3(-0.13 * g, 0, 0)), out, wl * lerp(0.5, 0.74, Math.sin(t * 2.4)) * (L.silkie ? 0.5 : 1), W.h * (lod ? 0.42 : 0.24), { rows: 3, curl: L.frizzle ? 1 : 0.1, seed: k * 0.13, mode: L.silkie ? MODE.down : MODE.plume, info: { part: "flight", i: t, y: r0.y, z: r0.z, s: 1 } });
      }
    }
  }
  // --- 4. tail ---
  const T = s.tailAt, tb = B.tail, tailDir = (el, yaw) => V3(Math.sin(yaw) * Math.cos(el), Math.sin(el), -Math.cos(yaw) * Math.cos(el)), fine = !lod;
  const fan = (n, el, spread, len, wid, o = {}) => { for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, yaw = t * spread, e = el - Math.abs(t) * (o.arch || 0.25), d = tailDir(e, yaw), f = o.flat ? V3(Math.sin(t * 0.5) * 0.5, 1, 0.4) : V3(t >= 0 ? 1 : -1, 0.45 * (1 - Math.abs(t)), 0.1); plume(b, tb, V3(t * (o.w || 0.03), T[0] - Math.abs(t) * 0.03, T[1] + 0.05), d, f, len * (1 - (o.taper || 0.15) * t * t), wid, { rows: o.rows || 4, curl: (o.curl || 0) * (o.flat ? -1 : t >= 0 ? 1 : -1), shape: o.shape || "round", seed: i * 0.17, mode: o.mode, info: { part: o.part || "tail", i: Math.abs(t), s: t } }); } };
  let show = null;
  if (chicken && !L.rumpless) {
    const sick = male && !L.henny, TK = L.tailK || 1;
    if (L.silkie) fan(fine ? 26 : 8, 0.75, 1.1, 0.15, 0.03, { mode: MODE.down, arch: 0.7, w: 0.07, shape: "point" });
    else {
      fan(fine ? 14 : 6, sick ? 0.95 : 0.78, 0.55, sick ? 0.24 : 0.23, 0.034, { arch: 0.5, w: 0.05 });
      if (fine) fan(10, sick ? 0.75 : 0.55, 0.75, 0.14, 0.034, { arch: 0.5, w: 0.07, part: "tail2" });
      if (sick) for (let i = 0; i < (fine ? 12 : 4); i++) { const g = i % 2 ? 1 : -1, t = i / 11, len = lerp(0.56, 0.28, t) * TK; plume(b, tb, V3(g * (0.008 + t * 0.055), T[0] + 0.02 - t * 0.05, T[1] + 0.06), tailDir(1.05 - t * 0.35, g * (0.08 + t * 0.3)), V3(g, 0.05, 0).normalize(), len, 0.027 * (1 - t * 0.2), { rows: fine ? 9 : 5, curl: g * -lerp(2.3, 1.7, t) * (TK > 1.2 ? 0.95 : 1), swirl: 0, shape: "sickle", seed: t, info: { part: "sickle", i: t } }); }
    }
  } else if (sp === "duck" && !baby) {
    fan(fine ? 11 : 5, 0.22 + tipA * -0.5, 0.5, 0.15, 0.025, { flat: true, arch: 0.05, w: 0.04, shape: "point" });
    if (L.curl && fine) for (const g of [-1, 1]) plume(b, tb, V3(g * 0.014, T[0] + 0.03, T[1] + 0.04), tailDir(0.6, 0), V3(0, 1, 0.5), 0.13, 0.013, { rows: 7, curl: 4, shape: "sickle", info: { part: "curl" } });
  } else if (sp === "goose" && !baby) fan(fine ? 12 : 5, L.swan ? 0.3 : 0.16, 0.6, 0.19, 0.034, { flat: true, arch: 0.05, w: 0.06, taper: 0.3 });
  else if (sp === "quail" && !baby) fan(fine ? 8 : 4, -0.12, 0.4, 0.09, 0.02, { flat: true, w: 0.03 });
  else if (sp === "guinea" && !baby) fan(fine ? 12 : 5, -0.5, 0.5, 0.17, 0.032, { flat: true, w: 0.05, arch: -0.05 });
  else if (sp === "flamingo" && !baby) fan(fine ? 8 : 4, -0.35, 0.4, 0.12, 0.025, { flat: true, w: 0.035, shape: "point" });
  else if (sp === "pheasant" && !baby) {
    const K = (L.tailK || 1) * 0.72, n = fine ? 12 : 5; for (let i = 0; i < n; i++) { const t = i / (n - 1), g = i % 2 ? 1 : -1; plume(b, tb, V3(g * t * 0.035, T[0] - t * 0.025, T[1] + 0.05), tailDir(0.28 - t * 0.12, g * t * 0.16), V3(g * t * 0.7, 1, 0.2).normalize(), lerp(1, 0.3, Math.pow(t, 0.7)) * K, 0.026, { rows: fine ? 7 : 4, curl: 0.35, shape: "point", seed: t, info: { part: "tail", i: t, long: lerp(1, 0.3, t) * K } }); }
  } else if (sp === "turkey" && !baby) {
    fan(fine ? 11 : 5, -0.28, 0.35, 0.36, 0.05, { flat: true, w: 0.06, arch: 0 });
    show = { n: fine ? 19 : 9, len: 0.44, wid: 0.062, spread: 1.62, tilt: 1.32, kind: "fan" };
  } else if (sp === "peafowl" && !baby) {
    fan(fine ? 11 : 5, -0.1, 0.35, male ? 0.26 : 0.38, 0.04, { flat: true, w: 0.05 });
    if (L.train) show = { n: fine ? 78 : 26, len: 1.3, wid: 0.072, spread: 1.72, tilt: 1.3, kind: "train" };
  }
  if (show && !male) show = null;
  // rooster hackles (neck) and saddle feathers: long, thin and shiny
  if (chicken && male && !L.henny && fine && !L.silkie) {
    for (let i = 0; i < 84; i++) {
      const q = Math.floor(R(surf.length)), k = surf[q], neck = k.w > 0.55 && k.u < 0.85 && k.h < 0.2, sad = k.w < 0.05 && k.z < -0.05 && k.y > yc + 0.05 && Math.abs(k.x) > 0.02; if ((!neck && !sad) || k.bare) { if (i < 83) { if (R() < 0.93) i--; } continue; }
      const n = nrm(q), f = flowAt(k, n); if (sad) f.add(V3(Math.sign(k.x) * 0.5, -0.75, 0)).normalize();
      plume(b, bonesAt(k), pt(q).addScaledVector(n, -0.004), f.addScaledVector(n, L.frizzle ? 0.7 : 0.16), n, neck ? 0.13 : 0.17, 0.0125, { rows: 4, curl: L.frizzle ? 1.6 : 0.32, shape: "point", seed: R(), info: { ...k, part: neck ? "hackle" : "saddle" } });
    }
  }
  // golden and Lady Amherst pheasants wear a cape
  if (L.cape && !baby && fine) for (let r = 0; r < 4; r++) for (let i = 0; i < 15; i++) { const a = (i / 14 * 2 - 1) * 2.35, N = neckAt(0.78 - r * 0.15), rr = N[2] * (1.02 + r * 0.12); plume(b, [[B.n2, 0.5], [B.n1, 0.5]], V3(Math.sin(a) * rr, N[0] + 0.02, N[1] - Math.cos(a) * rr), V3(Math.sin(a) * 0.5, -0.75, -Math.cos(a) * 0.55), V3(Math.sin(a), 0.35, -Math.cos(a)), 0.1, 0.026, { rows: 3, curl: 0.3, seed: i * 0.1, info: { part: "cape", i: r / 3 } }); }

  // --- 5. the head ---
  const [hy, hz, hw, hh, hl] = s.head, H = B.head, eggAt = (part, c, r, mode = MODE.skin, seg = lod ? 5 : 9, rx = 0, bone = H) => egg(b, bone, c, r, mode, { part }, seg, rx);
  const eyeR = baby ? 0.0155 : sp === "goose" || sp === "flamingo" ? 0.0085 : sp === "turkey" || sp === "peafowl" ? 0.0095 : 0.0115, ey = hy + hh * 0.22, ez = hz + hl * (baby ? 0.42 : 0.3);
  const art = !lod && !!bits.face, wide = L.silkie && !baby ? 1.07 : 1 + (L.fluffy || 0) * 0.06, hk = [hw / 0.05 * wide, hh / 0.056, hl / 0.066 * (L.silkie ? 1.04 : 1)];
  for (const g of [-1, 1]) { const x = g * hw * (baby ? 0.86 : art ? (sp === "quail" ? 0.95 : chicken ? 0.86 * wide : 0.88) : 0.9); egg(b, H, [x, ey, ez], [eyeR * (art && !baby ? 0.9 : 0.75), eyeR, eyeR], MODE.eye, { part: "eye" }, lod ? 6 : 13); if (art && !baby && !chicken) { const q = eyeR / 0.0115; stick(b, "eyering", H, [x - g * 0.043 * q, ey - 0.0123 * q, ez - 0.0198 * q], [q, q, q], MODE.skin, { part: "rim" }, 1, (p) => { if (p.x * g < 0) p.x = g * 30; }); } if (fine) egg(b, B.lid, [x * 1.01, ey, ez], [eyeR * 0.95, eyeR * 1.12, eyeR * 1.12], MODE.skin, { part: "lid" }, 9); }
  if (s.beak) {
    const [y, z, w, h, l] = s.beak, hook = baby ? 0.25 : 0.5, side = lod ? 5 : 8, kb = [w / 0.02, h / 0.021, l / 0.062];
    if (art) { stick(b, "beak", H, [0, y, z], kb, MODE.horn, { part: "beak" }); stick(b, "jaw", B.jaw, [0, y, z], kb, MODE.horn, { part: "beak" }); }
    else loft(b, H, [[0, y + 0.004, z - 0.02, w * 1.15, h * 0.8], [0, y + 0.005, z + l * 0.25, w * 0.85, h * 0.66], [0, y + 0.001 - hook * 0.006, z + l * 0.65, w * 0.5, h * 0.44], [0, y - hook * 0.022, z + l, 0.0012, 0.0015]], MODE.horn, { part: "beak" }, side);
    if (!art) loft(b, B.jaw, [[0, y - h * 0.5, z - 0.02, w * 0.95, h * 0.5], [0, y - h * 0.58, z + l * 0.3, w * 0.66, h * 0.34], [0, y - h * 0.72, z + l * 0.78, 0.0012, 0.0012]], MODE.horn, { part: "beak" }, side);
  } else if (s.bill) {
    const [y, z, w, h, l] = s.bill, g = sp === "goose", side = lod ? 6 : 10, kb = g ? [w / 0.026, h / 0.024, l / 0.08] : [w / 0.03, h / 0.016, l / 0.085];
    if (art) { stick(b, g ? "goosebill" : "duckbill", H, [0, y, z], kb, MODE.horn, { part: "bill" }); stick(b, g ? "goosejaw" : "duckjaw", B.jaw, [0, y, z], kb, MODE.horn, { part: "bill" }); }
    else loft(b, H, [[0, y + 0.01, z - 0.025, w * 0.9, h * 1.5], [0, y + 0.004, z + l * 0.12, w * 0.88, h * 1.05], [0, y - 0.004, z + l * 0.5, w * (g ? 0.8 : 0.98), h * 0.6], [0, y - 0.006, z + l * 0.82, w * (g ? 0.68 : 1.1), h * (g ? 0.5 : 0.42)], [0, y - 0.009, z + l * 0.97, w * (g ? 0.5 : 0.82), h * 0.34], [0, y - 0.011, z + l, 0.002, 0.001]], MODE.horn, { part: "bill" }, side);
    if (!art) loft(b, B.jaw, [[0, y - h * 0.55, z - 0.02, w * 0.75, h * 0.55], [0, y - h * 0.8, z + l * 0.5, w * 0.8, h * 0.3], [0, y - h * 0.8, z + l * 0.93, w * 0.3, 0.002]], MODE.horn, { part: "bill" }, side);
  } else if (s.bent) {          // flamingo bills bend down in the middle
    const y = hy - 0.006, z = hz + hl * 0.75;
    if (art) { stick(b, "flambill", H, [0, hy, hz], [1, 1, 1], MODE.horn, { part: "bill" }); stick(b, "flamjaw", B.jaw, [0, hy, hz], [1, 1, 1], MODE.horn, { part: "bill" }); }
    else loft(b, H, [[0, y, z - 0.015, 0.022, 0.024], [0, y - 0.004, z + 0.028, 0.0185, 0.021], [0, y - 0.022, z + 0.058, 0.0165, 0.02], [0, y - 0.055, z + 0.07, 0.012, 0.015], [0, y - 0.087, z + 0.068, 0.002, 0.003]], MODE.horn, { part: "bill" }, 9);
    if (!art) loft(b, B.jaw, [[0, y - 0.018, z - 0.01, 0.018, 0.014], [0, y - 0.03, z + 0.026, 0.016, 0.014], [0, y - 0.05, z + 0.044, 0.011, 0.01], [0, y - 0.07, z + 0.052, 0.002, 0.002]], MODE.horn, { part: "bill" }, 7);
  }
  if (chicken) {
    const big = (male ? 1.75 : 1) * L.combSize * (L.combType === "single" ? 1 : 0.9), type = L.silkie && L.combType !== "single" ? "walnut" : L.combType, face = (x, y, z, r) => { for (const g of [-1, 1]) eggAt("face", [g * x, y, z], r); };
    if (art) stick(b, "face", H, [0, hy, hz], hk, MODE.skin, { part: "face" }); else face(hw * 0.8, hy + hh * 0.08, hz + hl * 0.3, [0.013, hh * 0.52, hl * 0.5]);
    if (art) {
      const roo = type === "single" && male, r = big / (roo ? 1.75 : 1), rz = lerp(1, r, 0.6), flop = type === "single" && !male && big > 1.15 ? (big - 1.15) * 75 : 0;       // big combs on hens flop over to one side
      stick(b, roo ? "comb_roo" : type === "single" ? "comb_hen" : "comb_" + type, H, [0, hy, hz], hk, MODE.skin, { part: "comb" }, 1, (p) => { if (p.y > 30) p.y = 30 + (p.y - 30) * r; p.z = 6 + (p.z - 6) * rz; if (type !== "single") p.x *= rz; if (flop) { const q = clamp((p.y - 52) / 60); p.x += flop * q * Math.sqrt(q); p.y -= flop * q * q * 0.35; } });
    } else if (type === "single") {
      const N = lod ? 11 : 21, base = b.n, pk = 5;      // a wavy plate with points
      for (let i = 0; i <= N; i++) {
        const t = i / N, a = lerp(-0.5, 2.0, t), cy = hy + Math.cos(a) * hh * 0.93, cz = hz - Math.sin(a) * hl * 0.95, saw = 1 - Math.abs(((t * pk) % 1) * 2 - 1), env = Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.12)), h = big * (0.012 + 0.018 * env + 0.03 * Math.pow(saw, 1.3) * env), up = V3(0, Math.cos(a * 0.5), -Math.sin(a * 0.5)), flop = !male && big > 1.15 ? (big - 1.15) * 0.07 * env : 0;
        for (const [x, k, nx] of [[-0.008, -0.2, -1], [0, 1, 0], [0.008, -0.2, 1]]) b.v(V3(x + (k > 0 ? flop : 0), cy + up.y * h * k, cz + up.z * h * k), V3(nx || (flop ? -0.5 : 0.01), nx ? 0.25 : 1, 0).normalize(), [t * 6, k * 3, MODE.skin, 0], H, { part: "comb", t: k });
        if (i < N) { const o = base + i * 3; b.idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); }
      }
    } else if (type === "pea") for (const x of [-0.011, 0, 0.011]) for (let i = 0; i < 4; i++) eggAt("comb", [x, hy + hh * (0.95 - 0.06 * i * i * 0.5) + (x ? 0 : 0.005), hz + hl * (0.55 - i * 0.27)], [0.0065 * big, (x ? 0.008 : 0.012) * big, 0.01 * big], MODE.skin, lod ? 4 : 6);
    else if (type === "rose") { loft(b, H, [[0, hy + hh * 0.7, hz + hl * 0.85, 0.003, 0.003], [0, hy + hh * 0.98, hz + hl * 0.55, 0.02 * big, 0.012 * big], [0, hy + hh * 1.12, hz, 0.023 * big, 0.015 * big], [0, hy + hh * 1.1, hz - hl * 0.6, 0.014 * big, 0.011 * big], [0, hy + hh * 1.22, hz - hl * 1.25, 0.0015, 0.0015]], MODE.skin, { part: "comb" }, 9); if (fine) for (let i = 0; i < 22; i++) eggAt("comb", [R(-0.018, 0.018) * big, hy + hh * 1.08 + R(0.008, 0.013) * big, hz + hl * R(-0.5, 0.6)], [0.0038, 0.005, 0.0038], MODE.skin, 5); }
    else if (type === "walnut") { eggAt("comb", [0, hy + hh * 0.82, hz + hl * 0.6], [0.021 * big, 0.015 * big, 0.02 * big]); if (fine) for (let i = 0; i < 9; i++) eggAt("comb", [R(-0.014, 0.014) * big, hy + hh * 0.9 + R(0.003, 0.01), hz + hl * R(0.35, 0.85)], [0.007, 0.006, 0.007], MODE.skin, 5); }
    else if (type === "v") for (const g of [-1, 1]) loft(b, H, [[g * 0.006, hy + hh * 0.7, hz + hl * 0.6, 0.008, 0.008], [g * 0.014, hy + hh * 1.15, hz + hl * 0.6, 0.007, 0.007], [g * 0.03, hy + hh * 1.15 + 0.04 * big, hz + hl * 0.4, 0.001, 0.001]], MODE.skin, { part: "comb" }, 7);
    const wat = (L.muffs ? (art ? 0.22 : 0.35) : 1) * (male ? 1.7 : 1) * lerp(0.75, 1, L.combSize / 1.2) * (L.combType === "pea" ? 0.6 : 1);
    for (const g of [-1, 1]) if (art) { stick(b, "wattle", H, [g * 0.0155 * hk[0], hy - hh * 0.66, hz + hl * 0.68], [hk[0], wat * hk[1], Math.sqrt(wat) * hk[2]], MODE.skin, { part: "wattle" }, g); const q = male ? 1.3 : 1; stick(b, "lobe", H, [g * hw * 0.9, hy - hh * 0.32, hz + hl * 0.02], [q, q, q], MODE.skin, { part: "lobe" }, g); }
    else { eggAt("wattle", [g * 0.0165, hy - hh * 0.72 - 0.024 * wat, hz + hl * 0.66], [0.006, 0.03 * wat, 0.0165 * Math.sqrt(wat)]); eggAt("lobe", [g * hw * 0.9, hy - hh * 0.3, hz + hl * 0.02], [0.007, 0.014 * (male ? 1.3 : 1), 0.011]); }
    if (L.crest) { const k = L.crest === 2 ? 1 : 0.62, n = fine ? 90 * k + 30 : 12, c = V3(0, hy + hh * (0.9 + k * 0.3), hz - hl * 0.25); eggAt("crest", [0, c.y, c.z], [0.05 * k + 0.008, 0.045 * k + 0.006, 0.055 * k + 0.008], fluff === MODE.down ? MODE.down : MODE.body); for (let i = 0; i < n; i++) { const y = R(-0.25, 1), a = R(TAU), q = Math.sqrt(1 - y * y), d = V3(Math.cos(a) * q, y, Math.sin(a) * q); plume(b, H, c.clone().addScaledVector(d, 0.028 * k), d.clone().add(V3(0, male ? 0.1 : 0.3, -0.3)), d.clone().add(V3(0.01, 0.4, 0.2)), (male ? 0.085 : 0.058) * k + 0.012, male ? 0.007 : 0.011, { rows: 3, curl: male ? 1.4 : 1, shape: male ? "point" : "round", mode: L.silkie ? MODE.down : MODE.plume, seed: R(), info: { part: "crest" } }); } }
    if (L.muffs) {           // a beard and puffy cheeks
      // A ruff of little puffs that runs from one cheek, under the beak, to the other cheek. Each puff wears its own small soft feathers.
      const m = L.silkie ? MODE.down : MODE.plume, puff = []; for (let i = -4; i <= 4; i++) { const q = i / 4, a = Math.abs(q); puff.push([Math.sin(q * 1.5) * hw * 0.86, hy - hh * lerp(0.86, 0.3, a * a), hz + hl * lerp(0.44, 0.02, a * a), lerp(0.017, 0.015, a), lerp(0.02, 0.022, a), lerp(0.018, 0.022, a), q]); }
      for (const [x, y, z, rx, ry, rz] of puff) eggAt("muff", [x, y, z], [rx, ry, rz], MODE.down, lod ? 5 : 8);
      for (let i = 0; i < (fine ? 260 : 9); i++) { const [x, y, z, rx, ry, rz, q] = puff[i % 9], a = R(TAU), h = R(-0.95, 0.8), w = Math.sqrt(1 - h * h), d = V3(Math.cos(a) * w, h, Math.sin(a) * w), ox = Math.sin(q * 1.5), oz = Math.cos(q * 1.5); if (d.x * ox + d.z * oz < -0.1) { d.x *= -1; d.z *= -1; }
        plume(b, H, V3(x + d.x * rx * 0.9, y + d.y * ry * 0.9, z + d.z * rz * 0.9), V3(d.x * 0.4 + ox * 0.15, -0.8, d.z * 0.4 - Math.abs(q) * 0.45), d, R(0.017, 0.027), 0.0058, { rows: 3, curl: -0.2, seed: R(), mode: m, info: { part: "muff" } }); }
    }
    if (L.tufts && fine) for (const g of [-1, 1]) for (let i = 0; i < 12; i++) plume(b, H, V3(g * hw * 0.85, hy - hh * 0.25, hz - hl * 0.1), V3(g, R(-0.1, 0.35), R(-0.7, 0)), V3(0, 1, g * 0.3), R(0.06, 0.1), 0.007, { rows: 3, curl: R(-0.8, 0.8), shape: "point", seed: R(), info: { part: "tuft" } });
  }
  if (sp === "duck" && !baby) {
    if (L.crest) { const k = L.crest === 2 ? 1 : 0.7; for (let i = 0; i < (fine ? 80 : 10); i++) { const y = R(-0.5, 1), a = R(TAU), q = Math.sqrt(1 - y * y), d = V3(Math.cos(a) * q, y, Math.sin(a) * q); plume(b, H, V3(0, hy + hh * 1.05, hz - hl * 0.45).addScaledVector(d, 0.022 * k), d, d.clone().add(V3(0.01, 0.3, 0.2)), 0.034 * k, 0.009, { rows: 2, curl: 0.5, seed: R(), info: { part: "crest" } }); } }
    if (L.caruncle) { const k = L.caruncleK; for (let i = 0; i < (fine ? 30 : 8); i++) { const g = i % 2 ? 1 : -1, t = R(), a = R(-0.6, 0.9); eggAt("caruncle", [g * hw * (0.9 - t * 0.25) * Math.cos(a * 0.6), hy + a * hh * 0.75, hz + hl * (0.15 + t * 0.75)], [0.007 * k + 0.002, 0.008 * k + 0.002, 0.009 * k + 0.002], MODE.skin, 5); } eggAt("caruncle", [0, s.bill[0] + 0.02, s.bill[1] + 0.005], [0.012 * k, 0.01 * k, 0.014 * k], MODE.skin, 6); }
  }
  if (sp === "goose" && !baby) { if (L.knob) eggAt("knob", [0, s.bill[0] + 0.022 + 0.008 * L.knobK, s.bill[1] + 0.006], [0.018 * L.knobK, 0.021 * L.knobK, 0.02 * L.knobK]); if (L.dewlap) eggAt("dewlap", [0, hy - hh * 1.15, hz + hl * 0.2], [0.014, 0.034, 0.036]); if (L.curly && fine) for (let i = 0; i < 46 * L.curly; i++) { const g = i % 2 ? 1 : -1, z = R(-0.3, 0.1), y = yc + R(0, 0.12), x = bodyX(y, z); plume(b, 0, V3(g * x, y, z), V3(g * 0.5, 0.25, -0.8), V3(g, 0.6, 0), R(0.14, 0.24), 0.012, { rows: 7, curl: R(1, 2.6), swirl: R(-2.5, 2.5), shape: "point", seed: R(), info: { part: "wing", i: 0.5, s: 0.5 } }); } }
  if (sp === "quail" && !baby && L.plume) for (let i = 0; i < 5; i++) plume(b, H, V3(0, hy + hh * 0.85, hz + hl * 0.25), V3((i - 2) * 0.05, 1, -0.05), V3(i % 2 ? 1 : -1, 0, 0.3), 0.085 * (L.plumeK || 1), 0.011, { rows: 6, curl: (i % 2 ? 1 : -1) * 2.5, shape: "pea", info: { part: "plume" } });
  if (sp === "guinea" && !baby) { const k = L.casqueK; loft(b, H, [[0, hy + hh * 0.75, hz + 0.004, 0.0165, 0.02], [0, hy + hh + 0.018 * k, hz - 0.006, 0.0115, 0.015], [0, hy + hh + 0.042 * k, hz - 0.021, 0.004, 0.005], [0, hy + hh + 0.047 * k, hz - 0.025, 0.001, 0.001]], MODE.horn, { part: "casque" }, 8); for (const g of [-1, 1]) eggAt("wattle", [g * (0.017 + 0.009 * L.wattleK), hy - hh * 0.55, hz + hl * 0.72], [0.0125 * L.wattleK, 0.009 * L.wattleK, 0.005], MODE.skin, 8, 0.6); }
  if (sp === "pheasant" && !baby) {
    if (L.wattle) for (const g of [-1, 1]) eggAt("wattle", [g * hw * 0.86, ey - 0.004, ez - 0.003], [0.008, male ? 0.026 : 0.014, male ? 0.027 : 0.016]);
    if (L.ear && fine) for (const g of [-1, 1]) for (let i = 0; i < 4; i++) plume(b, H, V3(g * hw * 0.55, hy + hh * 0.6, hz - hl * 0.4), V3(g * 0.35, 1, -0.9), V3(g, 0, 0.2), 0.036, 0.007, { rows: 2, shape: "point", info: { part: "ear" } });
    if (L.crest) for (let i = 0; i < (fine ? 34 : 7); i++) { const x = R(-0.02, 0.02); plume(b, H, V3(x, hy + hh * 0.8, hz + hl * R(-0.5, 0.35)), V3(x * 7, 0.45, -1), V3(x * 20, 1, 0), male ? R(0.1, 0.17) : 0.05, 0.0075, { rows: 4, curl: 0.95, shape: "point", seed: R(), info: { part: "crest" } }); }
  }
  if (sp === "turkey" && !baby) {
    const k = L.snoodK; if (art) stick(b, "snood", H, [0, hy, hz], [1, 1, 1], MODE.skin, { part: "wattle" }, 1, (p) => { if (p.y < 15) p.y = 15 + (p.y - 15) * k * (male ? 1 : 0.5); }); else loft(b, H, [[0, hy + hh * 0.5, hz + hl * 0.85, 0.008, 0.008], [0.008, hy + 0.012, hz + hl * 1.35, 0.008, 0.008], [0.016, hy - 0.05 * k, hz + hl * 1.5, 0.007, 0.007], [0.018, hy - 0.11 * k, hz + hl * 1.4, 0.003, 0.003]], MODE.skin, { part: "wattle" }, 7);
    for (let i = 0; i < (art ? 80 : fine ? 26 : 7); i++) { const t = art ? Math.pow(R(), 1.7) : R(), N = neckAt(0.35 + t * 0.6), a = R(-1.3, 1.3), q = (art ? R(0.003, 0.006) : 0.006) + 0.01 * (1 - t) * (male ? 1.3 : 0.7); const sink = art ? 0.86 : 1; eggAt(t < 0.45 ? "wattle" : "head", [Math.sin(a) * N[2] * sink, N[0], N[1] + Math.cos(a) * N[2] * sink], [q, q * 1.2, q], MODE.skin, 5, 0, t > 0.6 ? B.n3 : B.n2); }
    if (art) stick(b, "wattle", H, [0, hy - hh * 0.75, hz + hl * 0.42], [0.9, male ? 1.4 : 0.8, 1.15], MODE.skin, { part: "wattle" }); else eggAt("wattle", [0, hy - hh * 1.4, hz + hl * 0.5], [0.009, male ? 0.045 : 0.025, 0.018]);
    if (L.beard) for (let i = 0; i < 10; i++) plume(b, 0, V3(R(-0.012, 0.012), 0.68, 0.3), V3(R(-0.1, 0.1), -0.9, 0.35), V3(1, 0, 0.2), R(0.15, 0.22), 0.004, { rows: 4, curl: -0.6, shape: "point", info: { part: "beard" } });
  }
  if (sp === "peafowl" && !baby && L.crest) { const n = 11; for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * 2 - 1; plume(b, H, V3(0, hy + hh * 0.8, hz - hl * 0.15), V3(L.crestTall ? t * 0.05 : t * 0.1, 1, -0.1 - t * (L.crestTall ? 0.15 : 0.62)), V3(1, 0, 0), L.crestTall ? 0.125 : 0.085, 0.0115, { rows: 5, shape: "pea", info: { part: "peacrest" } }); } }

  // --- 6. legs ---
  const lg = s.leg, [hx, hY, hZ] = lg.hip, [kY, kZ] = lg.hock, [fY, fZ] = lg.foot, r = lg.r, joints = {};
  for (const S of ["L", "R"]) {
    const g = wingSign[S], th = B["thigh" + S], sn = B["shin" + S], ft = B["foot" + S], x = g * hx, xf = g * (hx - 0.005), sides = lod ? 5 : 8, thick = sp === "flamingo" ? 0.028 : baby ? 0.03 : sp === "quail" ? 0.04 : 0.068;
    joints[th] = [x, hY, hZ]; joints[sn] = [xf, kY, kZ]; joints[ft] = [xf, fY, fZ];
    const k0 = clamp(1 - 0.06 / (hY - kY)); loft(b, th, [[x, hY + 0.02, hZ, thick, thick * 1.3], [x, lerp(hY, kY, 0.35), lerp(hZ, kZ, 0.35), thick * 0.72, thick * 0.95], [xf, lerp(hY, kY, 0.35 + k0 * 0.5), lerp(hZ, kZ, 0.35 + k0 * 0.5), r * 1.5, r * 1.8], [xf, kY + 0.004, kZ, r * 1.25, r * 1.35]], fluff, { part: "thigh" }, sides);
    if (sp === "flamingo") eggAt("knee", [xf, kY, kZ], [r * 1.7, r * 2.1, r * 1.7], MODE.scale, 7, 0, sn);
    const fk = lg.toe / 0.1, shank = art ? [[0, 1.1, 1.15, 0.5], [0.04, 1.42, 1.6, 0.1], [0.12, 1.3, 1.5, 0], [0.24, 1.0, 1.22, 0.05], [0.5, 0.86, 1.08, 0.08], [0.76, 0.9, 1.08, 0.05], [0.93, 1.06, 1.16, 0], [1, 1.1, 1.15, 0]].map(([t, a, c, z]) => [xf, lerp(kY + 0.008, fY + 0.002, t), lerp(kZ, fZ, t) - r * z * 0.3, r * a, r * c]) : [[xf, kY + 0.006, kZ, r * 1.3, r * 1.35], [xf, kY - 0.014, kZ + 0.002, r * 1.05, r * 1.1], [xf, lerp(kY, fY, 0.55), lerp(kZ, fZ, 0.55), r * 0.9, r * 0.95], [xf, fY + 0.006, fZ, r * 1.15, r * 1.2]]; loft(b, sn, shank, MODE.scale, { part: "leg" }, art ? 11 : sides);
    if (art) { const kf = [fk, fk, fk], at = [xf, 0, fZ]; stick(b, lg.web ? "webfoot" : "foot", ft, at, kf, MODE.scale, { part: "leg" }, g); stick(b, "claws", ft, at, kf, MODE.horn, { part: "claw" }, g); if (L.toes5 && !baby) { stick(b, "toe5", ft, at, kf, MODE.scale, { part: "leg" }, g); stick(b, "claw5", ft, at, kf, MODE.horn, { part: "claw" }, g); } }
    const toes = [[0, 1], [0.52, 0.86], [-0.52, 0.86], [Math.PI - 0.2, 0.42]]; if (L.toes5 && !baby) toes.push([Math.PI - 0.95, 0.4]);
    const tips = [];
    if (!art) for (const [a, k] of toes) { const A = a * (g > 0 ? 1 : -1), l = lg.toe * k, dx = Math.sin(A), dz = Math.cos(A), P = (t, y, w) => [xf + dx * l * t, y, fZ + dz * l * t, w, w * 0.9]; tips.push([dx * l, dz * l]); loft(b, ft, [P(0, fY * 0.75, r * 0.95), P(0.3, fY * 0.85, r * 0.72), P(0.62, r * 0.62, r * 0.62), P(0.84, r * 0.6, r * 0.5)], MODE.scale, { part: "leg" }, lod ? 4 : 6); loft(b, ft, [P(0.82, r * 0.62, r * 0.4), P(0.95, r * 0.55, r * 0.26), P(1.06, 0.002, 0.0008)], MODE.horn, { part: "claw" }, 4); }
    if (lg.web && !art) { const base = b.n, up = V3(0, 1, 0); b.v(V3(xf, fY * 0.7, fZ), up, [0, 0, MODE.skin, 0], ft, { part: "leg", t: 0.5 }); for (const i of [2, 0, 1]) { const [dx, dz] = tips[i]; b.v(V3(xf + dx * 0.9, 0.005, fZ + dz * 0.9), up, [2, 2, MODE.skin, 0], ft, { part: "leg", t: 0.5 }); } b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
    if (chicken && male && !lod) loft(b, sn, [[xf - g * r * 0.4, lerp(kY, fY, 0.66), lerp(kZ, fZ, 0.66), r * 0.6, r * 0.6], [xf - g * r * 1.6, lerp(kY, fY, 0.6), lerp(kZ, fZ, 0.66) - 0.032, 0.001, 0.001]], MODE.horn, { part: "claw" }, 5);
    if (L.featherFeet && chicken && fine) for (let i = 0; i < 26; i++) { const t = R(), y = lerp(kY, 0.02, t), a = R(-0.5, 1.25); plume(b, t > 0.75 ? ft : sn, V3(xf + g * r * 0.6, y, lerp(kZ, fZ, t)), V3(g * Math.cos(a), R(-0.75, -0.15) * (1 - t * 0.8), Math.sin(a) * 0.8), V3(0, 1, 0.1), lerp(0.05, 0.11, t) * R(0.8, 1.2), 0.016, { rows: 3, curl: 0.5, seed: R(), mode: L.silkie ? MODE.down : MODE.plume, info: { part: "footfeather" } }); }
  }

  // --- 7. where each bone turns ---
  const J = []; J[0] = [0, hY + 0.02, hZ]; for (let i = 0; i < 4; i++) { const N = neckAt(i / 4); J[1 + i] = [0, N[0], N[1]]; }
  J[B.head] = [0, hy - hh * 0.45, hz - hl * 0.35]; J[B.jaw] = [0, hy - hh * 0.2, hz + hl * 0.35]; J[B.wingL] = piv[B.wingL]; J[B.wingR] = piv[B.wingR]; J[B.tail] = [0, T[0], T[1] + 0.07]; J[B.lid] = [0, ey + eyeR, ez]; for (const k in joints) J[k] = joints[k];
  const beakTip = s.beak ? [s.beak[0] - 0.01, s.beak[1] + s.beak[4]] : s.bill ? [s.bill[0], s.bill[1] + s.bill[4]] : [hy - 0.09, hz + 0.11];
  return { b, spec: s, joints: J, parent: PARENT, beakTip, show, top: C.top, back: [Math.max(...s.balls.map((q) => q[0] + q[3])), s.balls[0][1]], headTop: [hy + hh, hz], fanRoot: [T[0], T[1]] };
}

// The peacock's train and the turkey's fan: every feather knows where it goes when folded AND when spread
export function buildShow(sh, root) {
  const b = new Builder(), fold = [], foldN = [], R = seeded(77), train = sh.kind === "train";
  const grow = (i, n, open) => {
    const t = (i / (n - 1)) * 2 - 1, layer = train ? i % 6 : 0, len = sh.len * (train ? [1, 0.9, 0.78, 0.66, 0.5, 0.34][layer] : 1), a = t * sh.spread, w = sh.wid * (train ? lerp(1, 0.65, layer / 5) : 1), c = new Builder();
    if (open) { const tilt = sh.tilt - layer * 0.02, up = V3(Math.sin(a), Math.cos(a) * Math.sin(tilt), -Math.cos(a) * Math.cos(tilt)), face = V3(0, Math.cos(tilt) * 0.9, Math.sin(tilt)).addScaledVector(up, 0); plume(c, 0, V3(Math.sin(a) * 0.05, root[0] + 0.02, root[1] + 0.02 + layer * 0.006), up, face, len, w, { rows: train ? 8 : 5, curl: -0.16, shape: train ? "pea" : "round", mode: train ? MODE.pea : MODE.plume, seed: (i * 0.37) % 1, info: { part: train ? "train" : "fan", i: layer } }); }
    else { const d = V3(t * (train ? 0.2 : 0.16), train ? -0.3 : -0.34, -1), f = V3(t * 0.9, 1, 0.2 + layer * 0.02); plume(c, 0, V3(t * 0.06, root[0] + 0.035 - Math.abs(t) * 0.05 - layer * -0.004, root[1] + 0.05), d, f, len * (train ? 1 : 0.85), w * 0.8, { rows: train ? 8 : 5, curl: train ? 0.12 : 0.1, shape: train ? "pea" : "round" }); }
    return c;
  };
  for (let i = 0; i < sh.n; i++) { const o = grow(i, sh.n, true), f = grow(i, sh.n, false), off = b.n; b.pos.push(...o.pos); b.nor.push(...o.nor); b.F.push(...o.F); b.si.push(...o.si); b.sw.push(...o.sw); b.info.push(...o.info); for (const k of o.idx) b.idx.push(k + off); fold.push(...f.pos); foldN.push(...f.nor); }
  void R; return { b, fold, foldN };
}
