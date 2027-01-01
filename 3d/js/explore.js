/*
  ================================================================
   explore.js — THINGS TO FIND OUT IN THE VALLEY
  ================================================================
  Fallen branches, stones, berries, mushrooms and seashells (they grow
  back after a while), rare feathers, secret things for the story, and
  wild birds you can make friends with.

  Everything sits in a spot that never changes, so a kid can learn
  where the good berry bushes are. game.x3.picked remembers what you
  took, and when.
*/
import * as THREE from "../lib/three.module.js";
import { seeded, clamp, damp, heightAt, waterAt, normalAt, forestAt, pathAt, TAU, SPOTS, FARM_SPOTS, YARD_W, YARD_H, LAKE, HALF } from "./world.js";
import { Kit, V3 } from "./kit.js";
import { makeRig, pose } from "./birds.js";
import { me } from "./player.js";
import { puff } from "./fx.js";
import { X, clock, give, bag, have, take, pop, nameOf } from "./bag.js";
import { look, did, S, nowStep, STEP, fixed, big, SPOT3 } from "./story.js";

const picked = () => X().picked || (X().picked = {});
// ---------- The shape of each thing ----------
const SHAPES3 = {
  wood(k, R) { for (let i = 0; i < 4; i++) { const a = R(-0.5, 0.5), z = (i - 1.5) * 0.11; k.tube("wood", [[-0.45, 0.06 + (i % 2) * 0.05, z - a * 0.3], [0, 0.08 + (i % 2) * 0.05, z], [0.48, 0.06 + (i % 2) * 0.05, z + a * 0.35]], [0.05, 0.045, 0.03], { color: ["#8a6a48", "#7a5a3c", "#9a7a56"][i % 3], sides: 6 }); } k.tube("wood", [[0.1, 0.1, 0], [0.24, 0.2, 0.12], [0.3, 0.3, 0.16]], [0.022, 0.016, 0.008], { color: "#7a5a3c", sides: 5 }); },
  stone(k, R) { for (let i = 0; i < 4; i++) k.ball("stone", R(0.11, 0.19), Math.cos(i * 1.8) * 0.17 * (i > 0), 0.07 + (i === 0 ? 0.08 : 0), Math.sin(i * 1.8) * 0.17 * (i > 0), { color: ["#b4b0a8", "#9c9a94", "#c4beb2"][i % 3], sy: 0.7, sides: 7, rows: 5, ry: i }); },
  berry(k, R) { for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.3 * Math.sqrt(i / 11); k.ball("plain", 0.19, Math.cos(a) * r, 0.18 + (1 - r * 2) * 0.22, Math.sin(a) * r, { color: i % 2 ? "#4c7a36" : "#3f6a2e", sides: 7, rows: 5 }); } for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 0.12 + (i / 26) * 0.42, r = 0.44 * Math.sqrt(1 - Math.pow((i / 26) * 0.85, 2)); k.ball("smooth", 0.034, Math.cos(a) * r, y, Math.sin(a) * r, { color: i % 3 ? "#3d4fa8" : "#6a4ab8", sides: 7, rows: 5 }); } void R; },
  mushroom(k, R) { for (let i = 0; i < 4; i++) { const x = Math.cos(i * 1.7) * 0.13, z = Math.sin(i * 1.7) * 0.13, s = R(0.7, 1.3); k.cyl("plain", 0.03 * s, 0.022 * s, 0.13 * s, x, 0, z, { color: "#f2e8d2", sides: 8 }); k.ball("smooth", 0.085 * s, x, 0.13 * s, z, { color: "#c98a4a", sy: 0.55, sides: 12, rows: 7 }); } },
  shell(k) { k.add("smooth", new THREE.SphereGeometry(0.1, 14, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.4, 0.9), { color: "#f4c4b0", y: 0.02 }); for (let i = -3; i <= 3; i++) k.tube("smooth", [[0, 0.03, -0.08], [Math.sin(i * 0.3) * 0.06, 0.055, 0], [Math.sin(i * 0.3) * 0.11, 0.025, 0.085]], 0.007, { color: "#fff0e4", sides: 5 }); },
  feather(k, R) { const c = ["#3a7ad0", "#e0a030", "#d04a6a", "#3aa088"][Math.floor(R(4))]; k.tube("plain", [[0, 0.05, -0.2], [0, 0.12, 0], [0, 0.1, 0.24]], [0.008, 0.006, 0.003], { color: "#f0e6d0", sides: 5 }); k.poly("cloth", [[0, 0.1, -0.12], [0.06, 0.12, 0], [0.05, 0.12, 0.14], [0, 0.11, 0.26], [-0.05, 0.12, 0.14], [-0.06, 0.12, 0]], { color: c }); },
  lens(k) { k.add("glow", new THREE.OctahedronGeometry(0.22), { color: "#bfeaff", y: 0.35 }); k.cyl("gold", 0.2, 0.16, 0.06, 0, 0, 0, { color: "#e6b23a" }); },
  lantern(k) { k.cyl("wood", 0.1, 0.1, 0.05, 0, 0, 0, { color: "#5a3a22" }); k.ball("glow", 0.19, 0, 0.22, 0, { color: "#ff9a4a", sy: 1.1 }); k.cyl("wood", 0.1, 0.1, 0.05, 0, 0.4, 0, { color: "#5a3a22" }); },
  track(k) { for (const [x, z, s] of [[-0.12, 0, 1], [0.12, 0.55, 1], [-0.12, 1.1, 1], [0.12, 1.65, 1]]) { void s; k.add("plain", new THREE.TorusGeometry(0.075, 0.024, 6, 14, Math.PI * 1.5).rotateX(-Math.PI / 2).rotateY(Math.PI * 1.25), { color: "#3e2c1c", x, y: 0.012, z }); } },
};
const AGAIN = { wood: 0.5, stone: 0.6, berry: 0.7, mushroom: 0.7, shell: 0.6, feather: 3 };      // farm days until it's back
const SAY = { wood: "🪵 Pick up branches", stone: "🪨 Gather stones", berry: "🫐 Pick berries", mushroom: "🍄 Pick mushrooms", shell: "🐚 Pick up shell", feather: "🪶 A rare feather!", lens: "💎 A piece of the lens!", lantern: "🏮 A lost lantern", track: "🐾 Look at the tracks" };
const spots = [];
const openLand = (x, z) => heightAt(x, z) > waterAt(x, z) + 0.2 && normalAt(x, z).y > 0.84 && !Object.values(FARM_SPOTS).some((f) => Math.abs(x - f.x) < YARD_W / 2 + 1.5 && Math.abs(z - f.z) < YARD_H / 2 + 1.5) && !["farmhouse", "redbarn", "market", "cottage1", "cottage2", "cottage3", "lighthouse"].some((s) => Math.hypot(x - SPOTS[s].x, z - SPOTS[s].z) < 11);
function scatterThem() {
  const R = seeded(4242), add = (kind, x, z, id) => { spots.push({ kind, x, z, id: id || `${kind}${spots.length}`, s: R() }); };
  // lots of wood and stone near home, and more the further you go
  const far = (x, z) => Math.hypot(x, z); let n = { wood: 0, stone: 0, berry: 0, mushroom: 0, feather: 0 };
  for (const [kind, cx, cz, r, count] of [["wood", 0, 0, 46, 14], ["stone", 0, 0, 50, 10], ["wood", 20, 42, 50, 10], ["wood", -40, 0, 40, 8], ["stone", 40, -10, 50, 8]]) for (let i = 0, k = 0; i < 400 && k < count; i++) { const a = R(TAU), d = r * (0.5 + R() * 0.5), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (openLand(x, z) && pathAt(x, z).d > 1.2 && x > -72) { add(kind, x, z); k++; } }
  for (let i = 0; i < 6000; i++) { const x = R(-HALF + 30, HALF - 30), z = R(-HALF + 30, HALF - 30); if (!openLand(x, z)) continue; const f = forestAt(x, z), q = R(); if (f > 0.35 && q < 0.35 && n.wood < 110) { add("wood", x, z); n.wood++; } else if (q > 0.9 && n.stone < 80) { add("stone", x, z); n.stone++; } else if (f > 0.15 && q < 0.5 && n.berry < 46) { add("berry", x, z); n.berry++; } else if (f > 0.5 && q < 0.7 && n.mushroom < 46) { add("mushroom", x, z); n.mushroom++; } else if (far(x, z) > 90 && q > 0.72 && q < 0.74 && n.feather < 14) { add("feather", x, z); n.feather++; } }
  const L = FARM_SPOTS.lagoon; for (let i = 0, k = 0; i < 900 && k < 26; i++) { const a = R(TAU), d = R(26, 78), x = L.x + Math.cos(a) * d * 1.1, z = L.z + Math.sin(a) * d; if (openLand(x, z) && heightAt(x, z) < 4.5) { add("shell", x, z); k++; } }
  // the secret things in the story
  add("lens", SPOTS.camp.x + 5, SPOTS.camp.z + 4, "lensA"); add("lens", SPOTS.lookout.x + 3, SPOTS.lookout.z + 3, "lensB"); add("lens", SPOTS.oldbarn.x - 8, SPOTS.oldbarn.z + 9, "lensC");
  [[-20, 46], [72, 62], [48, 14], [6, 62], [88, 80], [34, 68], [-34, 26], [60, 96]].forEach(([x, z], i) => add("lantern", x, z, "lan" + i));
  [[-94, -66], [-122, -94], [-142, -112]].forEach(([x, z], i) => add("track", x + 2.2, z, "track" + i));
}
// Is this thing out there right now?
function out(s) {
  const st = nowStep(), t = picked()[s.id]; if (s.kind === "lens") return S().step < STEP.lightIt && S().step >= STEP.lightIt - 3 && !t; if (s.kind === "lantern") return st.need.ev === "lantern" && !t; if (s.kind === "track") return st.need.ev === "track" && !t; return t === undefined || clock() - t > AGAIN[s.kind];
}
const closest = (kind) => { let b = null, bd = 1e9; for (const s of spots) if (s.kind === kind && out(s) && (fixed("bridge") || s.x > -74)) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < bd) { bd = d; b = s; } } return b ? [b.x, b.z] : null; };
// Story trails: where's the closest one? (wool comes from sheep, so that trail leads to the barn)
look.near = (k) => (k === "wool" ? [SPOTS.redbarn.x, SPOTS.redbarn.z + 12] : closest(k)); look.track = () => closest("track"); look.lens = () => closest("lens"); look.lantern = () => closest("lantern");

// ================================================================
//  WILD BIRDS
// ================================================================
// The ancestors of farm birds. Move slowly, offer treats, and they'll follow you home.
const WILD3 = [
  { breed: "junglefowl", at: () => [SPOTS.clearing.x, SPOTS.clearing.z], n: 3, when: () => S().step >= STEP.wild - 1, done: () => X().wild && X().wild.junglefowl, text: "Red Junglefowl joined your flock! Every chicken in the world comes from this bird." },
  { breed: "greylag", at: () => [LAKE.x + LAKE.rx * 1.12, LAKE.z - 6], n: 3, when: () => farms.pond.unlocked && S().step > STEP.wild, done: () => X().wild && X().wild.greylag, text: "Greylag Geese joined your pond! Most farm geese come from them." },
  { breed: "wildTurkey", at: () => [SPOTS.camp.x + 14, SPOTS.camp.z + 16], n: 3, when: () => farms.meadow.unlocked && S().step > STEP.wild, done: () => X().wild && X().wild.wildTurkey, text: "Wild Turkeys joined your meadow! People in Mexico tamed birds like these 2,000 years ago." },
  { breed: "swanGoose", at: () => [LAKE.x - 8, LAKE.z + LAKE.rz * 1.14], n: 2, when: () => farms.pond.unlocked && S().step > STEP.fixOld, done: () => X().wild && X().wild.swanGoose, text: "Swan Geese joined your pond! Chinese and African geese come from them." },
];
function wildFlock(w, scene) { const [x, z] = w.at(); w.birds = Array.from({ length: w.n }, (_, i) => { const male = i === 0, c = { breed: w.breed, sex: male ? "rooster" : "hen" }, rig = makeRig(lookOf(c), { baby: false, male }); scene.add(rig.group); return { rig, male, x: x + Math.cos(i * 2.2) * 2, z: z + Math.sin(i * 2.2) * 2, yaw: i * 2, t: i, tx: x, tz: z, ph: 0, sp: 0, alarm: 0 }; }); w.calm = 0; }
function wildTick(w, dt, scene) {
  const show = w.when() && !w.done(), [cx, cz] = w.at(), d = Math.hypot(me.x - cx, me.z - cz); if (!show || d > 90) { if (w.birds) { w.birds.forEach((b) => { scene.remove(b.rig.group); b.rig.dispose(); }); w.birds = null; } return; } if (!w.birds) wildFlock(w, scene);
  for (const b of w.birds) {
    const dm = Math.hypot(me.x - b.x, me.z - b.z); b.t -= dt; b.alarm = Math.max(0, b.alarm - dt); if (dm < 7 && me.speed > 3.2 && b.alarm <= 0) { b.alarm = 1.6; const a = Math.atan2(b.x - me.x, b.z - me.z) + (Math.random() - 0.5); b.tx = cx + clamp(b.x + Math.sin(a) * 7 - cx, -11, 11); b.tz = cz + clamp(b.z + Math.cos(a) * 7 - cz, -11, 11); w.calm = Math.max(0, w.calm - 1); if (!w.said) { w.said = 1; toast("You startled them! Try walking slowly.", 2400); Sound.squawk && Sound.squawk(0); } }
    else if (w.treat > 0) { b.tx = w.tx + Math.cos(b.ph0 || (b.ph0 = Math.random() * 6)) * 0.5; b.tz = w.tz + Math.sin(b.ph0) * 0.5; } else if (b.t < 0) { b.t = 3 + Math.random() * 6; const a = Math.random() * TAU, r = Math.random() * 5; b.tx = cx + Math.cos(a) * r; b.tz = cz + Math.sin(a) * r; }
    const dx = b.tx - b.x, dz = b.tz - b.z, l = Math.hypot(dx, dz), want = l > 0.3 ? (b.alarm > 0 ? 4 : w.treat > 0 ? 1.1 : 0.5) : 0; b.sp = damp(b.sp, want, 6, dt); if (l > 0.25) { b.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - b.yaw), Math.cos(Math.atan2(dx, dz) - b.yaw)) * Math.min(1, dt * 7); b.x += Math.sin(b.yaw) * b.sp * dt; b.z += Math.cos(b.yaw) * b.sp * dt; } const k = b.rig.scale || 1; b.ph += b.sp * dt * 9; const hop = b.alarm > 0 ? Math.sin(clamp(1.6 - b.alarm) * Math.PI) * 0.7 : 0;
    b.rig.group.position.set(b.x, heightAt(b.x, b.z) + hop, b.z); b.rig.group.rotation.y = b.yaw; b.rig.group.scale.setScalar(k); pose(b.rig, { walk: clamp(b.sp / 0.6), phase: b.ph, flap: b.alarm > 0.4 ? 1 : 0, air: hop > 0.05 ? 1 : 0, down: w.treat > 0 && l < 0.5 ? 0.6 + Math.sin(b.ph0 * 3 + performance.now() * 0.012) * 0.4 : b.sp < 0.05 && b.t > 2 && !b.male ? 0.5 + Math.sin(performance.now() * 0.006 + b.ph) * 0.5 : 0, look: dm < 9 ? clamp(Math.atan2(Math.sin(Math.atan2(me.x - b.x, me.z - b.z) - b.yaw), Math.cos(Math.atan2(me.x - b.x, me.z - b.z) - b.yaw)), -1, 1) : 0, beak: 0 }, dt);
  } if (w.treat > 0) w.treat -= dt;
  if (w.join > 0 && (w.join -= dt) <= 0) joinFarm(w);      // they made up their minds!
}
function offer(w) {
  const b = w.birds[0]; void b; me.reach = 1; const fx = -Math.sin(me.yaw) * 2, fz = -Math.cos(me.yaw) * 2; w.tx = me.x + fx; w.tz = me.z + fz; w.treat = 4; w.calm++; for (let i = 0; i < 14; i++) puff("grain", me.x + fx * 0.3, me.y + 1, me.z + fz * 0.3, { vx: fx * 0.5 + (Math.random() - 0.5), vz: fz * 0.5 + (Math.random() - 0.5), vy: 1.4, grav: 6, life: 0.8, size: 0.05, color: "#e8bc5a" }); Sound.scatter ? Sound.scatter(0) : Sound.pop();
  if (w.calm < 4) { toast(["They're watching you…", "One step closer!", "They almost trust you!"][w.calm - 1] || "Almost!", 1800); return; }
  w.join = 2.5;
}
function joinFarm(w) {
  const id = farmOfBreed(w.breed); (X().wild = X().wild || {})[w.breed] = 1; for (const sex of ["rooster", "hen", "hen"].slice(0, w.n)) { const c = addBirdToFarm(id, w.breed, 1, sex); c.x3 = { trust: 0.5 }; } if (nowStep().i !== STEP.wild) big("🪶", "Wild friends!", w.text); did("wildfriend"); save();
}

// ================================================================
//  PUTTING IT ALL OUT THERE
// ================================================================
let root = null, duck = null; const live = new Map();
export function startExplore(world) {
  root = world.scene; scatterThem(); world.things.push((add) => { if (window.BIRD3D.visit) return;
    for (const [s, o] of live) if (o.visible && Math.hypot(s.x - me.x, s.z - me.z) < 12) add(s.x, o.position.y + 0.2, s.z, 0.45, SAY[s.kind], () => grab(s), 2.1, { first: ["lens", "lantern", "track", "feather"].includes(s.kind) ? 1 : 0, ride: true, grab: true });
    for (const w of WILD3) if (w.birds) { const b = w.birds.reduce((a, q) => (Math.hypot(q.x - me.x, q.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? q : a)), d = Math.hypot(b.x - me.x, b.z - me.z); if (d < 9 && !(w.treat > 0) && !(w.join > 0)) add(b.x, heightAt(b.x, b.z) + 0.3, b.z, 0.6, "🌾 Offer a treat", () => offer(w), 6.5, { first: 1.5 }); }
    const q = S().req.pip; if (q && q.kind === "lost" && !q.found && duck) add(duck.x, heightAt(duck.x, duck.z) + 0.15, duck.z, 0.4, "🐥 Pick up the duckling", () => { q.found = 1; Sound.peep && Sound.peep(0); pop("🐥"); toast("The duckling snuggles into your pocket. Bring it to Pip!", 2600); save(); }, 2.2, { first: 1.5 });
  });
  SPOT3.lost = () => { const q = S().req.pip; return q && q.kind === "lost" && !q.found ? [q.x, q.z] : null; };
}
function grab(s) {
  picked()[s.id] = clock(); me.reach = 0.7; Sound.pop(); const o = live.get(s); if (o) o.visible = false; for (let i = 0; i < 8; i++) puff(s.kind === "stone" ? "dust" : "leaf", s.x + (Math.random() - 0.5) * 0.5, heightAt(s.x, s.z) + 0.25, s.z + (Math.random() - 0.5) * 0.5, { vx: Math.random() - 0.5, vz: Math.random() - 0.5, vy: 1, grav: 3, life: 0.8, size: 0.1, vr: 4, color: s.kind === "stone" ? "#c8c0b0" : "#8aa04a" });
  if (s.kind === "track") { toast(["Hoofprints! They go deeper into the woods.", "More tracks, and a tuft of brown hair…", "The tracks lead right to the old barn!"][clamp(S().n, 0, 2)], 3000); did("track"); return; } if (s.kind === "lens") { toast("It glitters like a star. It's a piece of the lighthouse lens!", 2800); Sound.sparkle(); did("lens"); return; } if (s.kind === "lantern") { pop("🏮"); did("lantern"); return; }
  const n = s.kind === "wood" ? 2 : s.kind === "stone" || s.kind === "berry" ? 2 : 1; give(s.kind, n); did("gather", n); if (s.kind === "feather") { Sound.sparkle(); toast("🪶 What a find! Keep it in your backpack.", 2200); }
}
let t0 = 0;
export function updateExplore(dt) {
  t0 -= dt; if (t0 <= 0) {
    t0 = 0.4; for (const s of spots) { const near = Math.hypot(s.x - me.x, s.z - me.z) < 62, o = live.get(s); if (near && !o) { if (!out(s)) continue; const k = new Kit(), R = seeded(s.s * 1e5 + 7); SHAPES3[s.kind](k, R); const g = k.glue(); g.scale.setScalar({ wood: 1.5, stone: 1.35, shell: 1.5, mushroom: 1.4, feather: 1.5 }[s.kind] || 1); g.position.set(s.x, heightAt(s.x, s.z), s.z); const n = normalAt(s.x, s.z); g.quaternion.setFromUnitVectors(V3(0, 1, 0), n.clone()); g.rotateY(s.kind === "track" ? Math.PI * 0.8 : s.s * TAU); root.add(g); live.set(s, g); } else if (o && !near) { root.remove(o); o.traverse((q) => q.geometry && q.geometry.dispose()); live.delete(s); } else if (o) o.visible = out(s); }
    const q = S().req.pip, want = q && q.kind === "lost" && !q.found; if (want && !duck) { const c = { breed: "mallard", sex: "hen" }; const rig = makeRig(lookOf(c), { baby: true, male: false }); root.add(rig.group); duck = { rig, x: q.x, z: q.z, yaw: 0, t: 0 }; } else if (!want && duck) { root.remove(duck.rig.group); duck.rig.dispose(); duck = null; }
  }
  for (const [s, o] of live) { if (!o.visible) continue; if (s.kind === "lens" || s.kind === "lantern") o.rotation.y += dt; const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < 26 && Math.random() < dt * (["lens", "lantern", "feather"].includes(s.kind) ? 3 : 0.35)) puff("sparkle", s.x + (Math.random() - 0.5) * 0.6, o.position.y + 0.15 + Math.random() * 0.4, s.z + (Math.random() - 0.5) * 0.6, { life: 0.9, size: 0.12, vy: 0.15, color: "#fff2b8", vr: 2 }); }
  for (const w of WILD3) wildTick(w, dt, root);
  if (duck) { duck.t -= dt; const d = Math.hypot(me.x - duck.x, me.z - duck.z), come = d < 7 && d > 1; if (come) { duck.yaw = Math.atan2(me.x - duck.x, me.z - duck.z); duck.x += Math.sin(duck.yaw) * dt * 0.7; duck.z += Math.cos(duck.yaw) * dt * 0.7; } duck.ph = (duck.ph || 0) + dt * (come ? 9 : 0); if (duck.t < 0) { duck.t = 1.6 + Math.random() * 2; if (d < 40 && Sound.peep) Sound.peep(0, clamp(1 - d / 40)); } duck.rig.group.position.set(duck.x, heightAt(duck.x, duck.z), duck.z); duck.rig.group.rotation.y = duck.yaw; duck.rig.group.scale.setScalar((duck.rig.scale || 1) * 1.1); pose(duck.rig, { walk: come ? 1 : 0, phase: duck.ph, beak: duck.t > 1.3 ? 1 : 0, look: 0 }, dt); }
}
export const wildSpots = () => WILD3.filter((w) => w.when() && !w.done()).map((w) => ({ name: BREEDS[w.breed].name, at: w.at() }));
void have; void take; void bag; void nameOf;
