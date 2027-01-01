/*
  ================================================================
   bodies.js — PEOPLE SCULPTED IN BLENDER
  ================================================================
  A person is a stack of sculpted pieces: skin, hair, a shirt, boots...
  Every piece bends with the same bones, so you can mix them any way
  you like. people.js decides who wears what. This file puts it on them.
  (If the pieces can't load, people.js builds a simpler person instead.)
*/
import * as THREE from "../lib/three.module.js";
import { clamp, lerp, smooth } from "./world.js";

const P = {}, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const sculpted = () => !!P.skinB;
export async function loadPeople() {
  try {
    const [list, buf] = await Promise.all([fetch("tex/people.json").then((r) => r.json()), fetch("tex/people.bin").then((r) => r.arrayBuffer())]);
    for (const k in list) { P[k] = {}; for (const q in list[k]) { const e = list[k][q]; P[k][q] = typeof e[0] === "number" ? e : new { h: Int16Array, b: Int8Array, B: Uint8Array, H: Uint16Array }[e[0]](buf, e[1], e[2]); } }
  } catch (e) { console.warn("no sculpted people, so using the simple ones", e); }
}

// ---------- The bones. This is where each one sits when the person was sculpted, with arms a little bit out ----------
const ARM = 0.72, SX = 0.122, HK = 1.12, SKULL = [0, 1.05 + 0.142 * HK, 0.006 - 0.006 * HK], SIZE = [0.0965 * HK, 0.096 * HK, 0.1015 * HK];
export const EYE = [0.0385 * HK, 0.118 * HK, 0.0695 * HK], EYE_UP = 1.05 + 0.118 * HK;
const ORDER = ["hips", "chest", "neck", "head", "armL", "foreL", "handL", "legL", "shinL", "footL", "armR", "foreR", "handR", "legR", "shinR", "footR"];
function bones(group, out) {
  const J = {}, joint = (name, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); J[name] = g; return g; };
  const hips = joint("hips", group, 0, 0.62, 0), chest = joint("chest", hips, 0, 0.2, 0), neck = joint("neck", chest, 0, 0.198, 0); joint("head", neck, 0, 0.032, 0.006);
  for (const [n, g] of [["L", 1], ["R", -1]]) { joint("hand" + n, joint("fore" + n, joint("arm" + n, chest, g * (SX + out), 0.139, 0), 0, -0.2, 0), 0, -0.185, 0); joint("foot" + n, joint("shin" + n, joint("leg" + n, hips, g * 0.058, -0.02, 0), 0, -0.29, 0), 0, -0.28, 0); }
  return J;
}
function restInverse(out) {
  const g = new THREE.Group(), J = bones(g, out); J.armL.rotation.z = ARM; J.armR.rotation.z = -ARM; g.updateMatrixWorld(true); return ORDER.map((n) => J[n].matrixWorld.clone().invert());
}

// ---------- Turning a piece into something the game can draw. Two people in the same boots share them! ----------
const made = new Map();
function piece(name, o) {
  const key = [name, o.out, o.hat ? 1 : 0, o.parts || "", o.legs || 0, o.under ? 1 : 0].join("|"); if (made.has(key)) return made.get(key);
  const S = P[name], n = S.p.length / 4, pos = new Float32Array(n * 3), col = new Uint8Array(n * 3), skin = name.startsWith("skin"), hair = o.hat && o.hair;
  for (let i = 0; i < n; i++) {
    let x = S.p[i * 4] / 20000, y = S.p[i * 4 + 1] / 20000, z = S.p[i * 4 + 2] / 20000; const g = Math.sign(x), ax = Math.abs(x);
    if (o.out && !o.still) { let legs = 0; for (let k = 0; k < 3; k++) { const b = S.bi[i * 4 + k]; if (b === 0 || (b > 3 && (b - 4) % 6 > 2)) legs += S.bw[i * 4 + k] / 255; } x += g * o.out * Math.max(smooth(0.13, 0.17, ax), smooth(0.02, SX, ax) * smooth(0.74, 0.95, y)) * (1 - legs) * (y < 1.0 || ax > 0.1 ? 1 : 0.5); }      // broad shoulders, or narrow ones
    if (hair) { const a = (x - SKULL[0]) / SIZE[0], b = (y - SKULL[1]) / SIZE[1], c = (z - SKULL[2]) / SIZE[2], far = Math.hypot(a, b, c), k = lerp(1, 1.02 / Math.max(1.02, far), smooth(0.1, 0.42, b)); x = SKULL[0] + a * k * SIZE[0]; y = SKULL[1] + b * k * SIZE[1]; z = SKULL[2] + c * k * SIZE[2]; }      // a hat presses your hair down
    if (o.legs && y > o.legs - 0.06 && y < 0.64 && Math.abs(x) < 0.13) { const low = o.legs - (o.under && Math.abs(x) < 0.07 ? 0.055 : 0.01), k = lerp(1, 0.5, smooth(low, low + 0.05, y)); x = g * (0.058 + (Math.abs(x) - 0.058) * k); z *= k; }      // thinner legs where clothes cover them, so they never poke out
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const d = clamp(S.ao[i] / 255 * 1.12), q = [0.72, 0.84, 0.86], u = [0.5, 0.7, 0.72]; for (let k = 0; k < 3; k++) col[i * 3 + k] = 255 * (skin ? lerp(1 - u[k] * 0.75, 1, d) : lerp(1 - q[k] * 0.85, 1, d)); if (skin) col[i * 3] = 255 * lerp(0.72, 1, d);      // creases are darker, and creases in skin are redder
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(S.n, 4, true)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3, true)); geo.setAttribute("skinIndex", new THREE.BufferAttribute(S.bi, 4)); geo.setAttribute("skinWeight", new THREE.BufferAttribute(S.bw, 4, true));
  const uv = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) uv[i] = S.uv[i] / 4000; geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  // (legs: how low the shorts or skirt hang. We don't draw much leg above that)
  let ix = S.ix; if (o.parts) { const bits = [...o.parts].map((c) => { const q = S.ix.subarray(S.cut[+c], S.cut[+c + 1]); if (c !== "5" || !o.legs) return q; const low = []; for (let i = 0; i < q.length; i += 3) if (Math.max(S.p[q[i] * 4 + 1], S.p[q[i + 1] * 4 + 1], S.p[q[i + 2] * 4 + 1]) < (o.legs + 0.1) * 20000) low.push(q[i], q[i + 1], q[i + 2]); return low; }); ix = new Uint16Array(bits.reduce((a, b) => a + b.length, 0)); let at = 0; for (const b of bits) { ix.set(b, at); at += b.length; } } geo.setIndex(new THREE.BufferAttribute(ix, 1));
  geo.boundingSphere = new THREE.Sphere(V3(0, 0.7, 0), 1.3); made.set(key, geo); return geo;
}

// wear: a list of [piece, material]. skin: { girl, face, body, show: which skin parts to draw }.
// Skin parts: 0 head, 1 hands and forearms, 2 shoulders, 3 chest, 4 hips, 5 legs, 6 feet
export function makeBody({ girl, out = 0, face, body, show = "15", legs, wear, under, hair, hairMat, lash, eye, lid, hat }) {
  const group = new THREE.Group(), J = bones(group, out); group.updateMatrixWorld(true); const rig = new THREE.Skeleton(ORDER.map((n) => J[n]), restInverse(out)), ball = new THREE.Sphere(V3(0, 0.7, 0), 1.3), eyes = [];
  const put = (name, mat, o = {}) => { const m = new THREE.SkinnedMesh(piece(name, { out, ...o }), mat); m.castShadow = o.shadow !== false; m.receiveShadow = true; m.boundingSphere = ball; m.bind(rig, new THREE.Matrix4()); group.add(m); return m; };
  const S = girl ? "skinG" : "skinB"; put(S, face, { parts: "0", still: true }); if (show) put(S, body, { parts: show, legs, under }); for (const [n, m, o] of wear) put(n, m, o);
  if (under) { J.under = put(...under); J.under.visible = false; }      // shorts under a skirt, for riding
  put(girl ? "lashG" : "lashB", lash, { shadow: false, still: true }); J.hair = put(hair, hairMat, { hat, hair: true, still: true });
  for (const [n, g] of [["L", 1], ["R", -1]]) {
    const e = new THREE.Group(); e.position.set(g * EYE[0], EYE[1], EYE[2]); J.head.add(e); J["eye" + n] = e; const q = new THREE.Mesh(shared("eye", () => new THREE.SphereGeometry(0.026 * HK, 26, 18).rotateY(-Math.PI / 2)), eye); q.receiveShadow = true; e.add(q); q.rotation.y = -g * 0.05; eyes.push(q);
    const l = new THREE.Group(); e.add(l); J["lid" + n] = l; l.add(new THREE.Mesh(shared("lid", () => new THREE.SphereGeometry(0.0269 * HK, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2)), lid));
  }
  // hats and glasses were made for a head of a different size, so they get their own little stand
  const deco = new THREE.Group(); deco.scale.setScalar(HK); deco.position.z = 0; J.head.add(deco); J.deco = deco;
  return { group, J, rig, deco };
}
const SH = {}; const shared = (k, f) => SH[k] || (SH[k] = f());
export const isShared = (g) => g === SH.eye || g === SH.lid || [...made.values()].includes(g);

// ---------- Painting a face. x and y are in meters on the head, from the chin up. ----------
export function paintFace(skin, hairColor, girl, o = {}) {
  const N = 512, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"), X = (x) => (0.5 + x / 0.24) * N, Y = (y) => (1 - y / 0.25) * N, M = N / 0.24, C = new THREE.Color(skin), hsl = C.getHSL({}); g.fillStyle = skin; g.fillRect(0, 0, N, N);
  const soft = (x, y, r, col, sy = 1) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r * M); q.addColorStop(0, col); q.addColorStop(0.5, col.replace(/[\d.]+\)$/, (a) => parseFloat(a) * 0.55 + ")")); q.addColorStop(1, col.replace(/[\d.]+\)$/, "0)")); g.save(); g.translate(X(x), Y(y)); g.scale(1, sy); g.fillStyle = q; g.fillRect(-r * M, -r * M, r * M * 2, r * M * 2); g.restore(); };
  const dark = hsl.l < 0.45; for (const e of [-1, 1]) { soft(e * 0.05, 0.079, 0.03, dark ? "rgba(200,70,50,.2)" : "rgba(235,90,75,.3)"); soft(e * EYE[0] / HK, 0.118, 0.032, dark ? "rgba(40,10,5,.16)" : "rgba(170,80,60,.13)", 0.75); } soft(0, 0.095, 0.016, "rgba(230,90,70,.2)");
  if (hsl.l > 0.62 && o.freckles !== false) for (let i = 0; i < 34; i++) { const x = (Math.random() - 0.5) * 0.11; soft(x, 0.097 - Math.random() * 0.02 - Math.abs(x) * 0.06, 0.0013 + Math.random() * 0.0006, "rgba(160,85,45,.5)"); }
  for (const e of [-1, 1]) soft(e * 0.0062, 0.0868, 0.0034, "rgba(70,20,15,.75)", 0.6);      // nostrils
  const lip = new THREE.Color().setHSL((hsl.h + 0.975) % 1, clamp(hsl.s * (girl ? 1.15 : 0.85)), hsl.l * (girl ? 0.72 : 0.8)).getStyle(); g.fillStyle = lip; g.globalAlpha = 0.85;
  const P0 = (x, y) => [X(x), Y(y)], Q = (a, b) => g.quadraticCurveTo(...a, ...b); g.beginPath(); g.moveTo(...P0(-0.025, 0.0745)); Q(P0(-0.011, 0.0715), P0(0, 0.069)); Q(P0(0.011, 0.0715), P0(0.025, 0.0745)); Q(P0(0.016, 0.0565), P0(0, 0.0537)); Q(P0(-0.016, 0.0565), P0(-0.025, 0.0745)); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = "rgba(95,25,20,.7)"; g.lineWidth = 2.6; g.lineCap = "round"; g.beginPath(); g.moveTo(...P0(-0.0285, 0.0765)); Q(P0(-0.015, 0.0622), P0(0, 0.0612)); Q(P0(0.015, 0.0622), P0(0.0285, 0.0765)); g.stroke();
  // eyebrows: lots of short hairs. Boys' are thick and straight, girls' are thin and round
  const B = new THREE.Color(hairColor).multiplyScalar(0.62); for (const e of [-1, 1]) for (let i = 0; i < 190; i++) { const t = Math.random(), w = Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) * (girl ? 0.0023 : 0.0044), x = lerp(girl ? 0.02 : 0.0165, girl ? 0.0605 : 0.064, t), y = (girl ? 0.1465 + Math.sin(t * Math.PI * 0.85) * 0.0085 : 0.1445 + Math.sin(t * Math.PI * 0.8) * 0.0052) + (Math.random() - 0.5) * 2 * w, k = 0.8 + Math.random() * 0.45; g.strokeStyle = `rgba(${B.clone().multiplyScalar(k).getStyle().slice(4, -1)},.8)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(e * x), Y(y)); g.lineTo(X(e * (x + 0.005)), Y(y + (0.5 - t) * 0.005)); g.stroke(); }
  // face paint!
  const line = (x0, y0, x1, y1, col) => { g.strokeStyle = col; g.lineWidth = 11; g.beginPath(); g.moveTo(...P0(x0, y0)); g.lineTo(...P0(x1, y1)); g.stroke(); }, dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(X(x), Y(y), r, 0, Math.PI * 2); g.fill(); };
  for (const e of [-1, 1]) { if (o.paint === "stripes") for (let i = 0; i < 3; i++) line(e * 0.042, 0.096 - i * 0.0115, e * 0.07, 0.1 - i * 0.0115, i % 2 ? "#f4ead2" : "#b23a22"); if (o.paint === "dots") for (let i = 0; i < 4; i++) dot(e * (0.034 + i * 0.011), 0.0985 - Math.sin(i) * 0.009, 7, "#f4ead2"); }
  if (o.paint === "sun") { dot(0, 0.165, 12, "#d89a2a"); g.strokeStyle = "#d89a2a"; g.lineWidth = 4.5; for (let i = 0; i < 8; i++) { const q = (i / 8) * Math.PI * 2, a = X(0), b = Y(0.165); g.beginPath(); g.moveTo(a + Math.cos(q) * 16, b + Math.sin(q) * 16); g.lineTo(a + Math.cos(q) * 25, b + Math.sin(q) * 25); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
