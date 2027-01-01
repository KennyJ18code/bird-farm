/*
  ================================================================
   textures.js — WHAT EVERY SURFACE LOOKS LIKE
  ================================================================
  The game has photos of real grass, bark and rock in the tex folder. If
  they can't be opened, everything is drawn here instead, stroke by stroke,
  so the game always works.

  A "normal map" is a second picture that tells the light which way each
  tiny bump is facing, so flat things look rough or wrinkly.
*/
import * as THREE from "../lib/three.module.js";
import { seeded, clamp, TAU } from "./world.js";
import { squeezed, squeezedStack } from "./squeeze.js";

export function canvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
const ctxOf = (c) => c.getContext("2d", { willReadFrequently: true });
// Draw something so that it wraps around the edges (then the picture can repeat with no seams)
function wrapDraw(g, S, x, y, r, fn) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    if (x + ox < -r || x + ox > S + r || y + oy < -r || y + oy > S + r) continue;
    g.save(); g.translate(x + ox, y + oy); fn(g); g.restore();
  }
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// Make a bumpy "normal map" out of how bright each dot is
export function normalData(cv, strength = 2, wrap = true) {
  const W = cv.width, H = cv.height, src = ctxOf(cv).getImageData(0, 0, W, H).data, L = new Float32Array(W * H), out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) L[i] = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.59 + src[i * 4 + 2] * 0.11) / 255;
  const at = (x, y) => (wrap ? L[((y + H) % H) * W + ((x + W) % W)] : L[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength, k = 1 / Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
    out[i] = (dx * k * 0.5 + 0.5) * 255; out[i + 1] = (-dy * k * 0.5 + 0.5) * 255; out[i + 2] = (k * 0.5 + 0.5) * 255; out[i + 3] = 255;
  }
  return out;
}
export function tex(cv, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
export function normalTex(cv, strength, repeat = true) {
  const t = new THREE.DataTexture(normalData(cv, strength, repeat), cv.width, cv.height);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = true; t.needsUpdate = true;
  return t;
}

// ---------- Photos of real rock, bark and ground (the tex folder) ----------
// If a photo can't be loaded, the game paints its own picture instead, so it always works.
const PHOTOS = ["grass", "path", "cliff", "sand", "forest", "boulder", "bark", "pine", "palm", "planks", "thatch", "stones", "cloth"], photos = new Map(), scans = {}, GROUND = ["grass", "path", "cliff", "sand", "forest"], small3 = new Map(); let ground = null;
export async function loadPhotos(small) {
  // First try the squeezed pictures. They take up much less of the iPad's memory. (See squeeze.js.)
  try {
    const skip = small ? 1 : 0, [color, normal] = await Promise.all([
      squeezedStack(GROUND.map((n) => "ground-" + n), { skip }), squeezedStack(GROUND.map((n) => `ground-${n}-bumps`), { srgb: false, skip }),
      Promise.all(PHOTOS.filter((n) => !GROUND.includes(n) || n === "cliff").map(async (n) => { const [map, normalMap] = await Promise.all([squeezed(n), squeezed(n + "-bumps", { srgb: false })]); small3.set(n, { map, normalMap }); })),
      ...["fern", "tufts"].map(async (n) => small3.set(n, await squeezed(n, { repeat: false })))]);
    ground = { color, normal };
  } catch (e) { small3.clear(); console.info("using the normal pictures:", e.message || e); }
  if (!ground) await Promise.all(PHOTOS.flatMap((n) => [n, n + "-bumps"]).map(async (n) => { try { const im = new Image(); im.src = "tex/" + n + ".jpg"; await im.decode(); photos.set(n, im); } catch (e) { /* paint it instead */ } }));
  if (!ground) for (const n of ["fern", "tufts"]) try { const im = new Image(); im.src = "tex/" + n + ".webp"; await im.decode(); photos.set(n, im); } catch (e) { /* no photo leaves */ }
  try { unpack(await (await fetch("tex/scans.json")).json(), await (await fetch("tex/scans.bin")).arrayBuffer()); } catch (e) { /* use the rocks made by code */ }
  S = small ? 512 : 1024;
}
// Real rocks and plants that somebody scanned with a camera. Each one is a list of dots, and which dots make each triangle.
function unpack(list, buf) {
  for (const e of list) { let o = e.at; const pad = () => { o += (4 - (o % 4)) % 4; }, P = new Int16Array(buf, o, e.v * 3); o += e.v * 6; pad(); const N = new Int8Array(buf, o, e.v * 3); o += e.v * 3; pad(); let U = null; if (e.uv) { U = new Uint16Array(buf, o, e.v * 2); o += e.v * 4; } const I = new Uint16Array(buf, o, e.i), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(P, (q) => (q / 32767) * e.scale), 3)); g.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from(N, (q) => q / 127), 3)); if (U) g.setAttribute("uv", new THREE.BufferAttribute(Float32Array.from(U, (q) => q / 65535), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1)); (scans[e.kind] = scans[e.kind] || []).push(g); }
}
export const scansOf = (kind) => scans[kind] || [], photo = (n) => photos.get(n);
const picture = (n, w, h = w) => { const c = canvas(w, h); ctxOf(c).drawImage(photos.get(n), 0, 0, w, h); return c; };
const has = (n) => photos.has(n) && photos.has(n + "-bumps");
// Everything a material needs: its picture and its bumps. Gives back null if there is no photo.
// A cut-out picture, like a fern leaf or a tuft of grass. flip: is it upside down?
export function cardOf(n, flip) { if (small3.has(n)) return small3.get(n); if (!photos.has(n)) return null; const im = photos.get(n), t = tex(picture(n, im.width, im.height), { repeat: false }); t.flipY = flip; return t; }
export function photoOf(n, w = 512) { if (small3.has(n)) return { ...small3.get(n) }; return has(n) ? { map: tex(picture(n, w)), normalMap: tex(picture(n + "-bumps", w), { srgb: false }) } : null; }

// ---------- The ground: five pictures stacked in one "texture array" ----------
let S = 512;
function grassGround() {
  const c = canvas(S), g = ctxOf(c), R = seeded(1);
  g.fillStyle = "#6d6d6d"; g.fillRect(0, 0, S, S);              // gray on purpose: the color comes from grassTint()
  for (let i = 0; i < 9000; i++) {
    const x = R(S), y = R(S), a = R(TAU), l = R(8, 26), b = R(26, 74) * (0.5 + i / 18000);
    wrapDraw(g, S, x, y, 30, (q) => { q.rotate(a); q.strokeStyle = hsl(0, 0, b, 0.85); q.lineWidth = R(1, 2.6); q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(l * 0.5, R(-5, 5), l, 0); q.stroke(); });
  }
  return c;
}
function dirtGround() {
  const c = canvas(S), g = ctxOf(c), R = seeded(2);
  g.fillStyle = "#7d6248"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 700; i++) { const r = R(8, 46), l = R(24, 46); wrapDraw(g, S, R(S), R(S), r, (q) => { q.fillStyle = hsl(R(24, 34), 28, l, 0.1); q.beginPath(); q.arc(0, 0, r, 0, TAU); q.fill(); }); }
  for (let i = 0; i < 5200; i++) { const r = R(0.5, 2), l = R(18, 62); wrapDraw(g, S, R(S), R(S), 4, (q) => { q.fillStyle = hsl(R(22, 38), 24, l, 0.7); q.beginPath(); q.arc(0, 0, r, 0, TAU); q.fill(); }); }
  for (let i = 0; i < 150; i++) {                              // pebbles
    const r = R(2, 7), l = R(42, 68), a = R(TAU);
    wrapDraw(g, S, R(S), R(S), 10, (q) => { q.rotate(a); q.fillStyle = "rgba(30,20,12,.55)"; q.beginPath(); q.ellipse(1, 2, r, r * 0.75, 0, 0, TAU); q.fill(); q.fillStyle = hsl(R(25, 40), 12, l); q.beginPath(); q.ellipse(0, 0, r, r * 0.72, 0, 0, TAU); q.fill(); q.fillStyle = "rgba(255,250,240,.25)"; q.beginPath(); q.ellipse(-r * 0.25, -r * 0.25, r * 0.45, r * 0.3, 0, 0, TAU); q.fill(); });
  }
  for (let i = 0; i < 260; i++) { const a = R(TAU), l = R(8, 22); wrapDraw(g, S, R(S), R(S), 24, (q) => { q.rotate(a); q.strokeStyle = hsl(R(40, 50), 45, R(50, 68), 0.55); q.lineWidth = 1.2; q.beginPath(); q.moveTo(0, 0); q.lineTo(l, R(-2, 2)); q.stroke(); }); }   // bits of straw
  return c;
}
function rockGround() {
  const c = canvas(S), g = ctxOf(c), R = seeded(3);
  g.fillStyle = "#83807a"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { const r = R(10, 60), l = R(34, 62); wrapDraw(g, S, R(S), R(S), 64, (q) => { q.rotate(R(-0.3, 0.3)); q.fillStyle = hsl(R(25, 50), 6, l, 0.16); q.beginPath(); q.ellipse(0, 0, r, r * 0.3, 0, 0, TAU); q.fill(); }); }
  for (let i = 0; i < 130; i++) {                              // cracks
    let x = 0, y = 0, a = R(TAU); const pts = [[0, 0]], n = Math.floor(R(4, 9));
    for (let k = 0; k < n; k++) { a += R(-0.8, 0.8); x += Math.cos(a) * 12; y += Math.sin(a) * 7; pts.push([x, y]); }
    wrapDraw(g, S, R(S), R(S), 110, (q) => { for (const [o, col] of [[0, "rgba(35,32,30,.6)"], [1.6, "rgba(235,230,220,.25)"]]) { q.strokeStyle = col; q.lineWidth = 1.5; q.beginPath(); pts.forEach((p, k) => (k ? q.lineTo(p[0] + o, p[1] + o) : q.moveTo(p[0] + o, p[1] + o))); q.stroke(); } });
  }
  for (let i = 0; i < 5000; i++) { const l = R(25, 75); wrapDraw(g, S, R(S), R(S), 3, (q) => { q.fillStyle = hsl(40, 5, l, 0.35); q.fillRect(0, 0, R(1, 3), R(1, 2)); }); }
  return c;
}
function sandGround() {
  const c = canvas(S), g = ctxOf(c), R = seeded(4);
  g.fillStyle = "#dcc796"; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 16; k++) { const y = (k + 0.5) * S / 16; g.lineWidth = 9; g.strokeStyle = k % 2 ? "rgba(255,246,214,.25)" : "rgba(168,140,92,.2)"; g.beginPath(); for (let x = 0; x <= S; x += 8) g.lineTo(x, y + Math.sin((x / S) * TAU * 2 + k) * 7 + Math.sin((x / S) * TAU * 5 + k * 2) * 3); g.stroke(); }
  for (let i = 0; i < 12000; i++) { g.fillStyle = hsl(R(36, 46), 35, R(48, 92), 0.45); g.fillRect(R(S), R(S), 1.4, 1.4); }
  for (let i = 0; i < 26; i++) wrapDraw(g, S, R(S), R(S), 8, (q) => { q.rotate(R(TAU)); q.fillStyle = hsl(R(10, 40), 40, 86); q.beginPath(); q.ellipse(0, 0, R(2, 4), R(1.5, 2.6), 0, 0, TAU); q.fill(); });
  return c;
}
function forestGround() {
  const c = canvas(S), g = ctxOf(c), R = seeded(5);
  g.fillStyle = "#4d3d28"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {                             // fallen leaves and needles
    const r = R(3, 9), h = R() < 0.25 ? R(70, 100) : R(18, 42), l = R(16, 44), a = R(TAU);
    wrapDraw(g, S, R(S), R(S), 12, (q) => { q.rotate(a); q.fillStyle = "rgba(20,12,6,.4)"; q.beginPath(); q.ellipse(1, 1.5, r, r * 0.45, 0, 0, TAU); q.fill(); q.fillStyle = hsl(h, 34, l); q.beginPath(); q.ellipse(0, 0, r, r * 0.42, 0, 0, TAU); q.fill(); });
  }
  for (let i = 0; i < 260; i++) { const a = R(TAU), l = R(10, 40); wrapDraw(g, S, R(S), R(S), 42, (q) => { q.rotate(a); q.strokeStyle = hsl(28, 25, R(14, 32)); q.lineWidth = R(1, 2.6); q.beginPath(); q.moveTo(0, 0); q.lineTo(l, R(-4, 4)); q.stroke(); }); }
  return c;
}
export function groundArrays() {
  if (ground) return ground;
  const names = ["grass", "path", "cliff", "sand", "forest"], real = names.every(has); if (!real) S = 512; const cs = real ? names.map((q) => picture(q, S)) : [grassGround(), dirtGround(), rockGround(), sandGround(), forestGround()], n = cs.length;
  const col = new Uint8Array(S * S * 4 * n), nor = new Uint8Array(S * S * 4 * n), str = [3.2, 2.6, 4, 1.6, 3.4];
  cs.forEach((c, i) => {
    const d = ctxOf(c).getImageData(0, 0, S, S).data, N = real ? ctxOf(picture(names[i] + "-bumps", S)).getImageData(0, 0, S, S).data : normalData(c, str[i]);
    for (let p = 0; p < S * S; p++) d[p * 4 + 3] = d[p * 4] * 0.3 + d[p * 4 + 1] * 0.59 + d[p * 4 + 2] * 0.11;   // remember how "tall" each dot is
    col.set(d, S * S * 4 * i); nor.set(N, S * S * 4 * i);
  });
  const mk = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, S, S, n);
    t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { color: mk(col, true), normal: mk(nor, false) };
}

// Soft, cloudy random noise that repeats. Used for everything from cloud shapes to patches in the grass.
export function noiseTexture(N = 256) {
  const d = new Uint8Array(N * N * 4), R = seeded(77);
  for (let ch = 0; ch < 4; ch++) {
    const out = new Float32Array(N * N);
    let amp = 1, tot = 0;
    for (let f = ch === 3 ? 32 : 4; f <= 128; f *= 2) {
      const L = Array.from({ length: f * f }, () => R());
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * f, v = (y / N) * f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % f, j1 = (j + 1) % f;
        out[y * N + x] += amp * ((L[j * f + i] * (1 - s) + L[j * f + i1] * s) * (1 - t) + (L[j1 * f + i] * (1 - s) + L[j1 * f + i1] * s) * t);
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < N * N; i++) d[i * 4 + ch] = clamp((out[i] / tot - 0.5) * 1.7 + 0.5) * 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---------- Trees ----------
export function barkCanvas(kind) {
  const c = canvas(256, 512), g = ctxOf(c), R = seeded(kind.length * 7 + 11), W = 256, H = 512;
  const P = { oak: ["#6b5843", 26, 20], pine: ["#6a4a36", 18, 26], birch: ["#dcd8cf", 40, 6], palm: ["#8f7a5c", 34, 22] }[kind] || ["#6b5843", 26, 20];
  g.fillStyle = P[0]; g.fillRect(0, 0, W, H);
  if (kind === "birch") {
    for (let i = 0; i < 90; i++) { g.fillStyle = hsl(30, 10, R(60, 94), 0.3); g.fillRect(R(W), R(H), R(20, 90), R(2, 9)); }
    for (let i = 0; i < 70; i++) { const y = R(H), x = R(W), w = R(10, 70); g.fillStyle = hsl(25, 12, R(12, 28), 0.85); g.beginPath(); g.ellipse(x, y, w / 2, R(1, 4.5), 0, 0, TAU); g.fill(); }
  } else if (kind === "palm") {
    for (let y = 0; y < H; y += 26) { g.fillStyle = "rgba(40,28,14,.55)"; g.fillRect(0, y, W, 5); g.fillStyle = "rgba(230,210,170,.25)"; g.fillRect(0, y + 5, W, 5); }
    for (let i = 0; i < 900; i++) { g.strokeStyle = hsl(34, 24, R(22, 60), 0.35); g.beginPath(); const x = R(W), y = R(H); g.moveTo(x, y); g.lineTo(x + R(-2, 2), y + R(8, 22)); g.stroke(); }
  } else {
    for (let i = 0; i < 260; i++) {                        // long rough ridges
      let x = R(W), y = R(-60, H); const l = R(12, 60), dark = i % 2;
      g.strokeStyle = dark ? hsl(P[1], P[2], R(8, 18), 0.8) : hsl(P[1], P[2], R(36, 56), 0.5); g.lineWidth = R(1.5, 6);
      g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += R(-7, 7); y += l / 3; g.lineTo(x, y); } g.stroke();
    }
    if (kind === "oak") for (let i = 0; i < 40; i++) { const r = R(8, 26); g.fillStyle = hsl(95, 30, R(26, 42), 0.12); g.beginPath(); g.arc(R(W), R(H), r, 0, TAU); g.fill(); }   // moss
  }
  return c;
}
// One clump of leaves, with see-through gaps. Trees are covered in lots of these.
export function leafCanvas(kind) {
  const c = canvas(256), g = ctxOf(c), R = seeded(kind.length * 13 + 5), C = 128;
  const leaf = (x, y, a, l, w, col, vein) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.4, -w, l, 0); g.quadraticCurveTo(l * 0.4, w, 0, 0); g.fill();
    if (vein) { g.strokeStyle = vein; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); }
    g.restore();
  };
  if (kind === "pine") {
    for (let b = 0; b < 13; b++) {
      const a = -Math.PI / 2 + (b - 6) * 0.2, L = 112 - Math.abs(b - 6) * 7, bx = C, by = 236;
      g.strokeStyle = "#4b3a28"; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a) * L * 1.75, by + Math.sin(a) * L * 1.75); g.stroke();
      for (let k = 12; k < L * 1.8; k += 3) for (const s of [-1, 1]) {
        const x = bx + Math.cos(a) * k, y = by + Math.sin(a) * k, na = a + s * R(0.5, 0.9), nl = R(10, 19);
        g.strokeStyle = hsl(R(105, 140), 30, R(26, 52)); g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(na) * nl, y + Math.sin(na) * nl); g.stroke();
      }
    }
  } else if (kind === "willow") {
    for (let s = 0; s < 20; s++) {
      let x = 14 + s * 12 + R(-4, 4), y = 0; const end = R(170, 252);
      while (y < end) { leaf(x, y, Math.PI / 2 + R(-0.6, 0.6), R(13, 22), R(2.4, 3.8), hsl(R(72, 92), 42, R(36, 58)), null); x += R(-1.2, 1.2); y += 6; }
    }
  } else if (kind === "palm") {
    g.strokeStyle = "#7c8a3e"; g.lineWidth = 5; g.beginPath(); g.moveTo(2, C); g.lineTo(250, C); g.stroke();
    for (let x = 8; x < 250; x += 5) for (const s of [-1, 1]) { const l = 108 * Math.sin(Math.min(1, x / 70 + 0.25) * Math.PI / 2) * (1 - Math.max(0, x - 120) / 190); leaf(x, C, s * (1.15 - x / 420) + R(-0.07, 0.07), l, 5, hsl(R(78, 98), 42, R(28, 46)), "rgba(220,230,150,.3)"); }
  } else {
    const H = { oak: [88, 110], birch: [70, 88], apple: [88, 106], bush: [92, 118] }[kind] || [88, 110], sz = { birch: 12, oak: 16, apple: 17, bush: 13 }[kind] || 16, count = 400;
    for (let i = 0; i < count; i++) {
      const a = R(TAU), r = Math.pow(R(), 0.6) * 112, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r, l = (i / count) * 24 + R(22, 38);
      leaf(x, y, R(TAU), sz * R(0.75, 1.25), sz * R(0.36, 0.5), hsl(R(H[0], H[1]), 42, l), hsl(85, 40, l + 14, 0.45));
    }
  }
  return c;
}

// ---------- Wood planks, shingles, straw, bricks, burlap ----------
export function planksCanvas(base = "#9a6b42", n = 4, seed = 9, weather = 0.5) {
  const c = canvas(512), g = ctxOf(c), R = seeded(seed), w = 512 / n;
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) {
    g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${R(0.16) * weather * 2})` : `rgba(255,240,215,${R(0.14) * weather * 2})`; g.fillRect(i * w, 0, w, 512);
    g.save(); g.beginPath(); g.rect(i * w, 0, w, 512); g.clip();
    for (let k = 0; k < 60; k++) { const x = i * w + R(w); g.strokeStyle = R() < 0.6 ? `rgba(40,22,8,${R(0.04, 0.24)})` : `rgba(255,235,200,${R(0.03, 0.14)})`; g.lineWidth = R(0.6, 2.4); g.beginPath(); g.moveTo(x, -5); g.bezierCurveTo(x + R(-9, 9), 170, x + R(-9, 9), 340, x + R(-6, 6), 520); g.stroke(); }
    if (R() < 0.75) { const kx = i * w + R(w * 0.25, w * 0.75), ky = R(60, 450); for (let r = 11; r > 1; r -= 2.4) { g.strokeStyle = `rgba(48,26,10,${0.5 - r * 0.02})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(kx, ky, r * 0.6, r, 0, 0, TAU); g.stroke(); } }
    g.restore();
    g.fillStyle = "rgba(20,10,4,.75)"; g.fillRect(i * w - 1.5, 0, 3.5, 512); g.fillStyle = "rgba(255,240,215,.16)"; g.fillRect(i * w + 2, 0, 2, 512);
    for (const y of [26, 486]) { g.fillStyle = "rgba(30,24,22,.7)"; g.beginPath(); g.arc(i * w + w * 0.5, y, 3, 0, TAU); g.fill(); }
  }
  return c;
}
export function shinglesCanvas(base = "#6b4a3a", seed = 21) {
  const c = canvas(512), g = ctxOf(c), R = seeded(seed), rows = 8, h = 512 / rows;
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let r = 0; r < rows; r++) for (let k = -1; k < 9; k++) {
    const w = 512 / 8, x = k * w + (r % 2) * w * 0.5, y = r * h;
    g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${R(0.28)})` : `rgba(255,235,215,${R(0.2)})`; g.fillRect(x, y, w, h);
    for (let q = 0; q < 5; q++) { g.fillStyle = `rgba(20,10,5,${R(0.16)})`; g.fillRect(x + R(w), y, R(1, 3), h); }
    g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(x, y, 2.5, h);
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, "rgba(0,0,0,.55)"); gr.addColorStop(0.22, "rgba(0,0,0,0)"); gr.addColorStop(0.9, "rgba(255,255,255,.1)"); gr.addColorStop(1, "rgba(0,0,0,.6)"); g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  return c;
}
export function strawCanvas(seed = 31, base = "#c69d4c") {
  const c = canvas(512), g = ctxOf(c), R = seeded(seed);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3600; i++) { const a = R(TAU), l = R(16, 60), L = R(34, 78); wrapDraw(g, 512, R(512), R(512), 62, (q) => { q.rotate(a); q.strokeStyle = hsl(R(38, 48), 55, L * (0.55 + i / 8000), 0.9); q.lineWidth = R(1, 2.8); q.beginPath(); q.moveTo(-l / 2, 0); q.quadraticCurveTo(0, R(-4, 4), l / 2, 0); q.stroke(); }); }
  return c;
}
export function thatchCanvas() {
  const c = canvas(512), g = ctxOf(c), R = seeded(41);
  g.fillStyle = "#a98848"; g.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 5; r++) { const y0 = r * 102; for (let i = 0; i < 700; i++) { const x = R(512), L = R(26, 70); g.strokeStyle = hsl(R(36, 46), 42, L, 0.8); g.lineWidth = R(1, 2.6); g.beginPath(); g.moveTo(x, y0 + R(12)); g.lineTo(x + R(-6, 6), y0 + 102 + R(-14, 16)); g.stroke(); } const gr = g.createLinearGradient(0, y0, 0, y0 + 102); gr.addColorStop(0, "rgba(30,18,4,.6)"); gr.addColorStop(0.3, "rgba(30,18,4,0)"); g.fillStyle = gr; g.fillRect(0, y0, 512, 102); }
  return c;
}
export function stoneWallCanvas() {
  const c = canvas(512), g = ctxOf(c), R = seeded(51);
  g.fillStyle = "#57514a"; g.fillRect(0, 0, 512, 512);
  let y = 0; while (y < 512) { const h = Math.min(512 - y, R(36, 62)); let x = R(-60, 0); while (x < 512) { const w = R(44, 110), l = R(44, 66); g.fillStyle = hsl(R(26, 46), 9, l); g.beginPath(); g.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, 10); g.fill(); for (let k = 0; k < 24; k++) { g.fillStyle = hsl(36, 8, l + R(-14, 14), 0.3); g.beginPath(); g.ellipse(x + R(6, w - 6), y + R(6, h - 6), R(1, 9), R(1, 4), 0, 0, TAU); g.fill(); } x += w; } y += h; }
  return c;
}
export function plainNoiseCanvas(base, amt = 0.12, seed = 61) {
  const c = canvas(256), g = ctxOf(c), R = seeded(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${R(amt)})` : `rgba(255,255,255,${R(amt)})`; g.fillRect(R(256), R(256), R(1, 4), R(1, 4)); }
  return c;
}
