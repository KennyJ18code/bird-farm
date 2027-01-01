/*
  ================================================================
   closeup.js — HOLDING AN EGG IN YOUR HANDS
  ================================================================
  This is a tiny world of its own: your two hands, one egg, and a soft
  blurry background. There are two things to do here:
    CANDLE  hold the egg up to a light and see the baby moving inside
    HATCH   cheer for the baby while it breaks out, then hold it
  The shell is two pieces that meet along a zigzag line. The crack
  follows that line, and then the top piece comes off, just like a
  real egg (babies really do cut a circle around the big end!).
  One egg is 1 unit wide here, so everything is easy to measure.
*/
import * as THREE from "../lib/three.module.js";
import { makeRig, pose, featherMaterial } from "./birds.js";
import { pickOf, CHOICES } from "./people.js";
import { clamp, damp, lerp, smooth } from "./world.js";
import { shared } from "./land.js";
import { me, pickUpBird } from "./player.js";
import { addTrust } from "./hooks.js";

const $ = (id) => document.getElementById(id), G3 = window.BIRD3D, TAU = Math.PI * 2, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const close3 = { on: false, mode: "", egg: null, t: 0, scene: null, cam: null };
let W = null, rig = null, mat = null, said = "", baby = null, lampX = 0, lampY = -0.5, drag = null, kick = 0, after = -1, peepT = 1, lid = 0, step = 0;
const RX = 0.5, RY = 0.645;                                     // how wide and tall the egg is (from its middle)

// ---------- The shell ----------
const tri = (x) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 4 - 1;
const edgeAt = (th) => 0.36 + 0.035 * tri((th / TAU) * 13) + 0.022 * tri((th / TAU) * 22 + 0.3) + 0.02 * Math.sin(th * 3 + 1);
const ring = (y) => Math.sqrt(Math.max(0, 1 - y * y)) * (1 + y * 0.15);      // y from -1 (the pointy end) to 1 (the big end)
function shellPiece(top) {
  const N = 110, M = top ? 16 : 30, pos = [], nor = [], uv = [], edge = [], idx = [];
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const th = (i / N) * TAU - Math.PI, a1 = Math.acos(-edgeAt(th)), a = top ? lerp(a1, Math.PI, j / M) : lerp(0, a1, j / M), y = -Math.cos(a), r = ring(y), d = 0.001, dr = (ring(Math.min(1, y + d)) - ring(Math.max(-1, y - d))) / (Math.min(1, y + d) - Math.max(-1, y - d));
    const n = V3(Math.sin(th) / RX, -(dr * RX) / RX / RY, Math.cos(th) / RX).normalize(); if (r < 0.02) n.set(0, Math.sign(y), 0);
    pos.push(Math.sin(th) * r * RX, y * RY, Math.cos(th) * r * RX); nor.push(n.x, n.y, n.z); uv.push(i / N, a / Math.PI); edge.push(th, (y - edgeAt(th)) * RY);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 2)); g.setIndex(idx); return g;
}
const U = { uPip: { value: 0 }, uZip: { value: 0 }, uCandle: { value: 0 }, uLamp: { value: new THREE.Vector2(0, -0.5) }, uInside: { value: null } };
function shellMaterial(back) {
  const m = new THREE.MeshStandardMaterial({ color: back ? "#f6e6d6" : "#ffffff", roughness: back ? 0.8 : 0.5, side: back ? THREE.BackSide : THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 edge; varying vec2 vEdge; varying vec3 vObj;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEdge = edge; vObj = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */`#include <common>
      uniform float uPip, uZip, uCandle; uniform vec2 uLamp; uniform sampler2D uInside; varying vec2 vEdge; varying vec3 vObj;
      float h1(float n) { return fract(sin(n * 127.1) * 43758.5); }`)
      .replace("#include <map_fragment>", /* glsl */`#include <map_fragment>
      vec2 pq = vec2(vEdge.x * 0.47, vEdge.y); float pd = length(pq), pa = atan(pq.y, pq.x);      // how far from the first little hole
      float star = 1.0 + 0.3 * sin(pa * 5.0 + 1.0) + 0.16 * sin(pa * 9.0);
      if (pd < uPip * 0.085 * star) discard;
      float ray = abs(fract(pa * 1.114 + 0.25 * sin(pd * 40.0)) - 0.5), lines = smoothstep(0.045, 0.01, ray * (0.3 + pd * 4.0)) * step(pd, uPip * 0.24 * (0.6 + 0.5 * h1(floor(pa * 1.114))));
      float around = fract(vEdge.x / 6.28318), cut = step(around, uZip) * smoothstep(0.014, 0.006, abs(vEdge.y));
      float crackD = max(lines * 0.75, cut);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.05), crackD * 0.88);
      float far = 1.0 - uCandle * 0.9; vec3 shellC = diffuseColor.rgb; diffuseColor.rgb *= far;`)
      .replace("#include <emissivemap_fragment>", /* glsl */`
      { vec2 q = vObj.xy / vec2(0.5, 0.645); vec3 ins = texture2D(uInside, q * 0.5 + 0.5).rgb; float d = length(q - uLamp), g = exp(-d * d * 0.9);
        vec3 warm = mix(vec3(0.62, 0.10, 0.02), vec3(1.0, 0.66, 0.26), g) * (0.22 + g * 1.05);
        float facing = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += warm * ins * (0.35 + 0.65 * facing) * mix(vec3(1.0), shellC, 0.35) * uCandle * 1.5; }`);
  }; return m;
}
function shellPicture(E) {      // freckles and blotches, the same colors as the egg in the nest
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"); g.fillStyle = E.color; g.fillRect(0, 0, 1024, 512);
  const spots = (n, col, a, b) => { for (let i = 0; i < n; i++) { const y = Math.random() * 512, wide = 1 / Math.max(0.15, Math.sin((y / 512) * Math.PI)), r = a + Math.random() * Math.random() * b; g.fillStyle = col(); g.beginPath(); g.ellipse(Math.random() * 1024, y, r * wide, r, 0, 0, TAU); g.fill(); } };
  spots(2600, () => (Math.random() < 0.5 ? "rgba(255,255,255,.07)" : "rgba(70,40,20,.05)"), 0.6, 1.6);
  if (E.speckle) spots(520, () => `rgba(110,62,32,${0.2 + Math.random() * 0.4})`, 0.8, 5); if (E.blotch) spots(330, () => `rgba(54,36,22,${0.45 + Math.random() * 0.4})`, 1.5, 15);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---------- What you see inside when you shine a light through ----------
const ic = document.createElement("canvas"); ic.width = 384; ic.height = 480; const ig = ic.getContext("2d"), insideTex = new THREE.CanvasTexture(ic); insideTex.colorSpace = THREE.SRGBColorSpace; U.uInside.value = insideTex;
let inT = 0;
function drawInside(e, T) {
  const g = ig, w = 384, h = 480, p = eggProgress(e), grows = e.fertile !== false, blob = (x, y, rx, ry, rot, a) => { g.save(); g.translate(x, y); g.rotate(rot); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(30,8,4,${a})`); q.addColorStop(0.72, `rgba(36,10,5,${a * 0.94})`); q.addColorStop(1, "rgba(60,16,8,0)"); g.scale(rx, ry); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); };
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
  const air = lerp(70, 140, p); g.fillStyle = "rgba(150,70,30,.30)"; g.fillRect(0, air, w, h); g.strokeStyle = "rgba(110,40,16,.55)"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, air + Math.sin(T * 0.8) * 3); g.quadraticCurveTo(w / 2, air + 26, w, air - Math.sin(T * 0.8) * 3); g.stroke();      // the pocket of air at the big end
  const cx = w / 2 + Math.sin(T * 0.6) * 7, cy = lerp(215, 285, p) + Math.cos(T * 0.47) * 6;
  if (!grows || p < 0.06) { blob(cx, cy, 88, 78, 0, 0.3); return; }                                                         // just a yolk
  const R = seeded(7 + Math.floor(e.startedAt % 1000)), beat = Math.pow(Math.max(0, Math.sin(T * 7)), 6), reach = clamp(0.35 + p * 2.4), fade = p > 0.85 ? 0.35 : 0.75;
  g.lineCap = "round"; const vein = (x, y, a, len, wd, n) => { const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len, b = a + (R() - 0.5) * 0.9; g.strokeStyle = `rgba(${150 + beat * 50},22,14,${fade})`; g.lineWidth = wd * (1 + beat * 0.25); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * len * 0.5, y + Math.sin(b) * len * 0.5, x2, y2); g.stroke(); if (n) for (let i = 0; i < 2; i++) vein(x2, y2, a + (i ? 0.5 : -0.5) * (0.6 + R() * 0.8), len * (0.55 + R() * 0.2), wd * 0.62, n - 1); };
  for (let i = 0; i < 9; i++) vein(cx, cy, (i / 9) * TAU + R() * 0.4, 62 * reach * (0.8 + R() * 0.4), 5.4, 3);
  const wig = Math.sin(T * 1.9) * Math.max(0, Math.sin(T * 0.53)) * (0.3 + p), jump = Math.max(0, Math.sin(T * 0.9 + 2)) > 0.985 ? 10 : 0;
  if (p < 0.25) { blob(cx, cy, 12 + p * 60, 9 + p * 44, wig, 0.85); g.fillStyle = `rgba(225,20,14,${0.5 + beat * 0.5})`; g.beginPath(); g.arc(cx + 4, cy + 3, 6 + beat * 5, 0, TAU); g.fill(); return; }
  const s = lerp(0.42, 1.32, smooth(0.25, 0.95, p)); g.save(); g.translate(cx, cy + jump); g.rotate(wig * 0.13); g.scale(s, s);      // the baby: body, head, eye, beak, and a kicking leg
  blob(0, 34, 84, 100, 0.2, 0.95); blob(34 + wig * 9, -62, 58, 52, 0.3, 0.97); blob(-52, 60 + wig * 12, 20, 62, 0.5 + wig * 0.3, 0.9); blob(-30, 104 - wig * 10, 16, 48, 1.2 - wig * 0.35, 0.85);
  const hx = 34 + wig * 9; g.fillStyle = "rgba(0,0,0,.95)"; g.beginPath(); g.arc(hx + 16, -70, 11, 0, TAU); g.fill(); g.fillStyle = "rgba(190,90,50,.6)"; g.beginPath(); g.arc(hx + 19, -73, 3.4, 0, TAU); g.fill();
  if (p > 0.5) { const o = Math.sin(T * 2.3) > 0.7 ? 5 : 0; g.fillStyle = "rgba(24,8,4,.95)"; g.beginPath(); g.moveTo(hx + 44, -74); g.lineTo(hx + 84, -62 - o); g.lineTo(hx + 44, -52); g.fill(); }
  g.restore(); g.fillStyle = `rgba(215,20,14,${beat * 0.45})`; g.beginPath(); g.arc(cx - 6, cy + 24, 15, 0, TAU); g.fill();
}

// ---------- Your hands ----------
function makeHands(look) {
  const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: pickOf(look, "skin"), roughness: 0.62 }), nail = new THREE.MeshStandardMaterial({ color: new THREE.Color(pickOf(look, "skin")).lerp(new THREE.Color("#ffd9cc"), 0.45), roughness: 0.35 }), cloth = new THREE.MeshStandardMaterial({ color: CHOICES.top ? pickOf(look, "top") : "#c8442c", roughness: 0.9 });
  const ball = new THREE.SphereGeometry(1, 28, 20), bone = (to, a, b, r0, r1, m = skin) => { const d = b.clone().sub(a), L = d.length(), q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, L, 18, 1).translate(0, L / 2, 0), m); q.position.copy(a); q.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); to.add(q); for (const [p, r] of [[a, r0], [b, r1]]) { const s = new THREE.Mesh(ball, m); s.position.copy(p); s.scale.setScalar(r); to.add(s); } };
  const blob = (to, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { const s = new THREE.Mesh(ball, skin); s.position.set(x, y, z); s.scale.set(sx, sy, sz); s.rotation.set(rx, ry, rz); to.add(s); };
  for (const k of [-1, 1]) {
    const h = new THREE.Group(); h.position.set(k * 0.31, -0.72, 0.12); h.rotation.set(0.12, k * 0.2, k * 0.42); g.add(h); h.userData.k = k;
    blob(h, 0, 0, 0, 0.37, 0.13, 0.43); blob(h, k * 0.19, 0.03, 0.15, 0.19, 0.12, 0.3, 0, k * -0.3, 0); blob(h, k * -0.2, 0.0, 0.06, 0.2, 0.12, 0.4);      // the palm, and the two soft pads beside it
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.17 * k, L = [0.24, 0.29, 0.3, 0.25][i], r = [0.078, 0.086, 0.088, 0.083][i], sp = (i - 1.5) * 0.05 * k; let p = V3(x, 0.015, -0.34), a = 0.35; for (const [f, da] of [[1, 0.42], [0.78, 0.5], [0.62, 0]]) { const q = p.clone().add(V3(sp * f, Math.sin(a) * L * f, -Math.cos(a) * L * f)); bone(h, p, q, r, r * 0.92); p = q; a += da; } const n = new THREE.Mesh(ball, nail); n.scale.set(0.05, 0.018, 0.06); n.position.copy(p).add(V3(0, 0, -r * 0.82)); n.rotation.x = 1.5; h.add(n); }
    { const a = V3(k * 0.27, 0.05, 0.12), b = V3(k * 0.44, 0.2, -0.08), c = V3(k * 0.42, 0.34, -0.27); bone(h, a, b, 0.12, 0.1); bone(h, b, c, 0.1, 0.082); const n = new THREE.Mesh(ball, nail); n.scale.set(0.055, 0.02, 0.07); n.position.copy(c).add(V3(k * 0.03, 0.07, 0.01)); n.rotation.set(0.9, 0, k * -0.5); h.add(n); }      // thumb
    bone(h, V3(0, -0.02, 0.34), V3(k * 0.1, -0.16, 0.95), 0.2, 0.2); bone(h, V3(k * 0.09, -0.15, 0.86), V3(k * 0.4, -0.5, 2.2), 0.27, 0.34, cloth);      // wrist and sleeve
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return g;
}

// ---------- Setting the stage ----------
const S3 = {}; function build() {
  const sc = (close3.scene = new THREE.Scene()), cam = (close3.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60));
  // the background: a sunny farmyard, all blurry, like a photo taken up close
  const c = document.createElement("canvas"); c.width = c.height = 768; const g = c.getContext("2d"), q = g.createLinearGradient(0, 0, 0, 768); for (const [at, col] of [[0, "#cfe3e6"], [0.16, "#dfe6c4"], [0.3, "#9fb56a"], [0.55, "#b9a860"], [1, "#8d6a3c"]]) q.addColorStop(at, col); g.fillStyle = q; g.fillRect(0, 0, 768, 768);
  const R = seeded(5), dot = (x, y, r, col, a) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, col + a + ")"); k.addColorStop(0.8, col + a + ")"); k.addColorStop(1, col + "0)"); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (let i = 0; i < 150; i++) { const y = R() * 768, green = y < 300; dot(R() * 768, y, 16 + R() * 46, green ? `rgba(${120 + R() * 110},${150 + R() * 80},${70 + R() * 80},` : `rgba(${190 + R() * 60},${150 + R() * 60},${70 + R() * 60},`, 0.1 + R() * 0.16); } for (let i = 0; i < 26; i++) dot(R() * 768, R() * 330, 9 + R() * 20, "rgba(255,246,206,", 0.3 + R() * 0.3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; sc.background = t;
  S3.hemi = new THREE.HemisphereLight("#fff1dc", "#7a5236", 1.5); S3.key = new THREE.DirectionalLight("#fff0d4", 2.6); S3.key.position.set(-2.2, 4, 2.6); S3.key.castShadow = true; S3.key.shadow.mapSize.set(1024, 1024); Object.assign(S3.key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 10 }); S3.key.shadow.bias = -0.0008; S3.key.shadow.normalBias = 0.012; S3.rim = new THREE.DirectionalLight("#ffc890", 1.5); S3.rim.position.set(2.5, 2, -3); S3.lamp = new THREE.PointLight("#ffb050", 0, 5, 1.4); sc.add(S3.hemi, S3.key, S3.rim, S3.lamp);
  S3.egg = new THREE.Group(); sc.add(S3.egg); const A = shellMaterial(false), B = shellMaterial(true), lo = shellPiece(false), hi = shellPiece(true); S3.shell = A; S3.low = new THREE.Group(); S3.top = new THREE.Group(); for (const [q3, geo] of [[S3.low, lo], [S3.top, hi]]) for (const m of [A, B]) { const o = new THREE.Mesh(geo, m); o.castShadow = m === A; o.receiveShadow = m === A; q3.add(o); } S3.hinge = new THREE.Group(); S3.hinge.position.set(0, edgeAt(Math.PI) * RY, -ring(0.36) * RX); S3.top.position.copy(S3.hinge.position).negate(); S3.hinge.add(S3.top); S3.egg.add(S3.low, S3.hinge);
  S3.dark = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), new THREE.MeshBasicMaterial({ color: "#2a140c" })); S3.dark.scale.set(RX * 0.9, RY * 0.9, RX * 0.9); S3.egg.add(S3.dark);      // it's dark in there!
  S3.beak = new THREE.Group(); const bm = (S3.beakMat = new THREE.MeshStandardMaterial({ color: "#e8b860", roughness: 0.45 })); for (const s of [1, -1]) { const o = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.17, 14).rotateX(Math.PI / 2).scale(1, 0.5, 1), bm); o.position.y = s * 0.014; o.rotation.x = s * 0.06; S3.beak.add(o); } const tip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshStandardMaterial({ color: "#fff6e4", roughness: 0.3 })); tip.position.set(0, 0.03, 0.06); S3.beak.add(tip); S3.egg.add(S3.beak);      // the white bump is a real thing: an "egg tooth"!
  S3.bits = Array.from({ length: 22 }, (_, i) => { const r = 0.02 + (i % 4) * 0.008, geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute([0, r, 0, -r, -r * 0.6, 0.004, r * 0.8, -r * 0.5, 0], 3)); geo.computeVertexNormals(); const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5 })); o.visible = false; o.userData = { v: V3(0, 0, 0), t: 0 }; sc.add(o); return o; });
}
function chip(n, p) { for (const o of S3.bits) { if (n <= 0) return; if (o.visible) continue; n--; o.visible = true; o.userData.t = 1.4; o.position.copy(p); o.userData.v.set((Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 1.1, 0.5 + Math.random() * 0.8); o.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); } }

// ---------- Opening and closing ----------
function begin3(mode, e) {
  if (!close3.scene) build(); if (S3.hands) close3.scene.remove(S3.hands); S3.hands = makeHands(G3.farmer.look); close3.scene.add(S3.hands);
  const E = e.egg || BREEDS[e.breed].egg; if (S3.shell.map) S3.shell.map.dispose(); S3.shell.map = shellPicture(E); S3.shell.needsUpdate = true; for (const o of S3.bits) { o.visible = false; o.material.color.set(E.color); }
  if (rig) dropRig(); baby = null; said = ""; after = -1; lid = 0; step = Math.floor(e.crack || 0); kick = 0; peepT = 1.2; lampX = 0; lampY = -0.55; Object.assign(close3, { on: true, mode, egg: e, t: 0 }); S3.egg.visible = S3.low.visible = S3.hinge.visible = S3.dark.visible = true; S3.hinge.rotation.set(0, 0, 0); S3.hinge.position.set(0, edgeAt(Math.PI) * RY, -ring(0.36) * RX); S3.low.position.set(0, 0, 0); S3.low.rotation.set(0, 0, 0); S3.beak.visible = false;
  hideSheet(); me.goal = null; document.body.classList.add("egg-close"); $("egg3").hidden = false; buttons(mode === "candle" ? [["Done", finish]] : [["📣 Cheer!", cheer, "big"]]); words();
}
function dropRig() { close3.scene.remove(rig.group); rig.dispose(); if (mat) mat.dispose(); rig = mat = null; }
function finish() {
  const { mode, egg } = close3; close3.on = false; document.body.classList.remove("egg-close"); $("egg3").hidden = true; if (rig) dropRig();
  if (mode === "candle") { if (F.incubator.includes(egg)) openIncubator(); } else if (baby && said) toast(said, 4200);
}
function buttons(list) { const r = $("egg3Row"); r.textContent = ""; for (const [label, fn, cls] of list) { const b = document.createElement("button"); b.type = "button"; b.className = "egg3-btn " + (cls || ""); b.textContent = label; b.addEventListener("click", fn); r.append(b); } }
function words() {
  const e = close3.egg, el = $("egg3Text"); let t = "";
  if (close3.mode === "candle") { const day = `Day ${eggDay(e)} of ${incubateDays(e.breed)}. `; t = day + (e.fertile === false ? (canSeeInside(e) ? "This egg is \"clear\". The light shines right through, and nothing is growing. Not every egg can hatch. You can take it out." : "It's too early to tell. Look again after day 7.") : CANDLE_WORDS[candleStage(eggProgress(e))]); if (eggProgress(e) < 0.95) t += " Drag to move the light."; }
  else if (after < 0) { const c = e.crack || 0; t = c < 0.35 ? "It's time! Hold very still… something is tapping in there." : c < 1 ? "A tiny hole! That's called a pip. The baby can breathe fresh air now." : c < 2 ? "It's turning around and cutting the shell in a circle. That's called zipping!" : "Push, little one, push!"; }
  else if (after < 3.4) t = "You did it! Hello, little one."; else if (after < 7.4) t = "It's wet and very tired. It will dry off and get fluffy."; else t = `Meet ${baby.name}! ${said.replace(`Welcome, ${baby.name}!`, "").replace(/^\s*🎉?\s*|A new breed for your Family Tree!/g, "").trim() || lookOf(baby).name + "."} ${baby.name} saw you first, so you're already friends.`;
  if (el.textContent !== t) el.textContent = t;
}

// ---------- Helping the baby out ----------
function cheer() {
  if (close3.mode !== "hatch" || after >= 0) { if (rig) { kick = 1; Sound.peep && Sound.peep(0); } return; }
  close3.egg.crack = Math.min(3, (close3.egg.crack || 0) + 0.17); kick = 1; Sound.tick(); if (Math.random() < 0.6 && Sound.peep) Sound.peep(0);
}
function comeOut() {
  const e = close3.egg, was = window.toast; window.toast = (m) => { said = m; }; try { hatchBaby(e); } finally { window.toast = was; } baby = e.baby; after = 0; addTrust(baby, 0.22); buttons([]);
  rig = makeRig(lookOf(baby), { baby: true, male: isRooster(baby) }); mat = featherMaterial(false); rig.mesh.material = mat; close3.scene.add(rig.group); rig.k = 1.16 / rig.kit.S.top; chip(14, V3(0, 0.35, 0.3));
}

// ---------- Every frame ----------
export function updateCloseup(dt) {
  const e = close3.egg, T = (close3.t += dt), cam = close3.cam, asp = innerWidth / (document.getElementById("view").clientHeight || innerHeight); kick = Math.max(0, kick - dt * 2.6);
  const candle = close3.mode === "candle", D = (candle ? 4.3 : 4.9 - smooth(5.6, 7.2, after) * 1.35) * Math.max(1, 0.86 / asp), up = candle ? 0.3 : 0.62; cam.aspect = asp; const ease = 1 - Math.pow(1 - clamp(T / 0.9), 3); cam.position.set(Math.sin(T * 0.3) * 0.08, Math.sin(up) * D + 0.1, Math.cos(up) * D + (1 - ease) * 1.2); cam.lookAt(0, candle ? -0.08 : after > 2 ? lerp(-0.1, -0.02, smooth(5.6, 7.2, after)) : -0.12, 0); cam.updateProjectionMatrix();
  // the light: cozy for hatching, dark for candling
  const dim = candle ? 0.1 : 1; S3.hemi.intensity = 1.5 * dim; S3.key.intensity = 2.6 * dim * (candle ? 0.6 : 1); S3.rim.intensity = 1.5 * (candle ? 0.25 : 1); close3.scene.backgroundIntensity = candle ? 0.07 : 1; U.uCandle.value = damp(U.uCandle.value, candle ? 1 : 0, 5, dt); U.uLamp.value.set(damp(U.uLamp.value.x, lampX, 9, dt), damp(U.uLamp.value.y, lampY, 9, dt)); S3.lamp.intensity = candle ? 3.2 : 0; S3.lamp.position.set(U.uLamp.value.x * 0.7, U.uLamp.value.y * 0.7 - 0.25, -0.62);
  if (candle) { inT -= dt; if (inT <= 0) { inT = 1 / 24; drawInside(e, T); insideTex.needsUpdate = true; } }
  const breath = Math.sin(T * 1.3) * 0.012; S3.hands.position.y = breath; const eg = S3.egg;
  if (candle) { eg.position.set(0, breath + 0.02, 0); eg.rotation.set(-0.12, Math.sin(T * 0.5) * 0.12, 0.06); U.uPip.value = U.uZip.value = 0; S3.beak.visible = false; words(); return; }

  // ----- hatching -----
  if (after < 0) {
    e.crack = Math.min(3, (e.crack || 0) + dt / (e.crack < 0.3 ? 9 : 17)); const c = e.crack, st = Math.floor(c); if (st > step) { step = st; Sound.crack(st); chip(6, V3(0, 0.3, 0.45)); kick = 1; if (st === 3) { comeOut(); return; } }
    const pulse = Math.max(0, Math.sin(T * 2.1)) * Math.max(0, Math.sin(T * 0.7 + 1)), w = Math.sin(T * 23) * (0.018 * pulse + 0.05 * kick) * (0.6 + c * 0.25); eg.position.set(Math.sin(T * 17) * 0.008 * (kick + pulse), breath + 0.02 + kick * 0.02, 0); eg.rotation.set(0.1 + w * 0.6, w * 0.8, 0.07 + w);
    U.uPip.value = smooth(0.3, 0.95, c); U.uZip.value = c < 1 ? 0 : clamp((c - 1) * 1.02);
    lid = damp(lid, c > 2 ? (c - 2) * 0.34 + kick * 0.14 + Math.max(0, Math.sin(T * 3)) * 0.05 : 0, 9, dt); S3.hinge.rotation.x = -lid;
    const tap = Math.pow(Math.max(0, Math.sin(T * (4 + c * 2))), 5) * Math.max(kick, Math.sin(T * 0.9) > 0 ? 0.8 : 0), th = (c > 1 && c < 2 ? (c - 1) * TAU : 0), y = edgeAt(0) * RY; S3.beak.visible = c > 0.45 && c < 1.15; S3.beak.position.set(0, y, ring(0.36) * RX - 0.16 + tap * 0.1); void th; if (S3.beak.visible && tap > 0.7 && Math.random() < dt * 5) { Sound.tick(); chip(1, V3(0, y, 0.48)); }
    peepT -= dt; if (peepT < 0) { peepT = 1.3 + Math.random() * 2; if (Sound.peep) Sound.peep(0); } words(); bits(dt); return;
  }
  // ----- out! -----
  after += dt; const a = after; U.uPip.value = 1; U.uZip.value = 1; S3.beak.visible = false; S3.dark.visible = a < 0.25;
  const off = smooth(0, 0.9, a); S3.hinge.rotation.x = -lerp(0.5, 2.5, off); S3.hinge.position.set(off * 0.55, edgeAt(Math.PI) * RY - off * off * 0.62, -ring(0.36) * RX - off * 0.35); S3.hinge.rotation.z = -off * 0.7 - Math.max(0, a - 0.9) * 0.8; { const f = Math.max(0, a - 0.8); S3.hinge.position.y -= f * f * 1.6; S3.hinge.position.x += f * 0.5; S3.hinge.visible = f < 2; }      // the lid tumbles away
  const away = smooth(1.7, 2.9, a); S3.low.position.set(-away * 0.8, -away * 0.2 - Math.pow(Math.max(0, a - 2.6), 2) * 1.5, -away * 0.6); S3.low.visible = a < 4.6; S3.low.rotation.set(-away * 0.5, 0, away * 1.1); eg.rotation.set(0.1, 0, 0.07); eg.position.set(0, breath + 0.02, 0);
  const out = smooth(0, 1.5, a), flop = smooth(1.5, 2.5, a) * (1 - smooth(6, 7, a)), dry = smooth(3.2, 6.6, a), stand = smooth(6.2, 7.2, a), shake = a > 5.2 && a < 6.3 ? Math.sin(a * 42) * 0.1 * Math.sin((a - 5.2) / 1.1 * Math.PI) : 0;
  const k = rig.k * (0.9 + dry * 0.1), gp = rig.group; gp.position.set(0, lerp(-0.66, -0.34, out) - smooth(1.5, 2.6, a) * 0.26 + breath + kick * 0.05, smooth(1.4, 2.6, a) * 0.02); gp.rotation.set(0, Math.sin(a * 0.8) * 0.22 * out + 0.35 * (1 - stand) + shake, shake * 0.6); gp.scale.set(k * lerp(0.84, 1, dry), k, k * lerp(0.86, 1, dry)); mat.userData.uWet.value = (1 - dry) * 1.7;
  peepT -= dt; if (peepT < 0) { peepT = 0.9 + Math.random() * 1.8; kick = Math.max(kick, 0.6); if (Sound.peep) Sound.peep(0); }
  pose(rig, { sit: clamp(1 - stand - kick * 0.1), sleep: flop * 0.45 * (1 - kick), beak: kick > 0.25 ? Math.sin(kick * 9) * 0.5 + 0.5 : 0, look: Math.sin(a * 0.9) * 0.5 * (0.3 + stand), up: 0.35 + stand * 0.5, flap: a > 5.2 && a < 6.3 ? 0.5 : kick > 0.8 ? 0.35 : 0, flapSpeed: 34, blink: a < 1 ? 0.7 : (a * 0.37) % 1 > 0.95 ? 1 : 0, wag: stand, tilt: Math.sin(a * 0.6) * stand }, dt);
  if (a > 7.4 && !$("egg3Row").childElementCount) { Sound.sparkle(); const c = baby; buttons([["🤲 Keep holding", () => { finish(); if (me.mode === "walk" && F.birds.includes(c) && !me.held) { if (pickUpBird(c)) W.select(c); } }, "big"], ["🌿 Put down", finish]]); } words(); bits(dt);
}
function bits(dt) { for (const o of S3.bits) { if (!o.visible) continue; const u = o.userData; u.t -= dt; if (u.t < 0) { o.visible = false; continue; } u.v.y -= dt * 5; o.position.addScaledVector(u.v, dt); o.rotation.x += dt * 7; o.rotation.y += dt * 5; } }
// The feathers need to know where the sun is. In here, it's a warm lamp on the left.
const sun = V3(-0.45, 0.75, 0.5).normalize(); export function closeupLight() { shared.uSun.value.copy(sun); shared.uSunColor.value.set("#fff0d4"); shared.uSunGlow.value = 0.5; }

// ---------- Hooking it up ----------
export function startCloseup(world) {
  W = world; const v = $("egg3"); v.addEventListener("pointerdown", (ev) => { if (ev.target.closest("button")) return; drag = { x: ev.clientX, y: ev.clientY, lx: lampX, ly: lampY }; if (close3.mode === "hatch") cheer(); });
  addEventListener("pointermove", (ev) => { if (!drag || !close3.on) return; const k = 2.6 / Math.min(innerWidth, innerHeight); lampX = clamp(drag.lx + (ev.clientX - drag.x) * k, -0.95, 0.95); lampY = clamp(drag.ly - (ev.clientY - drag.y) * k, -0.95, 0.95); }); for (const t of ["pointerup", "pointercancel"]) addEventListener(t, () => { drag = null; });
  const open = window.openIncubator, tapEgg = window.tapSlotEgg, due = () => F.incubator.find((e) => !e.baby && eggReady(e));
  window.openIncubator = function () { const e = due(); if (e && !close3.on) { dismissCoach("incubator"); begin3("hatch", e); } else open(); };
  window.tapSlotEgg = function (e) { if (!e.baby && eggReady(e)) begin3("hatch", e); else tapEgg(e); };
  window.openCandle = function (e) { if (canSeeInside(e)) e.candled = true; choreTick("candle"); Sound.tick(); begin3("candle", e); };
  // A ready egg waits a good while for you, so you don't miss it. If you never come, it hatches by itself.
  G3.holdHatch = (e, dt) => { if (G3.visit) return true; if (close3.on && close3.egg === e) return true; if (!e.told) { e.told = 1; toast("🐣 An egg is hatching! Hurry to the incubator!", 3600); Sound.peep && Sound.peep(0); } e.waited = (e.waited || 0) + dt; if (e.waited < 300 && started) { e.crack = Math.min(e.crack || 0, 0.9); return true; } return false; };
}
