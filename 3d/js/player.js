/*
  ================================================================
   player.js — YOU, WALKING AROUND
  ================================================================
  Touch:     drag on the LEFT to walk, drag on the RIGHT to look,
             tap something to use it, tap the ground to walk there.
  Keyboard:  W A S D or arrows to walk, tap W twice to sprint, Shift to sneak, Space to jump,
             E to use what's in front of you, V to switch the view,
             drag the mouse to look around.

  There are two views: FIRST PERSON (through your own eyes) and THIRD
  PERSON (the camera floats behind you, so you can see yourself).
  You can also BE one of your birds! Then the camera drops way down low.
*/
import * as THREE from "../lib/three.module.js";
import { clamp, lerp, damp, smooth, heightAt, waterAt, normalAt, HALF } from "./world.js";
import { floorAt, bump, solidPlaces, V3, roofAt, cut3 } from "./kit.js";
import { buildPerson, posePerson, START_LOOK } from "./people.js";
import { rigs, pose, poseOf, sizeOf } from "./flock.js";
import { toGX, toGY, toX, toZ, inFarm } from "./farms.js";
import { addTrust } from "./hooks.js";

export const me = {
  x: 2, y: 9, z: 26, vy: 0, yaw: 0, pitch: -0.08, face: Math.PI,      // where you are and which way you look
  third: true, mode: "walk",                                          // mode: "walk", "bird" or "ride"
  speed: 0, ground: true, held: null, bird: null, person: null, reach: 0, air: 0, goal: null, sit: 0, stepT: 0,
};
// These are Minecraft's real numbers (1 block = 1 meter). A jump goes 1.25 blocks high.
export const WALK = 4.317, RUN = 5.612, SNEAK = 1.295, JUMP = 8.95, GRAVITY = 32, STEP_UP = 0.6;
export const stick = { x: 0, y: 0, on: false, jump: false, use: false }, keys = {};
// Walking with your thumb: "dpad" = arrow buttons (like Minecraft Pocket Edition), "stick" = a joystick
export const pad3 = { kind: localStorage.getItem("birdfarm3d.pad") === "stick" ? "stick" : "dpad" };
export const lookFwd = (o = V3()) => o.set(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));

export function setLook(scene3, look) {
  if (me.person) { scene3.remove(me.person.group); me.person.dispose(); }
  me.person = buildPerson(look || START_LOOK); scene3.add(me.person.group);
}

// ================================================================
//  FINGERS, MOUSE AND KEYS
// ================================================================
/* LETTING GO. A phone doesn't always tell us when a finger lifts: a message can slide down, somebody can
   start talking and hide the arrows, or you might switch apps. Then you'd walk forever! So everything you
   can HOLD goes in this list, and we keep checking that a finger is really still there. */
const holds = [];        // { el: the button, off: what to do when you let go, n: how many fingers we think are on it }
export function letGo() { for (const h of holds) h.off(); for (const k in keys) keys[k] = false; stick.jump = stick.use = false; me.sprint = false; }
function watchFingers() {
  // e.touches is every finger on the screen right now, so it's always the truth
  const look = (e) => { for (const h of holds) { let n = 0; for (const t of e.touches) if (h.el.contains(t.target)) n++; if (n < h.n()) h.off(); } };
  for (const t of ["touchstart", "touchend", "touchcancel"]) addEventListener(t, look, { capture: true, passive: true });
  addEventListener("blur", letGo); addEventListener("pagehide", letGo); document.addEventListener("visibilitychange", () => { if (document.hidden) letGo(); });
}
// on: { tap(x, y), rubStart(x, y) -> bird or null, rub(bird, distance), use(), view(), jump() }
export function listen(cv, on) {
  const ids = new Map(), pad = document.getElementById("pad"), nub = document.getElementById("nub"), R = 52;
  cv.addEventListener("pointerdown", (e) => {
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* fine */ }
    const touch = e.pointerType !== "mouse", left = touch && pad3.kind === "stick" && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.28 && ![...ids.values()].some((q) => q.walk);
    const q = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: 0, walk: left, rub: left ? null : on.rubStart(e.clientX, e.clientY) };
    ids.set(e.pointerId, q);
  });
  cv.addEventListener("pointermove", (e) => {
    const q = ids.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; q.moved += Math.hypot(dx, dy);
    if (q.walk) {
      if (q.moved > 8 && !stick.on) { stick.on = true; me.goal = null; pad.hidden = false; pad.style.left = q.x0 + "px"; pad.style.top = q.y0 + "px"; }
      if (stick.on) { let ax = q.x - q.x0, ay = q.y - q.y0; const d = Math.hypot(ax, ay), k = d > R ? R / d : 1; nub.style.transform = `translate(${ax * k}px,${ay * k}px)`; stick.x = (ax * k) / R; stick.y = (ay * k) / R; if (d > R * 1.7 && ay < 0) me.sprint = true; }      // push way past the edge to sprint
      return;
    }
    if (q.rub && q.moved > 8) { on.rub(q.rub, Math.hypot(dx, dy)); return; }
    if (q.moved < 6) return;
    const s = e.pointerType === "mouse" ? 0.0042 : 0.0056; me.yaw -= dx * s; me.pitch = clamp(me.pitch - dy * s, -1.25, 1.15);
  });
  const up = (e) => {
    const q = ids.get(e.pointerId); if (!q) return; ids.delete(e.pointerId);
    if (q.walk) { stick.on = false; stick.x = stick.y = 0; pad.hidden = true; }
    if (e.type === "pointerup" && q.moved < 10 && performance.now() - q.t < 500) on.tap(q.x, q.y);
  };
  arrows(on); watchFingers(); holds.push({ el: cv, n: () => ids.size, off: () => { ids.clear(); if (pad3.kind === "stick") { stick.on = false; stick.x = stick.y = 0; } pad.hidden = true; } });
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { me.zoom = clamp((me.zoom || 1) * (1 + Math.sign(e.deltaY) * 0.1), 0.6, 2); }, { passive: true });
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea")) return; if (e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase(); if (keys[k]) return; keys[k] = true;
    if (k === " ") { e.preventDefault(); stick.jump = true; on.jump(); } if (k === "w" || k === "arrowup") { if (e.timeStamp - lastW < 300) me.sprint = true; lastW = e.timeStamp; } if (k === "e" && !e.repeat) { stick.use = true; on.use(); } if (k === "v") on.view(); if (k.startsWith("arrow")) e.preventDefault();
  });
  addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; if (e.key === " ") stick.jump = false; if (e.key.toLowerCase() === "e") stick.use = false; if (e.key === "Meta") for (const k in keys) keys[k] = false; });
}
let lastW = -9e9;
// The arrow pad. Slide your thumb around on it. Tap forward twice to sprint, and tap the middle to sneak.
export function setPad(kind) { pad3.kind = kind; try { localStorage.setItem("birdfarm3d.pad", kind); } catch (e) { /* storage is off */ } document.body.classList.toggle("dpad-on", kind === "dpad"); }
function arrows(on) {
  const box = document.getElementById("dpad"), cells = [...box.children]; let id = null, lastUp = -9e9, was = ""; setPad(pad3.kind);
  const press = (e, first) => {
    const r = box.getBoundingClientRect(), c = clamp(Math.floor(((e.clientX - r.left) / r.width) * 3), 0, 2), w = clamp(Math.floor(((e.clientY - r.top) / r.height) * 3), 0, 2), now = `${c}${w}`;
    if (first && now === "11") { me.sneak = !me.sneak; if (me.sneak) me.sprint = false; Sound.tick(); mark(-1); return; }
    const l = Math.hypot(c - 1, w - 1) || 1; stick.on = now !== "11"; stick.x = (c - 1) / l; stick.y = (w - 1) / l; if (stick.on) me.goal = null;
    if (now === "10" && first) { if (e.timeStamp - lastUp < 320 && !me.sneak) me.sprint = true; lastUp = e.timeStamp; } if (now !== was) { was = now; mark(w * 3 + c); } box.classList.toggle("fwd", w === 0);
  };
  const mark = (i) => cells.forEach((q, n) => { q.classList.toggle("on", n === i && i !== 4); if (n === 4) q.classList.toggle("sneaking", !!me.sneak); });
  box.addEventListener("pointerdown", (e) => { e.preventDefault(); id = e.pointerId;      // (a new press always wins, so the arrows can never get jammed)
    try { box.setPointerCapture(id); } catch (_) { /* fine */ } press(e, true); });
  box.addEventListener("pointermove", (e) => { if (e.pointerId === id) press(e, false); });
  const off = () => { if (id === null) return; id = null; was = ""; stick.on = false; stick.x = stick.y = 0; box.classList.remove("fwd"); mark(-1); }, lift = (e) => { if (e.pointerId === id) off(); }; for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) addEventListener(t, lift, true);
  box.addEventListener("contextmenu", (e) => e.preventDefault()); holds.push({ el: box, n: () => (id === null ? 0 : 1), off }); gone = () => { if (id !== null && !box.getClientRects().length) off(); };      // the arrows were hidden while you held them
  // hold the jump button down and you keep on hopping
  const j = document.getElementById("btnJump"), down = () => { stick.jump = false; }; j.addEventListener("pointerdown", (e) => { e.preventDefault(); stick.jump = true; on.jump(); }); for (const t of ["pointerup", "pointercancel"]) addEventListener(t, down, true); j.addEventListener("pointerleave", down); holds.push({ el: j, n: () => 1, off: down });
  // the grab button works the moment you touch it, and keeps on grabbing while you hold it, even when you're running
  const u = document.getElementById("use"), drop = () => { stick.use = false; }; u.addEventListener("pointerdown", (e) => { e.preventDefault(); stick.use = true; on.use(); }); for (const t of ["pointerup", "pointercancel"]) addEventListener(t, drop, true); u.addEventListener("contextmenu", (e) => e.preventDefault()); holds.push({ el: u, n: () => 1, off: drop });
}
let gone = () => {};
function wish() {        // which way do you want to go? (x = sideways, y = forward)
  gone(); let x = stick.x, y = -stick.y; if (keys.a || keys.arrowleft) x -= 1; if (keys.d || keys.arrowright) x += 1; if (keys.w || keys.arrowup) y += 1; if (keys.s || keys.arrowdown) y -= 1;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } return [x, y, Math.min(1, l)];
}

// ================================================================
//  MOVING
// ================================================================
const tmp = V3(), tmp2 = V3(), P2 = { x: 0, z: 0 };
export function jump() {
  me.goal = null; me.sit = 0;
  if (me.mode === "bird") { if (me.ground || me.flaps > 0) { if (me.ground) me.flaps = 7; me.flaps--; me.vy = me.ground ? 3.3 : Math.max(me.vy, 2.7); me.ground = false; me.flapT = 0.45; Sound.flap ? Sound.flap() : Sound.tick(); } return; }
  if (me.ground) { me.vy = JUMP; me.ground = false; }
}
// Tap the ground (or something far away) and you walk there. then() happens when you arrive.
export function walkTo3(x, z, near = 0.4, then = null) { me.goal = { x, z, near, then, t: 0, best: 1e9 }; me.sit = 0; }

export function updatePlayer(dt, cam) {
  const bird = me.mode === "bird", ride = me.mode === "ride", body = bird ? 0.13 : ride ? 0.55 : 0.24, tall = bird ? 0.4 : ride ? 2 : 1.35; let [wx, wy, amt] = wish();
  if (amt > 0.05) { me.goal = null; me.sit = 0; }
  const sneak = !bird && !ride && (me.sneak || keys.shift) ? 1 : 0; if (amt < 0.1 || wy < 0.2 || sneak) me.sprint = false; me.duck = damp(me.duck || 0, sneak, 14, dt); if (stick.jump && me.ground && !bird && me.air < 0.25) jump();
  let dirX = 0, dirZ = 0; const s = Math.sin(me.yaw), c = Math.cos(me.yaw);
  if (me.goal) {
    const g = me.goal, dx = g.x - me.x, dz = g.z - me.z, d = Math.hypot(dx, dz); g.t += dt; if (d < g.best - 0.05) { g.best = d; g.stuck = 0; } else g.stuck = (g.stuck || 0) + dt;
    if (d < g.near) { me.goal = null; if (g.then) g.then(); } else if (g.stuck > 1.2) me.goal = null; else { dirX = dx / d; dirZ = dz / d; amt = d > 6 ? 1 : 0.62; const want = Math.atan2(-dirX, -dirZ); me.yaw += Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw)) * Math.min(1, dt * 2.2); }
  } else if (amt > 0.05) { dirX = (wx * c - wy * s) / (amt || 1); dirZ = (-wx * s - wy * c) / (amt || 1); }
  me.trot = ride && amt > 0.85 && wy > 0.2 ? (me.trot || 0) + dt : 0;      // keep going forward on a horse and it starts to run
  const fast = me.sprint || me.goal && amt === 1, top = bird ? (fast ? 3.4 : 2.2) : ride ? (fast || me.trot > 1.6 ? me.rideRun || 7.5 : 3.6) : (sneak ? SNEAK : fast ? RUN : WALK) * (me.deep > 0.3 ? 0.6 : 1), want = amt > 0.05 ? top * (fast ? 1 : Math.max(0.35, amt)) : 0;
  me.speed = damp(me.speed, want, ride ? (want > me.speed ? 1.5 : 3) : 15, dt); if (amt > 0.05) { me.dx = dirX; me.dz = dirZ; }
  // take the step, then get pushed out of anything solid
  const ox = me.x, oz = me.z; let nx = me.x + (me.dx || 0) * me.speed * dt, nz = me.z + (me.dz || 0) * me.speed * dt;
  const lim = HALF - 14; nx = clamp(nx, -lim, lim); nz = clamp(nz, -lim, lim);
  P2.x = nx; P2.z = nz; bump(P2, body, me.y, tall); nx = P2.x; nz = P2.z;
  const g0 = heightAt(nx, nz), fl = floorAt(nx, nz, me.y, bird ? 0.28 : STEP_UP), w = waterAt(nx, nz), deep = w > -50 && fl <= g0 + 0.01 ? w - g0 : 0, canSwim = bird && SP(me.bird).swim;
  if ((deep > (bird ? (canSwim ? 9 : 0.16) : ride ? 1.3 : 0.75) && deep > me.deep + 0.001) || (fl <= g0 + 0.01 && normalAt(nx, nz, tmp).y < 0.62 && g0 > me.y)) { nx = ox; nz = oz; } else me.deep = Math.max(0, deep);
  me.x = nx; me.z = nz; const real = Math.hypot(nx - ox, nz - oz) / Math.max(dt, 1e-4);
  // gravity
  const floor = canSwim && deep > 0.14 ? w - 0.1 * (me.birdK || 1) : floorAt(me.x, me.z, me.y, bird ? 0.28 : STEP_UP); me.swim = canSwim && deep > 0.14 ? 1 : 0;
  if (me.ground && floor > me.y - (bird ? 0.14 : 0.35)) { me.y = damp(me.y, floor, 20, dt); me.vy = 0; if (Math.abs(me.y - floor) < 0.005) me.y = floor; }
  else { me.ground = false; const v0 = me.vy; me.vy -= (bird ? (me.vy < 0 ? 4.5 : 9) : GRAVITY) * dt; if (bird) me.vy = Math.max(me.vy, -1.7); me.y += ((v0 + me.vy) / 2) * dt; if (me.y <= floor) { me.y = floor; if (me.vy < -9 && !bird) Sound.thunk && Sound.thunk(); me.vy = 0; me.ground = true; } }
  me.air = damp(me.air, me.ground ? 0 : 1, 12, dt); me.real = damp(me.real || 0, real, 12, dt);
  // turn your body the way you're walking
  const faceTo = real > 0.25 ? Math.atan2(me.dx, me.dz) : me.third || bird ? me.face : me.yaw + Math.PI; me.face += Math.atan2(Math.sin(faceTo - me.face), Math.cos(faceTo - me.face)) * Math.min(1, dt * 11);
  // footsteps
  if (me.ground && real > 0.4 && !bird) { me.stepT += real * dt; if (me.stepT > (ride ? 1.5 : 0.66 + real * 0.13)) { me.stepT = 0; me.stepN = (me.stepN || 0) + 1; if (me.onStep) me.onStep(me.x, me.z, me.face, me.stepN % 2 ? 1 : -1, deep > 0.04); } }
  if (me.held) keepHold(dt);
  if (bird) driveBird(dt, real); else drawMe(dt, real, ride);
  aim(cam, dt, bird, ride);
}

function drawMe(dt, real, ride) {
  const p = me.person; if (!p) return; const first = !me.third && !ride;
  p.group.position.set(me.x, me.y + (ride ? me.saddle + (me.saddleBob || 0) : me.sit ? -0.22 * p.k : 0), me.z); p.group.rotation.set(0, me.face, 0); if (me.swing && me.sit) { const a = Math.sin(me.swing.t * 2.4) * clamp(me.swing.t / 3) * 0.55; p.group.position.x += Math.sin(me.face) * Math.sin(a) * 1.8; p.group.position.z += Math.cos(me.face) * Math.sin(a) * 1.8; p.group.position.y += (1 - Math.cos(a)) * 1.8; p.group.rotateX(-a * 0.8); } p.J.head.visible = !first; p.J.neck.visible = !first; p.group.visible = me.mode !== "bird";
  if (first) { p.group.position.x -= Math.sin(me.face) * 0.1; p.group.position.z -= Math.cos(me.face) * 0.1; }
  const rel = Math.atan2(Math.sin(me.yaw + Math.PI - me.face), Math.cos(me.yaw + Math.PI - me.face));
  me.reach = Math.max(0, me.reach - dt); posePerson(p, { speed: ride ? 0 : real, hold: me.held ? 1 : 0, look: first ? 0 : -me.pitch * 0.7 + (me.held ? 0.35 : 0), turn: me.third && Math.abs(rel) < 1.1 ? rel * 0.6 : 0, sit: me.sit, wave: me.wave || 0, reach: me.reach > 0 ? 1 : 0, air: me.air, ride, sneak: me.duck || 0 }, dt);
}

// ---------- The camera ----------
function blockedAt(x, y, z) {
  if (roofAt(x, y, z)) return true;
  if (y < heightAt(x, z) + 0.18) return true;
  for (const p of solidPlaces) { if (Math.abs(x - p.x) > p.r || Math.abs(z - p.z) > p.r) continue; for (const w of p.walls) if (!w.off && w.y1 - w.y0 > 1.3 && x > w.x0 - 0.12 && x < w.x1 + 0.12 && z > w.z0 - 0.12 && z < w.z1 + 0.12 && y > w.y0 && y < w.y1 + 0.1) return true; for (const f of p.floors) { const roof = f.roof; if (f.has ? !f.has(x, z) : x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue; const h = typeof f.y === "function" ? f.y(x, z) : f.y; if (roof ? y > h - 0.45 && y < h + 0.25 : y > h - 0.3 && y < h + 0.15) return true; } }
  return false;
}
function aim(cam, dt, bird, ride) {
  const k = me.person ? me.person.k : 1, eye = bird ? me.birdEye || 0.4 : ride ? me.saddle + 0.95 : lerp(me.person ? me.person.eye : 1.2, 0.85, me.sit), f = lookFwd(tmp), duck = bird || ride ? 0 : (me.duck || 0) * 0.14 * k; me.eyeY = damp(me.eyeY === undefined ? me.y : me.eyeY, me.y, me.ground ? 14 : 40, dt); if (Math.abs(me.eyeY - me.y) > 1.5) me.eyeY = me.y;
  if (!me.third && !bird && !ride) { const bob = Math.sin((me.person ? me.person.s.ph : 0) * 2) * 0.022 * clamp(me.real / 4) * me.ground; cam.position.set(me.x, me.eyeY + eye - duck + bob, me.z); me.camD = 0.3; }
  else {
    const far = (bird ? 1.15 : ride ? 5.2 : 3.1 * k) * (me.zoom || 1), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw), side = bird ? 0 : 0.28, T = tmp2.set(me.x + rx * side, me.eyeY - duck + eye * (bird ? 1.25 : 1) + (bird ? 0.05 : 0.06), me.z + rz * side);
    let d = 0.25; const step = far / 24; while (d < far && !blockedAt(T.x - f.x * (d + 0.15), T.y - f.y * (d + 0.15), T.z - f.z * (d + 0.15))) d += step; d = Math.min(d, far);
    me.camD = d < (me.camD || 9) ? damp(me.camD || d, d, 26, dt) : damp(me.camD, d, 4, dt); cam.position.set(T.x - f.x * me.camD, T.y - f.y * me.camD, T.z - f.z * me.camD); cam.position.y = Math.max(cam.position.y, heightAt(cam.position.x, cam.position.z) + 0.16);
    if (!bird && me.person) me.person.group.visible = me.camD > (me.person.group.visible ? 0.5 : 0.7);      // squeezed in a corner? Look over your own shoulder instead
  }
  cut3.uCut.value.set(0, (me.third || bird) && me.camD > 0.6 ? me.camD : 0);
  cam.rotation.set(me.pitch, me.yaw, 0, "YXZ"); const fov = bird ? 74 : (innerWidth < innerHeight ? 76 : 68) * (me.sprint && me.real > 4.5 ? 1.09 : 1); if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = damp(cam.fov, fov, 6, dt); cam.updateProjectionMatrix(); }
}

// ================================================================
//  CARRYING A BIRD
// ================================================================
export function pickUpBird(c) {
  if (!canPickUp(c) || me.held) return false; pickUp(c, { x: c.x, y: c.y }); me.held = c; addTrust(c, 0.015); choreTick("pet"); return true;
}
function keepHold(dt) {
  const c = me.held; if (c.state !== "carried" || !F.birds.includes(c)) { me.held = null; return; }
  c.x = clampX(toGX(game.farm, me.x + Math.sin(me.face) * 0.5)); c.y = clampY(toGY(game.farm, me.z + Math.cos(me.face) * 0.5)); c.z = 0; c.joy = clamp(c.joy + dt * 0.006); addTrust(c, dt * 0.0016); c.blinkT = 1;
}
export function holdAt(c, k) {
  const first = !me.third && me.mode === "walk", p = me.person.k, rig = rigs.get(c.id).rig, leg = rig.kit.S.joints[0][1] * k, fx = Math.sin(me.face), fz = Math.cos(me.face), f = first ? 0.46 : 0.25 * p, y = first ? me.person.eye - 0.34 : 0.865 * p;
  return { pos: tmp2.set(me.x + fx * f, me.eyeY + y - leg, me.z + fz * f), yaw: me.face + Math.PI / 2 - 0.25 };
}
export function putDown() {
  const c = me.held; if (!c) return; me.held = null; const home = inFarm(game.farm, me.x, me.z, 0.5); c.z = home ? 26 : 0; dropBird(c);
  if (!home) toast(`${c.name} flutters back to the ${houseName()}`, 2200);
}

// ================================================================
//  BEING A BIRD
// ================================================================
export function becomeBird(c) {
  if (me.held) putDown(); if (c.loc !== "yard" || !canPickUp(c)) return false;
  const r = rigs.get(c.id); if (!r) return false; c.state = "player"; c.goal = null; c.pile = null; c.nestClaim = -1; c.tagT = 0; me.bird = c; me.mode = "bird"; me.home = { x: me.x, z: me.z, y: me.y, yaw: me.yaw };
  me.x = r.x; me.z = r.z; me.y = r.y; me.face = r.yaw; me.yaw = r.yaw + Math.PI; me.pitch = -0.12; me.vy = 0; me.ground = true; me.flaps = 0; me.flapT = 0; me.deep = 99; me.goal = null; me.scratchT = 0; me.chaseT = 14 + Math.random() * 16; me.camD = 2; if (me.person) me.person.group.visible = false; return true;
}
export function stopBeingBird() {
  const c = me.bird; if (!c) return; const r = rigs.get(c.id); c.state = "idle"; c.t = 1; c.z = 0; c.vz = 0; c.x = clampX(toGX(game.farm, me.x)); c.y = clampY(toGY(game.farm, me.z)); [c.x, c.y] = avoidSpots(c.x, c.y, canWater(c)); if (r) r.fresh = true; addTrust(c, 0.04);
  me.bird = null; me.mode = "walk"; Object.assign(me, { x: me.home.x, z: me.home.z, y: me.home.y, yaw: me.home.yaw, vy: 0, ground: true, deep: 0, swim: 0, chaser: null }); me.face = me.yaw + Math.PI; me.camD = 1;
}
export function scratch() {
  const c = me.bird; if (!c || me.scratchT > 0 || !me.ground || me.swim) return; me.scratchT = 1.7; me.found = false; me.speed = 0;
}
function driveBird(dt, real) {
  const c = me.bird, r = rigs.get(c.id); if (!r || !F.birds.includes(c)) { stopBeingBird(); return; }
  const rig = r.rig, k = sizeOf(c, rig); me.birdK = k; me.birdEye = rig.kit.S.top * k * 0.9; c.state = "player"; c.goal = null; c.z = 0; c.vz = 0; c.x = clampX(toGX(game.farm, me.x)); c.y = clampY(toGY(game.farm, me.z)); c.wet = 0;
  r.phase += (real * dt) / Math.max(0.03, rig.kit.S.joints[0][1] * k * 0.62); r.air = me.ground ? 0 : 1; me.flapT = Math.max(0, me.flapT - dt); c.flapT = me.flapT > 0 || (!me.ground && me.vy < 0) ? 0.2 : 0;
  if (me.scratchT > 0) {        // scratch, scratch... look! A worm!
    me.scratchT -= dt; const t = 1.7 - me.scratchT; c.legKick = t < 1 ? Math.max(0, Math.sin(t * 14)) : 0; c.headDown = t > 1 ? smooth(1, 1.25, t) * (1 - smooth(1.5, 1.7, t)) : 0.15;
    if (Math.random() < dt * 9 && t < 1) emit("dust", c.x - Math.sin(me.face) * 8, c.y - Math.cos(me.face) * 8, 2, { vz: 30, vx: (Math.random() - 0.5) * 40, life: 0.5, size: 0.7 });
    if (t > 1.3 && !me.found) { me.found = true; const luck = Math.random(); if (luck < 0.55) { c.food = clamp(c.food + 0.08); c.joy = clamp(c.joy + 0.06); if (!game.x3) game.x3 = {}; game.x3.worms = (game.x3.worms || 0) + 1; toast(luck < 0.3 ? "🪱 A juicy worm! Yum!" : luck < 0.45 ? "🐛 A wiggly grub!" : "🌱 A tasty seed!", 1500); Sound.pop(); } else Sound.tick(); }
  }
  c.beakOpen = damp(c.beakOpen || 0, c.beakOpenT > 0 ? 1 : 0, 14, dt); rig.group.position.set(me.x, me.y, me.z); rig.group.rotation.set(0, me.face, 0); rig.group.visible = true; rig.group.scale.setScalar(k); if (r.far) { r.far = false; rig.mesh.geometry = rig.kit.near; }
  r.x = me.x; r.y = me.y; r.z = me.z; r.yaw = me.face; pose(rig, poseOf(c, r, clamp(real / 0.6), me.swim, dt), dt);
  // Uh oh. The rooster thinks you're funny looking. Run!
  me.chaseT -= dt; if (me.chaseT <= 0 && !me.chaser) { me.chaseT = 25 + Math.random() * 30; const list = F.birds.filter((q) => q !== c && isRooster(q) && !isBaby(q) && q.loc === "yard" && INTERRUPTIBLE.has(q.state) && Math.hypot(toX(game.farm, q.x) - me.x, toZ(game.farm, q.y) - me.z) < 16); if (list.length && !isBedtime()) { me.chaser = list[Math.floor(Math.random() * list.length)]; me.chaserT = 7; toast(`${me.chaser.name} is chasing you! Run! 🏃`, 1800); Sound.squawk && Sound.squawk(0); } }
  if (me.chaser) { const q = me.chaser; me.chaserT -= dt; const d = Math.hypot(toX(game.farm, q.x) - me.x, toZ(game.farm, q.y) - me.z); if (me.chaserT < 0 || q.loc !== "yard" || !inFarm(game.farm, me.x, me.z, 2)) { if (q.state === "walk") { q.goal = null; q.state = "idle"; q.t = 1; } me.chaser = null; toast("You got away! 😅", 1500); } else { q.goal = null; q.state = "walk"; q.tx = c.x; q.ty = c.y; q.speed = 105; q.flapT = 0.1; if (d < 0.5) { me.vy = 2.6; me.ground = false; me.flapT = 0.5; feathers(c, 4); Sound.squawk(0); me.chaser = null; q.goal = null; q.state = "idle"; q.t = 2; toast("Bonk! That's his way of saying he's the boss 🐓", 2200); } } }
}
export { THREE };
