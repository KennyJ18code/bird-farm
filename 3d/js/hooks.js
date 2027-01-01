/*
  ================================================================
   hooks.js — TEACHING game.js TO LIVE IN 3D
  ================================================================
  All the farm rules (hunger, eggs, genes, hatching, the Fair...) still
  come from ../game.js, the same file the flat game uses. Here we swap
  out a few of its functions for 3D versions:
    - where things are (places, perches, nests)
    - how birds walk around the house instead of through it
    - pictures of birds in the menus (now little 3D photos)
  In game.js 50 units = 1 meter, x goes east and y goes south.
*/
import { U, YARD_W, YARD_H, clamp } from "./world.js";
import { PLACES, HOUSES, inside, doorX, toX, toZ, DOOR_W } from "./farms.js";

export const BW = YARD_W * U, BH = YARD_H * U;
const G3 = window.BIRD3D;
export const interior = { N: null };            // where the nests and perches are in the house you're at

// ---------- The size of the world ----------
window.resize = function () {
  view.w = Math.max(1, innerWidth); view.h = Math.max(1, innerHeight); view.dpr = Math.min(devicePixelRatio || 1, 2);
  view.s = 1; view.W = BW; view.H = BH; view.horizon = 0;
  worldCanvas.width = Math.round(view.w * view.dpr); worldCanvas.height = Math.round(view.h * view.dpr);
  for (const k in placesCache) delete placesCache[k];
  places = window.computePlaces(game.farm); window.layoutInterior();
  if (G3.onResize) G3.onResize();
};
// The flat game paints backgrounds here. We have a real world now, so there's nothing to paint.
for (const f of ["frame", "render", "buildStars", "buildBlades", "buildClouds", "buildBackground", "buildRoomBg", "drawSky", "updateClouds", "spawnWeather", "remapWorld"]) window[f] = function () {};
window.computePlaces = function (id) { const P = {}; for (const k in PLACES[id]) P[k] = Object.assign({}, PLACES[id][k]); return P; };

// ---------- How big each house is ----------
const geo = (id, tier) => { const H = HOUSES[id][tier], len = Math.max(0.9, H.fh * 2.6); return { halfW: (H.w / 2) * U, deep: H.d * U, floorH: H.fh * U, doorX: doorX(H) * U, rampLen: len * U, roofTop: -(H.fh + H.wh + H.rise) * U, glows: [[0, -(H.fh + 1) * U, 30]] }; };
for (const t of [1, 2, 3]) COOP_GEO[t] = geo("backyard", t);
window.scaledGeo = function (id, tier) { return geo(id, tier); };

// ---------- Inside the houses ----------
window.layoutInterior = function () {
  const id = game.farm, c = places.coop, tier = farms[id].tier || 1, N = inside(id, tier, nestCount(), capacity() + 2); interior.N = N;
  room.floorY = BH * 0.62; room.bars = []; room.window = { x: 0, y: 0, w: 0, h: 0 }; room.door = { x: c.x, y: c.y, w: 0, h: 0 }; room.lantern = { x: c.x, y: c.y };
  room.boxes = N.nests.map((q) => ({ x: c.x + q.x * U, y: c.y + q.z * U, w: 0, h: 0 }));
  room.slots = N.slots.map((q) => ({ x: c.x + q.x * U, y: c.y + q.z * U }));
  room.incubator = { x: c.x + N.incubator.x * U, y: c.y + N.incubator.z * U };
};
window.insidePos = function (c) { const s = c.loc === "nest" ? room.boxes[c.nestBox] || room.boxes[0] : room.slots[c.roostSlot] || room.slots[0]; return { x: s.x, y: s.y }; };
window.nestEggPos = function (e) { const b = room.boxes[e.box] || room.boxes[0], i = F.nestEggs.filter((x) => x.box === e.box).indexOf(e); return { x: b.x + (i - 1) * 4, y: b.y + (i % 2) * 3 }; };
// The same spots in 3D, in meters. Which house: o.id. o.slot or o.nest: which one.
export function spotIn(houseB, kind, i) { const N = houseB.N, q = (kind === "nest" ? N.nests : N.slots)[i] || (kind === "nest" ? N.nests : N.slots)[0], p = houseB.at(q.x, q.y, q.z); p.yaw = kind === "nest" ? 0 : q.yaw === undefined ? -Math.PI / 2 : q.yaw; return p; }

// ---------- Walking around things ----------
function houseRect(pad) { const c = places.coop, g = houseGeo(); return { x0: c.x - g.halfW - pad, x1: c.x + g.halfW + pad, y0: c.y - g.deep - pad, y1: c.y + pad }; }
window.avoidSpots = function (x, y, allowWater = false) {
  const r = houseRect(26), g = houseGeo(), c = places.coop;
  if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) { const o = [x - r.x0, r.x1 - x, y - r.y0, r.y1 - y], m = Math.min(...o); if (m === o[0]) x = r.x0; else if (m === o[1]) x = r.x1; else if (m === o[2]) y = r.y0; else y = r.y1; }
  const rx = c.x + g.doorX; if (Math.abs(x - rx) < 38 && y > c.y && y < c.y + g.rampLen + 14) y = c.y + g.rampLen + 18;
  for (const p of [places.feeder, places.waterer]) { if (!p) continue; const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); if (d < 30) { x = p.x + (d > 0.1 ? dx / d : 1) * 32; y = p.y + (d > 0.1 ? dy / d : 0) * 32; } }
  if (!allowWater && inWaterPt(x, y, 1.1)) { const s = shorePoint(x, y); x = s.x; y = s.y; }
  return [clampX(x), clampY(y)];
};
const hitsRect = (ax, ay, bx, by, r) => { let t0 = 0, t1 = 1; for (const [p, q] of [[-(bx - ax), ax - r.x0], [bx - ax, r.x1 - ax], [-(by - ay), ay - r.y0], [by - ay, r.y1 - ay]]) { if (Math.abs(p) < 1e-6) { if (q < 0) return false; } else { const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } } return t0 < t1; };
// Take one step toward (c.tx, c.ty). If the house or the pond is in the way, head for a corner first.
window.moveToward = function (c, dt) {
  let tx = c.tx, ty = c.ty; const dx0 = tx - c.x, dy0 = ty - c.y, far = Math.hypot(dx0, dy0);
  if (far < 3) return true;
  const r = houseRect(12), inA = c.x > r.x0 && c.x < r.x1 && c.y > r.y0 && c.y < r.y1;
  if (inA) { const e = window.avoidSpots(c.x, c.y, true); tx = e[0]; ty = e[1]; }
  else if (hitsRect(c.x, c.y, tx, ty, r)) {
    const q = houseRect(20), C = [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]]; let best = 1e9;
    for (const [x, y] of C) { if (hitsRect(c.x, c.y, x, y, r)) continue; let d = Math.hypot(x - c.x, y - c.y); if (d < 6) continue; d += Math.hypot(c.tx - x, c.ty - y) + (hitsRect(x, y, c.tx, c.ty, r) ? 260 : 0); if (d < best) { best = d; tx = x; ty = y; } }
  }
  if (places.water && !canWater(c) && c.goal !== "shore" && !inWaterPt(c.x, c.y)) {      // walk around the pond
    const w = places.water, mx = lerp2(c.x, tx, Math.min(1, 40 / (far || 1))), my = lerp2(c.y, ty, Math.min(1, 40 / (far || 1)));
    if (inWaterPt(mx, my, 1.06)) { const a = Math.atan2((c.y - w.y) / w.ry, (c.x - w.x) / w.rx), b = Math.atan2((ty - w.y) / w.ry, (tx - w.x) / w.rx), t = Math.sin(b - a) >= 0 ? 0.25 : -0.25; tx = w.x + Math.cos(a + t) * w.rx * 1.14; ty = w.y + Math.sin(a + t) * w.ry * 1.14; }
  }
  const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy) || 1, step = Math.min(d, c.speed * (c.wet > 0.5 ? 0.8 : 1) * dt);
  c.x += (dx / d) * step; c.y += (dy / d) * step; c.walkPhase += step * (isBaby(c) ? 0.45 : 0.3); if (Math.abs(dx) > 0.6) c.dir = dx > 0 ? 1 : -1; c.moving = true;
  if (c.stuckT === undefined || c.stuckX === undefined || Math.hypot(c.x - c.stuckX, c.y - c.stuckY) > 20) { c.stuckT = 0; c.stuckX = c.x; c.stuckY = c.y; } else if ((c.stuckT += dt) > 4) { c.stuckT = 0; return true; }
  return false;
};
const lerp2 = (a, b, t) => a + (b - a) * t;

// ---------- Going places ----------
window.goToScene = function (to) { if (G3.goTo) G3.goTo(to); };
window.travelTo = function (id, first) { if (farms[id].unlocked && G3.travel) { hideSheet(); G3.travel(id, !!first); } };
// Switch which farm is "the one you're at". Called when you walk through a gate.
export function switchFarm(id) {
  if (id === game.farm) return; const held = F.birds.filter((c) => c.state === "carried" || c.state === "player");
  leaveFarm(); game.farm = id; F = farms[id]; places = window.computePlaces(id); window.layoutInterior(); scene = "yard"; onSceneChanged(); arriveFarm(); updateFarmBtn(); choreTick("visit"); save(); void held;
}
export function setScene(s) { if (scene !== s) { scene = s; onSceneChanged(); } }

// ---------- Little photos of birds for the menus ----------
// Taking a photo needs the 3D camera, so we make a to-do list and main.js snaps one or two each frame.
export const photoJobs = []; const album = new Map();
const photoKey = (c, w, h) => [w, h, isBaby(c) ? 1 : 0, c.sex, c.hat || "", c.fan > 0.5 ? 1 : 0, c.cross || "", c.breed, JSON.stringify(lookOf(c))].join("|");
window.drawPortrait = function (cv, c, cssW, cssH) {
  const { g } = prepCanvas(cv, cssW, cssH), key = photoKey(c, cssW, cssH), got = album.get(key); cv._want = key;
  if (got) { g.drawImage(got, 0, 0, cv.width, cv.height); return; }
  photoJobs.push({ cv, c: Object.assign({}, c), w: cssW, h: cssH, key });
};
export function photoDone(job, picture) {
  if (!album.has(job.key)) { const c = document.createElement("canvas"); c.width = job.cv.width; c.height = job.cv.height; c.getContext("2d").drawImage(picture.cv, picture.x, picture.y, picture.w, picture.h, 0, 0, c.width, c.height); album.set(job.key, c); if (album.size > 400) album.delete(album.keys().next().value); }
  if (job.cv._want === job.key) { const g = job.cv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, job.cv.width, job.cv.height); g.drawImage(album.get(job.key), 0, 0, job.cv.width, job.cv.height); }
}
export const hasPhoto = (k) => album.has(k);

// ---------- Trust: how much each bird likes you (0 to 1) ----------
export function trustOf(c) { if (!c.x3) c.x3 = { trust: c.mom || c.momId > 0 ? 0.55 : clamp(0.3 + c.joy * 0.25) }; if (typeof c.x3.trust !== "number") c.x3.trust = 0.35; return c.x3.trust; }
export function addTrust(c, n) { const a = trustOf(c), b = clamp(a + n); c.x3.trust = b; for (const [lv, msg] of [[0.5, "isn't shy around you anymore"], [0.75, "trusts you. Now you can ask for tricks!"], [0.98, "is your best friend!"]]) if (a < lv && b >= lv) { toast(`💛 ${c.name} ${msg}`, 3000); Sound.sparkle(); } return b; }
const poke = window.petBird; window.petBird = function (c, dist) { poke(c, dist); addTrust(c, dist * 0.00012); };
export { toX, toZ, DOOR_W };
