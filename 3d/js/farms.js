/*
  ================================================================
   farms.js — BIRD HOUSES, FENCES, FEEDERS
  ================================================================
  Everything that belongs to one of your four bird farms. HOUSES says how
  big each house is. Change the numbers and the whole house changes,
  inside and out, and the birds still find their perches.
*/
import * as THREE from "../lib/three.module.js";
import { U, YARD_W, YARD_H, FARM_SPOTS, TAU, lerp, clamp, heightAt, seeded } from "./world.js";
import { Kit, materials, addPlace, V3 } from "./kit.js";
import { shell, ramp, put } from "./carpenter.js";
import { shared } from "./land.js";

// ---------- From game.js's measuring units to the 3D world, and back ----------
export const toX = (id, gx) => FARM_SPOTS[id].x + gx / U - YARD_W / 2;
export const toZ = (id, gy) => FARM_SPOTS[id].z + gy / U - YARD_H / 2;
export const toGX = (id, x) => (x - FARM_SPOTS[id].x + YARD_W / 2) * U;
export const toGY = (id, z) => (z - FARM_SPOTS[id].z + YARD_H / 2) * U;
export const inFarm = (id, x, z, pad = 0) => Math.abs(x - FARM_SPOTS[id].x) < YARD_W / 2 + pad && Math.abs(z - FARM_SPOTS[id].z) < YARD_H / 2 + pad;

// w: wide, d: deep, fh: floor height, wh: wall height, rise: roof height (all in meters)
export const HOUSES = {
  backyard: [null, { w: 5.4, d: 4.8, fh: 0.45, wh: 2.2, rise: 1.5 }, { w: 7.4, d: 5.8, fh: 0.5, wh: 2.4, rise: 2.1 }, { w: 10, d: 7.2, fh: 0.6, wh: 2.9, rise: 2.9 }],
  pond: [null, { w: 5.6, d: 5, fh: 0.3, wh: 2.2, rise: 2 }, { w: 6.6, d: 5.6, fh: 0.35, wh: 2.3, rise: 2.4 }, { w: 8, d: 6.4, fh: 0.4, wh: 2.7, rise: 2.8 }],
  meadow: [null, { w: 7, d: 5.4, fh: 0.3, wh: 2.3, rise: 1.5 }, { w: 9, d: 6.6, fh: 0.35, wh: 2.7, rise: 2.9 }, { w: 11, d: 7.4, fh: 0.4, wh: 3.1, rise: 3 }],
  lagoon: [null, { w: 6.4, d: 6, fh: 0.4, wh: 2.5, rise: 2.4 }, { w: 7.8, d: 6.8, fh: 0.45, wh: 2.6, rise: 2.8 }, { w: 9.2, d: 7.6, fh: 0.5, wh: 3, rise: 3.3 }],
};
const STYLE = {
  backyard: [null, { wallColor: "#a8442f", trim: "#f2ead8", roofColor: "#6f5f58", shutters: "#f2ead8" }, { wallColor: "#f4f0e6", trim: "#ffffff", roofColor: "#4f7a5e", shutters: "#3f6a52" }, { wallColor: "#efd9a8", trim: "#fff8e6", roofColor: "#8a3f58", cap: "#e6b23a", shutters: "#a84a68" }],
  pond: [null, { wallColor: "#7fb0c6", roof: "thatch", roofColor: "#e8d8b4" }, { wallColor: "#a8d0dc", roof: "thatch", roofColor: "#e8d8b4", shutters: "#3f7a96" }, { wall: "stone", wallColor: "#d8dde0", roofColor: "#4a78a8", cap: "#e6b23a", shutters: "#3a6a98" }],
  meadow: [null, { wallColor: "#c99a64", trim: "#8a6238", roofColor: "#8a7a5e", wire: true }, { wallColor: "#9c3226", trim: "#f6f1e6", roofColor: "#5c5754", ridge: "z" }, { wallColor: "#dce8dc", trim: "#ffffff", roofColor: "#5e8a78", cap: "#e6b23a", wire: true }],
  lagoon: [null, { wallColor: "#d6bb7c", trim: "#9a7638", roof: "thatch", roofColor: "#f0dcae", open: "r" }, { wallColor: "#c9a264", trim: "#7a5228", roof: "thatch", roofColor: "#f0dcae", open: "r" }, { wallColor: "#f4e6d2", trim: "#e6b23a", roof: "thatch", roofColor: "#f6e4b8", open: "r" }],
};
export const DOOR_W = 1.15, DOOR_H = 1.95;
export const doorX = (H) => -H.w * 0.16;

// Where the nests, perches and the incubator go inside. hooks.js uses this so the birds sit in the right places.
export function inside(id, tier, nests, need) {
  const H = HOUSES[id][tier], { w, d, fh } = H, out = { nests: [], slots: [], bars: [], H };
  const nw = 0.52, gap = 0.05, total = nests * (nw + gap), x0 = -w / 2 + 0.3; for (let i = 0; i < nests; i++) out.nests.push({ x: x0 + total * 0 + (i + 0.5) * (nw + gap), y: fh + 0.55, z: -d + 0.38, w: nw });
  const perch = id === "backyard" || id === "meadow", R = seeded(5), space = id === "meadow" ? 0.42 : 0.36, zA = -d + 0.95, zB = -0.5;
  if (perch) { const per = Math.floor((zB - zA) / space) + 1, n = Math.max(2, Math.ceil(need / per)); for (let i = 0; i < n; i++) { const x = w / 2 - 0.35 - (n - 1 - i) * 0.33, y = fh + 0.4 + i * 0.3; out.bars.push({ x, y, zA: zA - 0.15, zB: zB + 0.15 }); for (let j = 0; j < per; j++) out.slots.push({ x, y: y + 0.03, z: zA + j * space + (i % 2) * space * 0.4 }); } out.slots.sort((a, b) => Math.abs(a.z + d / 2) - Math.abs(b.z + d / 2)); }
  else { const a = id === "lagoon" ? 0.72 : 0.5, cols = Math.floor((w - 1.1) / a), rows = Math.ceil(need / cols); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) out.slots.push({ x: w / 2 - 0.45 - i * a + (R() - 0.5) * 0.15, y: fh + 0.05, z: -d + 1.05 + j * Math.min(a, (d - 1.7) / rows) + (R() - 0.5) * 0.12, yaw: R() * TAU }); }
  out.incubator = { x: -w / 2 + 0.5, y: fh + 0.72, z: -0.62 };
  out.lamp = { x: 0, y: fh + H.wh - 0.15, z: -d / 2 };
  return out;
}

export function buildHouse(scene, id, tier, nests, need) {
  const H = HOUSES[id][tier], st = STYLE[id][tier], k = new Kit(), { w, d, fh, wh, rise } = H, dx = doorX(H), N = inside(id, tier, nests, need), gold = tier === 3, trim = st.trim || "#f6f2e8";
  const win = (side, at, W = 0.8) => ({ side, at, w: W, h: st.wire ? 1.2 : 0.8, y: st.wire ? 0.75 : 1.05 });
  const windows = [win("f", w * 0.27, st.wire ? w * 0.34 : 0.8), win("l", -d * 0.18), win("b", w * 0.22)]; if (!(st.open || "").includes("r")) windows.push(win("r", 0, st.wire ? d * 0.5 : 0.8)); if (tier > 1) windows.push(win("f", -w * 0.38, 0.7));
  const S = shell(k, Object.assign({}, H, st, { floorColor: "#c4a577", windows, doors: [{ side: "f", at: dx, w: DOOR_W, h: DOOR_H }] }));
  const len = ramp(k, S, dx, 1.1, fh);
  // straw on the floor
  k.box("straw", w - 0.3, 0.035, d - 0.3, 0, fh, -d / 2, { color: "#f2dca0", scale: 0.45 });
  // nest boxes, filled with straw
  const n0 = N.nests[0], n1 = N.nests[N.nests.length - 1], nz = -d + 0.36, NC = gold ? "#e6b23a" : "#b9885a", L = n1.x - n0.x + 0.58, mx = (n0.x + n1.x) / 2;
  k.box("wood", L, 0.05, 0.62, mx, n0.y - 0.13, nz, { color: NC, flat: true }); k.box("wood", L, 0.05, 0.66, mx, n0.y + 0.5, nz, { color: NC, flat: true, rx: 0 }); k.box("wood", L, 0.14, 0.04, mx, n0.y - 0.1, nz + 0.3, { color: NC, flat: true });
  N.nests.forEach((q, i) => { k.box("wood", 0.04, 0.6, 0.6, q.x - 0.285, n0.y - 0.1, nz, { color: NC }); if (i === N.nests.length - 1) k.box("wood", 0.04, 0.6, 0.6, q.x + 0.285, n0.y - 0.1, nz, { color: NC }); k.add("straw", new THREE.TorusGeometry(0.17, 0.065, 7, 16).rotateX(Math.PI / 2), { color: "#f2d890", x: q.x, y: q.y - 0.04, z: q.z }); k.cyl("straw", 0.2, 0.2, 0.03, q.x, q.y - 0.085, q.z, { color: "#dcbf74" }); });
  for (const x of [n0.x - 0.25, n1.x + 0.25]) k.box("wood", 0.07, n0.y - fh - 0.1, 0.07, x, fh, nz + 0.24, { color: NC });
  S.walls.push({ x0: n0.x - 0.3, x1: n1.x + 0.3, z0: -d, z1: -d + 0.68, y0: fh - 0.3, y1: n0.y + 0.5 });
  // perches
  if (N.bars.length) {
    for (const b of N.bars) k.add("wood", new THREE.CylinderGeometry(0.03, 0.03, b.zB - b.zA, 8).rotateX(Math.PI / 2), { color: gold ? "#e6b23a" : "#a8774a", x: b.x, y: b.y, z: (b.zA + b.zB) / 2 });
    const a = N.bars[0], b = N.bars[N.bars.length - 1], ang = Math.atan2(b.y - a.y, b.x - a.x), l = Math.hypot(b.y - a.y, b.x - a.x) + 0.3; for (const z of [a.zA + 0.1, (a.zA + a.zB) / 2, a.zB - 0.1]) { k.box("wood", l, 0.07, 0.05, (a.x + b.x) / 2, (a.y + b.y) / 2 - 0.05, z, { color: "#8a6238", rz: ang }); k.box("wood", 0.06, b.y - fh, 0.06, b.x, fh, z, { color: "#8a6238" }); k.box("wood", 0.06, a.y - fh, 0.06, a.x, fh, z, { color: "#8a6238" }); }
    S.walls.push({ x0: a.x - 0.1, x1: w / 2, z0: a.zA, z1: a.zB, y0: fh - 0.3, y1: fh + 0.9 });
  }
  // the incubator's table
  const q = N.incubator; k.box("wood", 0.72, 0.05, 0.62, q.x, q.y - 0.05, q.z, { color: "#b58a5a", flat: true }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box("wood", 0.05, q.y - fh - 0.05, 0.05, q.x + a * 0.31, fh, q.z + b * 0.26, { color: "#8a6238" }); S.walls.push({ x0: q.x - 0.36, x1: q.x + 0.36, z0: q.z - 0.31, z1: q.z + 0.31, y0: fh - 0.3, y1: q.y + 0.4 });
  // rafters and a lantern
  for (let i = -1; i <= 1; i++) k.box("beam", st.ridge === "z" ? w : 0.1, 0.12, st.ridge === "z" ? 0.1 : d, st.ridge === "z" ? 0 : i * w * 0.3, fh + wh - 0.06, -d / 2 + (st.ridge === "z" ? i * d * 0.3 : 0), { color: "#9a7248" });
  const l = N.lamp; k.cyl("lampTop", 0.008, 0.008, 0.3, l.x, l.y, l.z, { color: "#333333", sides: 4 }); k.cyl("lamp", 0.075, 0.075, 0.17, l.x, l.y - 0.2, l.z, { color: "#ffe2a8" }); k.cyl("lampTop", 0.1, 0.02, 0.07, l.x, l.y - 0.03, l.z, { color: "#3a3a38" }); k.cyl("lampTop", 0.09, 0.09, 0.03, l.x, l.y - 0.23, l.z, { color: "#3a3a38" });
  // a porch lantern by the door, and a sign
  k.cyl("glow", 0.055, 0.055, 0.14, dx + 0.82, fh + 1.55, 0.1, { color: "#ffe2a8" }); k.cyl("metal", 0.075, 0.02, 0.06, dx + 0.82, fh + 1.69, 0.1, { color: "#3a3a38" });
  // the fancier houses
  const T = S.peak;
  if (tier >= 2 && id !== "lagoon") {        // a little tower on the roof with a weathervane
    const c = [0, T - 0.15, -d / 2]; k.box("wood", 0.95, 0.95, 0.95, c[0], c[1], c[2], { color: st.wallColor, flat: true }); for (const s of [[0, 0.49, 0], [0.49, 0, 1], [0, -0.49, 0], [-0.49, 0, 1]]) k.box("glow", s[2] ? 0.02 : 0.4, 0.42, s[2] ? 0.4 : 0.02, c[0] + s[0], c[1] + 0.35, c[2] + s[1], { color: "#ffe9c0" });
    k.add(st.roof === "thatch" ? "thatch" : "shingle", new THREE.ConeGeometry(0.88, 0.8, 4).rotateY(Math.PI / 4), { color: st.roofColor, y: c[1] + 1.35, z: c[2] }); k.cyl("metal", 0.015, 0.015, 0.7, 0, c[1] + 1.6, c[2], { color: "#333" }); k.box("gold", 0.5, 0.03, 0.03, 0, c[1] + 2.1, c[2], { color: "#e6b23a" }); k.ball("gold", 0.11, 0.05, c[1] + 2.3, c[2], { color: "#e6b23a", sy: 0.8, sx: 1.3, sz: 0.4 }); k.ball("gold", 0.055, 0.19, c[1] + 2.4, c[2], { color: "#e6b23a", sz: 0.6 }); k.add("gold", new THREE.ConeGeometry(0.09, 0.2, 5).rotateZ(0.9), { color: "#e6b23a", x: -0.13, y: c[1] + 2.38, z: c[2] });
  }
  if (tier === 2) for (const x of [w * 0.27]) { k.box("wood", 1, 0.2, 0.24, x, fh + 0.72, 0.14, { color: "#8a5a36", flat: true }); for (let i = 0; i < 9; i++) { const p = ["#e8556a", "#f2c14e", "#ffffff", "#b46ad8"][i % 4]; k.ball("plain", 0.065, x - 0.42 + i * 0.105, fh + 0.98 + (i % 3) * 0.03, 0.16 + (i % 2) * 0.05, { color: p, sides: 7, rows: 5 }); k.ball("plain", 0.06, x - 0.4 + i * 0.1, fh + 0.91, 0.14, { color: "#4e7a34", sides: 6, rows: 4 }); } }
  if (gold) {                                // round towers with pointy roofs on the corners of the palace
    for (const g of [-1, 1]) { const X = g * (w / 2 + 0.25), Z = 0.1, h = fh + wh + 1.1; k.cyl(st.wall || "wood", 0.75, 0.75, h + 0.9, X, -0.9, Z, { color: st.wallColor, sides: 18 }); k.cyl("plain", 0.84, 0.84, 0.14, X, h - 0.1, Z, { color: trim, sides: 18 }); k.cyl(st.roof === "thatch" ? "thatch" : "shingle", 1.02, 0.02, 1.75, X, h + 0.03, Z, { color: st.roofColor, sides: 18 }); k.ball("gold", 0.12, X, h + 1.85, Z, { color: "#e6b23a" }); k.cyl("gold", 0.02, 0.02, 0.5, X, h + 1.9, Z, { color: "#e6b23a", sides: 5 }); k.box("cloth", 0.45, 0.24, 0.01, X + 0.23, h + 2.12, Z, { color: { backyard: "#c8452d", pond: "#4aa8e0", meadow: "#e0533d", lagoon: "#f2a33a" }[id] }); for (const a of [0.5, 1.57, 2.6]) k.box("glow", 0.26, 0.5, 0.04, X + Math.cos(a) * 0.75, h - 1, Z + Math.sin(a) * 0.75, { color: "#ffe9c0", ry: -a + Math.PI / 2 }); S.walls.push({ x0: X - 0.7, x1: X + 0.7, z0: Z - 0.7, z1: Z + 0.7, y0: -1, y1: h }); }
    k.box("gold", DOOR_W + 0.5, 0.1, 0.1, dx, fh + DOOR_H + 0.12, 0.04, { color: "#e6b23a" });
  }
  const X = toX(id, PLACES[id].coop.x), Z = toZ(id, PLACES[id].coop.y), B = put(scene, k, S, X, Z); B.N = N; B.H = H; B.rampLen = len; B.doorX = dx;
  // the chicken-sized door that closes at night slides across the doorway
  const dk = new Kit(); dk.box("wood", DOOR_W - 0.04, DOOR_H - 0.04, 0.06, 0, 0, 0, { color: st.shutters || "#8a5a36" }); dk.box("plain", DOOR_W - 0.1, 0.1, 0.02, 0, 0.35, 0.04, { color: trim }); dk.box("plain", DOOR_W - 0.1, 0.1, 0.02, 0, 1.45, 0.04, { color: trim }); dk.box("plain", 0.1, 1.45, 0.02, 0, 0.9, 0.04, { color: trim, rz: 0.68 }); dk.ball("metal", 0.035, 0.42, 0.95, 0.06, { color: "#333" });
  const hinge = new THREE.Group(), leaf = dk.glue(); leaf.position.x = DOOR_W / 2; hinge.add(leaf); hinge.position.set(dx - DOOR_W / 2, fh + 0.02, 0.04); B.obj.add(hinge); B.door = hinge;
  const dw = B.at(dx, fh, 0); B.doorWall = { x0: dw.x - DOOR_W / 2, x1: dw.x + DOOR_W / 2, z0: dw.z - 0.13, z1: dw.z, y0: dw.y - 0.3, y1: dw.y + DOOR_H, off: true }; B.place.walls.push(B.doorWall);
  return B;
}

// ================================================================
//  WHERE THINGS GO IN EACH YARD (in game.js units: 50 = one meter)
// ================================================================
const W = YARD_W * U, HH = YARD_H * U;
export const PLACES = {
  backyard: { coop: { x: W * 0.2, y: HH * 0.36 }, feeder: { x: W * 0.57, y: HH * 0.74 }, waterer: { x: W * 0.79, y: HH * 0.64 }, tree: { x: W * 0.93, y: HH * 0.08, kind: "oak" }, dust: { x: W * 0.8, y: HH * 0.26 }, fountain: { x: W * 0.47, y: HH * 0.3 } },
  pond: { coop: { x: W * 0.17, y: HH * 0.34 }, feeder: { x: W * 0.2, y: HH * 0.8 }, water: { x: W * 0.61, y: HH * 0.57, rx: W * 0.285, ry: HH * 0.27 }, tree: { x: W * 0.95, y: HH * 0.06, kind: "willow" } },
  meadow: { coop: { x: W * 0.2, y: HH * 0.36 }, feeder: { x: W * 0.55, y: HH * 0.76 }, waterer: { x: W * 0.77, y: HH * 0.66 }, tree: { x: W * 0.92, y: HH * 0.1, kind: "apple" }, dust: { x: W * 0.6, y: HH * 0.3 } },
  lagoon: { coop: { x: W * 0.19, y: HH * 0.34 }, feeder: { x: W * 0.22, y: HH * 0.8 }, water: { x: W * 0.62, y: HH * 0.56, rx: W * 0.295, ry: HH * 0.26 }, tree: { x: W * 0.94, y: HH * 0.2, kind: "palm" }, tree2: { x: W * 0.36, y: HH * 0.05, kind: "palm" } },
};
// Openings in each fence: which side, and how far along it (in meters from the middle)
export const GATES = { backyard: [["s", 0], ["w", 3], ["e", 4]], pond: [["e", 0]], meadow: [["s", -2], ["n", 0]], lagoon: [["w", -4], ["e", -4]] };

export function buildFence(scene, id) {
  const f = FARM_SPOTS[id], k = new Kit(), walls = [], beach = id === "lagoon", white = id === "meadow", color = beach ? "#d8bf8a" : white ? "#f4f1e8" : "#a98a66", hw = YARD_W / 2 + 0.6, hh = YARD_H / 2 + 0.6, G = 1.7;
  for (const [side, L] of [["n", hw], ["s", hw], ["w", hh], ["e", hh]]) {
    const along = side === "n" || side === "s", pt = (a) => (along ? [f.x + a, f.z + (side === "n" ? -hh : hh)] : [f.x + (side === "w" ? -hw : hw), f.z + a]), gates = GATES[id].filter((g) => g[0] === side).map((g) => g[1]).sort((a, b) => a - b);
    const runs = []; let s = -L; for (const g of gates) { runs.push([s, g - G]); s = g + G; } runs.push([s, L]);
    for (const [a, b] of runs) {
      const n = Math.max(1, Math.round((b - a) / 2.3)), P = []; for (let i = 0; i <= n; i++) { const t = lerp(a, b, i / n), [x, z] = pt(t); P.push([x, heightAt(x, z), z]); }
      P.forEach(([x, y, z], i) => { const end = i === 0 || i === n; k.cyl(beach ? "wood" : "wood", 0.075, 0.065, end ? 1.35 : 1.2, x, y - 0.12, z, { color, sides: 7 }); if (white || end) k.ball("wood", 0.08, x, y + (end ? 1.25 : 1.1), z, { color, sides: 7, rows: 5 }); });
      for (let i = 0; i < n; i++) for (const h of beach ? [0.85] : [0.38, 0.72, 1.02]) { const A = P[i], B = P[i + 1]; if (beach) k.tube("straw", [[A[0], A[1] + h + 0.15, A[2]], [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + h - 0.06, (A[2] + B[2]) / 2], [B[0], B[1] + h + 0.15, B[2]]], 0.028, { color: "#e8d6a8", sides: 5 }); else { const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], l = Math.hypot(dx, dz); k.box("wood", along ? l : 0.05, 0.11, along ? 0.05 : l, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + h, (A[2] + B[2]) / 2, { color, flat: along, [along ? "rz" : "rx"]: along ? Math.atan2(dy, dx) : -Math.atan2(dy, dz) }); } }
      const [x0, z0] = pt(a), [x1, z1] = pt(b); walls.push({ x0: Math.min(x0, x1) - 0.06, x1: Math.max(x0, x1) + 0.06, z0: Math.min(z0, z1) - 0.06, z1: Math.max(z0, z1) + 0.06, y0: f.y - 3, y1: f.y + 1.05 });
    }
    for (const g of gates) {          // an arch over each gate
      const [ax, az] = pt(g - G), [bx, bz] = pt(g + G), y = heightAt((ax + bx) / 2, (az + bz) / 2); for (const [x, z] of [[ax, az], [bx, bz]]) k.cyl("wood", 0.1, 0.09, 2.7, x, y - 0.1, z, { color, sides: 8 }); k.box("wood", along ? G * 2 + 0.7 : 0.14, 0.14, along ? 0.14 : G * 2 + 0.7, (ax + bx) / 2, y + 2.55, (az + bz) / 2, { color, flat: along });
      if (!beach) k.tube("wood", Array.from({ length: 9 }, (_, i) => { const t = i / 8, q = lerp(-G, G, t), [x, z] = pt(g + q); return [x, y + 2.7 + Math.sin(t * Math.PI) * 0.35, z]; }), 0.045, { color });
    }
  }
  const obj = k.glue(); scene.add(obj); addPlace(f.x, f.z, Math.max(hw, hh) + 1, walls, []); return obj;
}
// A locked farm has a board across each gate. Tap it to open the map.
export function buildLock(scene, id, draw) {
  const f = FARM_SPOTS[id], grp = new THREE.Group(), walls = [], hw = YARD_W / 2 + 0.6, hh = YARD_H / 2 + 0.6;
  for (const [side, g] of GATES[id]) {
    const along = side === "n" || side === "s", x = along ? f.x + g : f.x + (side === "w" ? -hw : hw), z = along ? f.z + (side === "n" ? -hh : hh) : f.z + g, y = heightAt(x, z), k = new Kit();
    for (const h of [0.35, 0.75]) k.box("wood", 3.3, 0.14, 0.05, 0, h, 0, { color: "#c9a06a", flat: true }); k.box("wood", 3.3, 0.12, 0.05, 0, 0.62, 0.03, { color: "#b58a5a", rz: 0.16, flat: true });
    const o = k.glue(), sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.85), new THREE.MeshStandardMaterial({ map: draw(id), roughness: 0.9 })); o.position.set(x, y, z); o.rotation.y = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[side]; sign.position.set(0, 1.35, 0.09); o.add(sign); const bk = new Kit(); bk.box("wood", 1.84, 0.98, 0.06, 0, 0.86, 0.04, { color: "#8a6238", flat: true }); o.add(bk.glue()); grp.add(o);
    walls.push({ x0: x - (along ? 1.7 : 0.1), x1: x + (along ? 1.7 : 0.1), z0: z - (along ? 0.1 : 1.7), z1: z + (along ? 0.1 : 1.7), y0: y - 1, y1: y + 1.2 }); o.userData.tap = { kind: "lock", id };
  }
  scene.add(grp); const p = addPlace(f.x, f.z, Math.max(hw, hh) + 1, walls, []); return { obj: grp, place: p };
}

// ---------- Feeder, waterer, fountain ----------
export function buildFeeder() {
  const k = new Kit(), pan = [[0, 0.03], [0.44, 0.03], [0.47, 0.15], [0.45, 0.15], [0.42, 0.06], [0, 0.06]]; k.lathe("metal", pan, { color: "#c6ccd0", sides: 24 }); k.cyl("metal", 0.27, 0.27, 0.72, 0, 0.16, 0, { color: "#d3d8da", sides: 24 }); for (const y of [0.3, 0.52, 0.74]) k.cyl("metal", 0.278, 0.278, 0.03, 0, y, 0, { color: "#aab2b6", sides: 24 }); k.cyl("metal", 0.34, 0.03, 0.2, 0, 0.89, 0, { color: "#b8402e", sides: 24 }); k.ball("metal", 0.045, 0, 1.1, 0, { color: "#8a8f92" }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.box("metal", 0.03, 0.12, 0.1, Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3, { color: "#aab2b6", ry: -a }); }
  const g = k.glue(), f = new Kit(); f.lathe("straw", [[0, 0.1], [0.3, 0.085], [0.43, 0.06]], { color: "#e0b45c", sides: 24 }); g.fill = f.glue(false); g.add(g.fill); return g;
}
export function buildWaterer() {
  const k = new Kit(); k.lathe("smooth", [[0, 0.03], [0.4, 0.03], [0.43, 0.13], [0.41, 0.13], [0.37, 0.06], [0, 0.06]], { color: "#c23a2e", sides: 24 }); k.cyl("smooth", 0.1, 0.1, 0.1, 0, 0.05, 0, { color: "#c23a2e" }); k.lathe("glass", [[0.27, 0.14], [0.28, 0.5], [0.24, 0.62], [0.12, 0.7], [0, 0.72]], { sides: 24 }); k.cyl("smooth", 0.29, 0.29, 0.05, 0, 0.12, 0, { color: "#c23a2e", sides: 24 }); k.add("metal", new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI), { color: "#888", y: 0.7 });
  const g = k.glue(), f = new Kit(); f.cyl("water", 0.255, 0.255, 0.5, 0, 0, 0, { sides: 24 }); g.fill = f.glue(false); g.fill.position.y = 0.15; g.add(g.fill); const r = new Kit(); r.lathe("water", [[0.28, 0.1], [0.4, 0.1]], { sides: 24 }); g.ring = r.glue(false); g.add(g.ring); return g;
}
export function buildFountain() {
  const k = new Kit(); k.lathe("stone", [[1.25, -0.2], [1.3, 0.4], [1.38, 0.46], [1.38, 0.52], [1.15, 0.52], [1.12, 0.2], [0, 0.2]], { color: "#e8e2d6", sides: 32 }); k.lathe("stone", [[0.3, 0.2], [0.16, 0.5], [0.14, 1], [0.62, 1.2], [0.68, 1.28], [0.6, 1.26], [0.1, 1.16]], { color: "#f2ece0", sides: 24 }); k.lathe("gold", [[0.08, 1.16], [0.06, 1.5], [0.3, 1.64], [0.33, 1.7], [0.04, 1.64], [0.05, 1.8], [0, 1.9]], { color: "#e6b23a", sides: 20 }); k.cyl("water", 1.14, 1.14, 0.02, 0, 0.4, 0, { sides: 32 }); k.cyl("water", 0.6, 0.6, 0.02, 0, 1.23, 0, { sides: 24 }); k.lathe("water", [[0.66, 1.26], [0.78, 1.1], [0.86, 0.8], [0.9, 0.42]], { sides: 24 }); return k.glue();
}
// The windmill up in the meadow
export function buildWindmill(scene, x, z) {
  const k = new Kit(), y = heightAt(x, z); k.cyl("stone", 2.5, 1.55, 7.4, 0, -0.6, 0, { color: "#e6e0d2", sides: 10 }); k.cyl("wood", 1.75, 1.75, 0.3, 0, 6.75, 0, { color: "#8a6238", sides: 10 }); k.cyl("shingle", 1.85, 0.05, 1.9, 0, 7, 0, { color: "#8a4a3a", sides: 10 }); k.box("wood", 1.1, 2, 0.15, 0, 0, 2.25, { color: "#7a5230" }); for (const [a, b] of [[0, 3.4], [0.9, 2.4], [-0.8, 4.6]]) k.box("glow", 0.5, 0.7, 0.08, Math.sin(a) * (2.35 - b * 0.12), b, Math.cos(a) * (2.35 - b * 0.12), { color: "#ffe9c0", ry: a });
  const g = k.glue(); g.position.set(x, y, z); const s = new Kit(); s.cyl("wood", 0.16, 0.16, 0.9, 0, 0, 0, { rx: Math.PI / 2, color: "#5a4028" }); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), n = Math.sin(a); s.box("wood", 0.12, 4.6, 0.1, -n * 2.3, c * 2.3, 0.35, { color: "#6a4a2c", rz: a }); const p = (u, v) => [c * u - n * v, n * u + c * v, 0.38]; s.poly("cloth", [p(0.08, 0.7), p(1, 0.7), p(1, 4.5), p(0.08, 4.5)], { color: "#f4ecd8" }); for (let j = 0; j < 6; j++) { const q = p(0.54, 0.8 + j * 0.72); s.box("wood", 1, 0.04, 0.04, q[0], q[1], 0.4, { color: "#8a6238", rz: a }); } }
  const sails = s.glue(); sails.position.set(0, 6.2, 2); g.add(sails); scene.add(g); addPlace(x, z, 3, [{ x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2, y0: y - 1, y1: y + 7 }]); const rags = new Kit(); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), n = Math.sin(a), p = (u, v) => [c * u - n * v, n * u + c * v, 0.38]; rags.box("wood", 0.12, 4.6 - (i % 2) * 1.6, 0.1, -n * 2.3, c * 2.3, 0.35, { color: "#7a6a58", rz: a }); rags.poly("cloth", [p(0.08, 0.9), p(0.9, 1.1), p(0.5, 2 + i * 0.4), p(0.08, 2.4)], { color: "#b8ae98" }); } const old = rags.glue(); old.position.copy(sails.position); g.add(old); old.visible = false; g.torn = (on) => { sails.visible = !on; old.visible = on; old.rotation.z = 0.3; }; g.tick = (dt) => { if (!g.still) sails.rotation.z += dt * (0.35 + shared.uWind.value * 0.25); }; return g;
}
export { clamp, materials, V3 };
