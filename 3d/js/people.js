/*
  ================================================================
   people.js — YOU!
  ================================================================
  Builds a person out of soft shapes, from the choices in the character
  creator. CHOICES is the list of everything you can pick. Want purple
  hair or a new shirt color? Add it here!
*/
import * as THREE from "../lib/three.module.js";
import { TAU, clamp, lerp, damp, smooth } from "./world.js";
import { V3 } from "./kit.js";
import { sculpted, makeBody, paintFace, isShared, EYE_UP } from "./bodies.js";
import { merge } from "./plants.js";
import { tex, normalTex, plainNoiseCanvas, strawCanvas } from "./textures.js";

export const CHOICES = {
  kid: ["boy", "girl"],
  skin: ["#fbe0cf", "#f3c9a8", "#e3ab7f", "#c68a5c", "#9a633e", "#74472b", "#4e2f1f"],
  hair: ["short", "curly", "bob", "long", "ponytail", "pigtails", "braid", "bun", "puffs", "spiky", "buzz"],
  hairColor: ["#1d1512", "#3b2417", "#6a4226", "#9a6a3a", "#d3a75c", "#efd698", "#b3502a", "#8c8c92", "#d86aa8", "#5a7ad8", "#4aa88a"],
  eyes: ["#4a2c18", "#7a5230", "#4f7a3e", "#3f76b0", "#6b7f8c"],
  outfit: ["overalls", "jeans", "shorts", "dress", "skirt"],
  top: ["#c8402f", "#f2b632", "#4f8f4a", "#3d74b8", "#8a5ab8", "#f08ab0", "#f4f0e6", "#3a3a44"],
  pattern: ["plain", "stripes", "plaid"],
  bottom: ["#3f5f8c", "#2c3a54", "#7a5a3c", "#5c6b3c", "#c8402f", "#d86aa8", "#8a5ab8", "#4a4a50"],
  boots: ["#4f8f4a", "#c8402f", "#f2b632", "#5a3d28", "#3d74b8", "#e884b0", "#2e2e34"],
  hat: ["none", "straw", "cap", "cowboy", "beanie"],
  glasses: ["none", "round", "square"],
  height: [0.86, 0.94, 1, 1.08, 1.18],
};
export const START_LOOK = { kid: 1, skin: 1, hair: 4, hairColor: 2, eyes: 0, outfit: 0, top: 1, pattern: 2, bottom: 0, boots: 0, hat: 1, glasses: 0, height: 2 };
export const pickOf = (L, k) => { const list = CHOICES[k], i = L && Number.isInteger(L[k]) ? L[k] : START_LOOK[k]; return list[clamp(i, 0, list.length - 1)]; };
// What a boy or a girl starts out with. You can still change every bit of it afterward!
const anyOf = (k, names) => CHOICES[k].indexOf(names[Math.floor(Math.random() * names.length)]);
export const startAs = (kid) => (CHOICES.kid[kid] === "girl" ? { kid, hair: anyOf("hair", ["pigtails", "long", "puffs", "bob"]), outfit: anyOf("outfit", ["dress", "skirt"]), hat: anyOf("hat", ["straw", "none"]) } : { kid, hair: anyOf("hair", ["short", "spiky", "curly", "buzz"]), outfit: anyOf("outfit", ["overalls", "jeans", "shorts"]), hat: anyOf("hat", ["cap", "cowboy", "none"]) });
export function randomLook(kid = Math.floor(Math.random() * 2)) { const L = {}; for (const k in CHOICES) L[k] = Math.floor(Math.random() * CHOICES[k].length); Object.assign(L, startAs(kid)); if (L.hairColor > 7) L.hairColor = 2; if (Math.random() < 0.5) L.hat = 0; if (Math.random() < 0.7) L.glasses = 0; return L; }

// ---------- Cloth patterns ----------
function shirtMap(color, pattern) {
  const c = plainNoiseCanvas(color, 0.05, 9), g = c.getContext("2d"), n = new THREE.Color(color), light = n.getHSL({}).l > 0.6;
  if (pattern === "stripes") { g.fillStyle = light ? "rgba(60,80,130,.55)" : "rgba(255,255,255,.75)"; for (let y = 0; y < 256; y += 43) g.fillRect(0, y, 256, 17); }
  if (pattern === "plaid") { for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(0,0,0,.26)"; g.fillRect(i * 64, 0, 26, 256); g.fillRect(0, i * 64, 256, 26); g.fillStyle = "rgba(255,255,255,.4)"; g.fillRect(i * 64 + 42, 0, 5, 256); g.fillRect(0, i * 64 + 42, 256, 5); } }
  return tex(c);
}
// A soft tube with an oval shape. rings: [x, y, z, wide, deep]
function limb(rings, sides = 14) {
  const pos = [], uv = [], idx = []; const n = rings.length;
  // extra rings at both ends round off the tips
  const R = []; const cap = (r, d) => { for (const a of [0.02, 0.5, 0.82]) R.push([r[0], r[1] + d * Math.sqrt(1 - a * a) * Math.min(r[3], r[4]) * 0.8, r[2], r[3] * a, r[4] * a]); };
  const dir = Math.sign(rings[n - 1][1] - rings[0][1]) || 1; cap(rings[0], -dir); for (const r of rings) R.push(r); const e = R.length; cap(rings[n - 1], dir); const tail = R.splice(e); tail.reverse(); R.push(...tail);
  R.forEach((r, i) => { for (let s = 0; s <= sides; s++) { const a = (s / sides) * TAU; pos.push(r[0] + Math.sin(a) * r[3], r[1], r[2] + Math.cos(a) * r[4]); uv.push((s / sides) * 2, r[1] * 4); if (i < R.length - 1 && s < sides) { const k = i * (sides + 1) + s; if (dir > 0) idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); else idx.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z);

// ---------- The head: a ball, pushed and pulled into a face ----------
function headShape() {
  const g = new THREE.SphereGeometry(1, 44, 34), p = g.attributes.position, v = V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); let { x, y, z } = v; const front = smooth(0, 0.8, z);
    let w = 0.098, h = 0.12, d = 0.108; if (y < 0) { const t = -y; w *= 1 - 0.21 * t * t; d *= 1 - 0.13 * t * t; }                     // narrower toward the chin
    const cheek = Math.exp(-((Math.abs(x) - 0.5) ** 2 + (y + 0.24) ** 2) * 9) * front; x *= 1 + cheek * 0.07; z *= 1 + cheek * 0.07;
    const nose = Math.exp(-(x * x * 46 + (y + 0.13) ** 2 * 30)) * front, sock = Math.exp(-((Math.abs(x) - 0.37) ** 2 * 26 + (y - 0.08) ** 2 * 40)) * front, chin = Math.exp(-(x * x * 9 + (y + 0.86) ** 2 * 18)) * smooth(-0.2, 0.5, z), lips = Math.exp(-(x * x * 14 + (y + 0.47) ** 2 * 90)) * front;
    const wing = Math.exp(-((Math.abs(x) - 0.1) ** 2 * 190 + (y + 0.2) ** 2 * 130)) * front, tip = Math.exp(-(x * x * 120 + (y + 0.17) ** 2 * 90)) * front; z += nose * 0.1 + wing * 0.05 + tip * 0.1 - sock * 0.085 + chin * 0.12 + lips * 0.035; y -= nose * 0.02; if (y > 0.5 && z > 0) z *= 1 - (y - 0.5) * 0.1;
    p.setXYZ(i, x * w, y * h, z * d);
  }
  g.computeVertexNormals(); return g;
}
function faceMap(skin, L) {       // rosy cheeks, freckles, lips and eyebrows, painted on
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"), s = new THREE.Color(skin), hsl = s.getHSL({}); g.fillStyle = skin; g.fillRect(0, 0, 512, 512);
  const at = (x, y) => { const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), ph = Math.atan2(z, -x); return [((ph / TAU) % 1) * 512, (Math.acos(y) / Math.PI) * 512]; };
  const blush = (x, y, r, col) => { const [a, b] = at(x, y), q = g.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, "0)")); g.fillStyle = q; g.fillRect(a - r, b - r, r * 2, r * 2); };
  for (const e of [-1, 1]) { blush(e * 0.5, -0.27, 46, "rgba(232,96,76,.17)"); } blush(0, -0.16, 22, "rgba(225,96,76,.13)");
  if (hsl.l > 0.66) for (let i = 0; i < 26; i++) { const x = (Math.random() - 0.5) * 1.1, [a, b] = at(x, -0.14 - Math.random() * 0.17); g.fillStyle = "rgba(160,90,50,.3)"; g.beginPath(); g.arc(a, b, 1.4, 0, TAU); g.fill(); }
  const m = (x, y) => at(x, y); g.lineCap = "round"; g.lineJoin = "round"; const lip = `hsl(${hsl.h * 360 - 12} ${40}% ${hsl.l * 70}%)`;
  { const a = m(-0.24, -0.43), b = m(0, -0.53), e = m(0.24, -0.43), t = m(0, -0.465); g.fillStyle = lip; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(b[0], b[1] + 12, ...e); g.quadraticCurveTo(t[0], t[1] + 2, ...a); g.fill(); g.strokeStyle = "rgba(90,30,24,.65)"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(t[0], t[1] + 10, ...e); g.stroke(); }
  g.strokeStyle = new THREE.Color(pickOf(L, "hairColor")).multiplyScalar(0.72).getStyle(); g.lineWidth = 6.5; for (const e of [-1, 1]) { const a = m(e * 0.2, 0.28), b = m(e * 0.4, 0.36), q = m(e * 0.56, 0.26); g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(b[0], b[1] - 3, ...q); g.stroke(); }
  return tex(c, { repeat: false });
}
// An eyeball: white, with little red threads at the edges, and an iris made of hundreds of thin lines
function eyeMap(color, r = 41) {        // r: how big the colored part is
  const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d"), C = new THREE.Color(color), shade = (k) => C.clone().multiplyScalar(k).getStyle(), X = 256, Y = 128, p = r * 0.37;
  const w = g.createRadialGradient(X, Y, r, X, Y, 118); w.addColorStop(0, "#f3efe9"); w.addColorStop(0.6, "#e6dcd4"); w.addColorStop(1, "#d3a99c"); g.fillStyle = w; g.fillRect(0, 0, 512, 256);
  const q = g.createRadialGradient(X, Y, 8, X, Y, r + 3); q.addColorStop(0, shade(1.5)); q.addColorStop(0.55, shade(1)); q.addColorStop(0.86, shade(0.55)); q.addColorStop(1, "rgba(20,14,12,0)"); g.fillStyle = q; g.beginPath(); g.arc(X, Y, r + 3, 0, TAU); g.fill();
  for (let i = 0; i < 130; i++) { const a = Math.random() * TAU, r1 = 15 + Math.random() * 8, r2 = r - 3 - Math.random() * 9; g.strokeStyle = Math.random() < 0.55 ? "rgba(255,245,220,.24)" : "rgba(10,8,8,.25)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(X + Math.cos(a) * r1, Y + Math.sin(a) * r1); g.lineTo(X + Math.cos(a) * r2, Y + Math.sin(a) * r2); g.stroke(); }
  g.fillStyle = "#070506"; g.beginPath(); g.arc(X, Y, p, 0, TAU); g.fill(); g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.arc(X + 12, Y - 13, 5.5, 0, TAU); g.fill(); g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(X - 11, Y + 13, 4, 0, TAU); g.fill();
  return tex(c, { repeat: false });
}
// Strands of hair: light and dark streaks that run from the roots to the ends
function strands() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d"); g.fillStyle = "#f4f4f4"; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 420; i++) { const x = Math.random() * 256, v = Math.random() < 0.55 ? 40 : 255; g.fillStyle = `rgba(${v},${v},${v},${0.05 + Math.random() * 0.2})`; g.fillRect(x, 0, 0.6 + Math.random() * 1.8, 64); }
  return tex(c);
}
// Skin isn't plastic: a little sunlight goes in, bounces around, and comes back out red
// (that's why your ears glow when the sun is behind you)
function alive(m) {
  m.customProgramCacheKey = () => "skin" + (m.map ? 1 : 0);
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", /* glsl */`
    #if NUM_DIR_LIGHTS > 0
    { vec3 L0 = directionalLights[0].direction, V0 = normalize(vViewPosition); float nl = dot(normal, L0), rim = pow(1.0 - max(dot(normal, V0), 0.0), 3.0);
      outgoingLight += diffuseColor.rgb * directionalLights[0].color * (vec3(1.0, 0.3, 0.16) * 0.085 * smoothstep(-0.55, 0.05, nl) * smoothstep(0.6, 0.05, nl) + vec3(1.0, 0.72, 0.6) * 0.05 * rim); }
    #endif
    #include <opaque_fragment>`); };
  return m;
}

// ---------- Hair ----------
function hairShape(style, hatOn) {
  const out = [], cap = (top, front, back, puff = 1.07, rough = 0.012) => {       // covers the head above a wavy hairline
    const g = new THREE.SphereGeometry(1, 40, 26), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const fr = smooth(-0.15, 0.75, z), line = lerp(back, front, fr) + Math.sin(x * 9) * 0.03 * fr, k = y < line ? 0.86 : puff + rough / 0.1 * (Math.sin(x * 31 + y * 9) * 0.25 + Math.sin(z * 27 - y * 13) * 0.25) * smooth(line, line + 0.3, y); if (y < 0) { const t = -y; x *= 1 - 0.21 * t * t; z *= 1 - 0.13 * t * t; } p.setXYZ(i, x * 0.098 * k, y * 0.12 * k + (hatOn && y > 0.6 ? -0.006 : 0), z * 0.108 * k); }
    g.computeVertexNormals(); out.push(g); void top;
  };
  const lock = (pts, r, sides = 9) => out.push(limb2(pts, r, sides));
  const back = (len, wide, curl = 0) => { for (let i = -4; i <= 4; i++) { const a = (i / 4) * 1.5, x = Math.sin(a) * 0.088, z = -Math.cos(a) * 0.096; lock([[x * 0.9, 0.06, z * 0.9], [x * 1.12, -0.02, z * 1.12], [x * wide, -0.02 - len * 0.5, z * 1.05 - 0.006], [x * wide + Math.sin(i * 2.1) * curl, -0.02 - len, z * 0.9 + curl]], [0.026, 0.034, 0.031, 0.007]); } };
  const fringe = () => { for (let i = 0; i < 6; i++) { const x = -0.06 + i * 0.024; lock([[x * 0.7, 0.108, 0.05], [x * 1.05, 0.088, 0.096], [x * 1.25 + 0.008, 0.05, 0.108]], [0.018, 0.018, 0.004]); } };
  if (style === "buzz") cap(1, 0.42, -0.25, 1.022, 0.003);
  else if (style === "short") { cap(1, 0.4, -0.32, 1.1); fringe(); }
  else if (style === "spiky") { cap(1, 0.42, -0.3, 1.07); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = Math.sqrt(i / 26) * 1.25, x = Math.sin(q) * Math.cos(a), z = Math.sin(q) * Math.sin(a), y = Math.cos(q); lock([[x * 0.09, y * 0.11, z * 0.1], [x * 0.128, y * 0.15 + 0.008, z * 0.135 + 0.008]], [0.024, 0.002]); } }
  else if (style === "curly" || style === "puffs") { const py = hatOn ? -0.035 : 0.108, px = hatOn ? 0.108 : 0.086;
    cap(1, 0.4, -0.3, style === "puffs" ? 1.04 : 1.1); const N = style === "puffs" ? 0 : 86; for (let i = 0; i < N; i++) { const t = i / N, y = 1 - t * 1.28, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > 0.42 && y < 0.46) continue; out.push(ball(0.025, x * 0.105, y * 0.128, z * 0.113, 1, 1, 1, 9, 7)); }
    if (style === "puffs") for (const g of [-1, 1]) for (let i = 0; i < 34; i++) { const y = 1 - (i / 33) * 2, q = Math.sqrt(1 - y * y), a = i * 2.4; out.push(ball(0.025, g * px + Math.cos(a) * q * 0.042, py + y * 0.042, -0.02 + Math.sin(a) * q * 0.042, 1, 1, 1, 8, 6)); }
  }
  else { cap(1, 0.42, style === "bob" || style === "long" ? -0.1 : -0.34, 1.09); fringe();
    if (style === "bob") back(0.1, 1.2); if (style === "long") back(0.23, 1.15, 0.006);
    if (style === "ponytail") { lock([[0, 0.04, -0.1], [0, 0.045, -0.155], [0, -0.04, -0.175], [0.006, -0.15, -0.15]], [0.02, 0.036, 0.034, 0.004], 12); }
    if (style === "pigtails") for (const g of [-1, 1]) lock([[g * 0.088, 0.0, -0.035], [g * 0.135, 0.0, -0.045], [g * 0.148, -0.08, -0.04], [g * 0.128, -0.165, -0.03]], [0.016, 0.031, 0.029, 0.004], 11);
    if (style === "braid") for (let i = 0; i < 9; i++) out.push(ball(0.027 - i * 0.0014, (i % 2 ? 1 : -1) * 0.007, -0.035 - i * 0.027, -0.113 + Math.min(i, 3) * 0.004, 1.1, 0.85, 0.85, 10, 8));
    if (style === "bun") out.push(hatOn ? ball(0.045, 0, -0.01, -0.125) : ball(0.05, 0, 0.135, -0.045, 1, 0.88, 1)); }
  if (hatOn) for (const g of out) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), far = Math.hypot(x / 0.1, y / 0.12, z / 0.108), k = lerp(1, 1 / Math.max(1, far), smooth(0.035, 0.065, y)); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); }
  return merge(out.map((g) => { if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }));
}
function limb2(pts, radii, sides) {      // a tube that follows a curve
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), n = (pts.length - 1) * 4, pos = [], idx = [], uv = [], f = c.computeFrenetFrames(n);
  for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPointAt(t), q = t * (radii.length - 1), a = Math.floor(q), r = lerp(radii[a], radii[Math.min(radii.length - 1, a + 1)], smooth(0, 1, q - a)); for (let s = 0; s <= sides; s++) { const w = (s / sides) * TAU, cs = Math.cos(w) * r, sn = Math.sin(w) * r; pos.push(p.x + f.normals[i].x * cs + f.binormals[i].x * sn, p.y + f.normals[i].y * cs + f.binormals[i].y * sn, p.z + f.normals[i].z * cs + f.binormals[i].z * sn); uv.push(s / sides, t); if (i < n && s < sides) { const k = i * (sides + 1) + s; idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const COMMON = {}; const share = (k, f) => COMMON[k] || (COMMON[k] = f());

// ================================================================
//  PUTTING A PERSON TOGETHER
// ================================================================
// The joints, in meters, for someone 1.3 m tall. Each part hangs from the one before it.
const HIP = 0.62, CHEST = 0.2, NECK = 0.212, THIGH = 0.29, SHIN = 0.28, UP = 0.2, FORE = 0.185;
export function buildPerson(L) {
  const group = new THREE.Group(), J = {}, own = [], mat = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8 }, o)); own.push(m); return m; };
  const skinC = pickOf(L, "skin"), skin = alive(mat({ color: skinC, roughness: 0.58 })), hat = pickOf(L, "hat"), girl = pickOf(L, "kid") === "girl", face = sculpted() ? null : alive(mat({ map: faceMap(skinC, L), roughness: 0.55 })), cloth = share("clothN", () => normalTex(plainNoiseCanvas("#808080", 0.4, 3), 0.8));
  const top = mat({ map: shirtMap(pickOf(L, "top"), pickOf(L, "pattern")), normalMap: cloth, roughness: 0.95 }), botC = pickOf(L, "bottom"), bottom = mat({ color: botC, normalMap: cloth, roughness: 0.95 }), boot = mat({ color: pickOf(L, "boots"), roughness: 0.32 }), hair = mat({ color: pickOf(L, "hairColor"), map: share("strands", strands), normalMap: share("strandsN", () => normalTex(strands().image, 1.6)), roughness: 0.5 }), outfit = pickOf(L, "outfit"), eyeM = mat({ map: eyeMap(pickOf(L, "eyes"), sculpted() ? 52 : 41), roughness: 0.08 }), lash = mat({ color: "#1c120c", roughness: 0.9 }), brass = share("brass", () => new THREE.MeshStandardMaterial({ color: "#d8b048", metalness: 0.8, roughness: 0.3 }));
  const dress = () => {      // who wears what (the names are sculpted pieces, see bodies.js)
    const c = (m) => { m.vertexColors = true; return m; }, legs = { overalls: [["overalls", bottom]], jeans: [["pants", bottom]], shorts: [["shorts", bottom]], dress: [["skirt", top]], skirt: [["skirt", bottom]] }[outfit]; for (const m of [skin, top, bottom, boot, hair, lash]) c(m);
    hair.color.multiplyScalar(1.15); const bare = alive(mat({ color: skinC, roughness: 0.58 })), face = alive(c(mat({ map: paintFace(skinC, pickOf(L, "hairColor"), girl), roughness: 0.55 })));
    return makeBody({ girl, out: girl ? -0.006 : 0.01 + Math.max(0, pickOf(L, "height") - 1) * 0.06, face, body: skin, show: outfit === "overalls" || outfit === "jeans" ? "1" : "15", wear: [["shirt", top], ...legs, ["boots", boot, outfit === "overalls" || outfit === "jeans" ? { legs: 0.1 } : {}]], legs: { dress: 0.41, skirt: 0.41, shorts: 0.37 }[outfit], under: outfit === "dress" || outfit === "skirt" ? ["shorts", outfit === "dress" ? top : bottom] : null, hair: pickOf(L, "hair"), hairMat: hair, lash, eye: eyeM, lid: bare, hat: hat !== "none" });
  };
  const joint = (name, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); J[name] = g; return g; }, put = (j, geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; q.receiveShadow = true; j.add(q); return q; };
  // The sculpted pieces, if they loaded. Otherwise we make a simpler person out of tubes and balls
  const B = sculpted() ? dress() : null; if (B) { Object.assign(J, B.J); group.add(B.group); }
  const hips = B ? J.hips : joint("hips", group, 0, HIP, 0), chest = B ? J.chest : joint("chest", hips, 0, CHEST, 0), neck = B ? J.neck : joint("neck", chest, 0, NECK, 0), head = B ? B.deco : joint("head", neck, 0, 0.034, 0.006);
  const pants = outfit === "overalls" || outfit === "jeans", bare = outfit === "shorts" || outfit === "dress" || outfit === "skirt";
  if (!B) {
  // body
  put(hips, limb([[0, -0.035, 0, 0.105, 0.08], [0, 0.03, 0, 0.112, 0.085], [0, 0.11, 0, 0.1, 0.076]]), outfit === "dress" ? top : bottom);
  put(chest, limb([[0, -0.13, 0, 0.102, 0.078], [0, -0.03, 0, 0.11, 0.082], [0, 0.08, 0, 0.12, 0.083], [0, 0.135, 0, 0.121, 0.077], [0, 0.166, 0, 0.1, 0.067], [0, 0.188, 0, 0.062, 0.052]], 20), top);
  put(neck, limb([[0, -0.03, 0, 0.037, 0.037], [0, 0.05, 0.004, 0.035, 0.036]]), skin);
  put(chest, new THREE.TorusGeometry(0.048, 0.013, 8, 20).rotateX(Math.PI / 2 - 0.12).translate(0, 0.2, 0.004), top);
  if (outfit === "overalls") { put(chest, limb([[0, -0.14, 0, 0.107, 0.083], [0, -0.05, 0, 0.114, 0.0865]], 20), bottom); const bib = new THREE.CylinderGeometry(0.1235, 0.1165, 0.15, 14, 1, true, -0.62, 1.24).scale(1, 1, 0.71).translate(0, 0.045, 0.002); bottom.side = THREE.DoubleSide; put(chest, bib, bottom); for (const g of [-1, 1]) { put(chest, limb2([[g * 0.062, 0.11, 0.08], [g * 0.066, 0.18, 0.06], [g * 0.064, 0.205, 0], [g * 0.055, 0.16, -0.066], [g * 0.03, 0.02, -0.083]], [0.011, 0.011, 0.011, 0.011, 0.011], 6), bottom); put(chest, new THREE.CylinderGeometry(0.0105, 0.0105, 0.006, 12).rotateX(Math.PI / 2).translate(g * 0.062, 0.1, 0.087), brass); } put(chest, new THREE.BoxGeometry(0.07, 0.05, 0.005).translate(0, 0.045, 0.089), bottom); }
  if (outfit === "dress" || outfit === "skirt") { const s = new THREE.LatheGeometry([[0.1, 0.1], [0.115, 0.03], [0.15, -0.08], [0.185, -0.2], [0.188, -0.21], [0.18, -0.2]].map((p) => new THREE.Vector2(...p)), 32), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 9) * 0.035 * clamp((0.06 - p.getY(i)) / 0.2); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k * 0.9); } s.computeVertexNormals(); const m = outfit === "dress" ? top : bottom; m.side = THREE.DoubleSide; J.skirt = put(hips, s, m); }
  // arms and legs
  for (const [n, g] of [["L", 1], ["R", -1]]) {
    const a = joint("arm" + n, chest, g * 0.118, 0.139, 0), f = joint("fore" + n, a, 0, -UP, 0), h = joint("hand" + n, f, 0, -FORE, 0);
    put(a, limb([[g * -0.008, 0.008, 0, 0.034, 0.041], [0, -0.03, 0, 0.0385, 0.0405], [0, -0.07, 0, 0.0385, 0.039], [0, -0.118, 0, 0.041, 0.041]]), top); put(a, limb([[0, -0.1, 0, 0.03, 0.03], [0, -UP, 0, 0.027, 0.027]]), skin); put(f, limb([[0, 0, 0, 0.0275, 0.0275], [0, -0.08, 0, 0.027, 0.026], [0, -FORE, 0, 0.0195, 0.0185]]), skin);
    put(h, ball(0.03, 0, -0.035, 0.002, 0.62, 1.15, 0.95, 14, 10), skin); for (let i = 0; i < 4; i++) put(h, limb([[0, -0.055, -0.02 + i * 0.0135, 0.0078, 0.0072], [g * -0.006, -0.088 + Math.abs(i - 1.5) * 0.004, -0.02 + i * 0.0135, 0.0066, 0.0064]], 7), skin); put(h, limb([[0, -0.02, 0.025, 0.0085, 0.0085], [g * -0.004, -0.055, 0.037, 0.0072, 0.0072]], 7), skin);
    const t = joint("leg" + n, hips, g * 0.056, -0.02, 0), s = joint("shin" + n, t, 0, -THIGH, 0), ft = joint("foot" + n, s, 0, -SHIN, 0);
    put(t, limb([[0, 0.01, 0, 0.06, 0.066], [0, -0.14, 0, 0.052, 0.056], [0, -THIGH, 0, 0.043, 0.045]]), pants ? bottom : skin); if (outfit === "shorts") put(t, limb([[0, 0.02, 0, 0.064, 0.072], [0, -0.16, 0, 0.066, 0.07]]), bottom);
    put(s, limb([[0, 0, 0, 0.0425, 0.0445], [0, -0.1, -0.004, 0.04, 0.043], [0, -0.2, 0, 0.033, 0.035]]), pants ? bottom : skin);
    put(s, limb([[0, -0.145, 0, 0.05, 0.053], [0, -0.16, 0, 0.049, 0.051], [0, -0.25, 0, 0.04, 0.045]]), boot); put(ft, ball(0.05, 0, -0.018, 0.035, 0.88, 0.72, 1.75, 18, 12), boot); put(ft, new THREE.BoxGeometry(0.085, 0.016, 0.165, 4, 1, 4).translate(0, -0.05, 0.032), share("sole", () => new THREE.MeshStandardMaterial({ color: "#3a3430", roughness: 0.9 })));
    a.scale.set(1.13, 1, 1.13); t.scale.set(1.08, 1, 1.08);      // sturdy farmer arms and legs
    // ears and eyes
    put(head, ball(0.022, g * 0.099, 0.108, -0.004, 0.45, 1.1, 0.8, 12, 10), skin); const e = joint("eye" + n, head, g * 0.0365, 0.131, 0.0815); put(e, new THREE.SphereGeometry(0.0205, 28, 20).rotateY(-Math.PI / 2), eyeM).castShadow = false; const lid = joint("lid" + n, e, 0, 0, 0); put(lid, new THREE.SphereGeometry(0.0218, 24, 12, 0, TAU, 0, Math.PI / 2), skin); put(lid, new THREE.TorusGeometry(0.0219, 0.0011, 5, 22, Math.PI).rotateX(Math.PI / 2), lash).castShadow = false; lid.rotation.x = -0.62; const low = put(e, new THREE.SphereGeometry(0.0214, 24, 10, 0, TAU, Math.PI / 2, Math.PI / 2), skin); low.rotation.x = 0.5;      // an upper and a lower eyelid
  }
  put(head, share("head", headShape).clone().translate(0, 0.12, 0), face);
  const HG = hairShape(pickOf(L, "hair"), hat !== "none"); HG.translate(0, 0.12, 0); J.hair = put(head, HG, hair);
  }
  const gl = pickOf(L, "glasses"); if (gl !== "none") { const spec = new THREE.Group(); head.add(spec); if (B) spec.position.set(0, -0.0085, 0.002); const fr = mat({ color: gl === "round" ? "#b8893a" : "#2a2a30", roughness: 0.3, metalness: gl === "round" ? 0.7 : 0 }); for (const g of [-1, 1]) { put(spec, new THREE.TorusGeometry(0.027, 0.003, 7, gl === "round" ? 26 : 4).rotateZ(gl === "round" ? 0 : Math.PI / 4).scale(1.05, gl === "round" ? 1 : 0.9, 1).translate(g * 0.037, 0.128, 0.112), fr); put(spec, limb2([[g * 0.064, 0.13, 0.11], [g * 0.1, 0.13, 0.05], [g * 0.103, 0.122, -0.01]], [0.0026, 0.0026, 0.0026], 5), fr); } put(spec, limb2([[-0.011, 0.131, 0.113], [0, 0.135, 0.117], [0.011, 0.131, 0.113]], [0.003, 0.003, 0.003], 5), fr); }
  if (hat !== "none") {
    const lathe = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 36), bend = (g, side, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), r = Math.hypot(x, p.getZ(i)); if (r > 0.12) p.setY(i, p.getY(i) + Math.pow((r - 0.12) / 0.09, 2) * k * (side ? (x / r) ** 2 : 1)); } g.computeVertexNormals(); return g; }, hg = joint("hat", head, 0, 0.19, -0.006); hg.rotation.x = -0.1;
    if (hat === "straw") { const sm = mat({ map: share("strawT", () => tex(strawCanvas(5))), color: "#f2e2b4", roughness: 1, side: THREE.DoubleSide }); put(hg, bend(lathe([[0, 0.085], [0.06, 0.083], [0.092, 0.06], [0.113, 0], [0.16, -0.004], [0.215, -0.012], [0.217, -0.016], [0.16, -0.01], [0.112, -0.006]]), false, -0.012), sm); put(hg, new THREE.CylinderGeometry(0.109, 0.1145, 0.022, 32, 1, true).translate(0, 0.014, 0), mat({ color: pickOf(L, "top"), roughness: 0.9 })); }
    if (hat === "cowboy") { const cm = mat({ color: "#7a5230", normalMap: cloth, roughness: 0.9, side: THREE.DoubleSide }), g = bend(lathe([[0, 0.1], [0.05, 0.112], [0.09, 0.095], [0.108, 0], [0.16, -0.002], [0.205, 0], [0.206, -0.005], [0.16, -0.007], [0.107, -0.005]]), true, 0.055), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.06) p.setY(i, p.getY(i) - 0.03 * Math.exp(-(p.getX(i) ** 2) * 900)); g.computeVertexNormals(); put(hg, g, cm); put(hg, new THREE.CylinderGeometry(0.1045, 0.1095, 0.016, 32, 1, true).translate(0, 0.012, 0), share("band", () => new THREE.MeshStandardMaterial({ color: "#2e1e12" }))); }
    if (hat === "cap") { const cm = mat({ color: pickOf(L, "top"), normalMap: cloth, roughness: 0.9, side: THREE.DoubleSide }); put(hg, lathe([[0, 0.066], [0.045, 0.062], [0.085, 0.04], [0.108, 0], [0.113, -0.035]]).scale(1, 1, 1.08), cm); const b = new THREE.CircleGeometry(0.098, 24, 0, Math.PI).scale(0.92, 1, 1).rotateX(Math.PI / 2), p = b.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -((p.getX(i) / 0.09) ** 2) * 0.02); b.translate(0, -0.018, 0.088); b.computeVertexNormals(); put(hg, b, cm); put(hg, ball(0.008, 0, 0.066, 0), cm); }
    if (hat === "beanie") { const cm = mat({ color: pickOf(L, "top"), normalMap: cloth, roughness: 1, side: THREE.DoubleSide }); put(hg, lathe([[0, 0.085], [0.05, 0.078], [0.09, 0.045], [0.111, -0.01], [0.117, -0.05]]), cm); put(hg, new THREE.TorusGeometry(0.113, 0.0125, 8, 32).rotateX(Math.PI / 2).translate(0, -0.042, 0), cm); put(hg, ball(0.032, 0, 0.098, 0), mat({ color: "#f6f2e8", roughness: 1 })); }
  }
  const k = pickOf(L, "height") * 0.985; group.scale.setScalar(k);
  if (!B) { head.scale.setScalar(1.12); hips.scale.set(1.06, 1, 1.06); }
  const me = { group, J, k, s: { ph: 0, walk: 0, blink: 2, arm: 0, t: Math.random() * 9, pet: 0, sit: 0 }, shut: B ? 0.62 : 0.52, eye: (B ? EYE_UP : HIP + CHEST + NECK + 0.034 + 0.148) * k };
  me.dispose = () => { group.traverse((o) => { if (o.geometry && o.geometry !== COMMON.head && !isShared(o.geometry)) o.geometry.dispose(); }); own.forEach((m) => { if (m.map && m.map !== COMMON.strawT) m.map.dispose(); m.dispose(); }); };
  return me;
}

// ================================================================
//  MOVING A PERSON
// ================================================================
// P: { speed (m/s), hold (0-1: arms cradling a bird), look (head up or down), sit, wave, reach, air, ride }
export function posePerson(me, P, dt) {
  const J = me.J, s = me.s, sp = P.speed || 0, run = smooth(1.9, 5.8, sp), w = s.walk = damp(s.walk, clamp(sp / 1.2), 10, dt); s.t += dt; s.ph += (dt * sp) / lerp(0.2, 0.36, smooth(1.4, 4.6, sp)) / me.k;      // longer steps when you go faster
  s.duck = damp(s.duck || 0, P.sneak || 0, 12, dt); const duck = s.duck; s.arm = damp(s.arm, P.hold || 0, 9, dt); s.sit = damp(s.sit, P.sit || 0, 8, dt); s.pet = damp(s.pet, P.reach || 0, 9, dt);
  const q = s.ph, sit = s.sit, stride = lerp(0.5, 0.95, run) * w, br = Math.sin(s.t * 1.7) * 0.012, air = P.air || 0;
  J.hips.position.y = HIP + Math.abs(Math.cos(q)) * (0.018 + run * 0.03) * w - 0.012 * w - sit * (THIGH + 0.03) + (P.ride ? -0.02 : 0); J.hips.rotation.set(run * 0.12 * w, Math.sin(q) * 0.1 * w, 0); J.chest.rotation.set(0.02 + br + run * 0.1 * w + s.pet * 0.5, -Math.sin(q) * 0.18 * w, Math.sin(q) * 0.02 * w);
  J.hips.position.y -= duck * 0.085; J.hips.rotation.x += duck * 0.12; J.chest.rotation.x += duck * 0.42;
  J.neck.rotation.x = -duck * 0.3 + clamp((P.look || 0) * 0.45, -0.5, 0.5) - s.pet * 0.2; J.head.rotation.set(clamp((P.look || 0) * 0.45, -0.5, 0.5) - run * 0.1 * w, (P.turn || 0) + Math.sin(s.t * 0.53) * 0.05, Math.sin(s.t * 0.37) * 0.025);
  for (const [n, g, o] of [["L", 1, 0], ["R", -1, Math.PI]]) {
    const a = Math.sin(q + o), c = Math.cos(q + o), up = Math.max(0, c);
    let th = -a * stride - up * 0.16 * w, sh = (up * lerp(0.75, 1.35, run) + 0.06) * w, sw = a * lerp(0.45, 0.85, run) * w, el = -(0.18 + w * 0.2 + run * 1.05 * w), out = g * 0.085, tw = 0;
    th -= duck * 0.55; sh += duck * 0.95; th = lerp(th, -1.5, sit); sh = lerp(sh, 1.45, sit); if (P.ride) { th = -1.15; sh = 1.35; } if (air) { th -= air * 0.5 * (n === "L" ? 1 : 0.3); sh += air * 0.9; }
    J["leg" + n].rotation.set(th, 0, P.ride ? g * 0.52 : g * 0.045 * (1 - w) * (1 - sit)); J["shin" + n].rotation.x = sh; J["foot" + n].rotation.x = -(th + sh) * (w > 0.1 ? 0.55 : 1) + (sit || P.ride ? 0.1 : 0);
    const h = s.arm; sw = lerp(sw, -0.5 - 0.02 * Math.sin(s.t * 1.7), h); el = lerp(el, -1.15, h); out = lerp(out, g * 0.1, h); tw = lerp(0, g * -0.78, h);
    if (n === "R") { sw = lerp(sw, -1.35, s.pet); el = lerp(el, -0.25 + Math.sin(s.t * 6) * 0.12 * s.pet, s.pet); if (P.wave) { sw = lerp(sw, -0.3, P.wave); out = lerp(out, -2.5, P.wave); el = lerp(el, -0.5 + Math.sin(s.t * 9) * 0.35, P.wave); } } if (P.ride) { sw = -0.7; el = -0.75; }
    J["arm" + n].rotation.set(sw, tw, out); J["fore" + n].rotation.set(el, 0, 0); J["hand" + n].rotation.set(h * -0.15, 0, 0);
  }
  if (J.skirt) { J.skirt.rotation.x = -stride * 0.1 + (sit ? -0.4 * sit : 0); J.skirt.scale.set(1, 1, 1 + w * 0.18 + sit * 0.5); }
  s.blink -= dt; if (s.blink < -0.12) s.blink = 1.6 + Math.random() * 3.6; const shut = s.blink < 0 ? 1 : 0; if (J.under) J.under.visible = !!P.ride || s.sit > 0.2; J.lidL.rotation.x = J.lidR.rotation.x = lerp(-0.62, me.shut, shut);
}
