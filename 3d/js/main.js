/*
  ================================================================
   main.js — THE HEARTBEAT OF THE 3D FARM
  ================================================================
  Builds the world, then about 60 times a second:
    1. moves the farm's rules along (update() in ../game.js)
    2. moves you, the birds, and everything else
    3. takes one picture of it all
*/
import { loadPhotos } from "./textures.js";
import { loadPeople } from "./bodies.js";
import { loadBeasts } from "./animals.js";
import { loadBits } from "./birdshape.js";
import { makeShine } from "./shine.js";
import * as THREE from "../lib/three.module.js";
import { buildLand, heightAt, normalAt, waterAt, clamp, lerp, damp, smooth, FARM_SPOTS, SPOTS, YARD_W, YARD_H, TAU } from "./world.js";
import { makeLand, makeSky, makeWater, shared, lightAt } from "./land.js";
import { makeGrass, makeForest, makeSmallThings, QUALITY, season } from "./plants.js";
import { nightGlow, V3, floorAt, underRoof } from "./kit.js";
import { buildHouse, buildFence, buildLock, buildFeeder, buildWaterer, buildFountain, PLACES, GATES, toX, toZ, toGX, toGY, inFarm } from "./farms.js";
import { switchFarm, setScene, photoJobs, photoDone, hasPhoto, trustOf, addTrust } from "./hooks.js";
import { updateFlock, newFrame, rigs, doTrick, pose } from "./flock.js";
import { makeRig } from "./birds.js";
import { me, setLook, listen, updatePlayer, walkTo3, jump, pickUpBird, putDown, holdAt, becomeBird, stopBeingBird, scratch, lookFwd, pad3, keys, stick } from "./player.js";
import { posePerson } from "./people.js";
import { poseAnimal } from "./animals.js";
import { buildPlaces, buildHome } from "./places.js";
import { makeParticles, makeWeather, makeFootprints, makeFarmThings, makeEgg, puff } from "./fx.js";
import { openMaker, updateMaker, maker, titleScreen } from "./hud.js";
import { startHerd, updateHerd } from "./livestock.js";
import { startStory, updateStory, did, S as story3, fixed, talking, hush, nowStep, partying } from "./story.js";
import { startExplore, updateExplore } from "./explore.js";
import { startBuild, updateBuild, rebuildHome, paintNow, mode as building, buildTap } from "./build.js";
import { startRanch, updateRanch } from "./ranch.js";
import { X } from "./bag.js";
import "./counts.js";
import { makeThunder } from "./storm.js";
import { startToys } from "./toys.js";
import { startGuests } from "./guests.js";
import { startMenu } from "./menu.js";
import { safely, watchPicture } from "./taps.js";
import { startFriends, updateFriends, openMail, askEgg } from "./friends.js";
import { close3, startCloseup, updateCloseup, closeupLight } from "./closeup.js";

const $ = (id) => document.getElementById(id), G3 = window.BIRD3D, cv = $("view"), touch = matchMedia("(pointer: coarse)").matches, q = new URLSearchParams(location.search);
export const world = { scene: null, cam: null, renderer: null, houses: {}, locks: {}, places: null, home: null, things: [], ticks: [], extra: [], onTap: [], paused: false, level: 0 };

// ---------- Build the world, one piece at a time, so the page can say how it's going ----------
const say = async (t, n) => { $("loadText").textContent = t; $("loadFill").style.width = n + "%"; await new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 250); }); };      // (the second timer keeps things loading if you peek at another app)
await say("Shaping the hills…", 5); buildLand();
const Q = QUALITY[q.get("q")] || QUALITY[touch ? "mid" : "high"]; await Promise.all([loadPhotos(Q === QUALITY.low), loadPeople(), loadBeasts(), loadBits()]);
const renderer = (world.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" }));
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.13; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = true; renderer.setClearColor("#000000", 0);
const scene3 = (world.scene = new THREE.Scene()), cam = (world.cam = new THREE.PerspectiveCamera(62, 1, 0.08, 4200)); scene3.fog = new THREE.FogExp2("#bcdcee", 0.0019);
makeLand(scene3); const sky = makeSky(scene3); makeWater(scene3); await say("Planting the trees…", 25);
const grass = makeGrass(scene3, Q.grass, Q.grassR), forest = makeForest(scene3, Q), small = makeSmallThings(scene3, Q, forest.mats); await say("Hammering the coops…", 52);
const sun = new THREE.DirectionalLight("#fff", 3); sun.castShadow = true; scene3.add(sun, sun.target); sun.shadow.mapSize.set(Q.shadow, Q.shadow); Object.assign(sun.shadow.camera, { left: -Q.shadowR, right: Q.shadowR, top: Q.shadowR, bottom: -Q.shadowR, near: 1, far: 260 }); sun.shadow.radius = 2.4; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
const hemi = new THREE.HemisphereLight("#bcdcee", "#6b6a45", 1); scene3.add(hemi); const lampA = new THREE.PointLight("#ffb866", 0, 13, 1.6), lampB = new THREE.PointLight("#ffb866", 0, 13, 1.6); scene3.add(lampA, lampB);
{      // something for shiny metal and gold to reflect
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 16, 12), c = [], p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10, k = new THREE.Color(y > 0.05 ? "#7fb2e0" : "#5a6a3a").lerp(new THREE.Color("#fff4e0"), Math.exp(-y * y * 30)); c.push(k.r, k.g, k.b); } g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); const pm = new THREE.PMREMGenerator(renderer); scene3.environment = pm.fromScene(s, 0.04).texture; scene3.environmentIntensity = 0.3; pm.dispose();
}
start();          // game.js: open the save and get the farm going (time only passes once you press Play)
await say("Putting up fences…", 62);
for (const id of FARM_ORDER) buildFence(scene3, id);
world.places = buildPlaces(scene3, X().fixed || {}); world.home = buildHome(scene3, paintNow()); for (const k in world.places) if (world.places[k].tick) world.ticks.push(world.places[k].tick);
await say("Waking the birds…", 78);

// ---------- Bird houses. They get rebuilt when you buy a bigger one. ----------
function checkHouses() {
  for (const id of FARM_ORDER) { const t = farms[id].tier || 1, B = world.houses[id]; if (B && B.tier === t) continue; if (B) { B.remove(); for (const r of rigs.values()) if (farms[id].birds.includes(r.c)) r.fresh = true; } const N = (world.houses[id] = buildHouse(scene3, id, t, nestCount(id), capacityOf(id) + 2)); N.tier = t; N.inc = buildIncubator(N); layoutInterior(); }
  for (const id of FARM_ORDER) { const L = world.locks[id], open = farms[id].unlocked; if (!open && !L) { world.locks[id] = buildLock(scene3, id, lockSign); } else if (open && L && L.obj) { scene3.remove(L.obj); L.place.walls.length = 0; L.obj = null; } }
}
function lockSign(id) { const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d"), F3 = FARMS[id]; g.fillStyle = "#f6e7c4"; g.fillRect(0, 0, 512, 256); g.textAlign = "center"; g.fillStyle = "#5a3a1e"; g.font = "900 62px ui-rounded, Nunito, system-ui, sans-serif"; g.fillText(F3.name, 256, 84); g.font = "90px sans-serif"; g.fillText(F3.emoji, 120, 200); g.font = "900 62px ui-rounded, Nunito, system-ui, sans-serif"; g.fillText(`${F3.price} eggs`, 320, 190); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function buildIncubator(B) {
  const p = B.N.incubator, g = new THREE.Group(), wood = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.5).translate(0, 0.07, 0), new THREE.MeshStandardMaterial({ color: "#f4f0e6", roughness: 0.5 })), glass = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 12, 0, TAU, 0, Math.PI / 2).scale(1, 0.72, 0.84).translate(0, 0.14, 0), new THREE.MeshStandardMaterial({ color: "#dff0f4", transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false })), glow = new THREE.Mesh(new THREE.CircleGeometry(0.25, 24).rotateX(-Math.PI / 2).scale(1, 1, 0.84).translate(0, 0.143, 0), new THREE.MeshStandardMaterial({ color: "#f2dca0", emissive: "#ff9a3c", emissiveIntensity: 0.5 })), light = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.01).translate(0.2, 0.07, 0.253), new THREE.MeshBasicMaterial({ color: "#58e07a" }));
  g.add(wood, glow, glass, light); g.position.set(p.x, p.y, p.z); B.obj.add(g); return { g, eggs: new Map() };
}
checkHouses();
const feeders = {}, waterers = {}; for (const id of FARM_ORDER) { const P = PLACES[id], at = (o, p) => { const x = toX(id, p.x), z = toZ(id, p.y); o.position.set(x, heightAt(x, z), z); scene3.add(o); return o; }; feeders[id] = at(buildFeeder(), P.feeder); if (P.waterer) waterers[id] = at(buildWaterer(), P.waterer); }
const particles = makeParticles(scene3), weather3 = makeWeather(scene3), footprint = makeFootprints(scene3), things3 = makeFarmThings(scene3, world.houses); const thunder3 = makeThunder(world); let fountain = null;

// ---------- Where you start: on your porch step, looking at the backyard ----------
export function putMe(x, z, yaw) { Object.assign(me, { x, z, y: floorAt(x, z, heightAt(x, z) + 1, 1), yaw, face: yaw + Math.PI, vy: 0, ground: true, goal: null, speed: 0, deep: 0 }); me.eyeY = me.y; }
{ const s = game.x3 && game.x3.me; if (s && isFinite(s.x) && isFinite(s.z) && Math.abs(s.x) < 300 && Math.abs(s.z) < 300) putMe(s.x, s.z, s.yaw || 0); else putMe(2.5, 15, 0.35); me.third = s ? s.third !== false : true; }
setLook(scene3, G3.visit ? G3.farmer.look : G3.farmer.look);
me.onStep = (x, z, face, side, wet) => { if (wet) { for (let i = 0; i < 5; i++) puff("drop", x, waterAt(x, z), z, { vx: (Math.random() - 0.5) * 1.4, vz: (Math.random() - 0.5) * 1.4, vy: 1.4 + Math.random(), grav: 7, life: 0.5, size: 0.07, color: "#bfe6f5" }); if (me.stepN % 3 === 0) Sound.splash(0); return; } if (floorAt(x, z, me.y) > heightAt(x, z) + 0.05) return; footprint(x, z, face, side, normalAt(x, z)); if (shared.uWet.value < 0.3 && shared.uSnow.value < 0.3 && me.speed > 4) puff("dust", x, heightAt(x, z) + 0.05, z, { life: 0.6, size: 0.2, grow: 0.5, a: 0.25, color: "#b8a078" }); };

// ================================================================
//  FITTING THE SCREEN, AND RUNNING SMOOTHLY
// ================================================================
const LEVELS = [1, 0.85, 0.72, 0.6, 0.5];          // if it's running slowly, draw a little less sharply
const shine = (world.shine = q.get("plain") === null ? makeShine(renderer, scene3, cam, shared.uSun, shared.uSunColor, shared.uMark) : null);
let tallness = innerHeight;      // how tall the picture really is (on an iPad it can be a bit taller than the page says)
function fit() { tallness = cv.clientHeight || innerHeight; const d = Math.min(devicePixelRatio || 1, Q.dpr) * LEVELS[world.level]; renderer.setPixelRatio(d); renderer.setSize(innerWidth, tallness, false); cam.aspect = innerWidth / tallness; cam.updateProjectionMatrix(); }
G3.onResize = fit; fit(); addEventListener("resize", fit); new ResizeObserver(() => { if (cv.clientHeight !== tallness) fit(); }).observe(cv);
let slow = 0, fast = 0; function tune(ms) { if (document.hidden) return; if (ms > 27) slow++; else if (ms < 18) fast++; if (slow + fast < 90) return; if (slow > 60 && world.level < LEVELS.length - 1) { world.level++; if (world.level === 2) grass.geometry.instanceCount = Math.round(Q.grass * 0.6); if (world.level === 4) { sun.castShadow = false; } fit(); } slow = fast = 0; }
// From the farm's measuring units to a spot on the screen (for eggs flying to your basket)
const pv = V3(); export const onScreen = (x, y, z) => { pv.set(x, y, z).project(cam); return { x: (pv.x * 0.5 + 0.5) * innerWidth, y: (-pv.y * 0.5 + 0.5) * tallness, front: pv.z < 1 }; };
G3.w2s = (gx, gy) => { const x = toX(game.farm, gx), z = toZ(game.farm, gy), s = onScreen(x, floorAt(x, z, me.y + 1, 0.3) + 0.2, z); return s.front ? { x: clamp(s.x, 0, innerWidth), y: clamp(s.y, 0, innerHeight) } : { x: innerWidth / 2, y: innerHeight * 0.8 }; };
G3.pan = (gx) => clamp((Math.cos(me.yaw) * (toX(game.farm, gx) - me.x)) / 14, -0.8, 0.8);

// ================================================================
//  GOING PLACES
// ================================================================
const fade = $("fade"); export function blink(then, ms = 420) { if (fade.classList.contains("on")) return; fade.classList.add("on"); setTimeout(() => { safely("door", then); setTimeout(() => fade.classList.remove("on"), 120); }, ms); }
G3.travel = (id, first) => { if (me.mode === "bird") stopBeingBird(); if (me.held) putDown(); Sound.whoosh(); blink(() => { checkHouses(); const [side, a] = GATES[id][0], f = FARM_SPOTS[id], hw = YARD_W / 2 - 1.5, hh = YARD_H / 2 - 1.5, p = { s: [f.x + a, f.z + hh, 0], n: [f.x + a, f.z - hh, Math.PI], e: [f.x + hw, f.z + a, Math.PI / 2], w: [f.x - hw, f.z + a, -Math.PI / 2] }[side]; putMe(p[0], p[1], p[2]); switchFarm(id); const F3 = FARMS[id]; toast(first && F3.welcome ? F3.welcome : `${F3.emoji} ${F3.name}`, first ? 3400 : 1800); }); };
G3.goTo = (to) => { if (to === "coop") { const B = world.houses[game.farm], p = B.at(B.doorX, 0, B.rampLen + 0.4); walkTo3(p.x, p.z, 0.5, () => { const a = B.at(B.doorX, 0, -1.3); walkTo3(a.x, a.z, 0.4); }); } };

// ================================================================
//  THINGS YOU CAN USE: tap one, or walk up and press the button (or E)
// ================================================================
// Each thing: { x, y, z, r: how big, label, act, near: how close you need to be }
const list = []; let nearThing = null; export const addThings = (fn) => world.things.push(fn);
function gather() {
  list.length = 0; const id = game.farm, B = world.houses[id], add = (x, y, z, r, label, act, near = 1.7, o = {}) => list.push({ x, y, z, r, label, act, near, ...o });
  if (G3.visit) { for (const fn of world.things) fn(add, id); return; }      // at a friend's farm you can't take things
  for (const [e, o] of things3.eggs) if (o.id === id) add(o.m.position.x, o.m.position.y, o.m.position.z, 0.16, e.golden ? "✨ Golden egg!" : "🥚 Collect", () => { if (o.yard) collectYardEgg(e); else collectNestEgg(e); me.reach = 0.35; }, 2, { first: 1, grab: true });
  const P = PLACES[id], up = (p, h) => { const x = toX(id, p.x), z = toZ(id, p.y); return [x, heightAt(x, z) + h, z]; };
  if (F.feeder < 0.96) add(...up(P.feeder, 0.5), 0.5, `🌽 Fill feeder (${Math.round(F.feeder * 100)}%)`, fillFeeder, 1.6); if (P.waterer && F.water < 0.96) add(...up(P.waterer, 0.4), 0.45, `💧 Fill water (${Math.round(F.water * 100)}%)`, fillWaterer, 1.6);
  const q3 = B.at(B.N.incubator.x, B.N.incubator.y + 0.2, B.N.incubator.z), ready = F.incubator.filter(eggReady).length; add(q3.x, q3.y, q3.z, 0.35, ready ? "🐣 Hatching time!" : "🥚 Incubator", openIncubator, 1.6);
  const d = B.at(B.doorX, B.H.fh + 1, 0.1), inside3 = B.local(me.x, me.z)[1] < 0 && B.local(me.x, me.z)[1] > -B.H.d; if (id === "backyard" && (F.doorClosed || isBedtime()) && !inside3) add(d.x, d.y, d.z, 0.7, F.doorClosed ? "🚪 Open the door" : allInside() ? "🌙 Shut the door for the night" : "🚪 Wait for everyone to go in…", () => { if (F.doorClosed) { F.doorClosed = false; Sound.door(); } else if (allInside()) tapHouse(); }, 2.2);
  const M = world.places.market, mk = (x) => M.at(x, 1.2, 0.9); for (const x of [-3.3, 3.3]) { const p = mk(x); add(p.x, p.y, p.z, 1.3, "🛒 Market", openMarket, 3.2); } const fr = SPOTS.fair; add(fr.x, heightAt(fr.x, fr.z) + 1.5, fr.z - 1, 2.5, "🏅 Enter the County Fair", openFair, 5.5);
  for (const k of FARM_ORDER) if (!farms[k].unlocked) for (const [s, a] of GATES[k]) { const f = FARM_SPOTS[k], x = s === "e" ? f.x + 22.6 : s === "w" ? f.x - 22.6 : f.x + a, z = s === "s" ? f.z + 17.6 : s === "n" ? f.z - 17.6 : f.z + a; add(x, heightAt(x, z) + 1.3, z, 1, `🔒 ${FARMS[k].name}`, openMap, 3.2); }
  for (const fn of world.things) fn(add, id);
}
const dist3 = (o) => Math.hypot(o.x - me.x, o.z - me.z, (o.y - me.y - 0.8) * 0.5);
const birdAt = (r) => r.rig.group.position, birdTop = (r) => r.rig.kit.S.top * r.rig.group.scale.y;
function pickBird(x, y, max = 26) { let best = null, bd = 1e9; for (const r of rigs.values()) { if (!r.rig.group.visible || r.c === me.held || r.c === me.bird || !F.birds.includes(r.c)) continue; const p = birdAt(r), h = birdTop(r), d = cam.position.distanceTo(p); if (d > max) continue; const s = onScreen(p.x, p.y + h * 0.5, p.z), rad = Math.max(26, (h * 0.75 * innerHeight) / (2 * Math.tan((cam.fov * Math.PI) / 360) * d)), m = Math.hypot(s.x - x, s.y - y); if (s.front && m < rad && d + (m / rad) * 2 < bd) { bd = d + (m / rad) * 2; best = r; } } return best; }
function tap(x, y) {
  if (maker.on || !started) return; if (me.mode === "bird") { const r = pickBird(x, y, 8); if (r) { Sound.call(r.c, 0); r.c.watch = 2; } else scratch(); return; }
  if (talking()) return; if (building.on) { buildTap(groundAt(x, y)); return; }
  for (const f of world.onTap) if (f(x, y)) return;
  const r = pickBird(x, y); let best = null, bd = 1e9; for (const o of list) { const s = onScreen(o.x, o.y, o.z); if (!s.front) continue; const d = cam.position.distanceTo(pv.set(o.x, o.y, o.z)); if (d > 45) continue; const rad = Math.max(30, (o.r * innerHeight) / (2 * Math.tan((cam.fov * Math.PI) / 360) * d)), m = Math.hypot(s.x - x, s.y - y); if (m < rad && d + (o.first ? -1 : 0) < bd) { bd = d + (o.first ? -1 : 0); best = o; } }
  if (best && (!r || bd < cam.position.distanceTo(birdAt(r)) - 0.3)) { if (dist3(best) < best.near) best.act(); else walkTo3(best.x, best.z, Math.max(0.5, best.near * 0.75), () => { if (dist3(best) < best.near + 0.6) best.act(); }); return; }
  if (r) { select(r.c); if (r.c.loc === "yard") { const d = Math.hypot(birdAt(r).x - me.x, birdAt(r).z - me.z); if (d < 5) pokeBird(r.c); r.c.watch = 3; if (d > 2.4) walkTo3(birdAt(r).x, birdAt(r).z, 1.3); } return; }
  select(null);      // (tapping the ground does nothing: you walk with the arrow pad, like in Minecraft)
}
export function groundAt(x, y, far = 90) { const d = V3((x / innerWidth) * 2 - 1, -(y / tallness) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize(), p = cam.position.clone(); let s = 0.3; for (let t = 0; t < far; t += s) { s = Math.max(0.15, t * 0.02); p.addScaledVector(d, s); const h = floorAt(p.x, p.z, p.y + 0.3, 0.3); if (p.y < h) { p.y = h; return p; } } return null; }

// ---------- The bird you tapped, and what you can do together ----------
let chosen = null; const bar = $("birdBar");
const button = (icon, text, fn, cls = "") => { const b = document.createElement("button"); b.type = "button"; b.className = "act " + cls; b.innerHTML = `<i>${icon}</i><span></span>`; b.lastChild.textContent = text; b.addEventListener("click", fn); return b; };
export function select(c) {
  chosen = c; bar.textContent = ""; bar.hidden = !c; if (!c) return; const t = trustOf(c), head = document.createElement("div"); head.className = "bird-head"; head.innerHTML = `<b></b><span class="trust" role="img"></span>`; head.firstChild.textContent = c.name; head.lastChild.setAttribute("aria-label", `Trusts you ${Math.round(t * 100)} percent`); for (let i = 0; i < 5; i++) { const h = document.createElement("i"); h.style.setProperty("--f", clamp(t * 5 - i) * 100 + "%"); head.lastChild.append(h); } bar.append(head);
  const row = document.createElement("div"); row.className = "acts";
  if (me.held === c) row.append(button("🌿", "Put down", () => { putDown(); select(null); }));
  else if (c.loc === "yard") { row.append(button("🤲", "Pick up", () => near(c, () => { if (c.loc === "yard" && t < 0.34 && !me.sneak && !keys.shift && Math.random() < 0.5) { c.vz = 180; c.flapT = 0.8; Sound.squawk(0); addTrust(c, 0.02); toast(`${c.name} is a little shy. Try sneaking up, or give treats and gentle pets first!`, 2600); } else if (pickUpBird(c)) select(c); }))); row.append(button("🖐️", "Pet", () => near(c, () => { me.reach = 1.6; petT = 1.6; petC = c; }))); if (!isBaby(c)) row.append(button("🐔", `Be ${c.name}`, () => { if (becomeBird(c)) { select(null); hud(); toast(`You are ${c.name}! Scratch for worms and flap up high.`, 2800); } }, "be")); if (t >= 0.75) row.append(button("🎓", "Trick", () => near(c, () => trick(c)))); }
  if (!G3.visit) row.append(button("📖", "Card", () => openCard(c))); else if (c.growth >= 1 && canLay(c)) row.append(button("🥚", "Ask for an egg", () => askEgg(c), "be")); bar.append(row);
}
const near = (c, then) => { const r = rigs.get(c.id); if (!r) return; const p = birdAt(r); if (Math.hypot(p.x - me.x, p.z - me.z) < 1.9) then(); else walkTo3(p.x, p.z, 1.2, () => { const d = Math.hypot(birdAt(r).x - me.x, birdAt(r).z - me.z); if (d < 2.4) then(); else near(c, then); }); };
let petT = 0, petC = null; const TRICKS = ["spin", "bow", "hop", "dance", "wave", "sing"];
function trick(c) { const k = c.x3.tricks || (c.x3.tricks = []); if (k.length < TRICKS.length && Math.random() < (k.length ? 0.3 : 1)) { const t = TRICKS[k.length]; k.push(t); toast(`🎓 ${c.name} learned a new trick: ${t}!`, 2600); Sound.fanfare(); } const t = k[Math.floor(Math.random() * k.length)]; if (INTERRUPTIBLE.has(c.state)) { c.state = "petted"; c.t = 2.4; c.goal = null; } doTrick(c, t); if (t === "sing") Sound.eggSong(0); else Sound.call(c, 0); c.joy = clamp(c.joy + 0.05); addTrust(c, 0.01); choreTick("pet"); const r = rigs.get(c.id), p = birdAt(r); for (let i = 0; i < 6; i++) puff("sparkle", p.x + (Math.random() - 0.5) * 0.5, p.y + 0.3 + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 0.5, { life: 0.9, size: 0.12, vy: 0.3, color: "#fff2b8", vr: 2 }); }

// ---------- Buttons ----------
export function hud() {
  const bird = me.mode === "bird", ride = me.mode === "ride"; document.body.classList.toggle("as-bird", bird); document.body.classList.toggle("as-ride", ride); $("btnView").hidden = bird || ride; $("btnTreat").hidden = bird || ride; $("btnScratch").hidden = !bird; $("btnCall").hidden = !bird; $("btnMe").hidden = !bird && !ride; $("btnMe").lastElementChild.textContent = ride ? "Hop down" : "Be me"; $("btnBuild").hidden = bird || ride; $("btnJump").firstElementChild.textContent = bird ? "🪽" : "⬆️"; $("btnJump").lastElementChild.textContent = bird ? "Flap" : "Jump"; $("btnView").firstElementChild.textContent = me.third ? "👁️" : "🧍"; $("btnView").lastElementChild.textContent = me.third ? "My eyes" : "See me";
}
const click = (id, fn) => $(id).addEventListener("click", (e) => { e.currentTarget.blur(); fn(); });
function flip() { if (me.mode !== "walk") return; me.third = !me.third; me.camD = 0.4; if (me.third) me.pitch = Math.min(me.pitch, -0.05); hud(); Sound.tick(); toast(me.third ? "Third person: you can see yourself" : "First person: looking through your own eyes", 1500); }
function toss() {
  if (me.held) { putDown(); select(null); } const x = me.x - Math.sin(me.yaw) * 1.9, z = me.z - Math.cos(me.yaw) * 1.9; if (!inFarm(game.farm, x, z)) { toast("Toss treats inside one of your farmyards, where your birds are", 2000); return; } if (darkness() > 0.5) { toast("It's late. The birds are sleepy!", 1600); return; }
  me.reach = 0.5; scatter({ x: toGX(game.farm, x), y: toGY(game.farm, z) });
}
click("btnView", flip); click("btnTreat", toss); click("btnScratch", scratch); click("btnCall", () => { const c = me.bird; if (!c) return; c.beakOpenT = 0.5; if (isRooster(c) && Sound.crow) Sound.crow(0); else Sound.call(c, 0); for (const o of F.birds) if (o !== c && o.loc === "yard" && Math.hypot(o.x - c.x, o.y - c.y) < 300 && Math.random() < 0.6) { o.watch = 2; setTimeout(() => Sound.call(o, panX(o.x), 0.6), 400 + Math.random() * 900); } }); click("btnMe", () => { if (me.mode === "bird") { stopBeingBird(); hud(); } else if (world.dismount) world.dismount(); });
// THE GRAB BUTTON. It uses whatever is closest. If you press a little too early, it remembers for half a second.
let early = 0, touched = false; const canGrab = () => chosen && chosen.loc === "yard" && me.mode === "walk" && bar.querySelector(".act");
$("use").addEventListener("pointerdown", () => { touched = true; }); $("use").addEventListener("click", () => { if (touched) touched = false; else use(); });      // (a touch already counted when your finger went down)
function use() { nearest(ready3); const t = nearThing; early = 0; if (t) { t.act(); gather(); nearest(ready3); } else { const b = canGrab(); if (b) b.click(); else if (ready3) early = 0.5; } }
function holding(dt) { early = Math.max(0, early - dt); if (!stick.use && !early) return; gather(); nearest(ready3); if (nearThing && (early > 0 || nearThing.grab)) { early = 0; const t = nearThing; t.act(); gather(); nearest(ready3); } }
listen(cv, { tap, jump, use, view: flip, rubStart: (x, y) => { if (me.mode !== "walk" || maker.on || !started) return null; const r = pickBird(x, y, 3.4); return r ? r.c : null; }, rub: (c, d) => { petBird(c, d); me.reach = 0.4; c.watch = 1; } });
click("btnFarmer", () => openMaker(false));

// ---------- Helpful hints, one at a time ----------
const HINTS = [["walk3", () => touch ? (pad3.kind === "dpad" ? "Walk with the arrows. Drag anywhere to look around. Tap forward twice to sprint!" : "Drag on the left side to walk. Drag on the right side to look around.") : "Use W A S D to walk, and drag to look around. Tap W twice to sprint, hold Shift to sneak.", () => me.walked > 6], ["tapBird3", () => "Tap one of your birds!", () => !!chosen], ["treat", () => "Press 🌾 to toss some treats and watch them come running", () => game.hints.treat], ["hold", () => "Pick up a bird and give it a cuddle", () => game.hints.hold], ["view3", () => "Press 👁️ to see through your own eyes", () => !me.third], ["be3", () => "Tap a bird, then press 🐔 to BE that bird!", () => me.mode === "bird"]];
window.pickCoach = function () { const el3 = $("hint"); if (!started || maker.on || close3.on || openSheet || talking() || building.on || nowStep().ch > 1) { el3.hidden = true; return; } for (const [k, text, done] of HINTS) { if (game.hints[k] && done !== true) { if (k === "treat" || k === "hold" || game.hints[k] === true) continue; } if (done()) { game.hints[k] = true; continue; } el3.hidden = false; { const q = $("quest"), r = q.hidden ? 0 : q.getBoundingClientRect().bottom; el3.style.top = r ? r + 8 + "px" : ""; } if (el3.textContent !== text()) el3.textContent = text(); return; } el3.hidden = true; };
window.positionCoach = function () {};

// ================================================================
//  PHOTOS OF BIRDS FOR THE MENUS
// ================================================================
const booth = new THREE.Scene(), bcam = new THREE.PerspectiveCamera(24, 1, 0.05, 30); booth.add(new THREE.HemisphereLight("#ffffff", "#b8a888", 2.1)); { const k = new THREE.DirectionalLight("#fff4e0", 2.6); k.position.set(-1.5, 3, 3); booth.add(k); const b = new THREE.DirectionalLight("#dfeaff", 1); b.position.set(2, 2, -3); booth.add(b); }
const box = new THREE.Box3(), bs = V3(), bc = V3();
function snap(job) {
  const c = job.c, baby = isBaby(c), rig = makeRig(lookOf(c), { baby, male: isRooster(c) }), P = { fan: c.fan > 0.5 ? 1 : 0, look: 0.15, beak: 0 }; for (let i = 0; i < 4; i++) pose(rig, P, 0.1); booth.add(rig.group); rig.group.updateMatrixWorld(true);
  rig.kit.near.boundingBox || rig.kit.near.computeBoundingBox(); box.copy(rig.kit.near.boundingBox); if (rig.show && P.fan) box.union(new THREE.Box3(V3(-rig.kit.S.top * 0.75, 0, -0.4), V3(rig.kit.S.top * 0.75, rig.kit.S.top * 1.15, 0.3))); box.getSize(bs); box.getCenter(bc); const asp = job.w / job.h, yaw = P.fan ? 0.35 : 1.02, wide = Math.abs(Math.sin(yaw)) * bs.z + Math.cos(yaw) * bs.x, need = Math.max(bs.y * 1.1, (wide * 1.06) / asp), d = need / (2 * Math.tan((bcam.fov * Math.PI) / 360)) + bs.z * 0.35; bcam.aspect = asp; bcam.updateProjectionMatrix(); bcam.position.set(bc.x - Math.sin(yaw) * d, bc.y + d * 0.13, bc.z + Math.cos(yaw) * d); bcam.lookAt(bc);
  const pr = renderer.getPixelRatio(), W = Math.min(cv.width, job.cv.width), H = Math.min(cv.height, job.cv.height), g = shared.uSunGlow.value, tc = shared.uSunColor.value.clone(); shared.uSunGlow.value = 0.5; shared.uSunColor.value.set("#fff2d8"); const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setViewport(0, 0, W / pr, H / pr); renderer.setScissor(0, 0, W / pr, H / pr); renderer.setScissorTest(true); renderer.render(booth, bcam); photoDone(job, { cv, x: 0, y: cv.height - H, w: W, h: H }); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.shadowMap.autoUpdate = sh; shared.uSunGlow.value = g; shared.uSunColor.value.copy(tc); booth.remove(rig.group); rig.dispose();
}

// ================================================================
//  ONE FRAME
// ================================================================
const fwd = V3(), ctx3 = { scene: scene3, cam, fwd, houses: world.houses, held: null, holdAt, me, loading: true }; let last = performance.now(), slowT = 0, nearT = 0, flew = false, walkX = me.x, walkZ = me.z; me.walked = 0;
const fallTint = new THREE.Color("#8a8040"), fallTint2 = new THREE.Color("#a8904a"), G0 = new THREE.Color("#5f8033"), G1 = new THREE.Color("#9aa156"), seas = { fall: 0, bare: 0, bloom: 0, snow: 0, wet: 0, ready: false };
function seasons(dt) { const s = SEASONS[seasonIndex()].id, k = seas.ready ? Math.min(1, dt * 0.35) : 1; seas.ready = true; const to = (n, v) => (seas[n] += (v - seas[n]) * k); to("fall", s === "fall" ? 1 : 0); to("bare", s === "winter" ? 0.8 : 0); to("bloom", s === "spring" ? 1 : 0); to("snow", s === "winter" ? 1 : 0); season.uFall.value = seas.fall; season.uBare.value = seas.bare; season.uBloom.value = seas.bloom; shared.uSnow.value = seas.snow * 0.9; const rain = weatherNow() === "rain" ? weather.amount : 0; seas.wet = rain > seas.wet ? damp(seas.wet, rain, 0.3, dt) : damp(seas.wet, rain, 0.03, dt); shared.uWet.value = seas.wet; shared.uGrassA.value.copy(G0).lerp(fallTint, seas.fall * 0.6); shared.uGrassB.value.copy(G1).lerp(fallTint2, seas.fall * 0.7); shared.uWind.value = damp(shared.uWind.value, 1 + rain * 0.9 + Math.sin(shared.uTime.value * 0.07) * 0.3, 0.5, dt); }
function light() {
  const gray = (weatherNow() === "clear" ? 0 : 1) * weather.amount * (isStorming() ? 1.1 : 0.92), L = lightAt(game.time, Math.min(1, gray)), night = L.night; shared.uSkyTop.value.copy(L.top); shared.uSkyLow.value.copy(L.low); shared.uSun.value.copy(L.sunDir); shared.uMoon.value.copy(L.moonDir); shared.uSunColor.value.copy(L.sun); shared.uNight.value = night; shared.uSunGlow.value = (1 - night) * (1 - gray * 0.8); shared.uCloud.value = damp(shared.uCloud.value, 0.45 + gray * 0.5, 1, 0.02); scene3.fog.color.copy(L.low); scene3.fog.density = 0.0019 + gray * 0.004; hemi.color.copy(L.low).lerp(moonGlow, night * 0.75); hemi.groundColor.lerp(indoors() ? warmFloor : grassGlow, 0.1); world.inK = (world.inK || 0) + ((indoors() ? 1 : 0) - (world.inK || 0)) * 0.08; hemi.intensity = (L.amb * 1.4 + night * 1.25) * (1 + world.inK * 0.45); scene3.environmentIntensity = L.amb * 0.5; nightGlow();
  const d = night > 0.5 ? L.moonDir : L.sunDir, R = Q.shadowR, t = (2 * R) / Q.shadow, cx = Math.round((cam.position.x - Math.sin(me.yaw) * R * 0.55) / t / 4) * t * 4, cz = Math.round((cam.position.z - Math.cos(me.yaw) * R * 0.55) / t / 4) * t * 4; sun.target.position.set(cx, heightAt(cx, cz), cz); sun.position.copy(sun.target.position).addScaledVector(d, 130); sun.color.copy(L.sun); sun.intensity = L.power;
  const B = world.houses[game.farm], A = B.at(B.N.lamp.x, B.N.lamp.y - 0.3, B.N.lamp.z), h = world.home; const inB = B.local(me.x, me.z), hm = Math.hypot(me.x - h.x, me.z - h.z) < 18; lampA.position.copy(A); const inH = Math.abs(inB[0]) < B.H.w / 2 && inB[1] < 0.2 && inB[1] > -B.H.d; lampA.intensity = Math.max(night * 9, inH ? 9 : 0); lampA.distance = Math.max(9, B.H.w * 1.5); const fairP = world.places.fair, party = partying() && Math.hypot(me.x - fairP.x, me.z - fairP.z) < 70; lampB.color.set(party ? "#ffb060" : lampA.color); lampB.distance = party ? 34 : 15; lampB.position.copy(party ? fairP.at(0, 5.5, 9) : hm ? h.at(0, 2.5, -3.6) : world.places.redbarn.at(0, 3, -6)); lampB.intensity = party ? 90 : Math.max(night * 11, hm || Math.hypot(me.x - world.places.redbarn.x, me.z - world.places.redbarn.z) < 16 ? 5 : 0); return { night, L };
}
export const incEggs = (B, st, dt) => { const M = B.inc.eggs; st.incubator.forEach((e, i) => { let o = M.get(e); if (!o) { o = makeEgg(e.breed, e.egg); B.inc.g.add(o); M.set(e, o); } const n = Math.max(3, st.incubator.length), a = (i / n) * TAU, r = n > 5 ? 0.15 : 0.11, w = eggReady(e) || (e.crack || 0) > 0 ? Math.sin(shared.uTime.value * 18 + i) * 0.16 * (Math.sin(shared.uTime.value * 1.3 + i * 2) > 0.2 ? 1 : 0.1) : 0; o.position.set(Math.cos(a) * r, 0.19, Math.sin(a) * r * 0.84); o.rotation.set(1.35 + w, a * 2, w); o.visible = !e.baby; }); for (const [e, o] of M) if (!st.incubator.includes(e)) { B.inc.g.remove(o); M.delete(e); } void dt; };

let even = 1 / 60;
function frame(now) {
  const ms = now - last, raw = Math.min(0.1, Math.max(0.001, ms / 1000)); last = now; even = Math.abs(raw - even) > even * 0.6 ? raw : even + (raw - even) * 0.15; step(even);      // (tiny timing wobbles are smoothed out)
  if (world.booted) tune(ms);
}
function step(dt) {
  shared.uTime.value += dt; if (started && !maker.on && !world.paused) { const n = Math.max(1, Math.ceil(dt / 0.034)); for (let i = 0; i < n; i++) safely("rules", () => update(dt / n));      // the birds move a little every single frame, so they glide instead of jerking
    }
  seasons(dt); newFrame(); const on = started && !maker.on;
  if (on) { if (close3.on) me.goal = null; else if (!openSheet && !talking()) updatePlayer(dt, cam); else { me.goal = null; updatePlayer(dt, cam); } me.walked += Math.hypot(me.x - walkX, me.z - walkZ); walkX = me.x; walkZ = me.z; } else updateMaker(dt, cam, me, world);
  cam.updateMatrixWorld(); lookFwd(fwd); if (!on) cam.getWorldDirection(fwd); shared.uCam.value.copy(cam.position);
  // which farm are you at? are you indoors?
  slowT -= dt; if (slowT <= 0 && on) { slowT = 0.3; checkHouses(); for (const id of FARM_ORDER) if (id !== game.farm && farms[id].unlocked && me.mode !== "bird" && inFarm(id, me.x, me.z, 3)) { if (me.held) { toast(`${me.held.name} hops down and heads back home`, 2000); putDown(); } select(null); switchFarm(id); toast(`${FARMS[id].emoji} ${FARMS[id].name}`, 1800); } const B = world.houses[game.farm], [lx, lz] = B.local(me.x, me.z); setScene(Math.abs(lx) < B.H.w / 2 && lz < -0.05 && lz > -B.H.d && me.y > B.y + B.H.fh - 0.2 && me.y < B.y + B.H.fh + B.H.wh ? "coop" : "yard"); if (!G3.noSave) { game.x3 = game.x3 || {}; if (me.mode === "walk") game.x3.me = { x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(2), third: me.third }; } friends(); if (chosen && !F.birds.includes(chosen)) select(null); if ((F.fountain || farms.backyard.tier === 3) && !fountain) { const p = PLACES.backyard.fountain; fountain = buildFountain(); const x = toX("backyard", p.x), z = toZ("backyard", p.y); fountain.position.set(x, heightAt(x, z), z); scene3.add(fountain); } }
  for (const id of FARM_ORDER) { const B = world.houses[id], st = farms[id], shut = st.doorClosed ? 1 : 0; B.door.rotation.y = damp(B.door.rotation.y, shut ? 0 : -2.05, 5, dt); B.doorWall.off = !shut; if (feeders[id].fill) { const v = id === game.farm ? shown.feeder : st.feeder; feeders[id].fill.scale.y = Math.max(0.05, v); feeders[id].fill.visible = v > 0.03; } if (waterers[id]) { const v = id === game.farm ? shown.water : st.water; waterers[id].fill.scale.y = Math.max(0.03, v); waterers[id].ring.visible = v > 0.03; } incEggs(B, st, dt); }
  if (petT > 0 && petC) { petT -= dt; petBird(petC, dt * 90); petC.watch = 1; if (petT <= 0) { addTrust(petC, 0.02); if (chosen === petC) select(petC); petC = null; } }
  ctx3.held = me.held; safely("flock", () => updateFlock(ctx3, dt)); const { night } = light(), rain = weatherNow() === "rain" ? weather.amount : 0, snow = weatherNow() === "snow" ? weather.amount : 0; for (const t of world.ticks) safely("tick", () => t(dt, night)); safely("herd", () => updateHerd(dt, cam, night)); safely("ranch", () => updateRanch(dt)); safely("explore", () => updateExplore(dt)); safely("build", () => updateBuild(dt, night, rain)); safely("story", () => updateStory(dt, cam, night, on && !G3.visit)); safely("friends", () => updateFriends(dt, on)); thunder3.update(dt, on && isStorming(), indoors());
  things3.update(cam, dt, night, rain > 0.3); particles.update(cam, dt, night, rain > 0.3); weather3.update(indoors() ? 0 : rain, indoors() ? 0 : snow, night); forest.update(cam.position, cam.rotation.y); small.update(cam.position); smoke(dt);
  nearT -= dt; if (nearT <= 0) { nearT = 0.12; safely("near", () => { gather(); nearest(on); }); } if (stick.use || early) safely("grab", () => holding(dt));
  // pictures for the menus, then the big picture
  let n = ctx3.loading ? 0 : 2; while (n-- > 0 && photoJobs.length) { const first = photoJobs.findIndex((q) => q.cv.id === "portrait"), j = photoJobs.splice(Math.max(0, first), 1)[0]; if (!j.cv.isConnected && j.cv.id !== "portrait" && photoJobs.length > 30) continue; if (hasPhoto(j.key)) photoDone(j); else snap(j); } if (cardBird) { world.cardT = (world.cardT || 0) - dt; if (world.cardT <= 0) { world.cardT = 0.5; drawPortrait(portraitEl, Object.assign({}, cardBird), 190, 160); } }
  if (close3.on) { updateCloseup(dt); closeupLight(); renderer.render(close3.scene, close3.cam); } else if (shine && world.level < 4) shine.draw({ shade: Q.shade && world.level < 3, glow: true, beams: Q.beams && world.level < 2 }, shared.uSunGlow.value * (1 - world.inK)); else renderer.render(scene3, cam);      // (see shine.js)
  // soft leaf edges leave see-through dots in the picture. Fill them in, so the web page behind the game can't peek out
  { const gl = renderer.getContext(); gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 0); gl.colorMask(true, true, true, true); }
  if (fx.flyers.length) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, worldCanvas.width, worldCanvas.height); drawFlyers(ctx); flew = true; } else if (flew) { flew = false; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, worldCanvas.width, worldCanvas.height); } if (openSheet === hatchSheet) drawHatchSlots(); if (candleEgg) drawCandle();
}
const moonGlow = new THREE.Color("#8fa4dc"), warmFloor = new THREE.Color("#a8947a"), grassGlow = new THREE.Color("#6b6a45"), indoors = () => scene === "coop" || underRoof(cam.position.x, cam.position.y, cam.position.z);
let ready3 = false, tipT = 0; const useEl = $("use"), useIcon = useEl.children[0], useWord = useEl.children[1];
function nearest(on) {
  ready3 = on && me.mode !== "bird" && !openSheet && !talking() && !building.on; nearThing = null; const riding = me.mode === "ride"; useEl.hidden = !ready3; if (!ready3) return;
  const ahead = clamp(me.speed * 0.25, 0, 1.5); let bd = 1e9;      // when you run, you can reach a bit farther, so you never have to slow down
  for (const o of list) {
    if (riding && !o.ride) continue;      // (on your ride you can still talk, build and pick things up)
    const d = dist3(o) - (riding ? 1.2 : 0); if (d > o.near + ahead) continue; const a = Math.atan2(-(o.x - me.x), -(o.z - me.z)), off = Math.abs(Math.atan2(Math.sin(a - me.yaw), Math.cos(a - me.yaw))), s = d + off * 0.8 - (o.first || 0); if (s < bd && (off < 1.5 || d < (o.grab ? 0.9 + ahead : 0.9))) { bd = s; nearThing = o; }
  }
  const b = nearThing ? null : canGrab(), label = nearThing ? nearThing.label : b ? b.textContent : "", cut = label.search(/[\w(]/), icon = nearThing ? label.slice(0, Math.max(0, cut)).trim() : b ? b.firstChild.textContent : ""; useEl.classList.toggle("idle", !label);
  const pic = icon || "✋", word = b ? b.lastChild.textContent : label.slice(Math.max(0, cut)); if (useIcon.textContent !== pic) useIcon.textContent = pic; if (useWord.textContent !== word) { useWord.textContent = word; useEl.setAttribute("aria-label", word || "Grab"); }
  if (nearThing && nearThing.grab && !tipT && me.speed > 2) { tipT = 1; try { if (!localStorage.getItem("birdfarm3d.grabtip")) { localStorage.setItem("birdfarm3d.grabtip", "1"); toast("✋ Hold the grab button while you run to pick up everything you pass!", 3600); } } catch (e) { /* storage is off */ } }
}
// ---------- Birds who trust you come and say hello ----------
function friends() { if (me.mode === "bird" || isBedtime() || !inFarm(game.farm, me.x, me.z)) return; const gx = toGX(game.farm, me.x), gy = toGY(game.farm, me.z); for (const c of F.birds) { if (c.loc !== "yard" || c === me.held) continue; const d = Math.hypot(c.x - gx, c.y - gy), t = trustOf(c); if (c.state === "treatPeck" && d < 190) addTrust(c, 0.0035); if (t > 0.62 && d > 90 && d < 700 && INTERRUPTIBLE.has(c.state) && !c.goal && c.food > 0.3 && Math.random() < (t - 0.55) * 0.12) { const a = Math.random() * TAU; c.goal = null; window.avoidSpots; const [tx, ty] = avoidSpots(gx + Math.cos(a) * 55, gy + Math.sin(a) * 55, canWater(c)); walkTo(c, tx, ty, SETTINGS.henSpeed * (d > 300 ? 2.6 : 1.5)); } if (d < 130 && t > 0.5 && c.state === "idle" && Math.random() < 0.2) c.watch = 1.5; } }
let smokeT = 0; function smoke(dt) { smokeT -= dt; if (smokeT > 0) return; smokeT = 0.35; const at = (p, s, a) => { if (cam.position.distanceTo(p) < 130) puff("smoke", p.x, p.y, p.z, { vx: 0.25 + Math.random() * 0.2, vy: 0.55, life: 5, size: s, grow: 0.35, a, color: "#dcdcdc", rot: Math.random() * 6, vr: 0.2 }); }; if (shared.uNight.value > 0.2 || seas.snow > 0.5) at(world.home.chimney, 0.5, 0.3); at(world.places.camp.fire, 0.3, 0.22); }

// ---------- The story, the animals, and everything you build ----------
Object.assign(world, { onScreen, select, hud, blink, rebuildHome, small, cam });
// A picture of an animal for its card
world.photo = (out, A) => { for (let i = 0; i < 3; i++) poseAnimal(A, { speed: 0, up: 0.2 }, 0.1); booth.add(A.group); A.group.position.set(0, 0, 0); A.group.rotation.set(0, 0, 0); A.group.updateMatrixWorld(true); box.setFromObject(A.group); box.getSize(bs); box.getCenter(bc); const asp = out.width / out.height, yaw = 0.95, wide = Math.sin(yaw) * bs.z + Math.cos(yaw) * bs.x, need = Math.max(bs.y * 1.12, (wide * 1.02) / asp), d = need / (2 * Math.tan((bcam.fov * Math.PI) / 360)) + bs.z * 0.3; bcam.aspect = asp; bcam.updateProjectionMatrix(); bcam.position.set(bc.x + Math.sin(yaw) * d, bc.y + d * 0.1, bc.z + Math.cos(yaw) * d); bcam.lookAt(bc); const pr = renderer.getPixelRatio(), W = Math.min(cv.width, out.width), H = Math.min(cv.height, out.height), sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setViewport(0, 0, W / pr, H / pr); renderer.setScissor(0, 0, W / pr, H / pr); renderer.setScissorTest(true); renderer.clear(); renderer.render(booth, bcam); out.getContext("2d").drawImage(cv, 0, cv.height - H, W, H, 0, 0, out.width, out.height); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.shadowMap.autoUpdate = sh; booth.remove(A.group); };
Object.assign(world, { groundAt, eggFor: (e) => makeEgg(e.breed, e.egg, e.golden) }); startMenu(); startFriends(world); startCloseup(world); startHerd(scene3); startRanch(world); startBuild(world); startExplore(world); startToys(world); startGuests(world); startStory(world);
// The farm's chores count for the story too. (Hatched birds remember which year they're from.)
const chore2 = window.choreTick; window.choreTick = function (id, n = 1) { chore2(id, n); if (id === "hatch") for (const f of FARM_ORDER) for (const c of farms[f].birds) if (c.growth < 0.3) { trustOf(c); if (!c.x3.year3) c.x3.year3 = story3().year; } if (id !== "fair") did(id, n); };
const ribbon2 = window.awardRibbon; window.awardRibbon = function () { const n = (game.ribbons || []).length; ribbon2(); if ((game.ribbons || []).length > n) did("ribbon"); };

// ---------- Ready! ----------
await say("Almost there…", 90); step(0.02); ctx3.loading = false; renderer.compile(scene3, cam); window.world3Ready = true; await say("Ready!", 100); hud(); titleScreen(world, () => { begin(); hud(); });
document.body.classList.add("ready"); setTimeout(() => { $("loading").hidden = true; world.booted = true; }, 700); last = performance.now(); renderer.setAnimationLoop(frame); watchPicture(cv, () => { save(); G3.keep(); });
Object.assign(window, { world3: world, me3: me, step3: step, story3, close3, openMail3: openMail, askEgg3: askEgg, did3: did, hush3: hush, near3: () => nearThing, list3: list, X3: X, THREE, putMe3: putMe, rigs3: rigs, tap3: tap, select3: select, posePerson });
if (q.has("watch") || q.has("dev")) import("./dev.js");
