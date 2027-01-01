/*
  ================================================================
   guests.js — VISITORS, THE FOX, AND THE HAWK
  ================================================================
  game.js decides who drops by and when. Here they get real bodies.
    - a cat, a dog, a frog, a bunny or a crab comes to say hi
    - on some nights a fox comes sniffing around the bird house.
      Shut the door, or walk up to him and he'll run away!
    - a hawk glides over, and the birds run for cover.
      (He never catches anybody.)
*/
import * as THREE from "../lib/three.module.js";
import { TAU, clamp, damp, lerp, heightAt, waterAt, U } from "./world.js";
import { Kit } from "./kit.js";
import { toX, toZ } from "./farms.js";
import { makeAnimal, poseAnimal } from "./animals.js";
import { me } from "./player.js";
import { puff } from "./fx.js";

const WORDS = { cat: "🐈 Pet the cat", dog: "🐕 Pet the dog", frog: "🐸 Say ribbit", bunny: "🐇 Pet the bunny", crab: "🦀 Say hi to the crab" };
// What everybody looks like (the words are explained in animals.js)
const COATS = {
  cat: [{ base: "#c8803a", patch: "#fff6ea", patchAmt: 0.13, patchSize: 1.3, belly: 1, nose: "#d88a86", size: 0.56 }, { base: "#3c3a3e", patch: "#ffffff", patchAmt: 0.3, patchSize: 1, belly: 0.6, nose: "#c88a8a", size: 0.56 }, { base: "#8a8278", point: "#4a443e", pointAmt: 0.5, belly: 1, nose: "#b87a74", size: 0.56 }],
  dog: [{ base: "#c8965a", belly: 1, nose: "#2a2220", size: 1.05 }, { base: "#2e2a2a", patch: "#ffffff", patchAmt: 0.36, patchSize: 0.8, face: 2, nose: "#1e1a1a", size: 1 }, { base: "#7a4a2a", patch: "#fff8ee", patchAmt: 0.3, patchSize: 1, nose: "#3a2a24", size: 0.95 }],
  bunny: [{ base: "#b09274", belly: 1, nose: "#d8a09a", tail: "nub", size: 0.36 }, { base: "#f4f0ea", nose: "#e8a8a4", tail: "nub", size: 0.36 }, { base: "#8a8684", patch: "#ffffff", patchAmt: 0.3, patchSize: 1, nose: "#d8a09a", tail: "nub", size: 0.36 }],
  fox: [{ base: "#c8622a", point: "#2a201c", pointAmt: 0.95, belly: 1.6, nose: "#1a1614", tail: "brush", size: 0.82, bulk: 0.9, earShape: [0.048, 0.69, 0.345, 0.036, 0.11, 0.3, 0.05] }],
};

// ---------- The ones without fur ----------
function makeFrog() {
  const k = new Kit(), g = "#6aa83e", l = "#dfe8a8"; k.ball("smooth", 0.07, 0, 0.065, 0, { color: g, sx: 0.92, sy: 0.72, sz: 1.25, sides: 20 }); k.ball("smooth", 0.06, 0, 0.05, 0.02, { color: l, sx: 0.92, sy: 0.6, sz: 1.2 }); k.ball("smooth", 0.052, 0, 0.09, 0.065, { color: g, sx: 1.1, sy: 0.7 }); for (const s of [-1, 1]) { k.ball("smooth", 0.02, s * 0.034, 0.125, 0.06, { color: g }); k.ball("smooth", 0.0165, s * 0.04, 0.128, 0.066, { color: "#f2c838" }); k.ball("smooth", 0.009, s * 0.05, 0.13, 0.074, { color: "#141008", sy: 0.7 }); k.tube("smooth", [[s * 0.05, 0.06, 0.05], [s * 0.075, 0.035, 0.07], [s * 0.07, 0.004, 0.09]], [0.014, 0.01, 0.008], { color: g }); for (let i = -1; i < 2; i++) k.tube("smooth", [[s * 0.07, 0.005, 0.09], [s * 0.07 + i * 0.016, 0.004, 0.113]], [0.006, 0.005], { color: g, sides: 5 }); k.ball("smooth", 0.008, s * 0.014, 0.112, 0.113, { color: "#4a7a2a", sides: 6, rows: 5 }); }
  for (let i = 0; i < 7; i++) k.ball("smooth", 0.011, Math.sin(i * 2.4) * 0.04, 0.112 - Math.abs(Math.sin(i * 2.4)) * 0.018, -0.06 + i * 0.016, { color: "#4e8a2e", sy: 0.4, sides: 8, rows: 5 }); const grp = k.glue(), legs = [-1, 1].map((s) => { const q = new Kit(); q.tube("smooth", [[0, 0.01, 0], [s * 0.035, 0.03, 0.045], [s * 0.04, 0.004, -0.035], [s * 0.045, 0, 0.03]], [0.024, 0.022, 0.012, 0.009], { color: g, sides: 9 }); const o = q.glue(); o.position.set(s * 0.05, 0.03, -0.045); grp.add(o); return o; });
  const wrap = new THREE.Group(); wrap.add(grp); return { group: wrap, height: 0.15, pose(v, t, go, air) { legs.forEach((o) => { o.rotation.x = air * 1.1; }); grp.scale.set(1, 1 + Math.sin(t * 7) * 0.025 * (1 - air), 1); grp.rotation.x = -air * 0.35; } };
}
function makeCrab() {
  const k = new Kit(), c = "#e2573a", d = "#c8442c"; k.ball("smooth", 0.085, 0, 0.075, 0, { color: c, sx: 1.25, sy: 0.5, sz: 0.9, sides: 20 }); k.ball("smooth", 0.08, 0, 0.062, 0, { color: "#f4d2b0", sx: 1.2, sy: 0.4, sz: 0.88 }); for (let i = 0; i < 9; i++) k.ball("smooth", 0.007, Math.sin(i * 2.4) * 0.065, 0.112 - Math.abs(Math.sin(i * 2.4)) * 0.01, Math.cos(i * 2.4) * 0.035, { color: "#f6a07a", sides: 6, rows: 4 });
  for (const s of [-1, 1]) { k.tube("smooth", [[s * 0.03, 0.1, 0.06], [s * 0.036, 0.15, 0.075]], 0.006, { color: d, sides: 6 }); k.ball("smooth", 0.0135, s * 0.036, 0.158, 0.077, { color: "#ffffff" }); k.ball("smooth", 0.008, s * 0.038, 0.16, 0.087, { color: "#141010" }); } k.tube("smooth", [[-0.02, 0.066, 0.082], [0, 0.06, 0.085], [0.02, 0.066, 0.082]], 0.003, { color: "#7a2418", sides: 4 }); const grp = k.glue();
  const legs = []; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const q = new Kit(), z = -0.05 + i * 0.045; q.tube("smooth", [[0, 0, 0], [s * 0.065, 0.03, 0], [s * 0.095, -0.065, 0]], [0.01, 0.008, 0.003], { color: d, sides: 6 }); const o = q.glue(); o.position.set(s * 0.085, 0.066, z); o.rotation.y = s * (1 - i) * 0.35; grp.add(o); legs.push(o); }
  const arms = [-1, 1].map((s) => { const q = new Kit(); q.tube("smooth", [[0, 0, 0], [s * 0.05, 0.02, 0.03], [s * 0.05, 0.035, 0.07]], [0.012, 0.012, 0.014], { color: c, sides: 8 }); q.ball("smooth", 0.03, s * 0.045, 0.045, 0.095, { color: c, sx: 0.8, sy: 0.75, sz: 1.2 }); q.tube("smooth", [[s * 0.03, 0.05, 0.115], [s * 0.024, 0.055, 0.14], [s * 0.036, 0.052, 0.16]], [0.013, 0.01, 0.002], { color: d, sides: 7 }); q.tube("smooth", [[s * 0.06, 0.05, 0.115], [s * 0.066, 0.05, 0.14], [s * 0.045, 0.05, 0.158]], [0.013, 0.01, 0.002], { color: c, sides: 7 }); const o = q.glue(); o.position.set(s * 0.08, 0.07, 0.05); grp.add(o); return o; });
  const wrap = new THREE.Group(); wrap.add(grp); wrap.scale.setScalar(1.25); return { group: wrap, height: 0.2, pose(v, t, go) { legs.forEach((o, i) => { o.rotation.z = Math.sin(t * 20 + i * 2.1) * 0.35 * go; }); arms.forEach((o, i) => { o.rotation.x = -(v.tapT > 0 ? 0.9 + Math.sin(t * 16 + i * 3) * 0.3 : 0.1 + Math.sin(t * 1.5 + i * 2) * 0.12); }); grp.position.y = Math.abs(Math.sin(t * 20)) * 0.006 * go; } };
}

// ================================================================
//  WALKING AROUND
// ================================================================
let W = null, T = 0, guest = null, foxy = null, bird3 = null; const FENCE = -30, EDGE = 44 * U;      // where the fence is, in game.js units
const pickCoat = (kind, n) => COATS[kind][n % COATS[kind].length];
function body(kind, id) { if (kind === "frog") return makeFrog(); if (kind === "crab") return makeCrab(); const A = makeAnimal(kind === "fox" ? "dog" : kind, pickCoat(kind, id), ((id * 7) % 10) / 10); if (kind === "cat") whiskers(A); return A; }
// Cats get whiskers, and green eyes with a dark slit down the middle
function whiskers(A) {
  const k = new Kit(), at = A.J.head.userData.at, E = A.S.eye; for (const g of [-1, 1]) { for (let i = -1; i < 2; i++) k.tube("plain", [[g * 0.03, 0.577 + i * 0.008, 0.522], [g * 0.085, 0.58 + i * 0.02, 0.53], [g * 0.135, 0.572 + i * 0.034, 0.515]], [0.0016, 0.0013, 0.0005], { color: "#ffffff", sides: 3 }); k.ball("smooth", E[3] * 0.8, g * (E[0] + 0.0035), E[1] + 0.0005, E[2] + 0.0055, { color: "#a8c83a", sides: 12, rows: 9 }); k.ball("smooth", E[3] * 0.62, g * (E[0] + 0.0052), E[1] + 0.0005, E[2] + 0.0092, { color: "#0e0e0c", sx: 0.5, sides: 10, rows: 8 }); }
  const w = k.glue(); w.position.set(0, -at.y, -at.z); A.J.head.add(w);
}
// Big animals jump over the fence. (Little ones just squeeze under it.)
const leap = (gx, tall) => { const d = Math.min(Math.abs(gx - FENCE), Math.abs(gx - (EDGE - FENCE))); return d < 62 ? Math.cos((d / 62) * Math.PI / 2) * tall : 0; };
function place(o, gx, gy, up, dt, sideways) {
  const x = toX(game.farm, gx), z = toZ(game.farm, gy), g = o.A.group; if (o.x === undefined) { o.x = x; o.z = z; o.yaw = gx < EDGE / 2 ? Math.PI / 2 : -Math.PI / 2; o.sp = 0; } const dx = x - o.x, dz = z - o.z, v = Math.hypot(dx, dz) / Math.max(dt, 1e-3); o.sp = damp(o.sp, v, 9, dt);
  let want = o.yaw; if (v > 0.06) want = Math.atan2(dx, dz) + (sideways ? Math.PI / 2 : 0); else if (o.face !== undefined) want = o.face; const a = Math.atan2(Math.sin(want - o.yaw), Math.cos(want - o.yaw)); o.yaw += a * Math.min(1, dt * 6); o.x = x; o.z = z; o.up = damp(o.up || 0, up, 24, dt); g.position.set(x, Math.max(heightAt(x, z), waterAt(x, z) - 0.04) + o.up, z); g.rotation.y = o.yaw; return v;
}
const lookAtMe = (o, far) => { const d = Math.hypot(me.x - o.x, me.z - o.z); o.face = d < far ? Math.atan2(me.x - o.x, me.z - o.z) : undefined; return d; };
const toss = (o) => { if (!o) return; W.scene.remove(o.A.group); if (o.A.dispose) o.A.dispose(); else o.A.group.traverse((q) => q.geometry && q.geometry.dispose()); };

function updateGuest(dt) {
  if (guest && (!visitor || guest.v !== visitor)) { toss(guest); guest = null; } if (!visitor) return; const v = visitor;
  if (!guest) { guest = { v, A: body(v.kind, v.id), kind: v.kind }; W.scene.add(guest.A.group); } const o = guest, rest = v.state === "rest", d = o.x === undefined ? 99 : lookAtMe(o, 5); if (!rest) o.face = undefined; const sp = place(o, v.x, v.y, v.z / U + (v.kind === "dog" ? leap(v.x, 0.85) : 0), dt, v.kind === "crab"), happy = v.tapT > 0;
  if (o.A.pose) o.A.pose(v, T, clamp(sp * 3), clamp((v.z / U) * 5)); else if (v.kind === "cat") { const nap = rest && !happy && v.t > 6; poseAnimal(o.A, { speed: o.sp, lie: nap ? 1 : 0, sleep: nap, sit: rest && !nap ? 1 : 0, up: happy ? 0.8 : 0.1, look: 0 }, dt); } else if (v.kind === "dog") poseAnimal(o.A, { speed: o.sp, sit: rest && !happy ? 1 : 0, wag: rest || happy ? 1 : 0.3, up: d < 4 ? 0.6 : 0, tilt: d < 3 ? Math.sin(T * 0.8) : 0 }, dt); else poseAnimal(o.A, { speed: 0, graze: rest && !happy && Math.sin(T * 0.5 + v.id) > 0 ? 0.55 : 0, sniff: rest, up: happy ? 1 : 0 }, dt);
  if (v.kind === "bunny") o.A.group.rotation.x = -clamp((v.z / U) * 2.2) * 0.35; 
}
function updateFoxy(dt) {
  if (foxy && !fox) { toss(foxy); foxy = null; } if (!fox) return; const f = fox; if (!foxy) { foxy = { A: body("fox", 0) }; const eyes = new THREE.MeshBasicMaterial({ color: "#ffe69a", transparent: true, opacity: 0, fog: false }), S = foxy.A.S; for (const g of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(S.eye[3] * 1.05, 10, 8), eyes), at = foxy.A.J.head.userData.at; e.position.set(g * S.eye[0] * 1.06, S.eye[1] - at.y, S.eye[2] - at.z + 0.004); foxy.A.J.head.add(e); } foxy.eyes = eyes; W.scene.add(foxy.A.group); }
  const o = foxy, sniff = f.state === "sniff"; if (sniff || f.state === "sneak") o.face = Math.PI; else o.face = undefined; place(o, f.x, f.y, leap(f.x, 0.95), dt); o.A.group.visible = !f.hidden; o.eyes.opacity = clamp(darkness() * 1.3 - 0.35); poseAnimal(o.A, { speed: o.sp, sniff, graze: sniff ? 0.35 : 0, wag: 0.15 }, dt);
  if (f.egg && !o.egg) { o.egg = W.eggFor(f.egg); const at = o.A.J.head.userData.at; o.egg.position.set(0, 0.57 - at.y, 0.53 - at.z); o.egg.scale.multiplyScalar(1.1); o.A.J.head.add(o.egg); }
  // Walk right up to him and he gives up and runs home
  if (!f.hidden && f.state !== "out" && !window.BIRD3D.visit && Math.hypot(me.x - o.x, me.z - o.z) < 3.2) { f.state = "out"; f.t = 0; f.ex = f.x < EDGE / 2 ? -420 : EDGE + 420; game.stats.foxFoiled = (game.stats.foxFoiled || 0) + 1; Sound.yip(0); toast("🦊 You scared the fox away! Everyone's safe.", 3000); for (let i = 0; i < 8; i++) puff("dust", o.x + (Math.random() - 0.5) * 0.5, o.A.group.position.y + 0.1, o.z + (Math.random() - 0.5) * 0.5, { vy: 0.5, life: 0.7, size: 0.22, grow: 0.5, a: 0.4, color: "#b8a078" }); save(); }
}
// ---------- The hawk ----------
function makeHawk() {
  const top = new THREE.MeshStandardMaterial({ color: "#6e4c30", roughness: 0.9, side: THREE.DoubleSide }), pale = new THREE.MeshStandardMaterial({ color: "#d8c4a0", roughness: 0.9, side: THREE.DoubleSide }), g = new THREE.Group(), k = new Kit(); k.tube("plain", [[0, 0, 0.34], [0, 0.01, 0.2], [0, 0, -0.1], [0, 0, -0.3]], [0.05, 0.085, 0.09, 0.03], { color: "#c8a878", sides: 10 }); k.ball("plain", 0.065, 0, 0.02, 0.37, { color: "#7a5636" }); k.add("plain", new THREE.ConeGeometry(0.02, 0.06, 6).rotateX(Math.PI / 2), { color: "#3a3428", y: 0.01, z: 0.45 }); g.add(k.glue());
  const wing = (s) => { const q = new THREE.Shape(); q.moveTo(0, 0.17); q.quadraticCurveTo(0.45, 0.3, 0.8, 0.2); for (let i = 0; i < 6; i++) { q.lineTo(1.15 - i * 0.05 - (i === 0 ? 0.02 : 0), 0.13 - i * 0.075); q.lineTo(0.9 - i * 0.05, 0.1 - i * 0.07); } q.quadraticCurveTo(0.35, -0.24, 0, -0.14); const geo = new THREE.ShapeGeometry(q, 8).rotateX(Math.PI / 2), h = new THREE.Group(), a = new THREE.Mesh(geo, top), b = new THREE.Mesh(geo, pale); b.position.y = -0.012; a.castShadow = true; h.add(a, b); h.scale.x = s; g.add(h); return h; }, wings = [wing(1), wing(-1)], t = new THREE.Shape(); t.moveTo(-0.05, 0); t.lineTo(0.05, 0); t.lineTo(0.19, -0.36); t.quadraticCurveTo(0, -0.43, -0.19, -0.36); const tail = new THREE.Mesh(new THREE.ShapeGeometry(t, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#b0603a", side: THREE.DoubleSide })); tail.position.z = -0.24; tail.castShadow = true; g.add(tail); g.scale.setScalar(1.25);
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.filter = "blur(4px)"; x.fillStyle = "#14200a"; x.beginPath(); x.ellipse(64, 64, 9, 30, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(64, 58, 56, 12, 0, 0, TAU); x.fill(); const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); return { g, wings, shade };
}
function updateHawk() {
  const on = !!hawk; if (on && !bird3) { bird3 = makeHawk(); W.scene.add(bird3.g, bird3.shade); } if (!bird3) return; bird3.g.visible = bird3.shade.visible = on; if (!on) return; const h = hawk, t = h.t / h.dur, far = 0.5, gx = lerp(h.x0 - 900 * far, h.x1 + 900 * far, t), gy = lerp(h.y0, h.y1, t), x = toX(game.farm, gx), z = toZ(game.farm, gy), yaw = Math.atan2(h.x1 - h.x0, h.y1 - h.y0), y = heightAt(x, z); bird3.g.position.set(x, y + 8.5 + Math.sin(t * Math.PI) * -1.6, z); bird3.g.rotation.set(0, yaw, Math.sin(h.t * 1.3) * 0.16, "YXZ"); const f = Math.sin(h.t * 7) * 0.45 * clamp(Math.sin(h.t * 1.7) * 3) + 0.14; bird3.wings[0].rotation.z = f; bird3.wings[1].rotation.z = -f; bird3.shade.position.set(x, y + 0.06, z); bird3.shade.rotation.y = yaw; bird3.shade.material.opacity = 0.42 * clamp(Math.min(t, 1 - t) * 6) * (1 - darkness());
}
export function startGuests(world) {
  W = world; world.ticks.push((dt) => { T += dt; updateGuest(dt); updateFoxy(dt); updateHawk(); });
  world.guests3 = () => ({ guest, foxy, bird3 }); world.things.push((add) => { if (guest && guest.x !== undefined) { const o = guest, g = o.A.group.position; add(g.x, g.y + Math.max(0.15, o.A.height * 0.6), g.z, 0.35, WORDS[o.kind], () => { if (!visitor) return; tapVisitor(visitor); me.reach = 1; for (let i = 0; i < 5; i++) puff("heart", g.x + (Math.random() - 0.5) * 0.4, g.y + o.A.height + 0.15, g.z + (Math.random() - 0.5) * 0.4, { life: 1.2, size: 0.15, vy: 0.5, color: "#ff6a8a" }); }, 1.9, { first: 0.3 }); } });
}
