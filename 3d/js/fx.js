/*
  ================================================================
   fx.js — LITTLE THINGS THAT MAKE IT FEEL ALIVE
  ================================================================
  Hearts, feathers, dust, sparkles, fireflies, butterflies, rain, snow,
  footprints, smoke, eggs in the grass, and treats on the ground.
*/
import * as THREE from "../lib/three.module.js";
import { TAU, clamp, lerp, smooth, heightAt, waterAt } from "./world.js";
import { shared } from "./land.js";
import { Kit, floorAt, V3 } from "./kit.js";
import { toX, toZ } from "./farms.js";

// ---------- One picture with all the little shapes on it ----------
const CELL = { heart: 0, note: 1, zzz: 2, feather: 3, dust: 4, drop: 5, sparkle: 6, confetti: 7, grain: 8, glow: 9, plus: 10, leaf: 11, smoke: 12, ring: 13, bang: 14, petal: 15, wool: 9, lantern: 9 };
function atlas() {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"), S = 128, W = "#ffffff"; const at = (k, f) => { const i = CELL[k]; g.save(); g.translate((i % 4) * S + 64, Math.floor(i / 4) * S + 64); g.fillStyle = W; g.strokeStyle = W; g.lineCap = g.lineJoin = "round"; f(); g.restore(); };
  const soft = (r, a = 1) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.5, `rgba(255,255,255,${a * 0.45})`); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(-64, -64, 128, 128); };
  at("heart", () => { g.beginPath(); g.moveTo(0, 46); g.bezierCurveTo(-64, 2, -42, -46, -6, -28); g.quadraticCurveTo(0, -24, 0, -18); g.quadraticCurveTo(0, -24, 6, -28); g.bezierCurveTo(42, -46, 64, 2, 0, 46); g.fill(); });
  at("note", () => { g.beginPath(); g.ellipse(-12, 30, 18, 13, -0.4, 0, TAU); g.fill(); g.lineWidth = 9; g.beginPath(); g.moveTo(3, 28); g.lineTo(3, -38); g.quadraticCurveTo(12, -18, 32, -14); g.stroke(); });
  for (const [k, t] of [["zzz", "Z"], ["plus", "+1"], ["bang", "!"]]) at(k, () => { g.font = `900 ${k === "plus" ? 74 : 92}px ui-rounded, Nunito, system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 0, 4); });
  at("feather", () => { g.beginPath(); g.moveTo(0, 52); g.bezierCurveTo(-30, 20, -24, -40, 6, -54); g.bezierCurveTo(30, -30, 24, 20, 0, 52); g.fill(); g.strokeStyle = "rgba(0,0,0,.3)"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 58); g.quadraticCurveTo(-4, 0, 5, -50); g.stroke(); });
  at("dust", () => soft(60, 0.8)); at("smoke", () => { for (let i = 0; i < 7; i++) { g.save(); g.translate(Math.cos(i) * 20, Math.sin(i * 1.7) * 20); soft(38, 0.4); g.restore(); } }); at("glow", () => soft(62));
  at("drop", () => { g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(34, 0, 30, 42, 0, 42); g.bezierCurveTo(-30, 42, -34, 0, 0, -46); g.fill(); });
  at("sparkle", () => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 11 : 56; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.fill(); }); at("confetti", () => g.fillRect(-34, -22, 68, 44)); at("grain", () => { g.beginPath(); g.ellipse(0, 0, 30, 42, 0.4, 0, TAU); g.fill(); });
  at("leaf", () => { g.beginPath(); g.moveTo(0, 50); g.quadraticCurveTo(-46, 0, 0, -50); g.quadraticCurveTo(46, 0, 0, 50); g.fill(); }); at("ring", () => { g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke(); }); at("petal", () => { g.beginPath(); g.ellipse(0, 0, 26, 44, 0.5, 0, TAU); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const MAX = 1200;
const mine = [];       // our own puffs (the farm's rules have a list of their own: fx.particles)
// puff("dust", x, y, z, { vx, vy, vz, life, size (meters), color, grav, grow })
export function puff(kind, x, y, z, o = {}) { if (mine.length > 620) return; const p = Object.assign({ kind, x, y, z, vx: 0, vy: 0, vz: 0, life: 1, size: 0.1, grav: 0, grow: 0, rot: 0, vr: 0, color: "#ffffff", a: 1 }, o); p.max = p.life; mine.push(p); }
export function makeParticles(scene) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), inf = new Float32Array(MAX * 3); const A = (n, a, s) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; }, ap = A("position", pos, 3), ac = A("aCol", col, 4), ai = A("aInf", inf, 3);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uMap: { value: atlas() }, uH: { value: 800 }, uDim: { value: 1 } },
    vertexShader: `attribute vec4 aCol; attribute vec3 aInf; varying vec4 vC; varying vec2 vI; uniform float uH; void main(){ vC = aCol; vI = aInf.yz; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(aInf.x * uH * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.05), 420.0); }`,
    fragmentShader: `varying vec4 vC; varying vec2 vI; uniform sampler2D uMap; uniform float uDim; void main(){ vec2 p = gl_PointCoord - 0.5; float c = cos(vI.y), s = sin(vI.y); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5; if (p.x < 0.01 || p.y < 0.01 || p.x > 0.99 || p.y > 0.99) discard; vec2 cell = vec2(mod(vI.x, 4.0), floor(vI.x / 4.0)); vec4 t = texture2D(uMap, vec2((cell.x + p.x) / 4.0, 1.0 - (cell.y + p.y) / 4.0)); float glow = step(8.5, vI.x) * step(vI.x, 9.5); gl_FragColor = vec4(vC.rgb * mix(uDim, 1.0, glow), vC.a * t.a); if (gl_FragColor.a < 0.01) discard; #include <colorspace_fragment>
    }` });
  m.fragmentShader = m.fragmentShader.replace("#include <colorspace_fragment>", "\n#include <colorspace_fragment>\n");
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; scene.add(pts); const C = new THREE.Color(), cache = new Map(), rgb = (h) => { if (!cache.has(h)) { C.set(h); cache.set(h, [C.r, C.g, C.b]); } return cache.get(h); };
  let n = 0; const put = (k, x, y, z, size, color, a, rot = 0) => { if (n >= MAX || a < 0.01) return; const c = rgb(color); pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z; col[n * 4] = c[0]; col[n * 4 + 1] = c[1]; col[n * 4 + 2] = c[2]; col[n * 4 + 3] = a; inf[n * 3] = size; inf[n * 3 + 1] = CELL[k]; inf[n * 3 + 2] = rot; n++; };
  const COLORS = { heart: "#f0507a", note: "#3a3244", zzz: "#eaf0ff", feather: "#ffffff", dust: "#c8ac84", grain: "#e8bc5a", drop: "#9adcf6", confetti: "#f2c14e", sparkle: "#fff2b8", plus: "#ffffff" };
  const bugs = Array.from({ length: 70 }, () => ({ x: Math.random() * 60, z: Math.random() * 60, y: 0.3 + Math.random() * 1.6, p: Math.random() * TAU }));
  return { pts, put, update(cam, dt, night, rain) {
    n = 0; m.uniforms.uH.value = innerHeight * Math.min(devicePixelRatio || 1, 2); m.uniforms.uDim.value = lerp(1, 0.4, night); const id = game.farm, T = shared.uTime.value, indoorY = (x, z) => { const h = heightAt(x, z); return floorAt(x, z, h + 0.8, 0.9); };
    for (const p of fx.particles) { const x = toX(id, p.x), z = toZ(id, p.y), g0 = p.g3 === undefined ? (p.g3 = indoorY(x, z)) : p.g3, a = clamp(p.life / Math.min(p.max, 0.45)), kind = CELL[p.kind] === undefined ? "sparkle" : p.kind, s = { heart: 0.016, note: 0.16, zzz: 0.2, feather: 0.018, dust: 0.03, grain: 0.035, drop: 0.06, confetti: 0.06, sparkle: 0.018, plus: 0.24 }[kind] * (p.size || 1); put(kind, x, g0 + p.z / 50 + 0.02, z, Math.max(0.02, s), p.color || COLORS[kind] || "#ffffff", a * (kind === "dust" ? 0.5 : 1), p.rot || 0); }
    for (let i = mine.length - 1; i >= 0; i--) { const p = mine[i]; p.life -= dt; if (p.life <= 0) { mine.splice(i, 1); continue; } p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt; p.rot += p.vr * dt; put(p.kind, p.x, p.y, p.z, p.size, p.color, p.a * clamp(p.life / (p.max * 0.6)), p.rot); }
    for (const f of fx.fireflies) { const x = toX(id, f.x), z = toZ(id, f.y), b = Math.pow(0.5 + 0.5 * Math.sin(f.ph * 2.2), 2) * clamp(f.life) * night; put("glow", x, heightAt(x, z) + f.z / 50 + 0.15, z, 0.34, "#d8ff6a", b * 0.55); put("glow", x, heightAt(x, z) + f.z / 50 + 0.15, z, 0.07, "#fbffd0", b); }
    if (night > 0.3 && !rain) for (const b of bugs) { const x = cam.position.x + ((((b.x - cam.position.x + Math.sin(T * 0.3 + b.p) * 1.5) % 60) + 60) % 60) - 30, z = cam.position.z + ((((b.z - cam.position.z + Math.cos(T * 0.26 + b.p * 2) * 1.5) % 60) + 60) % 60) - 30, h = heightAt(x, z); if (waterAt(x, z) > h || h > 40) continue; const k = Math.pow(0.5 + 0.5 * Math.sin(T * 1.7 + b.p * 5), 3) * night; put("glow", x, h + b.y + Math.sin(T + b.p) * 0.2, z, 0.36, "#c8ff5a", k * 0.5); put("glow", x, h + b.y + Math.sin(T + b.p) * 0.2, z, 0.06, "#fbffd0", k); }
    for (const p of [ap, ac, ai]) { p.clearUpdateRanges(); p.addUpdateRange(0, n * p.itemSize); p.needsUpdate = true; } g.setDrawRange(0, n);
  } };
}

// ---------- Rain and snow: lots of drops in a box that follows you ----------
export function makeWeather(scene) {
  const N = 1500, a = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); for (const k of [0, 1]) { a.set([x, y, z], i * 6 + k * 3); e[i * 2 + k] = k; } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); g.setAttribute("aE", new THREE.BufferAttribute(e, 1)); const U = { uT: shared.uTime, uC: shared.uCam, uA: { value: 0 }, uB: { value: 1 } };
  const rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: `attribute float aE; uniform float uT; uniform vec3 uC; varying float vA; void main(){ vec3 B = vec3(26.0, 15.0, 26.0); vec3 p = position * B; p.y -= uT * (15.0 + position.x * 5.0); p.x -= uT * 1.6; p = mod(p - uC, B) - B * 0.5; vA = smoothstep(13.0, 6.0, length(p.xz)) * (1.0 - aE); p += uC; p.y += aE * 0.55; p.x += aE * 0.05; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: `uniform float uA, uB; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.72, 0.8, 0.88) * uB, vA * uA * 0.5); }` }));
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(a.filter((_, i) => i % 6 < 3), 3)); const V = { ...U, uA: { value: 0 } };
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: V, vertexShader: `uniform float uT; uniform vec3 uC; varying float vA; void main(){ vec3 B = vec3(26.0, 14.0, 26.0); vec3 p = position * B; p.y -= uT * (0.9 + position.x * 0.6); p.x += sin(uT * 0.8 + position.z * 30.0) * 0.5; p = mod(p - uC, B) - B * 0.5; vA = smoothstep(13.0, 7.0, length(p)); vec4 mv = viewMatrix * vec4(p + uC, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((26.0 + 26.0 * position.z) / max(-mv.z, 0.4), 1.5, 22.0); }`, fragmentShader: `uniform float uA, uB; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.97, 0.98, 1.0) * uB, smoothstep(0.5, 0.15, d) * vA * uA); }` }));
  for (const q of [rain, snow]) { q.frustumCulled = false; q.renderOrder = 9; q.visible = false; scene.add(q); }
  return { update(r, s, night) { U.uA.value = r; V.uA.value = s; U.uB.value = lerp(1, 0.35, night); rain.visible = r > 0.02; snow.visible = s > 0.02; } };
}

// ---------- Footprints ----------
export function makeFootprints(scene) {
  const N = 90, c = document.createElement("canvas"); c.width = 64; c.height = 64; const g = c.getContext("2d"); g.fillStyle = "rgba(20,14,8,.9)"; g.beginPath(); g.ellipse(32, 20, 13, 17, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(32, 50, 10, 11, 0, 0, TAU); g.fill();
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 0.27).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.4, polygonOffset: true, polygonOffsetFactor: -3 }), N); m.count = 0; m.frustumCulled = false; m.renderOrder = 1; scene.add(m); let i = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0), n = V3();
  return (x, z, face, side, normal) => { const s = shared.uSnow.value, px = x + Math.cos(face) * side * 0.07, pz = z - Math.sin(face) * side * 0.07; m.material.opacity = s > 0.3 ? 0.42 : 0.22; n.copy(normal); q.setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, face + Math.PI)); m.setMatrixAt(i, M.compose(V3(px, heightAt(px, pz) + 0.022, pz), q, V3(1, 1, 1))); i = (i + 1) % N; m.count = Math.min(N, m.count + 1); m.instanceMatrix.needsUpdate = true; };
}

// ================================================================
//  EGGS, TREATS, CRATES AND BUTTERFLIES
// ================================================================
const eggGeo = (() => { const p = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI, y = -Math.cos(a), r = Math.sin(a) * (1 - y * 0.16); p.push(new THREE.Vector2(Math.max(0.0001, r * 0.0225), y * 0.029)); } return new THREE.LatheGeometry(p, 20); })();
const eggMats = new Map();
export function eggMaterial(breed, look, golden) {
  const E = look || BREEDS[breed].egg, key = golden ? "gold" : E.color + (E.speckle ? "s" : "") + (E.blotch ? "b" : ""); if (eggMats.has(key)) return eggMats.get(key);
  let m; if (golden) m = new THREE.MeshStandardMaterial({ color: "#f6c23c", metalness: 0.85, roughness: 0.2, emissive: "#6a4408", emissiveIntensity: 0.6 });
  else { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.fillStyle = E.color; g.fillRect(0, 0, 128, 128); if (E.speckle || E.blotch) for (let i = 0; i < (E.blotch ? 90 : 130); i++) { g.fillStyle = E.blotch ? `rgba(58,40,26,${0.5 + Math.random() * 0.4})` : `rgba(110,66,36,${0.25 + Math.random() * 0.4})`; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, Math.random() * (E.blotch ? 7 : 1.8) + 0.6, Math.random() * (E.blotch ? 5 : 1.8) + 0.6, Math.random() * 3, 0, TAU); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42 }); }
  eggMats.set(key, m); return m;
}
export const eggSize = (breed) => SPECIES[BREEDS[breed].species].egg[1] / 11;       // compared to a chicken egg
export function makeEgg(breed, look, golden) { const m = new THREE.Mesh(eggGeo, eggMaterial(breed, look, golden)); m.scale.setScalar(eggSize(breed) * 1.35); m.castShadow = true; m.receiveShadow = true; return m; }

export function makeFarmThings(scene, houses) {
  const eggs = new Map(), crates = new Map(), tag = {}; let seen = 0;
  const grains = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 5), new THREE.MeshStandardMaterial({ color: "#e0ac48", roughness: 0.7 }), 24 * 12); grains.frustumCulled = false; grains.castShadow = false; scene.add(grains); const M = new THREE.Matrix4();
  const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.bezierCurveTo(0.02, 0.06, 0.09, 0.07, 0.08, 0.01); wing.bezierCurveTo(0.09, -0.02, 0.05, -0.06, 0, -0.01); const wg = new THREE.ShapeGeometry(wing, 8).rotateX(-Math.PI / 2), flies = [];
  const fly = (color) => { const g = new THREE.Group(), mt = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 }), a = new THREE.Mesh(wg, mt), b = new THREE.Mesh(wg, mt), body = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.05, 3, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#2a2018" })); b.scale.x = -1; g.add(a, b, body); g.userData = { a, b, mt }; scene.add(g); return g; };
  const wild = Array.from({ length: 9 }, (_, i) => ({ g: fly(["#ffb84c", "#ff7eb6", "#7fb8ff", "#ffffff", "#ffe066"][i % 5]), x: 1e9, z: 0, p: Math.random() * TAU }));
  void tag;
  return { eggs, update(cam, dt, night, rain) {
    seen++; const T = shared.uTime.value;
    for (const id of FARM_ORDER) { const st = farms[id]; if (!st.unlocked) continue; const B = houses[id], dx = B.x - cam.position.x, dz = B.z - cam.position.z; if (dx * dx + dz * dz > 80 * 80) continue;
      for (const e of st.yardEggs) { let o = eggs.get(e); if (!o) { const m = makeEgg(e.breed, e.egg, e.golden), x = toX(id, e.x), z = toZ(id, e.y); m.position.set(x, heightAt(x, z) + 0.03 * m.scale.x, z); m.rotation.set(1.25, e.id * 1.7, 0.2); scene.add(m); o = { m, id, e, yard: true }; eggs.set(e, o); } o.seen = seen; if (Math.random() < dt * (e.golden ? 2.5 : 0.35)) puff("sparkle", o.m.position.x + (Math.random() - 0.5) * 0.08, o.m.position.y + 0.07, o.m.position.z, { life: 0.5, size: 0.1, color: e.golden ? "#ffe07a" : "#ffffff", vr: 2 }); }
      const perBox = {}; for (const e of st.nestEggs) { let o = eggs.get(e); const i = (perBox[e.box] = (perBox[e.box] || 0) + 1) - 1, q = B.N.nests[e.box] || B.N.nests[0]; if (!o) { o = { m: makeEgg(e.breed, e.egg, e.golden), id, e }; o.m.rotation.set(1.4, e.id * 2.1, 0.1); scene.add(o.m); eggs.set(e, o); } o.m.position.copy(B.at(q.x + (i % 3 - 1) * 0.062, q.y - 0.045, q.z + 0.03 + Math.floor(i / 3) * 0.06 - (i % 2) * 0.03)); o.seen = seen; }
    }
    for (const [e, o] of eggs) if (o.seen !== seen) { scene.remove(o.m); eggs.delete(e); }
    let n = 0; for (const p of fx.grains) { const x = toX(game.farm, p.x), z = toZ(game.farm, p.y), left = Math.ceil((p.bites / SETTINGS.treatBites) * p.dots.length); for (let i = 0; i < left && n < 288; i++) { const gx = x + p.dots[i].x / 50, gz = z + p.dots[i].y / 22; grains.setMatrixAt(n++, M.makeTranslation(gx, heightAt(gx, gz) + 0.012, gz)); } } grains.count = n; grains.visible = n > 0; if (n) grains.instanceMatrix.needsUpdate = true;
    for (const cr of fx.crates) { let o = crates.get(cr); const x = toX(game.farm, cr.x), z = toZ(game.farm, cr.y); if (!o) { const k = new Kit(); for (const y of [0.02, 0.17, 0.32]) { for (const g of [-1, 1]) { k.box("wood", 0.6, 0.1, 0.025, 0, y, g * 0.25, { color: "#c9a06a", flat: true }); k.box("wood", 0.025, 0.1, 0.5, g * 0.29, y, 0, { color: "#c9a06a", flat: true }); } } k.box("straw", 0.55, 0.1, 0.46, 0, 0.01, 0, { color: "#f2dca0" }); o = k.glue(); o.position.set(x, heightAt(x, z), z); o.rotation.y = 0.4; const l = new Kit(); l.box("wood", 0.64, 0.03, 0.55, 0.32, 0, 0, { color: "#b58a5a", flat: true }); o.lid = l.glue(); o.lid.position.set(-0.32, 0.43, 0); o.add(o.lid); scene.add(o); crates.set(cr, o); } const q = cr.t; o.position.y = heightAt(x, z) + Math.max(0, 1 - q * 2.4) * 2.5; o.lid.rotation.z = smooth(1, 1.3, q) * 2; if (q < 1 && q > 0.45) o.rotation.z = Math.sin(q * 50) * 0.05; else o.rotation.z = 0; const s = 1 - smooth(2.9, 3.35, q); o.scale.setScalar(Math.max(0.01, s)); }
    for (const [cr, o] of crates) if (!fx.crates.includes(cr)) { scene.remove(o); crates.delete(cr); }
    // butterflies: the farm's own, plus wild ones that drift about near you
    const flap = (g, sp, rest) => { const a = rest ? 1.25 + Math.sin(T * 2) * 0.1 : Math.sin(T * sp) * 1.05 + 0.25; g.userData.a.rotation.z = a; g.userData.b.rotation.z = -a; };
    while (flies.length < fx.butterflies.length) flies.push(fly("#ffffff")); flies.forEach((g, i) => { const b = fx.butterflies[i]; g.visible = !!b; if (!b) return; const x = toX(game.farm, b.x), z = toZ(game.farm, b.y); g.userData.mt.color.set(b.color); g.position.set(x, heightAt(x, z) + 0.06 + b.z / 50, z); if (b.rest <= 0) g.rotation.y = Math.atan2(b.vx, b.vy || 0.01); flap(g, b.flapSpeed, b.rest > 0); });
    for (const w of wild) { const ok = night < 0.25 && !rain; w.g.visible = ok; if (!ok) continue; if (Math.hypot(w.x - cam.position.x, w.z - cam.position.z) > 24) { const a = Math.random() * TAU, r = 8 + Math.random() * 14; w.x = cam.position.x + Math.cos(a) * r; w.z = cam.position.z + Math.sin(a) * r; } w.p += dt * (0.7 + Math.sin(T * 0.7 + w.p) * 0.9); w.x += Math.sin(w.p) * dt * 0.8; w.z += Math.cos(w.p) * dt * 0.8; w.g.position.set(w.x, Math.max(heightAt(w.x, w.z), waterAt(w.x, w.z)) + 0.65 + Math.sin(T * 1.9 + w.p * 2) * 0.28, w.z); w.g.rotation.y = w.p; flap(w.g, 15, false); }
  } };
}
export { shared };
