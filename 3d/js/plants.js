/*
  ================================================================
   plants.js — GRASS, TREES, FLOWERS, ROCKS
  ================================================================
  Drawing thousands of things one at a time would be slow. Instead we
  make ONE tree (or one tuft of grass) and ask the graphics chip to
  stamp it in lots of places. That's called "instancing".
*/
import * as THREE from "../lib/three.module.js";
import { seeded, clamp, lerp, smooth, TAU, HALF, heightAt, normalAt, maskAt, waterAt, forestAt, pathAt, FARM_SPOTS, SPOTS, POOLS, YARD_W, YARD_H, SEA, LAKE } from "./world.js";
import { shared, GLSL_GRASS, GLSL_HEIGHT, isClear } from "./land.js";
import { threeSides } from "./kit.js";
import { photoOf, scansOf, cardOf, barkCanvas, leafCanvas, tex, normalTex, canvas, plainNoiseCanvas } from "./textures.js";

export const season = { uFall: { value: 0 }, uBare: { value: 0 }, uBloom: { value: 0 } };   // leaves turn orange, drop, or blossom

// Glue several shapes together into one (they all need the same kinds of numbers in them)
export function merge(list) {
  const names = ["position", "normal", "uv", "color"].filter((n) => list.every((g) => g.attributes[n]));
  const out = new THREE.BufferGeometry(), idx = [];
  let off = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < n; i++) idx.push(i + off);
    off += n;
  }
  for (const nm of names) {
    const k = list[0].attributes[nm].itemSize, a = new Float32Array(off * k); let o = 0;
    for (const g of list) { a.set(g.attributes[nm].array.subarray(0, g.attributes[nm].count * k), o); o += g.attributes[nm].count * k; }
    out.setAttribute(nm, new THREE.BufferAttribute(a, k));
  }
  out.setIndex(idx);
  return out;
}
export function paint(g, hex) {      // give every corner of a shape the same color
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

// A bendy tube (tree trunks, branches, and lots of other things)
export function tube(points, radii, sides = 8, vScale = 0.5) {
  const pos = [], nor = [], uv = [], idx = [], up = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3();
  let len = 0; up.set(0.31, 0.2, 0.93);
  points.forEach((p, i) => {
    d.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    a.crossVectors(up, d).normalize(); b.crossVectors(d, a).normalize();
    if (i) len += p.distanceTo(points[i - 1]);
    for (let s = 0; s <= sides; s++) {
      const t = (s / sides) * TAU, c = Math.cos(t), n = Math.sin(t);
      q.copy(a).multiplyScalar(c).addScaledVector(b, n);
      pos.push(p.x + q.x * radii[i], p.y + q.y * radii[i], p.z + q.z * radii[i]); nor.push(q.x, q.y, q.z); uv.push((s / sides) * Math.max(1, Math.round(radii[0] * 6)), len * vScale);
      if (i < points.length - 1 && s < sides) { const k = i * (sides + 1) + s; idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// ================================================================
//  GRASS: one patch that follows you around
// ================================================================
// Every tuft's spot is worked out on the graphics chip. When you walk
// away from a tuft it hops to the other side of you, where you can't see.
export function makeGrass(scene, count, radius) {
  const R = seeded(5), g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], BL = 5;
  // Real grass! tufts.webp has four photos of real tufts. Each clump is three photos in a ring, leaning outward like a real tuft.
  const real = cardOf("tufts", true), uvs = [];
  if (real) for (const turn of [0, 2.2, 4.1]) { const c = Math.cos(turn), s = Math.sin(turn), o = pos.length / 4; for (const y of [0, 0.5, 1]) for (const x of [-0.5, 0, 0.5]) { const out = 0.1 + y * (0.3 + y * 0.28) - x * x * 0.5; pos.push(x * c + s * out, y, x * s - c * out, y); uvs.push(x + 0.5, y); } for (const q of [0, 1, 3, 4]) idx.push(o + q, o + q + 1, o + q + 3, o + q + 1, o + q + 4, o + q + 3); }
  else for (let b = 0; b < BL; b++) {
    const a = R(TAU), r = R(0.02, 0.15), ox = Math.cos(a) * r, oz = Math.sin(a) * r, f = R(TAU), h = R(0.5, 1), w = R(0.0055, 0.0105), lean = R(0.12, 0.58), o = pos.length / 4;
    const dx = Math.cos(f), dz = Math.sin(f);
    for (const [y, k] of [[0, 1], [0.38, 0.92], [0.74, 0.6], [1, 0]]) for (const s of k ? [-1, 1] : [0]) pos.push(ox + dz * w * k * s + dx * lean * y * y * h, (y - lean * y * y * 0.3) * h, oz - dx * w * k * s + dz * lean * y * y * h, y);
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6);      // each blade bends over in a curve
  }
  if (real) g.setAttribute("aUv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute("aPos", new THREE.Float32BufferAttribute(pos, 4)); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 4) * 3), 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 4) * 3).fill(0.577), 3)); g.setIndex(idx);
  const inst = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) inst.set([R(0, radius * 2), R(0, radius * 2), R(TAU) + (i % 20 < 9 ? 10 : 0), R()], i * 4);      // (+10 means: one of the extra tufts that stay close to you)
  g.setAttribute("aInst", new THREE.InstancedBufferAttribute(inst, 4)); g.instanceCount = count;
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  if (real) mat.defines = { TUFTS: 1 };
  const yards = Object.values(FARM_SPOTS).map((f) => new THREE.Vector4(f.x, f.z, YARD_W / 2, YARD_H / 2));
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uTuft: { value: real }, uYards: { value: yards }, uRadius: { value: radius } });
    s.vertexShader = s.vertexShader.replace("#include <common>", /* glsl */`#include <common>
      attribute vec4 aPos, aInst; uniform vec3 uCam; uniform float uTime, uWind, uRadius, uSnow; uniform vec4 uYards[4]; varying float vT; varying vec2 vP; varying float vSeed;
      #ifdef TUFTS
      attribute vec2 aUv; varying vec2 vU; varying float vFar, vBare;
      #endif
      ${GLSL_HEIGHT} uniform sampler2D uNoise, uClear;`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
      .replace("#include <begin_vertex>", /* glsl */`
      vec2 c2 = uCam.xz; float rad = aInst.z > 9.0 ? uRadius * 0.5 : uRadius; vec2 p2 = mod(aInst.xy - c2, 2.0 * rad) - rad + c2;
      vec2 gp = p2; float dist = distance(p2, c2);
      vec4 mk = landMask(p2); float n1 = texture2D(uNoise, p2 * 0.021).r, n2 = texture2D(uNoise, p2 * 0.09).g;
      float keep = step(aInst.w * 0.8 + 0.06, mk.a) * step(texture2D(uClear, p2 / 640.0 + 0.5).r, 0.45);
      float tall = mix(0.17, 0.5, n1 * n1 * 1.6) * (0.75 + 0.5 * aInst.w);
      for (int i = 0; i < 4; i++) { vec2 d = abs(p2 - uYards[i].xy) - uYards[i].zw; tall = mix(tall * 0.34, tall, smoothstep(-0.8, 1.2, max(d.x, d.y))); }
      tall *= mix(0.6, 1.0, smoothstep(0.35, 0.9, mk.a)) * keep * smoothstep(rad, rad * 0.68, dist);
      tall *= step(uSnow * 0.72, fract(aInst.w * 71.0));      // only some of the grass pokes out of the snow
      float cs = cos(aInst.z), sn = sin(aInst.z); vec3 q = aPos.xyz; q.xz = mat2(cs, -sn, sn, cs) * q.xz;
      #ifdef TUFTS
      float bare = smoothstep(0.12, 0.45, max(mk.r, max(mk.g, mk.b))); vBare = bare; bare = max(bare, uSnow * 0.9); tall = max(tall, 0.17 * bare) * step(0.03, tall) * step(bare * 0.55, fract(aInst.w * 53.0));      // tufts on bare dirt stand up, so they don't look like stickers
      float wild = 0.0; for (int i = 0; i < 4; i++) { vec2 d = abs(p2 - uYards[i].xy) - uYards[i].zw; wild += 1.0 - smoothstep(-0.8, 1.2, max(d.x, d.y)); } wild = 1.0 - min(wild, 1.0);
      float pick = fract(aInst.w * 37.0 + n2 * 1.7), cell = pick < mix(0.93, 0.5, wild) ? 0.0 : pick < mix(1.1, 0.78, wild) ? 1.0 : pick < 0.93 ? 2.0 : 3.0;
      if (bare > 0.35) { cell = pick < 0.35 ? 1.0 : pick < 0.6 ? 2.0 : 3.0; tall *= mix(1.5, 0.8, uSnow); }
      vU = (vec2(mix(0.004, 0.996, aUv.x), mix(0.006, 0.994, aUv.y)) + vec2(mod(cell, 2.0), 1.0 - floor(cell * 0.5))) * 0.5; vFar = dist;
      q.xz *= (0.24 + tall * 1.1) * (1.0 - bare * 0.5) * (0.8 + 0.4 * fract(aInst.w * 91.0)) * (1.0 + dist * 0.04); q.y *= tall * 1.75 + 0.03 * step(0.03, tall);
      #else
      q.xz *= (0.7 + tall) * (1.0 + dist * 0.085); q.y *= tall;
      #endif
      float gust = texture2D(uNoise, p2 * 0.012 - uTime * vec2(0.035, 0.02)).r;
      float sway = (sin(uTime * 2.1 + p2.x * 0.7 + p2.y * 0.5 + aInst.z) * 0.25 + (gust - 0.35) * 2.2) * uWind * aPos.w * aPos.w * tall * 0.55;
      q.xz += vec2(0.85, 0.5) * sway; q.y -= abs(sway) * 0.25;
      // blades lean out of the way of your feet
      vec2 away = p2 - c2; float al = length(away); q.xz += away / max(al, 0.01) * smoothstep(0.9, 0.1, al) * aPos.w * tall * 0.5;
      vec3 transformed = vec3(p2.x, landH(p2) - 0.02, p2.y) + q; if (tall < 0.03) transformed = vec3(0.0, -99.0, 0.0);
      vT = aPos.w; vP = p2; vSeed = aInst.w;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vT; varying vec2 vP; varying float vSeed; uniform float uSnow, uMark;
#ifdef TUFTS
uniform sampler2D uTuft; varying vec2 vU; varying float vFar, vBare;
#endif
${GLSL_GRASS}`)
      .replace("#include <map_fragment>", /* glsl */`
      vec3 gc = grassTint(vP) * (0.82 + 0.34 * texture2D(uNoise, vP * 0.008 + 0.5).g);
      gc *= mix(0.5, 1.5, vT) * (0.78 + 0.44 * vSeed); gc = mix(gc, vec3(0.42, 0.36, 0.17) * (0.5 + 0.6 * vT), step(0.86, vSeed) * 0.55 * vT);      // a few dry, yellow ones
      #ifdef TUFTS
      vec4 tx = texture2D(uTuft, vU); if (tx.a < mix(0.42, 0.16, smoothstep(3.0, 16.0, vFar))) discard;
      vec3 real = tx.rgb / vec3(0.056, 0.060, 0.014); real = mix(vec3(dot(real, vec3(0.4, 0.5, 0.1))), real, 0.4); real = mix(vec3(1.0), real, 0.75);      // the photo's own light and dark, in our grass colors
      gc = grassTint(vP) * (0.82 + 0.34 * texture2D(uNoise, vP * 0.008 + 0.5).g) * mix(clamp(real, 0.3, 2.6), clamp(real, 0.3, 1.15) * vec3(0.74, 0.66, 0.7), vBare) * mix(0.9, 1.15, vT) * (0.86 + 0.28 * vSeed);
      #endif
      diffuseColor.rgb = mix(gc, vec3(0.86, 0.9, 0.96), uSnow * smoothstep(0.1, 0.9, vT + 0.25));`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n gl_FragColor.a = 1.0 - uMark;");
  };
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; m.receiveShadow = true; m.name = "grass";
  scene.add(m);
  return m;
}

// ================================================================
//  TREES
// ================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function leafCards(list, size) {       // list: [center, outward direction, size multiplier, roll]
  const pos = [], nor = [], uv = [], col = [], idx = [], X = V3(), Y = V3(), up = V3(0, 1, 0);
  for (const [c, n, k, roll, shade = 1] of list) {
    const dir = n.clone().normalize();
    X.crossVectors(Math.abs(dir.y) > 0.95 ? V3(1, 0, 0) : up, dir).normalize(); Y.crossVectors(dir, X);
    const cr = Math.cos(roll), sr = Math.sin(roll), x2 = X.clone().multiplyScalar(cr).addScaledVector(Y, sr), y2 = Y.clone().multiplyScalar(cr).addScaledVector(X, -sr), s = size * k * 0.5, o = pos.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = c.clone().addScaledVector(x2, u * s).addScaledVector(y2, v * s);
      pos.push(p.x, p.y, p.z); const q = n.clone().multiplyScalar(1).add(V3(x2.x * u * 0.35, x2.y * u * 0.35 + 0.15, x2.z * u * 0.35)).normalize(); nor.push(q.x, q.y, q.z); uv.push((u + 1) / 2, (v + 1) / 2); col.push(shade, shade, shade);
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
// Every tree returns { wood, leaves, far, farWood, r (trunk size) }
export function growTree(kind, seed, size = 1) {
  const R = seeded(seed), wood = [], cards = [], far = [];
  const branch = (from, dir, len, r0, r1, bend = 0.25, sides = 6, n = 4) => {
    const pts = [from.clone()], rad = [r0], d = dir.clone().normalize();
    for (let i = 1; i <= n; i++) { d.x += R(-bend, bend); d.z += R(-bend, bend); d.y += R(-bend * 0.3, bend * 0.5); d.normalize(); pts.push(pts[i - 1].clone().addScaledVector(d, len / n)); rad.push(lerp(r0, r1, i / n)); }
    wood.push(tube(pts, rad, sides)); return pts;
  };
  const blob = (c, r, n, k = 1, flat = 0.8) => {           // a puffy ball of leaf cards
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + R(0.5), q = Math.sqrt(1 - y * y), d = V3(Math.cos(a) * q, y, Math.sin(a) * q), rr = r * R(0.55, 1);
      cards.push([c.clone().add(V3(d.x * rr, d.y * rr * flat, d.z * rr)), d.clone().add(V3(0, 0.25, 0)), k * R(0.85, 1.2), R(TAU), 0.62 + 0.38 * smooth(-0.8, 0.7, d.y) * smooth(0.4, 0.95, rr / r)]);
    }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI + R(0.4); far.push([c.clone(), V3(Math.cos(a), 0.1, Math.sin(a)), r * 2.35 / 1.7, 0, 0.85]); }
    far.push([c.clone().add(V3(0, r * 0.25, 0)), V3(0.1, 1, 0.05), r * 2.2 / 1.7, R(TAU), 1]);
  };
  let H, r, leafSize = 1.7;
  if (kind === "pine") {
    H = R(11, 17) * size; r = 0.2 + H * 0.017; leafSize = 1;
    wood.push(tube([V3(0, -0.4, 0), V3(R(-0.1, 0.1), H * 0.5, R(-0.1, 0.1)), V3(0, H, 0)], [r, r * 0.55, 0.02], 8));
    const rows = Math.round(H * 1.15);
    for (let i = 0; i < rows; i++) {
      const t = i / rows, y = lerp(H * 0.14, H * 0.97, t), reach = lerp(H * 0.25, 0.35, Math.pow(t, 0.85)), n = Math.round(lerp(8, 4, t)), a0 = R(TAU);
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / n) * TAU + R(-0.25, 0.25), L = reach * R(0.82, 1.12), dx = Math.cos(a), dz = Math.sin(a), droop = 0.16 + 0.3 * (1 - t);
        cards.push([V3(dx * L * 0.52, y - L * droop * 0.5, dz * L * 0.52), V3(dx * droop, 1, dz * droop), L * 1.12, Math.atan2(dx, dz) * 0 + 0, 0.55 + 0.45 * t, a]);
      }
    }
    for (let i = 0; i < 2; i++) far.push([V3(0, H * 0.53, 0), V3(i ? 1 : 0, 0, i ? 0 : 1), 1, 0, 0.8, 0, H * 0.56, H * 0.94]);
  } else if (kind === "palm") {
    H = R(6, 9) * size; r = 0.2; leafSize = 1;
    const lean = R(0.6, 2), a = R(TAU), pts = [], rad = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V3(Math.cos(a) * lean * t * t, H * t - 0.3, Math.sin(a) * lean * t * t)); rad.push(lerp(0.27, 0.15, t) + (i === 0 ? 0.1 : 0)); }
    wood.push(tube(pts, rad, 9)); const top = pts[8];
    for (let i = 0; i < 15; i++) cards.push([top, V3(0, 1, 0), R(0.9, 1.15), i, i < 9 ? 1 : 0.75, (i / 15) * TAU * 2 + R(0.3), i < 9 ? 0.5 : -0.25]);
  } else {
    const big = kind === "oak" ? 1 : kind === "willow" ? 1.05 : kind === "birch" ? 0.85 : 0.55;
    H = R(7.5, 10.5) * big * size * (kind === "birch" ? 1.25 : 1); r = (kind === "birch" ? 0.16 : 0.34) * (0.7 + 0.3 * size) * (kind === "apple" ? 0.7 : 1);
    const split = H * (kind === "birch" ? 0.5 : kind === "apple" ? 0.28 : 0.34);
    const trunk = branch(V3(0, -0.4, 0), V3(R(-0.1, 0.1), 1, R(-0.1, 0.1)), split + 0.4, r * 1.25, r * 0.8, 0.08, 9, 5), fork = trunk[trunk.length - 1];
    // roots flare out at the bottom
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + R(0.5); wood.push(tube([V3(Math.cos(a) * r * 0.5, 0.55, Math.sin(a) * r * 0.5), V3(Math.cos(a) * r * 1.4, 0.1, Math.sin(a) * r * 1.4), V3(Math.cos(a) * r * 2.6, -0.25, Math.sin(a) * r * 2.6)], [r * 0.45, r * 0.38, 0.03], 5)); }
    const n = kind === "birch" ? 7 : kind === "apple" ? 5 : 7;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = i * 2.4 + R(0.5), up = kind === "birch" ? R(0.9, 1.6) : R(0.45, 1.1), L = (H - split) * R(0.55, 0.8) * (i === 0 ? 1 : 0.9);
      const from = kind === "birch" ? trunk[2].clone().lerp(fork, 0.3 + t * 0.7) : fork.clone().add(V3(0, -R(0.5) * r, 0));
      const pts = branch(from, i === 0 ? V3(0, 1, 0) : V3(Math.cos(a), up, Math.sin(a)), L, r * 0.52, 0.04, 0.22, 6, 4), end = pts[4], br = (H - split) * (kind === "birch" ? 0.23 : kind === "apple" ? 0.34 : 0.3) * R(0.9, 1.2);
      if (kind === "willow") {
        blob(end, br * 0.9, 12, 0.95, 0.6);
        for (let k = 0; k < 9; k++) { const b = (k / 9) * TAU + R(0.4), q = br * R(0.75, 1.35), drop = R(1, 1.5) * H * 0.26; cards.push([V3(end.x + Math.cos(b) * q, end.y - drop * 0.42, end.z + Math.sin(b) * q), V3(Math.cos(b), 0, Math.sin(b)), 1, 0, 0.85, 0, drop, 1.9]); }
      } else { blob(end, br, kind === "apple" ? 16 : 19, 1, 0.82); blob(pts[3], br * 0.72, 8, 0.9); }
    }
    if (kind !== "willow") blob(V3(fork.x, lerp(split, H, 0.55), fork.z), (H - split) * 0.34, 12);
  }
  // turn the lists into shapes
  let leaves, farG;
  if (kind === "palm") {
    // palm fronds are long and droop at the end
    const parts = cards.map(([c, , k, , shade, a, lift]) => {
      const g = new THREE.PlaneGeometry(1, 1, 6, 2), p = g.attributes.position, L = 3.7 * k * size, cs = Math.cos(a), sn = Math.sin(a), col = [];
      for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, w = p.getY(i) * 1.15, x = t * L * (1 - 0.1 * t), y = lift * L * t * 0.8 - t * t * L * 0.62 - Math.abs(w) * 0.35; p.setXYZ(i, c.x + cs * x - sn * w, c.y + y, c.z + sn * x + cs * w); col.push(shade, shade, shade); }
      g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) { if (nn.getY(i) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); } g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g;
    });
    leaves = merge(parts); farG = merge(parts.filter((_, i) => i % 2 === 0));
    const nuts = [0, 1, 2].map((i) => new THREE.SphereGeometry(0.13, 8, 6).translate(Math.cos(i * 2.1) * 0.2, H - 0.45, Math.sin(i * 2.1) * 0.2)); void nuts;
  } else if (kind === "pine") {
    const fan = (c, n, L, shade, a) => {     // a flat branch that points away from the trunk
      const g = new THREE.PlaneGeometry(L, L, 1, 1), p = g.attributes.position, cs = Math.cos(a), sn = Math.sin(a), tilt = Math.hypot(n.x, n.z), col = [], nor = [];
      for (let i = 0; i < 4; i++) { const u = p.getX(i), v = p.getY(i); p.setXYZ(i, c.x + cs * v - sn * u, c.y - v * tilt, c.z + sn * v + cs * u); col.push(shade, shade, shade); const q = V3(cs * 0.8 - sn * u / L, 0.75, sn * 0.8 + cs * u / L).normalize(); nor.push(q.x, q.y, q.z); }
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
    };
    leaves = merge(cards.map(([c, n, L, , shade, a]) => fan(c, n, L, shade, a)));
    const cone = (rings) => { const ps = []; for (let i = 0; i < rings; i++) { const t = i / rings, y = lerp(H * 0.16, H * 0.86, t), rr = lerp(H * 0.25, 0.5, t), g = new THREE.ConeGeometry(rr, H * 0.3, 7, 1, true).translate(0, y + H * 0.07, 0), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 2, 0.15 + u.getY(k) * 0.6); paint(g, "#ffffff"); g.attributes.color.array.fill(0.62 + 0.3 * t); ps.push(g); } return merge(ps); };
    farG = cone(5);
  } else {
    const hang = cards.filter((c) => c[6]), puff = cards.filter((c) => !c[6]);
    const parts = [leafCards(puff, leafSize * (kind === "apple" ? 0.8 : kind === "birch" ? 0.85 : 1) * (0.65 + 0.35 * size))];
    for (const [c, n, , , shade, , h, w] of hang) { const g = new THREE.PlaneGeometry(w, h), p = g.attributes.position, a = Math.atan2(n.x, n.z), cs = Math.cos(a), sn = Math.sin(a), col = [], nor = []; for (let i = 0; i < 4; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, c.x + cs * x, c.y + y, c.z - sn * x); col.push(shade, shade, shade); nor.push(n.x * 0.8, 0.5, n.z * 0.8); } g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); parts.push(g); }
    leaves = merge(parts); farG = merge([leafCards(far, 1.7), ...parts.slice(1).filter((_, i) => i % 3 === 0)]);
  }
  const W = merge(wood), farW = tube([V3(0, -0.4, 0), V3(0, H * 0.55, 0)], [r, r * 0.5], 5);
  return { wood: W, leaves, far: farG, farWood: farW, r: r * 1.1, H };
}
export function leafMaterial(kind, tint = "#ffffff", real = null) {
  const t = real || tex(leafCanvas(kind), { repeat: kind === "pine" }); t.anisotropy = 4;
  const evergreen = kind === "pine" || kind === "palm";
  const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, color: tint });
  m.alphaToCoverage = true;      // soft leaf edges
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, uWind: shared.uWind, uSun: shared.uSun, uSnow: shared.uSnow, uSunGlow: shared.uSunGlow, uSunColor: shared.uSunColor, ...season });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime, uWind; varying vec3 vWp; varying float vTree; varying float vUp;")
      .replace("#include <begin_vertex>", /* glsl */`#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 tw = instanceMatrix[3].xyz;
      #else
        vec3 tw = vec3(modelMatrix[3]);
      #endif
      float hh = clamp(transformed.y * 0.09, 0.0, 1.3); vTree = fract(sin(dot(tw.xz, vec2(12.99, 78.23))) * 437.5);
      float wv = sin(uTime * 0.9 + tw.x * 0.06 + tw.z * 0.05) + 0.5 * sin(uTime * 1.7 + tw.x);
      transformed.xz += vec2(0.8, 0.5) * wv * hh * hh * 0.16 * uWind;
      transformed += 0.045 * uWind * vec3(sin(uTime * 2.6 + position.x * 3.0 + tw.x), sin(uTime * 3.1 + position.z * 3.0), cos(uTime * 2.3 + position.y * 3.0 + tw.z)) * (uv.y * 0.8 + 0.2);
      vUp = normal.y;`)
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n#ifdef USE_INSTANCING\nvWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFall, uBare, uBloom, uSnow, uSunGlow; uniform vec3 uSun, uSunColor; varying float vTree; varying vec3 vWp; varying float vUp;")
      .replace("#include <map_fragment>", /* glsl */`#include <map_fragment>
      { vec2 tx = vMapUv * 256.0; float mip = max(0.0, 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx))))); diffuseColor.a *= 1.0 + mip * 0.28; }
      { float close = smoothstep(2.6, 4.6, distance(vWp, cameraPosition)); if (close < 0.4 || fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.00584)))) > close) diffuseColor.a = 0.0; }      // leaves right in front of the camera fade away
      ${evergreen ? "" : `float turn = clamp(uFall * 1.5 - vTree * 0.5, 0.0, 1.0); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
      vec3 fallC = mix(vec3(1.0, 0.62, 0.1), vec3(0.95, 0.2, 0.06), fract(vTree * 7.3)); fallC = mix(fallC, vec3(0.75, 0.42, 0.16), step(0.72, fract(vTree * 3.1)));
      diffuseColor.rgb = mix(diffuseColor.rgb, fallC * lum * 3.1, turn);
      if (fract(sin(dot(floor(vMapUv * 9.0) + vTree, vec2(41.3, 289.1))) * 9731.7) < uBare) diffuseColor.a = 0.0;`}
      ${kind === "apple" ? "{ float bl = fract(sin(dot(floor(vMapUv * 22.0), vec2(12.98, 78.2))) * 437.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98, 0.84, 0.88), step(1.0 - uBloom * 0.55, bl)); }" : ""}
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.89, 0.95), uSnow * ${evergreen ? "0.75" : "0.5"} * smoothstep(0.1, 0.7, vUp + (diffuseColor.g - 0.25)));`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <emissivemap_fragment>", /* glsl */`
      { vec3 vd = normalize(vWp - cameraPosition); totalEmissiveRadiance += diffuseColor.rgb * uSunColor * pow(max(dot(vd, uSun), 0.0), 3.0) * 0.5 * uSunGlow * vColor.r; }`);
  };
  return m;
}
// Shadows have to know about the gaps between leaves too
function leafDepth(mat) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.42, side: THREE.DoubleSide }); return d; }

const solids = new Map();       // where trunks and boulders are, so you can't walk through them
const cellKey = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
export function addSolid(x, z, r) { const k = cellKey(x, z); if (!solids.has(k)) solids.set(k, []); solids.get(k).push([x, z, r]); }
export function trunkIn(x, z, w, d) {   // is there a trunk or a big rock inside this rectangle?
  for (const list of solids.values()) for (const [a, b, r] of list) if (Math.abs(a - x) < w / 2 + r && Math.abs(b - z) < d / 2 + r) return true; return false;
}
export function pushOut(p, rad) {     // slide the point p out of any trunks
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of solids.get(cellKey(p.x + i * 8, p.z + j * 8)) || []) {
    const dx = p.x - s[0], dz = p.z - s[1], d = Math.hypot(dx, dz), m = s[2] + rad; if (d < m && d > 0.001) { p.x = s[0] + (dx / d) * m; p.z = s[1] + (dz / d) * m; }
  }
}
const inYard = (x, z, pad) => Object.values(FARM_SPOTS).some((f) => Math.abs(x - f.x) < YARD_W / 2 + pad && Math.abs(z - f.z) < YARD_H / 2 + pad);
const nearSpot = (x, z, pad) => Object.values(SPOTS).some((s) => Math.hypot(x - s.x, z - s.z) < s.r + pad);

export function makeForest(scene, quality) {
  const KINDS = ["oak", "birch", "pine", "apple", "willow", "palm"], R = seeded(321), group = new THREE.Group(); group.name = "forest";
  const types = [], mats = {};
  for (const k of KINDS) {
    const bn = k === "apple" || k === "willow" ? "oak" : k, wood = new THREE.MeshStandardMaterial({ ...(photoOf(bn === "oak" ? "bark" : bn) || ((bc) => ({ map: tex(bc), normalMap: normalTex(bc, 2.5) }))(barkCanvas(bn))), roughness: 0.95 });      // a photo of real bark (birch bark is painted)
    const leaf = leafMaterial(k); mats[k] = { wood, leaf, depth: leafDepth(leaf) };
    for (let v = 0; v < (k === "oak" || k === "pine" ? 3 : 2); v++) types.push({ kind: k, ...growTree(k, 100 + types.length * 17), spots: [] });
  }
  const of = (k) => types.filter((t) => t.kind === k), put = (k, x, z, s = R(0.8, 1.2), solid = true) => {
    const list = of(k), t = list[Math.floor(R(list.length))], n = normalAt(x, z);
    const m = new THREE.Matrix4().compose(V3(x, heightAt(x, z), z), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(n.x * 0.15, 1, n.z * 0.15).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), R(TAU))), V3(s, s * R(0.92, 1.12), s));
    const shade = R(0.78, 1.08), warm = R(-0.07, 0.09);
    t.spots.push({ m, x, z, y: heightAt(x, z), c: new THREE.Color(shade + warm, shade, shade - warm * 0.5) });
    if (solid) addSolid(x, z, t.r * s);
  };
  // scatter: try lots of spots, keep the ones that suit a tree
  const used = new Map(), free = (x, z, d) => { const c = 6; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of used.get(Math.floor(x / c) + i + "," + (Math.floor(z / c) + j)) || []) if (Math.hypot(p[0] - x, p[1] - z) < d) return false; const k = Math.floor(x / c) + "," + Math.floor(z / c); if (!used.has(k)) used.set(k, []); used.get(k).push([x, z]); return true; };
  for (let i = 0; i < 15000; i++) {
    const x = R(-HALF + 6, HALF - 6), z = R(-HALF + 6, HALF - 6), h = heightAt(x, z), f = forestAt(x, z);
    if (h < waterAt(x, z) + 0.35 || normalAt(x, z).y < 0.8 || h > 78) continue;
    if (inYard(x, z, 4.5) || nearSpot(x, z, 1) || pathAt(x, z).d < 3) continue;
    const sand = maskAt(x, z, 1);
    if (sand > 0.4) { if (h < 4.5 && h > 0.9 && R() < 0.1 && free(x, z, 6)) put("palm", x, z); continue; }
    if (R() > f * 0.95 + 0.012) continue;
    if (!free(x, z, f > 0.3 ? 3.5 : 6)) continue;
    const high = smooth(24, 46, h), woods = Math.hypot(x + 150, z + 125) < 100;
    if (R() < high + (woods ? 0.34 : 0.08)) put("pine", x, z, R(0.75, 1.3));
    else if (R() < 0.26) put("birch", x, z); else put("oak", x, z, R(0.8, 1.3));
  }
  // willows by still water, and an orchard of apple trees up in the meadow
  for (let i = 0; i < 400; i++) { const a = R(TAU), k = R(1.25, 1.6), q = R() < 0.6 ? LAKE : POOLS.pond, x = q.x + Math.cos(a) * q.rx * k, z = q.z + Math.sin(a) * q.rz * k; if (heightAt(x, z) > waterAt(x, z) + 0.4 && !inYard(x, z, 2) && pathAt(x, z).d > 3 && free(x, z, 11)) put("willow", x, z, R(0.85, 1.1)); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const x = 146 + i * 7 + R(-0.7, 0.7), z = -116 + j * 7 + R(-0.7, 0.7); if (normalAt(x, z).y > 0.82) put("apple", x, z, R(0.9, 1.15)); }
  // each farm's own special tree
  const own = (f, fx, fz, k, s) => put(k, FARM_SPOTS[f].x + (fx - 0.5) * YARD_W, FARM_SPOTS[f].z + (fz - 0.5) * YARD_H, s);
  own("backyard", 0.93, 0.08, "oak", 1.25); own("pond", 0.95, 0.06, "willow", 1.05); own("meadow", 0.92, 0.1, "apple", 1.35); own("lagoon", 0.94, 0.2, "palm", 1); own("lagoon", 0.36, 0.05, "palm", 1.1); own("lagoon", 0.9, 0.93, "palm", 0.9);

  const NEAR = quality.treeNear, meshes = [];
  for (const t of types) {
    const M = mats[t.kind], n = Math.max(1, t.spots.length), mk = (g, m, shadow) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.castShadow = shadow; q.receiveShadow = true; q.frustumCulled = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(q); return q; };
    t.nearW = mk(t.wood, M.wood, true); t.nearL = mk(t.leaves, M.leaf, false);
    // Leaf shadows are slow to draw, so the shadow comes from the simple far-away tree. This copy only exists for shadows.
    t.shade = mk(t.far, M.leaf, true); t.shade.instanceMatrix = t.nearL.instanceMatrix; t.shade.customDepthMaterial = M.depth; t.shade.onBeforeShadow = () => { t.shade.count = t.nearL.count; }; t.shade.onBeforeRender = () => { t.shade.count = 0; }; t.farW = mk(t.farWood, M.wood, false); t.farL = mk(t.far, M.leaf, false);
    for (const q of [t.nearL, t.farL]) q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    meshes.push(t);
  }
  scene.add(group);
  const last = V3(1e9, 0, 0); let lastYaw = 9;
  // Every time you've walked a few steps, pick which trees get the detailed version
  group.update = (cam, yaw, force) => {
    const turned = Math.abs(Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)));
    if (!force && Math.hypot(cam.x - last.x, cam.z - last.z) < 4 && turned < 0.2) return;
    last.copy(cam); lastYaw = yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const t of meshes) {
      let a = 0, b = 0;
      for (const s of t.spots) {
        const dx = s.x - cam.x, dz = s.z - cam.z, d = Math.hypot(dx, dz), front = dx * fx + dz * fz;
        if (d > 26 && front < d * 0.3 - 8) continue;             // behind you: don't bother
        if (d < NEAR) { t.nearW.setMatrixAt(a, s.m); t.nearL.setMatrixAt(a, s.m); t.nearL.setColorAt(a++, s.c); }
        else if (d < quality.treeFar) { t.farW.setMatrixAt(b, s.m); t.farL.setMatrixAt(b, s.m); t.farL.setColorAt(b++, s.c); }
      }
      t.shade.visible = a > 0; for (const [q, n] of [[t.nearW, a], [t.nearL, a], [t.farW, b], [t.farL, b]]) { q.count = n; q.visible = n > 0; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; }
    }
  };
  group.types = types; group.mats = mats; group.total = types.reduce((n, t) => n + t.spots.length, 0);
  return group;
}

// ================================================================
//  SMALL THINGS: bushes, flowers, ferns, rocks, mushrooms, reeds, logs
// ================================================================
function petalCanvas() {      // four kinds of flowers on one picture
  const c = canvas(256), g = c.getContext("2d"), R = seeded(8);
  [["#ffffff", "#f2c33c", 13], ["#f4d23a", "#8a5a1c", 9], ["#8f6fd6", "#f5e3a0", 7], ["#e8536a", "#3a2330", 6]].forEach(([p, m, n], k) => {
    const x = 64 + (k % 2) * 128, y = 64 + Math.floor(k / 2) * 128;
    for (let i = 0; i < n; i++) { g.save(); g.translate(x, y); g.rotate((i / n) * TAU + R(0.2)); const gr = g.createLinearGradient(0, 0, 0, -56); gr.addColorStop(0, "rgba(70,40,60,.5)"); gr.addColorStop(0.35, p); g.fillStyle = p; g.beginPath(); g.ellipse(0, -33, 190 / n * 0.62, 27, 0, 0, TAU); g.fill(); g.fillStyle = gr; g.globalAlpha = 0.6; g.fill(); g.restore(); }
    g.fillStyle = m; g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill(); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,30,0,${R(0.3)})`; g.fillRect(x + R(-11, 11), y + R(-11, 11), 2, 2); }
  });
  return c;
}
export function rockGeometry(seed, detail = 2, flat = 0.72) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, R = seeded(seed), planes = Array.from({ length: 9 }, () => [V3(R(-1, 1), R(-0.6, 1), R(-1, 1)).normalize(), R(0.62, 0.92)]), v = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of planes) { const k = v.dot(n); if (k > d) v.addScaledVector(n, d - k); } p.setXYZ(i, v.x, v.y * flat, v.z); }
  g.computeVertexNormals(); return g;
}
export function makeSmallThings(scene, quality, mats) {
  const group = new THREE.Group(); group.name = "small"; const R = seeded(99), kinds = [];
  const add = (geo, mat, { shadow = false, max = 60, color = false } = {}) => { const k = { geo, mat, shadow, max: max * quality.small, spots: [], color }; kinds.push(k); return k; };
  const put = (k, x, z, s, sink = 0, tilt = 0.5, sy = 1) => { const n = normalAt(x, z), y = heightAt(x, z) - sink; k.spots.push({ x, z, m: new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(n.x * tilt, 1, n.z * tilt).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), R(TAU))), V3(s, s * sy, s)), c: new THREE.Color().setScalar(R(0.75, 1.1)) }); };
  // flowers: a stem and a tilted flower head
  const ft = tex(petalCanvas(), { repeat: false }), flowerMat = new THREE.MeshLambertMaterial({ map: ft, alphaTest: 0.4, side: THREE.DoubleSide });
  const stemMat = new THREE.MeshLambertMaterial({ color: "#4e7a2c", side: THREE.DoubleSide });
  const flowers = [0, 1, 2, 3].map((k) => {
    const heads = [], stems = [];
    for (let i = 0; i < 5; i++) { const a = R(TAU), r = R(0.05, 0.32), h = R(0.24, 0.46), x = Math.cos(a) * r, z = Math.sin(a) * r, s = R(0.07, 0.11), g = new THREE.PlaneGeometry(s, s), u = g.attributes.uv; for (let q = 0; q < 4; q++) u.setXY(q, (k % 2) * 0.5 + u.getX(q) * 0.5, (k < 2 ? 0.5 : 0) + u.getY(q) * 0.5); g.rotateX(-Math.PI / 2 + R(0.2, 0.8)).rotateY(R(TAU)).translate(x, h, z); for (let q = 0; q < 4; q++) g.attributes.normal.setXYZ(q, 0, 1, 0); heads.push(g); stems.push(new THREE.PlaneGeometry(0.012, h).rotateY(R(TAU)).translate(x, h / 2, z)); for (let q = 0; q < 4; q++) stems[i].attributes.normal.setXYZ(q, 0, 1, 0); }
    const noFlip = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); }; }; noFlip(flowerMat); noFlip(stemMat);
    const a = add(merge(heads), flowerMat, { max: 48 }), b = add(merge(stems), stemMat, { max: 30 }); b.spots = a.spots; return a;
  });
  // bushes: the same leaf cards as trees, but low and round
  const bushLeaf = leafMaterial("bush"); mats.bush = bushLeaf;
  const bushes = [0, 1].map((v) => { const list = []; for (let i = 0; i < 34; i++) { const y = R(0.05, 1), a = R(TAU), q = Math.sqrt(1 - y * y * 0.8), d = V3(Math.cos(a) * q, y, Math.sin(a) * q); list.push([d.clone().multiplyScalar(R(0.45, 0.72)).multiply(V3(1, 0.85, 1)), d.clone().add(V3(0, 0.3, 0)), R(0.7, 1), R(TAU), 0.5 + 0.5 * y]); } return add(leafCards(list, 0.9 + v * 0.1), bushLeaf, { shadow: true, max: 95, color: true }); });
  // ferns
  const fernLeaf = leafMaterial("palm", "#8fbf6a"), fern = (() => { const ps = []; for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(1, 0.34, 4, 1), p = g.attributes.position, a = (i / 9) * TAU + R(0.3), cs = Math.cos(a), sn = Math.sin(a), L = R(0.55, 0.8); for (let k = 0; k < p.count; k++) { const t = p.getX(k) + 0.5, w = p.getY(k); p.setXYZ(k, cs * t * L - sn * w, Math.sin(t * 2.3) * L * 0.55, sn * t * L + cs * w); } paint(g, "#ffffff"); g.computeVertexNormals(); const nn = g.attributes.normal; for (let k = 0; k < nn.count; k++) nn.setXYZ(k, cs * 0.3, 0.9, sn * 0.3); ps.push(g); } return add(merge(ps), fernLeaf, { max: 45 }); })();
  // rocks
  const rc = plainNoiseCanvas("#8d8a83", 0.35, 5), real = scansOf("rock"), rockMat = real.length ? threeSides(new THREE.MeshStandardMaterial({ ...photoOf("boulder"), color: "#c9c2b6", roughness: 0.95 }), 0.5, 0.75) : new THREE.MeshStandardMaterial({ map: tex(rc), normalMap: normalTex(rc, 1.5), roughness: 0.9 }); mats.rock = rockMat;
  const rocks = (real.length ? [...real, ...scansOf("boulder")] : [1, 2, 3].map((s) => rockGeometry(s * 7))).map((g) => add(g, rockMat, { shadow: true, max: 130, color: true }));
  const stumps = scansOf("stump").map((g) => add(g, threeSides(new THREE.MeshStandardMaterial({ ...photoOf("bark"), roughness: 1 }), 1.1, 0.6), { shadow: true, max: 80 }));
  // Scanned ferns. They have lots of triangles, so they are only used close to you. Farther away you see the simple fern.
  const leafy = (kind, tint, o) => { const t = cardOf(kind, false); if (!t) return []; const m = leafMaterial("palm", tint, t); return scansOf(kind).map((g) => { paint(g, "#ffffff"); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const v = V3(n.getX(i) * 0.5, Math.abs(n.getY(i)) * 0.5 + 0.7, n.getZ(i) * 0.5).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return add(g, m, o); }); };
  const NEAR = 15, ferns = leafy("fern", "#d8f0b8", { max: NEAR }); if (ferns.length) { fern.min = NEAR * quality.small; fern.spots.push = function (s) { ferns[this.length % ferns.length].spots.push(s); return Array.prototype.push.call(this, s); }; }
  // mushrooms
  const cap = new THREE.SphereGeometry(0.11, 10, 6, 0, TAU, 0, Math.PI * 0.55).scale(1, 0.75, 1).translate(0, 0.13, 0), stalk = new THREE.CylinderGeometry(0.028, 0.042, 0.16, 7).translate(0, 0.07, 0), dots = [0, 1, 2, 3, 4].map((i) => new THREE.SphereGeometry(0.016, 5, 4).translate(Math.cos(i * 1.3) * 0.066, 0.187 - (i % 2) * 0.014, Math.sin(i * 1.3) * 0.066));
  const shroom = add(merge([paint(cap, "#b8341f"), paint(stalk, "#e9dfc8"), ...dots.map((d) => paint(d, "#fff6e6"))].map((g) => g.index ? g : g)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), { max: 30 });
  // reeds and cattails
  const reedG = []; for (let i = 0; i < 16; i++) { const a = R(TAU), r = R(0.05, 0.4), h = R(0.9, 1.7), x = Math.cos(a) * r, z = Math.sin(a) * r, g = new THREE.PlaneGeometry(0.035, h, 1, 3).translate(0, h / 2, 0), p = g.attributes.position, l = R(-0.25, 0.25); for (let k = 0; k < p.count; k++) { const t = p.getY(k) / h; p.setX(k, p.getX(k) * (1 - t * 0.8) + l * t * t); } g.rotateY(R(TAU)).translate(x, 0, z); reedG.push(paint(g, i % 3 ? "#6f8a3a" : "#93a04c")); if (i % 4 === 0) reedG.push(paint(new THREE.CapsuleGeometry(0.032, 0.15, 3, 6).translate(x, h * 0.96, z), "#5b3a1e")); }
  const reeds = add(merge(reedG), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { max: 80 });
  // fallen logs
  const logs = add(tube([V3(-1.5, 0.2, 0), V3(-0.4, 0.24, 0.05), V3(0.6, 0.22, -0.04), V3(1.5, 0.2, 0.03)], [0.26, 0.24, 0.22, 0.17], 9), mats.oak.wood, { shadow: true, max: 90 });

  const ok = (x, z, pad = 1) => heightAt(x, z) > waterAt(x, z) + 0.15 && !inYard(x, z, pad) && !nearSpot(x, z, -4) && pathAt(x, z).d > 1.6;
  for (let i = 0; i < 9000; i++) {
    const x = R(-HALF + 5, HALF - 5), z = R(-HALF + 5, HALF - 5); if (!ok(x, z)) continue;
    const f = maskAt(x, z, 2), gr = maskAt(x, z, 3), ny = normalAt(x, z).y, h = heightAt(x, z), dMeadow = Math.hypot(x - 112, z + 92);
    if (gr > 0.6 && f < 0.3 && R() < 0.5 + 0.5 * smooth(90, 40, dMeadow)) { const k = Math.floor(R(4)); for (let q = 0; q < 3 + 4 * smooth(100, 50, dMeadow); q++) { const a = x + R(-3, 3), b = z + R(-3, 3); if (ok(a, b)) put(flowers[k], a, b, R(0.8, 1.25)); } }
    else if (f > 0.25 && ny > 0.8) { const q = R(); if (stumps.length && R() < 0.03) put(stumps[0], x + 2, z, R(0.5, 0.85), 0.12, 0.8); if (q < 0.5) put(fern, x, z, R(0.9, 1.7)); else if (q < 0.66) { for (let m = 0; m < 4; m++) put(shroom, x + R(-0.5, 0.5), z + R(-0.5, 0.5), R(0.6, 1.5)); } else if (q < 0.72) put(logs, x, z, R(0.8, 1.3), 0.05, 0.9); else if (q < 0.85) put(bushes[i % 2], x, z, R(0.7, 1.4), 0.1); }
    else if (R() < 0.1 && gr > 0.3) put(bushes[i % 2], x, z, R(0.7, 1.5), 0.1);
    if (R() < 0.05 + smooth(0.95, 0.8, ny) * 0.35) { const s = R() < 0.12 ? R(1.2, 2.6) : R(0.2, 0.8); put(rocks[i % rocks.length], x, z, s, s * 0.25, 1, R(0.7, 1.2)); if (s > 0.9) addSolid(x, z, s * 0.85); }
    void h;
  }
  // around each farm's fence, and along the water
  for (const f of Object.values(FARM_SPOTS)) for (let i = 0; i < 70; i++) { const a = R(TAU), x = f.x + clamp(Math.cos(a) * 1.6, -1, 1) * (YARD_W / 2 + R(1, 4)), z = f.z + clamp(Math.sin(a) * 1.6, -1, 1) * (YARD_H / 2 + R(1, 4)); if (pathAt(x, z).d > 3 && maskAt(x, z, 3) > 0.4) put(R() < 0.35 ? bushes[i % 2] : flowers[i % 4], x, z, R(0.7, 1.15), 0.03); }
  for (let i = 0; i < 260; i++) { const a = R(TAU), q = i % 3 ? LAKE : POOLS.pond, k = R(1.0, 1.09), x = q.x + Math.cos(a) * q.rx * k, z = q.z + Math.sin(a) * q.rz * k; if (Math.abs(heightAt(x, z) - q.y) < 0.4 && Math.sin(a * 3 + q.x) > -0.2) put(reeds, x, z, R(0.7, 1.15)); }
  for (const k of kinds) { k.mesh = new THREE.InstancedMesh(k.geo, k.mat, Math.max(1, k.spots.length)); k.mesh.count = 0; k.mesh.castShadow = k.shadow; k.mesh.receiveShadow = true; k.mesh.frustumCulled = false; if (k.color) k.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, k.spots.length) * 3).fill(1), 3); group.add(k.mesh); }
  scene.add(group);
  const last = V3(1e9, 0, 0);
  group.update = (cam, force) => {
    if (!force && Math.hypot(cam.x - last.x, cam.z - last.z) < 5) return; last.copy(cam);
    for (const k of kinds) { let n = 0; for (const s of k.spots) { const dx = s.x - cam.x, dz = s.z - cam.z; if (dx * dx + dz * dz < k.max * k.max && !(k.min && dx * dx + dz * dz < k.min * k.min) && !isClear(s.x, s.z)) { k.mesh.setMatrixAt(n, s.m); if (k.color) k.mesh.setColorAt(n, s.c); n++; } } k.mesh.count = n; k.mesh.visible = n > 0; k.mesh.instanceMatrix.needsUpdate = true; if (k.color) k.mesh.instanceColor.needsUpdate = true; }
  };
  group.kinds = kinds;
  return group;
}
export const QUALITY = {
  low:  { grass: 9000, grassR: 17, treeNear: 30, treeFar: 260, small: 0.7, shadow: 1024, dpr: 1.25, shadowR: 24, shade: true, beams: false },
  mid:  { grass: 22000, grassR: 24, treeNear: 48, treeFar: 420, small: 1, shadow: 2048, dpr: 1.5, shadowR: 34, shade: true, beams: true },
  high: { grass: 42000, grassR: 31, treeNear: 75, treeFar: 700, small: 1.35, shadow: 2048, dpr: 2, shadowR: 44, shade: true, beams: true },
};
