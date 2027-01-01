/*
  ================================================================
   build.js — BUILD ANYTHING, ANYWHERE
  ================================================================
  Press the hammer, pick something, and it appears in front of you.
  Walk around to move it, press Turn to spin it, press Build when it's
  just right. In build mode you can tap things you already built to
  move them or take them away (you get everything back).

  Everything you've built is saved in game.x3.built as a simple list:
  { k: what it is, x, z, r: which way it's turned (0 to 3) }
*/
import * as THREE from "../lib/three.module.js";
import { clamp, damp, heightAt, waterAt, pathAt, SPOTS, TAU } from "./world.js";
import { Kit, V3, floorAt } from "./kit.js";
import { put, slopeUnder } from "./carpenter.js";
import { HOME, buildHome } from "./places.js";
import { inFarm } from "./farms.js";
import { me, walkTo3 } from "./player.js";
import { puff } from "./fx.js";
import { clearGrass } from "./land.js";
import { trunkIn } from "./plants.js";
import { CATALOG, CATS, CROPS } from "./catalog.js";
import { X, clock, give, have, take, pay, canPay, costText, icon, pop } from "./bag.js";
import { did, fixed } from "./story.js";
import { homeList } from "./livestock.js";

const $ = (id) => document.getElementById(id);
let W = null;
export const built = () => X().built || (X().built = []);
const live = new Map();                // saved thing -> what's standing in the world
export const mode = { on: false, cat: "fence", pick: null, r: 0, ghost: null, moving: null, at: null };
const sizeOf = (k, r) => { const c = CATALOG[k]; return r % 2 ? [c[4], c[3]] : [c[3], c[4]]; };
const isHome = (k) => !!(CATALOG[k][6] || {}).in;
// The middle of a building is behind its front door, so bigger things sit a little differently
const mid = (k, x, z, r) => { const b = (CATALOG[k][6] || {}).back; if (!b) return [x, z]; const d = b / 2; return [[x, z - d], [x - d, z], [x, z + d], [x + d, z]][r]; };

// ---------- Make one ----------
function make(it) {
  const C = CATALOG[it.k]; if (!C) return null; const k = new Kit(), S = { walls: [], floors: [] }, o = C[6] || {}, home = W.home; let y;
  if (o.in) y = home.y + HOME.fh; else if (o.anyGround) y = heightAt(it.x, it.z); else { const [w, d] = sizeOf(it.k, it.r), [mx, mz] = mid(it.k, it.x, it.z, it.r), s = slopeUnder(mx, mz, w, d); y = o.big ? s.hi * 0.7 + heightAt(it.x, it.z) * 0.3 : (s.hi + s.lo) / 2; }
  // h(x, z): how high is the ground over there, compared to here? (fences use this to follow hills)
  const dir = [[1, 0], [0, -1], [-1, 0], [0, 1]][it.r % 4], h = (lx) => heightAt(it.x + dir[0] * lx, it.z + dir[1] * lx) - y; C[5](k, S, h); if (o.bed) plants(k, it);
  const B = put(W.scene, k, S, it.x, it.z, { rot: it.r, y }); B.it = it; B.stalls = S.stalls; return B;
}
function refresh(it) { const o = live.get(it); if (o) o.remove(); const B = make(it); if (B) live.set(it, B); return B; }
function barnHome(it, B) {        // a barn you built is a home for more animals
  const o = CATALOG[it.k][6]; if (!o || !o.room) return; const c = B.at(0, 0, 14), d = B.at(0, 0, 1), q = B.at(0, 0, 5); homeList.push({ id: it.id, name: "your barn", it, room: o.room, ready: () => live.has(it), px: c.x, pz: c.z, r: 14, stalls: B.stalls.map((s) => { const p = B.at(s[0], 0, s[1]); return [p.x, p.z]; }), door: [d.x, d.z], out: [q.x, q.z], inside: (x, z) => { const [lx, lz] = B.local(x, z); return Math.abs(lx) < 3.6 && lz < 0.3 && lz > -8.5; } });
}
export function startBuild(world) {
  W = world; if (!X().built) { X().built = []; X().built.push(...STARTER.map((s) => furniture(...s))); } for (const it of built()) { if (!CATALOG[it.k]) continue; if (!it.id) it.id = "b" + Math.random().toString(36).slice(2, 8); const B = refresh(it); barnHome(it, B); } W.things.push(uses); tidyGrass();
  $("btnBuild").addEventListener("click", (e) => { e.currentTarget.blur(); toggle(!mode.on); });
  $("buildDone").addEventListener("click", () => toggle(false)); addEventListener("keydown", (e) => { if (e.key === "Escape" && mode.on) toggle(false); });
}
// Your house comes with a few things in it. [what, left/right, front/back, turned]
const STARTER = [["homebed", -4.2, -2.4, 0], ["table", 1.2, -4, 0], ["chair", 1.2, -4.85, 0], ["chair", 1.2, -3.15, 2], ["stove", -3.4, -7.75, 0], ["wardrobe", 1.6, -7.8, 0], ["rug", 3.1, -3.6, 0], ["arm", 2.7, -5.3, 1]];
function furniture(k, lx, lz, r) { const p = W.home.at(lx, 0, lz); return { k, x: +p.x.toFixed(2), z: +p.z.toFixed(2), r, id: "b" + Math.random().toString(36).slice(2, 8) }; }
export function rebuildHome() { W.home.remove(); W.home = buildHome(W.scene, paintNow()); }
export const paintNow = () => (fixed("home") ? X().paint || {} : { wall: "#a89f90", roof: "#6b6259", shutters: "#7a7064", door: "#8a7060", paper: "#cfc8b4" });

// ================================================================
//  BUILD MODE
// ================================================================
// Grass stays out of buildings, and out from under anything with a floor
const INDOORS = [["farmhouse", 11, 9, -4.2], ["redbarn", 11, 14, -7], ["oldbarn", 9, 11, -5.5], ["cottage1", 6, 5, -2.5], ["cottage2", 6, 5, -2.5], ["cottage3", 6, 5, -2.5]];
function tidyGrass() { clearGrass([...INDOORS.map(([s, w, d, back]) => { const P = s === "farmhouse" ? W.home : s === "redbarn" ? W.places.redbarn : s === "oldbarn" ? W.places.oldbarn : null, p = P ? P.at(0, 0, back) : { x: SPOTS[s].x, z: SPOTS[s].z + back }; return [p.x, p.z, w, d]; }), ...built().filter((it) => CATALOG[it.k] && !isHome(it.k) && !CATALOG[it.k][6].grassy).map((it) => [...mid(it.k, it.x, it.z, it.r), ...sizeOf(it.k, it.r)])]); if (W.small) W.small.update(W.cam.position, true); }
export function toggle(on) {
  if (on && me.mode !== "walk") { toast("Hop down first, then you can build", 1600); return; } mode.on = on; document.body.classList.toggle("building", on); $("buildBox").hidden = !on; choose(null); if (on) { const [x, z] = W.home.local(me.x, me.z); if (Math.abs(x) < HOME.w / 2 && z < 0 && z > -HOME.d) mode.cat = "home"; else if (mode.cat === "home") mode.cat = "fence"; draw(); } Sound.tick();
}
function choose(k, moving = null) { if (mode.moving && !moving) { refresh(mode.moving); } if (mode.ghost) { mode.ghost.remove(); mode.ghost = null; } mode.pick = k; mode.moving = moving; mode.at = null; mode.last = ""; if (moving) mode.r = moving.r; tile.visible = false; drawTools(); }
const tile = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#58e07a", transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false })); tile.visible = false; tile.renderOrder = 3;
// Where would it go right now?
function aimSpot() {
  const k = mode.pick, C = CATALOG[k], o = C[6] || {}, [w, d] = sizeOf(k, mode.r), far = o.in ? 1.1 + Math.min(w, d) / 2 : 2 + Math.max(w, d) / 2; let x, z; if (mode.at) [x, z] = mode.at; else { x = me.x - Math.sin(me.yaw) * far; z = me.z - Math.cos(me.yaw) * far; if (o.back) { const [mx, mz] = mid(k, 0, 0, mode.r); x -= mx; z -= mz; } }
  if (o.snap) { if (mode.r % 2) { x = Math.round(x / 2) * 2; z = Math.round((z - 1) / 2) * 2 + 1; } else { x = Math.round((x - 1) / 2) * 2 + 1; z = Math.round(z / 2) * 2; } } else if (o.in) { const q = W.home, [lx, lz] = q.local(x, z), hw = HOME.w / 2 - 0.2, p = q.at(clamp(Math.round(lx * 10) / 10, -hw + w / 2, hw - w / 2), 0, clamp(Math.round(lz * 10) / 10, -HOME.d + 0.2 + d / 2, -0.2 - d / 2)); x = p.x; z = p.z; } else { x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2; } return [x, z];
}
function problem(k, x, z, r) {
  const C = CATALOG[k], o = C[6] || {}, [w, d] = sizeOf(k, r), [mx, mz] = mid(k, x, z, r); if (o.in) { for (const it of built()) { if (!isHome(it.k) || it === mode.moving || (CATALOG[it.k][6] || {}).flat || o.flat) continue; const [a, b] = sizeOf(it.k, it.r); if (Math.abs(it.x - x) < (a + w) / 2 - 0.06 && Math.abs(it.z - z) < (b + d) / 2 - 0.06) return "Something's already there"; } const [lx, lz] = W.home.local(x, z); if (!o.flat && Math.abs(lx - HOME.door) < 0.6 + w / 2 && lz > -1.2 - d / 2) return "That would block your door"; if (lx + w / 2 > HOME.w / 2 - 0.75 && Math.abs(lz + HOME.d * 0.42) < 1 + d / 2 && !o.flat) return "Too close to the fireplace"; return ""; }
  for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = mx + (a * w) / 2, pz = mz + (b * d) / 2; if (waterAt(px, pz) > heightAt(px, pz) - 0.05) return "Too wet here"; } if (trunkIn(mx, mz, w, d)) return "There's a tree or a big rock in the way"; if (FARM_ORDER.some((f) => inFarm(f, mx, mz, Math.max(w, d) / 2 + 0.5))) return "That's the birds' yard. Try outside the fence!"; if (!o.anyGround) { const s = slopeUnder(mx, mz, w, d); if (s.hi - s.lo > (o.big ? 1.3 : 0.55)) return "Too steep. Find a flatter spot"; }
  if (o.big && pathAt(mx, mz).d < Math.min(w, d) / 2 + 1) return "That would block the path"; for (const [s, R] of [["farmhouse", 8.5], ["redbarn", 9.5], ["market", 6], ["fair", 15], ["oldbarn", 9], ["lighthouse", 7], ["cottage1", 5], ["cottage2", 5], ["cottage3", 5]]) if (Math.hypot(mx - SPOTS[s].x, mz - SPOTS[s].z) < R + Math.max(w, d) / 2) return "Too close to another building"; if (Math.abs(mx) > 290 || Math.abs(mz) > 290) return "That's the edge of the valley";
  for (const it of built()) { if (isHome(it.k) || it === mode.moving) continue; const [a, b] = sizeOf(it.k, it.r), [ix, iz] = mid(it.k, it.x, it.z, it.r), q = o.snap && (CATALOG[it.k][6] || {}).snap ? 0.3 : 0.02; if (Math.abs(ix - mx) < (a + w) / 2 - q && Math.abs(iz - mz) < (b + d) / 2 - q) { if (q > 0.1 && it.r % 2 !== r % 2) continue; return "Something's already there"; } } return "";
}
export function buildTap(p) {          // in build mode, tapping picks a spot or an old thing
  if (!mode.on || !p) return false; if (mode.pick) { mode.at = [p.x, p.z]; return true; } let best = null, bd = 1.2; for (const it of built()) { const [w, d] = sizeOf(it.k, it.r), [mx, mz] = mid(it.k, it.x, it.z, it.r), q = Math.max(Math.abs(p.x - mx) - w / 2, Math.abs(p.z - mz) - d / 2, 0) + (CATALOG[it.k][6].flat ? 0.3 : 0); if (q < bd) { bd = q; best = it; } } if (best) { const o = live.get(best); if (o) { o.remove(); live.delete(best); } mode.cat = CATALOG[best.k][6].cat; draw(); choose(best.k, best); mode.at = [best.x, best.z]; Sound.pop(); return true; } return false;
}
function place() {
  const k = mode.pick; if (!k) return; const [x, z] = aimSpot(), C = CATALOG[k], why = problem(k, x, z, mode.r); if (why) { toast(why, 1600); Sound.tick(); return; } let it = mode.moving; if (it) { Object.assign(it, { x: +x.toFixed(2), z: +z.toFixed(2), r: mode.r }); mode.moving = null; } else { if (!pay(C[2])) { toast(`You need ${costText(C[2])}`, 2000); return; } it = { k, x: +x.toFixed(2), z: +z.toFixed(2), r: mode.r, id: "b" + Math.random().toString(36).slice(2, 8) }; built().push(it); did("build"); if (C[6].bed) did("garden"); }
  for (let i = homeList.length - 1; i >= 0; i--) if (homeList[i].it === it) homeList.splice(i, 1); const B = refresh(it); barnHome(it, B); me.reach = 0.6; Sound.thunk && Sound.thunk(); const [w, d] = sizeOf(k, mode.r), [mx, mz] = mid(k, x, z, mode.r); for (let i = 0; i < 16; i++) puff("dust", mx + (Math.random() - 0.5) * w, B.y + 0.2, mz + (Math.random() - 0.5) * d, { vy: 0.5, life: 0.8, size: 0.3, grow: 0.5, a: 0.4, color: "#d8c4a0" }); tidyGrass(); save();
  const keep = C[6].snap && canPay(C[2]); if (keep) { const g = mode.ghost; if (g) g.remove(); mode.ghost = null; mode.last = ""; const along = mode.r % 2 ? [0, 2 * (Math.sign(z - me.z) || 1)] : [2 * (Math.sign(x - me.x) || 1), 0]; mode.at = [x + along[0], z + along[1]]; drawTools(); } else choose(null); draw();
}
function removeIt() { const it = mode.moving; if (!it) return; const i = homeList.findIndex((h) => h.it === it); if (i >= 0) homeList.splice(i, 1); built().splice(built().indexOf(it), 1); for (const [k, n] of Object.entries(CATALOG[it.k][2])) { if (k === "egg") { game.eggs += n; updateHud(); } else give(k, n, true); } pop("↩️"); mode.moving = null; choose(null); tidyGrass(); save(); draw(); }

// ---------- The building panel ----------
const btn = (cls, html, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.innerHTML = html; b.addEventListener("click", fn); return b; };
function draw() {
  const tabs = $("buildTabs"), row = $("buildRow"); tabs.textContent = ""; row.textContent = ""; for (const c in CATS) { if (c === "paint" && !fixed("home")) continue; tabs.append(btn("chip" + (mode.cat === c ? " on" : ""), `${CATS[c][0]} ${CATS[c][1]}`, () => { mode.cat = c; choose(null); draw(); Sound.tick(); })); }
  if (mode.cat === "paint") { paintRow(row); return; } for (const k in CATALOG) { const C = CATALOG[k]; if (C[6].cat !== mode.cat) continue; const ok = canPay(C[2]), b = btn("b-item" + (ok ? "" : " no") + (mode.pick === k ? " on" : ""), `<i>${C[0]}</i><b>${C[1]}</b><span>${costText(C[2])}</span>`, () => { if (!ok) { toast(`${C[1]} needs ${costText(C[2])}. Look for more around the valley!`, 2200); return; } if (isHome(k)) { const [x, z] = W.home.local(me.x, me.z); if (Math.abs(x) > HOME.w / 2 || z > 0 || z < -HOME.d) { toast("Go inside your house to put furniture in it", 2200); return; } } choose(k); draw(); Sound.pop(); }); row.append(b); } if (!mode.pick) $("buildMsg").textContent = `You have ${have("wood")} 🪵  ${have("stone")} 🪨  ${have("wool")} 🧶  ${have("egg")} 🥚. Tap something you built to move it.`;
}
function drawTools() { const t = $("buildTools"); t.textContent = ""; t.hidden = !mode.pick; $("buildRow").hidden = $("buildTabs").hidden = !!mode.pick; $("buildMsg").textContent = mode.pick ? "Walk or tap the ground to choose a spot" : ""; if (!mode.pick) return; const C = CATALOG[mode.pick]; t.append(btn("act", "<i>↩️</i><span>Cancel</span>", () => { choose(null); draw(); }), btn("act", "<i>🔄</i><span>Turn</span>", () => { mode.r = (mode.r + 1) % 4; Sound.tick(); })); if (mode.moving) t.append(btn("act", "<i>🗑️</i><span>Take away</span>", removeIt)); t.append(btn("act be", `<i>🔨</i><span>${mode.moving ? "Put here" : "Build"} ${C[1]}</span>`, place)); }
const PAINTS = { wall: ["Walls outside", ["#f3efe4", "#ffffff", "#e8c26a", "#a8c4d8", "#dfa79a", "#b8cfa8", "#9c2f24", "#c9b8dc", "#4a6a8a", "#f6c6d8"]], roof: ["Roof", ["#5d6f7e", "#8a4a3a", "#4a4a4e", "#6a7a4a", "#3a6a7a", "#a05a7a"]], shutters: ["Shutters", ["#4a6a58", "#3a5a8a", "#b8402e", "#f2c14e", "#7a4a8a", "#ffffff"]], door: ["Front door", ["#b8402e", "#3a7ab0", "#f2c14e", "#4a8a5a", "#e87aa8", "#7a4a8a", "#3a3430"]], paper: ["Walls inside", ["#dfe6d8", "#f6ecd8", "#cfe0ee", "#f6d8de", "#f2e2a8", "#dccfe8", "#ffffff", "#9fc4b4"]], floor: ["Floor", ["#c79a68", "#8a5a36", "#e8d8b8", "#5a4030", "#b8b0a4"]] };
function paintRow(row) { const now = paintNow(); for (const p in PAINTS) { const d = document.createElement("div"); d.className = "paint"; const b = document.createElement("b"); b.textContent = PAINTS[p][0]; d.append(b); const r = document.createElement("div"); for (const c of PAINTS[p][1]) { const s = btn("sw" + ((now[p] || PAINTS[p][1][0]) === c ? " on" : ""), "", () => { (X().paint = X().paint || {})[p] = c; rebuildHome(); Sound.pop(); save(); draw(); }); s.style.background = c; s.setAttribute("aria-label", `${PAINTS[p][0]} color ${c}`); r.append(s); } d.append(r); row.append(d); } $("buildMsg").textContent = "Paint is free. Try them all!"; }

// ================================================================
//  GARDENS
// ================================================================
// g: how grown it is, from 0 to 1. Watered plants grow fast. Dry ones still grow, just slower.
function grow(it, rain) { if (!it.crop) return; const now = clock(), dt = Math.max(0, now - (it.t || now)), wetFor = clamp((it.wet || 0) - (it.t || now), 0, dt); it.t = now; if (rain) it.wet = Math.max(it.wet || 0, now + 0.2); it.g = Math.min(1, (it.g || 0) + (wetFor + (dt - wetFor) * 0.3) / CROPS[it.crop][2]); }
const stage = (it) => (it.crop ? it.crop + (it.g >= 1 ? 6 : Math.floor((it.g || 0) * 6)) : "") + ((it.wet || 0) > clock() ? "w" : "");
function plants(k, it) { if ((it.wet || 0) > clock()) k.box("plain", 2.24, 0.012, 1.24, 0, 0.18, 0, { color: "#2e1f14" }); if (!it.crop) { for (let i = 0; i < 3; i++) k.box("plain", 2.1, 0.03, 0.12, 0, 0.17, -0.4 + i * 0.4, { color: "#5a4030" }); return; } const g = it.g >= 1 ? 1 : Math.floor((it.g || 0) * 6) / 6, D = CROPS[it.crop][4]; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) D(k, -0.82 + i * 0.55, -0.3 + j * 0.6, Math.max(0.08, g)); }
function useBed(it) {
  if (!it.crop) { openSeeds(it); return; } const C = CROPS[it.crop]; if (it.g >= 1) { const k = it.crop, n = C[3]; it.crop = null; it.g = 0; me.reach = 1; give(k, n); did("harvest", n); Sound.sparkle(); for (let i = 0; i < 12; i++) puff("leaf", it.x + (Math.random() - 0.5) * 2, heightAt(it.x, it.z) + 0.4, it.z + (Math.random() - 0.5), { vy: 1.5, grav: 3, life: 1, size: 0.12, vr: 4, color: "#8ac45a" }); refresh(it); save(); return; }
  if ((it.wet || 0) < clock()) { it.wet = clock() + 0.3; me.reach = 1.4; Sound.pour(0, true); for (let i = 0; i < 40; i++) setTimeout(() => puff("drop", it.x + (Math.random() - 0.5) * 2.1, heightAt(it.x, it.z) + 1.1, it.z + (Math.random() - 0.5) * 1.1, { vy: 0.2, grav: 6, life: 0.55, size: 0.06, color: "#9adcf6" }), i * 22); refresh(it); did("water"); save(); } else toast(`The ${C[1].toLowerCase()} are ${Math.round(it.g * 100)}% grown. They like a little time and sunshine!`, 2200);
}
function openSeeds(it) { const b = $("seedBody"); b.textContent = ""; for (const c in CROPS) { const C = CROPS[c]; b.append(btn("b-item", `<i>${C[0]}</i><b>${C[1]}</b><span>${C[2] < 0.35 ? "Grows fast" : C[2] < 0.65 ? "Takes a while" : "Worth the wait"}</span>`, () => { it.crop = c; it.g = 0; it.t = clock(); hideSheet($("seeds")); me.reach = 1; refresh(it); Sound.scatter ? Sound.scatter(0) : Sound.pop(); toast(`You planted ${C[1].toLowerCase()}! Now give them some water 💧`, 2400); did("plant"); save(); })); } showSheet($("seeds")); }

// ================================================================
//  USING WHAT YOU BUILT
// ================================================================
const ACTS = {
  sit(it, B, C) { const s = C[6].seat, p = B.at(s[0], s[1], s[2]); Object.assign(me, { x: p.x, z: p.z, y: p.y, vy: 0, goal: null, face: B.rot * Math.PI / 2 + (s[3] || 0) }); me.yaw = me.face + Math.PI; me.sit = 1; me.seat = p.y; },
  swing(it, B, C) { ACTS.sit(it, B, C); me.swing = { B, t: 0 }; toast("Wheee!", 1200); }, picnic(it, B, C) { ACTS.sit(it, B, C); if (have("veg") && take("veg")) { toast("Crunch, crunch. Picnics make everything taste better!", 2200); } else toast("What a nice spot for a picnic!", 1800); did("picnic"); },
  hopon(it, B) { const p = B.at(0, 0.7, 0); Object.assign(me, { x: p.x, z: p.z, y: p.y + 0.3, vy: 5, ground: false, goal: null }); }, sleep() { W.sleep(); }, cook() { W.openCook(); }, dress() { $("btnFarmer").click(); }, books() { const b = document.querySelector("#btnBook"); if (b) b.click(); },
  hug(it, B) { me.reach = 1.6; for (let i = 0; i < 6; i++) puff("heart", B.x + (Math.random() - 0.5) * 0.5, B.y + 0.9, B.z + (Math.random() - 0.5) * 0.5, { life: 1.3, size: 0.18, vy: 0.5, color: "#ff6a8a" }); Sound.pop(); },
  piano(it, B) { const SONGS = [[0, 0, 7, 7, 9, 9, 7, -1, 5, 5, 4, 4, 2, 2, 0], [4, 2, 0, 2, 4, 4, 4, -1, 2, 2, 2, -1, 4, 7, 7], [4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 4, 2, 2]], s = SONGS[(X().song = (X().song || 0) + 1) % SONGS.length]; s.forEach((n, i) => n >= 0 && setTimeout(() => { Sound.tone && Sound.tone({ f0: 261.6 * Math.pow(2, n / 12), dur: 0.5, type: "triangle", vol: 0.14 }); puff("note", B.x + (Math.random() - 0.5), B.y + 1.3, B.z + (Math.random() - 0.5) * 0.5, { life: 1.4, size: 0.18, vy: 0.5, color: "#ffffff" }); }, i * 330)); me.reach = 4; },
  wish(it, B) { if (!take("egg", 1)) { toast("You need an egg to make a wish", 1600); return; } Sound.splash(0); const p = B.at(0, 0.9, 0); for (let i = 0; i < 14; i++) puff("sparkle", p.x + (Math.random() - 0.5) * 0.8, p.y, p.z + (Math.random() - 0.5) * 0.8, { life: 1.4, size: 0.15, vy: 0.9, color: "#fff2b8", vr: 2 }); const r = Math.random(); setTimeout(() => { if (r < 0.5) { const k = ["wood", "stone", "berry", "hay"][Math.floor(Math.random() * 4)]; give(k, 3); } else if (r < 0.62) { give("feather", 1); toast("A rare feather floats up out of the well!", 2200); } else for (const c of F.birds) c.joy = clamp(c.joy + 0.15); if (r >= 0.62) toast("You feel lucky. Your birds are singing!", 2200); Sound.sparkle(); }, 900); },
};
function uses(add) {
  if (mode.on) return; for (const [it, B] of live) { const C = CATALOG[it.k], o = C[6]; if (window.BIRD3D.visit && (o.bed || o.gives)) continue; if (Math.abs(it.x - me.x) > 9 || Math.abs(it.z - me.z) > 9) continue; const top = B.y + 0.6;
    if (o.bed) { const ready = it.crop && it.g >= 1, dry = it.crop && !ready && (it.wet || 0) < clock(); add(it.x, top - 0.2, it.z, 0.9, !it.crop ? "🌱 Plant seeds" : ready ? `${CROPS[it.crop][0]} Harvest!` : dry ? "💧 Water" : `${CROPS[it.crop][0]} ${Math.round(it.g * 100)}% grown`, () => useBed(it), 2, { first: ready ? 0.5 : dry || !it.crop ? 0.2 : -0.6, grab: ready || dry }); } else if (o.gives) { const [k, n, every, say] = o.gives, ok = clock() - (it.took || -9) > every; if (ok) add(it.x, top, it.z, 0.6, say, () => { it.took = clock(); me.reach = 1; give(k, n); Sound.pop(); save(); }, 1.9, { grab: true }); } else if (o.act && !(me.sit > 0.5 && o.seat)) add(it.x, top, it.z, 0.6, o.act[0], () => { ACTS[o.act[1]](it, B, C); }, o.in ? 1.7 : 2.2); }
}
let t1 = 0;
export function updateBuild(dt, night, rain) {
  if (mode.pick) {
    const [x, z] = aimSpot(), key = [x, z, mode.r].join(); if (key !== mode.last) { mode.last = key; if (mode.ghost) { mode.ghost.remove(); } mode.ghost = make({ k: mode.pick, x, z, r: mode.r, crop: mode.moving && mode.moving.crop, g: mode.moving && mode.moving.g, wet: mode.moving && mode.moving.wet }); if (mode.ghost) mode.ghost.place.walls.length = mode.ghost.place.floors.length = 0; const [w, d] = sizeOf(mode.pick, mode.r), [mx, mz] = mid(mode.pick, x, z, mode.r); if (!tile.parent) W.scene.add(tile); tile.visible = true; tile.scale.set(w + 0.3, 1, d + 0.3); tile.position.set(mx, (isHome(mode.pick) ? W.home.y + HOME.fh : Math.max(heightAt(mx, mz), mode.ghost.y)) + 0.05, mz); mode.why = problem(mode.pick, x, z, mode.r); tile.material.color.set(mode.why ? "#ff5a4a" : "#58e07a"); $("buildMsg").textContent = mode.why || "Looks good! Press Build."; }
  }
  t1 -= dt; if (t1 <= 0) { t1 = 1; for (const [it] of live) if (CATALOG[it.k][6].bed) { grow(it, rain > 0.3); const s = stage(it); if (it.crop || live.get(it).st !== s) { const B = live.get(it); if (B.st === undefined) B.st = s; else if (B.st !== s) refresh(it).st = s; } } }
  for (const [it, B] of live) { const q = CATALOG[it.k][6].tick; if (!q) continue; const d = Math.hypot(it.x - me.x, it.z - me.z); if (d > 50) continue; if (q === "fire") { if (Math.random() < dt * 14) puff("glow", it.x + (Math.random() - 0.5) * 0.25, B.y + 0.2, it.z + (Math.random() - 0.5) * 0.25, { vy: 1 + Math.random(), life: 0.6, size: 0.4, grow: -0.4, color: Math.random() < 0.5 ? "#ff8a2c" : "#ffc24a", a: 0.8 }); if (Math.random() < dt * 2) puff("smoke", it.x, B.y + 0.9, it.z, { vy: 0.6, vx: 0.2, life: 3, size: 0.3, grow: 0.3, a: 0.2, color: "#dcdcdc" }); } else if (q === "spray" && Math.random() < dt * 60) { const a = Math.random() * TAU; puff("drop", it.x, B.y + 1.7, it.z, { vx: Math.cos(a) * 0.8, vz: Math.sin(a) * 0.8, vy: 1.8, grav: 6, life: 0.85, size: 0.055, color: "#cdeefa" }); } else if (q === "bees" && night < 0.3 && Math.random() < dt * 4) { const a = Math.random() * TAU; puff("grain", it.x + Math.cos(a) * 0.6, B.y + 0.6 + Math.random() * 0.6, it.z + Math.sin(a) * 0.6, { vx: -Math.sin(a) * 0.9, vz: Math.cos(a) * 0.9, vy: (Math.random() - 0.5) * 0.5, life: 1, size: 0.035, color: "#f0b020" }); } }
  // bouncing, swinging and sitting
  if (me.mode === "walk") { if (me.ground && !me.sit) for (const [it, B] of live) if (CATALOG[it.k][6].bounce && Math.hypot(it.x - me.x, it.z - me.z) < 1.05 && me.y > B.y + 0.5) { me.vy = 10.8; me.ground = false; Sound.whoosh && Math.random() < 0.5 && Sound.whoosh(); } if (me.swing) { if (!me.sit) me.swing = null; else { me.swing.t += dt; } } if (!me.sit) me.seat = null; }
}
void V3; void floorAt; void walkTo3; void icon; void damp;
