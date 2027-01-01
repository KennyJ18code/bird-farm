/*
  ================================================================
   carpenter.js — HOW TO BUILD A BUILDING
  ================================================================
  shell() builds the outside of any building: a floor, four walls with
  holes for doors and windows, and a roof. The chicken coop, the barns,
  and your own house all start from it.

  Every building is made with its front door facing SOUTH (+z), and the
  middle of its front wall at (0, 0). put() then sets it on the land,
  and can turn it a quarter turn at a time.
*/
import * as THREE from "../lib/three.module.js";
import { Kit, addPlace, solidPlaces, V3 } from "./kit.js";
import { clamp, lerp, heightAt } from "./world.js";

/*  o = { w, d: how wide and deep      fh: floor height    wh: wall height   rise: how tall the roof is
          wall, wallColor, trim, roof, roofColor      ridge: "x" (roof line runs left-right) or "z" (front to back)
          doors / windows: [{ side: "f" front "b" back "l" left "r" right, at, w, h, y }] }                        */
export function shell(k, o) {
  const S = { walls: [], floors: [], o }, { w, d, fh, wh, rise } = o, t = o.thick || 0.13, trim = o.trim || "#f3eee2", WM = o.wall || "wood", WC = o.wallColor, top = fh + wh, over = o.over || 0.45;
  const box = (x0, x1, z0, z1, y0, y1) => S.walls.push({ x0, x1, z0, z1, y0, y1 });
  // the floor, sitting on a stone base
  k.box(o.base || "stone", w + 0.16, fh - 0.06 + 0.9, d + 0.16, 0, -0.9, -d / 2, { color: o.baseColor || "#b9b2a8" });
  k.box(o.floorMat || "wood", w, 0.06, d, 0, fh - 0.06, -d / 2, { color: o.floorColor || "#c9a878", flat: o.floorFlat });
  S.floors.push({ x0: -w / 2, x1: w / 2, z0: -d, z1: 0.1, y: fh });
  if (!o.noBaseWall) { box(-w / 2 - 0.05, w / 2 + 0.05, -d - 0.05, -d, -1, fh - 0.3); box(-w / 2 - 0.05, -w / 2, -d, 0, -1, fh - 0.3); box(w / 2, w / 2 + 0.05, -d, 0, -1, fh - 0.3); }
  // four walls
  for (const side of ["f", "b", "l", "r"]) {
    if ((o.open || "").includes(side)) continue;
    const long = side === "f" || side === "b", L = long ? w : d, holes = [];
    for (const q of o.doors || []) if (q.side === side) holes.push({ a: q.at - q.w / 2, b: q.at + q.w / 2, y0: 0, y1: q.h, door: true, q });
    for (const q of o.windows || []) if (q.side === side) holes.push({ a: q.at - q.w / 2, b: q.at + q.w / 2, y0: q.y, y1: q.y + q.h, q });
    holes.sort((a, b) => a.a - b.a);
    const at = (a, b, y0, y1, mat, color, th = t, out = 0) => {      // one board between a and b along this wall
      if (b - a < 0.01 || y1 - y0 < 0.01) return; const m = (a + b) / 2, l = b - a, op = { color, flat: o.flat !== false && mat === WM, lined: mat === WM };
      if (side === "f") k.box(mat, l, y1 - y0, th, m, fh + y0, -t / 2 + out, op); else if (side === "b") k.box(mat, l, y1 - y0, th, m, fh + y0, -d + t / 2 - out, op);
      else if (side === "l") k.box(mat, th, y1 - y0, l, -w / 2 + t / 2 - out, fh + y0, m - d / 2, op); else k.box(mat, th, y1 - y0, l, w / 2 - t / 2 + out, fh + y0, m - d / 2, op);
    };
    const solid = (a, b) => { if (b - a < 0.02) return; if (side === "f") box(a, b, -t, 0, fh - 0.3, top); else if (side === "b") box(a, b, -d, -d + t, fh - 0.3, top); else if (side === "l") box(-w / 2, -w / 2 + t, a - d / 2, b - d / 2, fh - 0.3, top); else box(w / 2 - t, w / 2, a - d / 2, b - d / 2, fh - 0.3, top); };
    let x = -L / 2, sx = -L / 2; const wall = (a, b, y0, y1) => { at(a, b, y0, y1, WM, WC); if (o.lining) { at(a, b, y0, y1, "plain", o.lining, 0.02, -t / 2 - 0.01); if (!y0) at(a, b, 0, 0.16, "plain", trim, 0.035, -t / 2 - 0.02); } };
    for (const h of holes) {
      wall(x, h.a, 0, wh); wall(h.a, h.b, h.y1, wh); if (!h.door) wall(h.a, h.b, 0, h.y0); x = h.b;
      if (h.door) { solid(sx, h.a); sx = h.b; }
      // The trim around the hole. It pokes into the hole a tiny bit (e). If two boards end in exactly the
      // same place, the computer can't tell which one is in front, and they flicker when you move!
      const f = 0.09, e = 0.008;
      at(h.a - f, h.a + e, h.y0, h.y1 + f, "plain", trim, t + 0.1, 0); at(h.b - e, h.b + f, h.y0, h.y1 + f, "plain", trim, t + 0.1, 0); at(h.a + e, h.b - e, h.y1 - e, h.y1 + f - 0.002, "plain", trim, t + 0.096, 0);
      if (!h.door) {
        at(h.a - f - 0.01, h.b + f + 0.01, h.y0 - f, h.y0 + e, "plain", trim, t + 0.17, 0.02);
        if (o.wire) at(h.a, h.b, h.y0, h.y1, "wire", "#ffffff", 0.01);
        else { at(h.a, h.b, h.y0, h.y1, "glass", "#ffffff", 0.02); const m = (h.a + h.b) / 2, v = (h.y0 + h.y1) / 2; at(m - 0.02, m + 0.02, h.y0, h.y1, "plain", trim, 0.06); at(h.a, h.b, v - 0.02, v + 0.02, "plain", trim, 0.052); }
        if (o.shutters && side === "f") for (const g of [-1, 1]) { const c = g < 0 ? h.a - 0.28 : h.b + 0.28; at(c - 0.17, c + 0.17, h.y0 - 0.02, h.y1 + 0.02, "wood", o.shutters, 0.05, 0.1); }
      }
    }
    wall(x, L / 2, 0, wh); solid(sx, L / 2);
  }
  // corner posts
  for (const cx of [-w / 2, w / 2]) for (const cz of [-d, 0]) k.box("plain", 0.2, wh, 0.2, cx, fh, cz + (cz ? 0.02 : -0.02), { color: trim });
  // the roof: two slopes, and the triangles that close the ends
  const RZ = o.ridge === "z", half = (RZ ? w : d) / 2, run = RZ ? d : w, ang = Math.atan2(rise, half), slope = Math.hypot(rise, half), ext = slope + over / Math.cos(ang) * 0.9, th = o.roof === "thatch" ? 0.26 : 0.1, RC = o.roofColor || "#7a5a48";
  for (const g of [-1, 1]) {
    const m = ext / 2, c = Math.cos(ang) * m, y = top + rise - Math.sin(ang) * m + th * 0.45;
    if (RZ) k.box(o.roof || "shingle", ext, th, run + over * 2, g * c, y, -d / 2, { color: RC, rz: -g * ang, flat: true, scale: 0.55 }); else k.box(o.roof || "shingle", run + over * 2, th, ext, 0, y, -d / 2 + g * c, { color: RC, rx: g * ang, scale: 0.55 });
  }
  if (RZ) k.box("plain", 0.2, 0.1, run + over * 2 + 0.06, 0, top + rise + th * 0.5, -d / 2, { color: o.cap || trim }); else k.box("plain", run + over * 2 + 0.06, 0.1, 0.2, 0, top + rise + th * 0.5, -d / 2, { color: o.cap || trim });
  for (const g of [0, 1]) {
    const e = g ? 1 : -1;
    for (const q of [0, t]) {
      if (RZ) { const z = g ? -q : -d + q; k.poly(WM, g === (q ? 0 : 1) ? [[-half, top, z], [half, top, z], [0, top + rise, z]] : [[half, top, z], [-half, top, z], [0, top + rise, z]], { color: WC }); }
      else { const x = e * (w / 2 - q); k.poly(WM, (e > 0) === !q ? [[x, top, 0], [x, top, -d], [x, top + rise, -d / 2]] : [[x, top, -d], [x, top, 0], [x, top + rise, -d / 2]], { color: WC, uvz: true }); }
    }
    // white boards along the edge of the roof
    for (const s of [-1, 1]) { const m = ext / 2, c = Math.cos(ang) * m, y = top + rise - Math.sin(ang) * m; if (RZ) k.box("plain", ext, 0.2, 0.06, s * c, y, g ? over : -d - over, { color: trim, rz: -s * ang }); else k.box("plain", 0.06, 0.2, ext, e * (w / 2 + over), y, -d / 2 + s * c, { color: trim, rx: s * ang }); }
  }
  // you can stand on the roof, if you can get up there!
  const hx = w / 2 + over, hz0 = -d - over, hz1 = over;
  S.floors.push({ x0: -hx, x1: hx, z0: hz0, z1: hz1, roof: true, y: (x, z) => top + rise + th - (RZ ? Math.abs(x) : Math.abs(z + d / 2)) * (rise / half) });
  S.top = top; S.peak = top + rise;
  return S;
}
// A ramp or steps going up to a door. Returns how long it is.
export function ramp(k, S, x, w, fh, o = {}) {
  const len = o.len || Math.max(0.9, fh * 2.6), ang = Math.atan2(fh, len);
  k.box("wood", w, 0.07, Math.hypot(fh, len), x, fh / 2 - 0.035, len / 2, { color: o.color || "#b58a5a", rx: ang });
  for (let i = 1; i < 7; i++) k.box("wood", w, 0.035, 0.05, x, fh * (1 - i / 7) + 0.015, (len * i) / 7, { color: "#8a6238", rx: ang });
  S.floors.push({ x0: x - w / 2 - 0.05, x1: x + w / 2 + 0.05, z0: -0.05, z1: len + 0.05, y: (a, z) => fh * clamp(1 - z / len) });
  return len;
}
export function steps(k, S, x, w, fh, o = {}) {
  const n = Math.max(1, Math.round(fh / 0.19)), dz = 0.32; for (let i = 0; i < n; i++) { const y = fh * (1 - (i + 1) / (n + 1)); k.box(o.mat || "stone", w, y + 0.5, dz, x, -0.5, dz * (i + 0.5), { color: o.color || "#c6bfb4" }); }
  S.floors.push({ x0: x - w / 2, x1: x + w / 2, z0: -0.05, z1: dz * n + 0.1, y: (a, z) => fh * clamp(1 - z / (dz * n + 0.1)) }); return dz * n;
}
// An open door leaf, swung back against the wall
export function doorLeaf(k, x, fh, w, h, o = {}) {
  const a = o.swing === undefined ? 1.9 : o.swing, g = o.hinge || -1; const cx = x + g * (w / 2) - Math.cos(a) * (w / 2) * g, cz = Math.sin(a) * w / 2;
  k.box("wood", w, h, 0.06, cx, fh + h / 2, cz, { color: o.color || "#8a5a36", ry: g * a }); return [cx, cz];
}

// ================================================================
//  PUTTING IT ON THE LAND
// ================================================================
// rot: 0, 1, 2 or 3 quarter turns. Everything solid gets turned too.
export const turn = (x, z, rot) => (rot === 1 ? [z, -x] : rot === 2 ? [-x, -z] : rot === 3 ? [-z, x] : [x, z]);
export function put(scene, k, S, x, z, { rot = 0, y = heightAt(x, z), shadow = true } = {}) {
  const obj = k instanceof Kit ? k.glue(shadow) : k; obj.position.set(x, y, z); obj.rotation.y = rot * Math.PI / 2; obj.updateMatrixWorld(true); scene.add(obj);
  const flip = (b) => { const [ax, az] = turn(b.x0, b.z0, rot), [bx, bz] = turn(b.x1, b.z1, rot); return { x0: x + Math.min(ax, bx), x1: x + Math.max(ax, bx), z0: z + Math.min(az, bz), z1: z + Math.max(az, bz) }; };
  const back = (4 - rot) % 4, walls = (S ? S.walls : []).map((w) => Object.assign(flip(w), { y0: y + w.y0, y1: y + w.y1, tag: w.tag })), floors = (S ? S.floors : []).map((f) => Object.assign(flip(f), { roof: f.roof, under: f.under, porch: f.porch, y: typeof f.y === "function" ? (a, b) => { const [lx, lz] = turn(a - x, b - z, back); return y + f.y(lx, lz); } : y + f.y }));
  let r = 0.5; for (const b of [...walls, ...floors]) r = Math.max(r, Math.abs(b.x0 - x), Math.abs(b.x1 - x), Math.abs(b.z0 - z), Math.abs(b.z1 - z));
  const place = addPlace(x, z, r, walls, floors);
  return { obj, place, x, y, z, rot, S,
    at: (lx, ly, lz) => { const [a, b] = turn(lx, lz, rot); return V3(x + a, y + ly, z + b); },          // a spot in the building -> a spot in the world
    local: (wx, wz) => turn(wx - x, wz - z, back),
    remove() { scene.remove(obj); solidPlaces.delete(place); obj.traverse((q) => q.geometry && q.geometry.dispose()); } };
}
// Is the ground under here flat enough? (Used when you place something.)
export function slopeUnder(x, z, w, d) { let lo = 1e9, hi = -1e9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = heightAt(x + (i / 4 - 0.5) * w, z + (j / 4 - 0.5) * d); lo = Math.min(lo, h); hi = Math.max(hi, h); } return { lo, hi }; }
export { lerp, THREE };
