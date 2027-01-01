/*
  ================================================================
   flock.js — EVERY BIRD GETS A BODY
  ================================================================
  game.js decides what each bird is DOING (walking, pecking, sleeping).
  Here we give each one its 3D body and turn what it's doing into a pose.
*/
import * as THREE from "../lib/three.module.js";
import { clamp, lerp, damp, smooth, heightAt, POOLS, TAU } from "./world.js";
import { makeRig, pose, birdKit, lookKey, B } from "./birds.js";
import { toX, toZ } from "./farms.js";
import { spotIn } from "./hooks.js";
import { floorAt, Kit } from "./kit.js";

export const rigs = new Map();        // bird number -> its 3D body
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const sizeOf = (c, rig) => { const L = rig.L, k = isBaby(c) ? lerp(0.85, 1.6, c.growth / 0.55) : lerp(0.64, 1, (c.growth - 0.55) / 0.45); return rig.scale * k * (L.size || 1) * (isRooster(c) && !isBaby(c) ? 1.06 : 1); };

// ---------- Hats! ----------
function hatMesh(id) {
  const k = new Kit();
  if (id === "bow") { for (const g of [-1, 1]) k.add("cloth", new THREE.ConeGeometry(0.03, 0.045, 10).rotateZ(g * Math.PI / 2).scale(1, 1, 0.55), { color: "#f0609a", x: g * 0.022 }); k.ball("cloth", 0.011, 0, 0, 0, { color: "#c83a78" }); }
  else if (id === "tophat") { k.cyl("smooth", 0.05, 0.05, 0.005, 0, 0, 0, { color: "#1c1c22", sides: 20 }); k.cyl("smooth", 0.031, 0.034, 0.06, 0, 0, 0, { color: "#1c1c22", sides: 20 }); k.cyl("cloth", 0.033, 0.033, 0.012, 0, 0.004, 0, { color: "#b82a3a", sides: 20 }); }
  else if (id === "crown") { k.cyl("gold", 0.033, 0.036, 0.02, 0, 0, 0, { color: "#f0bc3a", sides: 20 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.add("gold", new THREE.ConeGeometry(0.009, 0.026, 4), { color: "#f0bc3a", x: Math.cos(a) * 0.032, y: 0.03, z: Math.sin(a) * 0.032 }); k.ball("smooth", 0.005, Math.cos(a) * 0.033, 0.045, Math.sin(a) * 0.033, { color: ["#e04050", "#4a8ae0", "#3ab070"][i % 3], sides: 6, rows: 5 }); } }
  else if (id === "flower") { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.ball("cloth", 0.014, Math.cos(a) * 0.018, 0.004, Math.sin(a) * 0.018, { color: "#f8a8c8", sy: 0.4, sides: 8, rows: 6 }); } k.ball("cloth", 0.009, 0, 0.008, 0, { color: "#f2c840" }); }
  else if (id === "party") { k.add("cloth", new THREE.ConeGeometry(0.032, 0.085, 16), { color: "#5ab4e8", y: 0.042 }); for (const y of [0.015, 0.038, 0.058]) k.cyl("cloth", 0.033 * (1 - y / 0.085) + 0.0015, 0.033 * (1 - (y + 0.007) / 0.085) + 0.0015, 0.007, 0, y, 0, { color: "#f8e04a", sides: 16, open: true }); k.ball("cloth", 0.012, 0, 0.087, 0, { color: "#f0609a" }); }
  else if (id === "shades") { for (const g of [-1, 1]) k.ball("smooth", 0.019, g * 0.03, -0.028, 0.03, { color: "#101014", sz: 0.35, sides: 10, rows: 8, ry: g * 0.55 }); k.box("smooth", 0.034, 0.005, 0.005, 0, -0.03, 0.043, { color: "#101014" }); }
  return k.glue();
}
export function setHat(rig, id) {
  if (rig.hat === id) return; rig.hat = id; if (rig.hatObj) { rig.bones[B.head].remove(rig.hatObj); rig.hatObj = null; } if (!id) return;
  const o = hatMesh(id), sp = rig.kit.S.spec, H = sp.head, J = rig.kit.S.joints[B.head], k = Math.max(0.7, H[3] / 0.042); o.scale.setScalar(k); o.position.set(0, H[0] + H[3] * 0.92 - J[1], H[1] - J[2]); o.rotation.x = -0.12; rig.bones[B.head].add(o); rig.hatObj = o;
}

// ---------- Making and removing bodies ----------
const wantKey = (c) => { const baby = isBaby(c); return c._k3 && c._k3b === baby && c._k3l === c._look ? c._k3 : ((c._k3b = baby), (c._k3 = lookKey(lookOf(c), { baby, male: isRooster(c) })), (c._k3l = c._look), c._k3); };
function ensure(scene, c, budget) {
  let r = rigs.get(c.id); const key = wantKey(c);
  if (r && r.key === key) return r;
  if (budget.n <= 0 && (r || budget.strict)) return r; budget.n--;
  const old = r, rig = makeRig(lookOf(c), { baby: isBaby(c), male: isRooster(c) }); r = { rig, key, c, x: 0, y: 0, z: 0, yaw: Math.random() * TAU, phase: 0, walk: 0, fresh: true, far: false };
  if (old) { Object.assign(r, { x: old.x, y: old.y, z: old.z, yaw: old.yaw, fresh: false }); drop(scene, c.id); }
  rig.group.userData.bird = c; scene.add(rig.group); rigs.set(c.id, r); return r;
}
function drop(scene, id) { const r = rigs.get(id); if (!r) return; scene.remove(r.rig.group); r.rig.dispose(); rigs.delete(id); }

// Turn what game.js says into the numbers that pose() understands
const P = {};
function poseOf(c, r, moving, swim, dt) {
  const s = c.state; r.walk = damp(r.walk, moving, 9, dt);
  P.walk = r.walk * (1 - swim); P.phase = r.phase; P.down = clamp(c.headDown); P.up = clamp(c.headUp); P.sit = c.sit * (SP(c).wade && c.loc !== "nest" ? 0 : 1); P.sleep = c.sleep; P.look = c.look * 0.9; P.blink = c.blink > 0 ? 1 : 0; P.beak = c.beakOpen;
  P.flap = c.flapT > 0 || c.state === "fall" || r.air > 0.12 ? 1 : 0; P.kick = c.legKick; P.tip = c.tip; P.preen = c.preen; P.preenSide = c.id % 2 ? 1 : -1; P.fan = c.fan; P.shake = c.fan * smooth(0.55, 0.95, Math.sin(clock * 0.9 + c.id)); P.oneLeg = c.oneLeg * (1 - r.walk); P.swim = swim; P.air = clamp(r.air * 3); P.call = s === "crow" ? clamp(c.headUp) : 0;
  P.puff = s === "puff" ? 1 : s === "broody" ? 0.5 : 0; P.droop = s === "tidbit" ? 0.9 : 0; P.wag = s === "petted" || c.petGlow > 0.3 ? 1 : 0; P.tilt = c.look; P.pitch = 0; P.roll = c.dance ? Math.sin(clock * 8 + c.id) * 0.14 : 0; P.neck = 0; P.sink = 0;
  if (c.dance) P.up = 0.5 + 0.5 * Math.sin(clock * 8 + c.id);
  if (c.state === "carried") { P.walk = 0; P.sit = 0.8; P.flap = r.heldT < 0.5 ? 1 : 0; P.sleep = clamp((r.heldT - 3) / 2) * 0.95; P.air = 0; P.tuck = 1; } else P.tuck = 0;
  if (r.trick) { const t = r.trick.t; if (r.trick.id === "bow") P.down = Math.sin(Math.min(1, t / 1.6) * Math.PI) * 0.8; if (r.trick.id === "dance") { P.roll = Math.sin(t * 9) * 0.22; P.up = 0.6; P.wag = 1; } if (r.trick.id === "wave") { P.flap = 1; P.up = 0.7; } if (r.trick.id === "sing") { P.call = 1; P.beak = 0.5 + 0.5 * Math.sin(t * 16); } }
  return P;
}
export function doTrick(c, id) { const r = rigs.get(c.id); if (r) r.trick = { id, t: 0, yaw: r.yaw }; }

const v = new THREE.Vector3(), lastSeen = new Set();
// Called once every frame. ctx: { scene, cam, houses (the buildings), held (a bird in your arms), me (the player) }
export function updateFlock(ctx, dt) {
  const budget = { n: ctx.loading ? 99 : 1, strict: false }; lastSeen.clear();
  for (const id of FARM_ORDER) {
    const st = farms[id]; if (!st.unlocked) continue;
    const here = id === game.farm, hb = ctx.houses[id], dx = ctx.cam.position.x - hb.x, dz = ctx.cam.position.z - hb.z; if (!here && dx * dx + dz * dz > 110 * 110) continue;
    for (const c of st.birds) {
      const r = ensure(ctx.scene, c, budget); if (!r) continue; lastSeen.add(c.id); step(ctx, id, here, hb, c, r, dt);
    }
  }
  for (const id of [...rigs.keys()]) if (!lastSeen.has(id) && id < 1e8) drop(ctx.scene, id);      // (wild birds have huge numbers)
}
function step(ctx, id, here, hb, c, r, dt) {
  const rig = r.rig, S = rig.kit.S, k = sizeOf(c, rig); let tx, ty, tz, want = null, swim = 0, snap = r.fresh; r.c = c;
  if (r.trick) { r.trick.t += dt; if (r.trick.t > 2.2) r.trick = null; }
  if (c.state === "player") { rig.group.scale.setScalar(k); return; }            // you're driving this one! (see player.js)
  if (c.state === "carried" && ctx.held === c) {
    r.heldT = (r.heldT || 0) + dt; const h = ctx.holdAt(c, k); rig.group.position.copy(h.pos); rig.group.rotation.set(0, h.yaw, 0); r.x = h.pos.x; r.y = h.pos.y; r.z = h.pos.z; r.yaw = h.yaw; r.air = 0; rig.group.scale.setScalar(k); rig.group.visible = true; lod(rig, r, 0); pose(rig, poseOf(c, r, 0, 0, dt), dt); setHat(rig, c.hat); return;
  }
  r.heldT = 0;
  if (!here && !c.broody && c.loc === "yard") {                                     // birds on the other farms just potter about
    c.idleT = (c.idleT || 0) - dt; if (c.idleT <= 0) { c.idleT = 2 + Math.random() * 5; c.state = Math.random() < 0.5 ? "peck" : "idle"; c.peckT = 0; } c.peckT += dt; updatePose(c, dt);
  }
  if (c.loc === "nest" || c.loc === "coop") { const p = spotIn(hb, c.loc === "nest" ? "nest" : "slot", c.loc === "nest" ? c.nestBox : Math.max(0, c.roostSlot)); tx = p.x; ty = p.y; tz = p.z; want = p.yaw; if (!here && c.broody) updatePose(c, dt); }
  else {
    tx = toX(id, c.x); tz = toZ(id, c.y); const g = c.state === "enter" || c.state === "exit" ? heightAt(tx, tz) : floorAt(tx, tz, heightAt(tx, tz) + 0.2, 0.3); ty = g + c.z / 50;
    const pool = POOLS[id]; if (pool && c.wet > 0.02) { const J = S.joints, body = SP(c).wade ? J[0][1] * 0.45 : J[0][1] - (isBaby(c) ? 0.02 : 0.055); ty = lerp(ty, Math.max(g, pool.y - body * k), c.wet); swim = SP(c).wade ? 0 : c.wet * smooth(0.02, 0.12, pool.y - g); }
  }
  // Slide smoothly to where the bird should be (so hopping onto a perch looks like a flutter, not a jump cut)
  const ox = r.x, oz = r.z, oy = r.y, far = Math.hypot(tx - r.x, tz - r.z, ty - r.y);
  if (snap || far > 14) { r.x = tx; r.y = ty; r.z = tz; r.fresh = false; r.air = 0; if (want !== null) r.yaw = want; }
  else if (far > 0.34) { const q = Math.min(1, (3.2 * dt) / far); r.x = lerp(r.x, tx, q); r.z = lerp(r.z, tz, q); r.y = lerp(r.y, ty, Math.min(1, q * 1.3)) + (c.loc !== "yard" ? dt * 0.9 : 0); }
  else { r.x = damp(r.x, tx, 22, dt); r.z = damp(r.z, tz, 22, dt); r.y = damp(r.y, ty, c.z > 0 ? 40 : 14, dt); }
  const mx = r.x - ox, mz = r.z - oz, sp = Math.hypot(mx, mz) / Math.max(dt, 1e-4), moving = clamp(sp / 0.25);
  r.air = c.loc !== "yard" && far > 0.34 ? 1 : c.state === "perched" ? 0 : clamp(c.z / 50); void oy;
  // which way to face
  const leg = S.joints[0][1] * k; r.phase += (sp * dt) / Math.max(0.03, leg * 0.62);
  if (sp > 0.06) want = Math.atan2(mx, mz);
  else if (c.state === "eat" || c.state === "drink") { const q = c.state === "eat" ? places.feeder : places.waterer; if (q && here) want = Math.atan2(toX(id, q.x) - r.x, toZ(id, q.y) - r.z); }
  else if (c.state === "treatPeck" && c.pile) want = Math.atan2(toX(id, c.pile.x) - r.x, toZ(id, c.pile.y) - r.z);
  else if ((c.state === "petted" || r.trick || c.watch > 0) && ctx.me) want = Math.atan2(ctx.me.x - r.x, ctx.me.z - r.z);
  else if (want === null && r.dir !== c.dir) { r.turn = r.yaw + (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 1.1); }
  if (sp > 0.06) r.turn = undefined; if (want === null && r.turn !== undefined) want = r.turn; r.dir = c.dir; if (c.watch > 0) c.watch -= dt;
  if (want !== null) r.yaw += turnTo(r.yaw, want) * Math.min(1, dt * (sp > 1 ? 11 : 6));
  rig.group.position.set(r.x, r.y, r.z); rig.group.rotation.set(0, r.trick && r.trick.id === "spin" ? r.trick.yaw + smooth(0, 1.6, r.trick.t) * TAU * 2 : r.yaw, 0);
  if (r.trick && r.trick.id === "hop") rig.group.position.y += Math.abs(Math.sin(r.trick.t * 5)) * 0.22;
  rig.group.scale.setScalar(k * (c.leaving ? Math.max(0.01, c.leaving) : 1) * (c.popIn > 0 && c.growth < 0.2 ? 1 - c.popIn * 0.5 : 1));
  const d = v.copy(ctx.cam.position).distanceTo(rig.group.position), fx = rig.group.position.x - ctx.cam.position.x, fz = rig.group.position.z - ctx.cam.position.z, front = fx * ctx.fwd.x + fz * ctx.fwd.z > -2.5;
  rig.group.visible = d < 130 && (front || d < 9); if (!rig.group.visible) return;
  lod(rig, r, d); if (d > 34) { r.skip = (r.skip || 0) + dt; if (r.skip < 0.09) return; dt = r.skip; r.skip = 0; }
  pose(rig, poseOf(c, r, moving, swim, dt), dt); if (d < 30) setHat(rig, c.hat);
}
let farBudget = 0; export function newFrame() { farBudget = 1; }
export function lod(rig, r, d) {
  const far = r.far ? d > 7.5 : d > 9.5; rig.mesh.castShadow = d < 28; if (rig.show) rig.show.castShadow = d < 28;
  if (far === r.far) return; if (far && !rig.kit.far) { if (farBudget <= 0) return; farBudget--; } r.far = far; rig.mesh.geometry = far ? rig.kit.makeFar() : rig.kit.near;
}
export { pose, poseOf, birdKit };
