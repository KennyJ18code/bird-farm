/*
  ================================================================
   birds.js — FEATHERS, BONES AND MOVEMENT
  ================================================================
   - featherMaterial(): the shader that draws every single feather
   - makeRig():  puts a bird together: shape + paint + bones
   - pose():     bends the bones so the bird walks, pecks, flaps and sleeps
*/
import * as THREE from "../lib/three.module.js";
import { clamp, lerp, smooth, damp, TAU } from "./world.js";
import { buildShape, buildShow, B } from "./birdshape.js";
import { painter } from "./birdpaint.js";
import { shared } from "./land.js";

// ================================================================
//  THE FEATHER SHADER
// ================================================================
const FEATHER_GLSL = /* glsl */`
varying vec4 vF; varying vec3 vC2; varying vec4 vP1, vP2, vSh;
uniform float uTime; uniform vec3 uSun, uSunColor; uniform float uSunGlow;
float hash1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
float gBump; vec2 gTilt; float gRough; float gEdge;
// What pattern is drawn on ONE feather? x: -1 to 1 across, y: 0 (root) to 1 (tip)
vec3 featherColor(vec2 q, float id, vec3 c1, vec3 c2, float fade, bool single){
  float tipR = length(vec2(q.x, max(0.0, (q.y - 0.55) / 0.45)));            // 0 in the middle, 1 at the edge
  float aa = 0.06 + (1.0 - fade) * 0.5; vec3 c = c1;
  c *= 0.9 + 0.2 * hash1(id + 3.1);                                          // no two feathers are quite the same
  float bars = single ? 5.0 : 2.0;
  float m = vP1.x * smoothstep(0.5 - aa * 2.0, 0.5 + aa * 2.0, 0.5 + 0.5 * sin(q.y * 6.2832 * bars + q.x * q.x * 1.2));
  m = max(m, vP1.y * smoothstep(0.7 - aa, 0.7 + aa, tipR) * step(0.15, q.y));
  float ring = tipR * 2.6; m = max(m, vP1.z * smoothstep(0.35, 0.6, abs(fract(ring) * 2.0 - 1.0)) * step(0.5, ring));
  m = max(m, vP1.w * (single ? smoothstep(0.8, 0.85, q.y) * (1.0 - 0.0 * q.x) : smoothstep(0.5, 0.38, length((q - vec2(0.0, 0.8)) * vec2(0.75, 1.0) * 1.35))));
  m = max(m, vP2.x * step(0.62, hash1(id * 1.7 + 0.3)) * smoothstep(0.52, 0.7, q.y));
  vec2 g = vec2(q.x * 1.5 + 0.5, q.y * 3.0); g.x += 0.5 * mod(floor(g.y), 2.0); m = max(m, vP2.y * smoothstep(0.34, 0.2, length(fract(g) - 0.5)) * step(0.3, q.y));
  m = max(m, vP2.z * smoothstep(0.52, 0.3, abs(q.x)) * smoothstep(0.98, 0.8, q.y));
  m = max(m, vP2.w * step(0.55, hash1(id * 2.3)) * smoothstep(0.2, 0.0, abs(hash1(id + 0.7) - 0.5) - 0.3) * smoothstep(0.9, 0.3, tipR + 0.4 * sin(q.x * 9.0 + id * 40.0)));
  c = mix(c, c2, m);
  // barbs: the tiny hairs along a feather, and the stiff shaft in the middle
  float barb = sin((q.y * 26.0 - abs(q.x) * 9.0) * (single ? 3.2 : 1.0)); c *= 1.0 + 0.09 * barb * fade * (0.6 + 0.4 * sin(q.x * 40.0 + id)); c *= 1.0 + 0.1 * smoothstep(0.1, 0.0, abs(q.x)) * fade * step(0.02, dot(c, vec3(0.33)));
  c *= mix(1.0, 0.8 + 0.24 * smoothstep(0.0, 0.62, q.y), fade * (single ? 0.35 : 0.9));                // tucked under the feather above
  gTilt = vec2(q.x * 0.5, -0.16 + 0.5 * smoothstep(0.7, 1.05, tipR)) * fade; gTilt.y += barb * 0.05 * fade; gEdge = tipR;
  return c;
}
vec3 plumage(vec2 f, vec3 c1, vec3 c2){           // rows and rows of overlapping feathers, like roof tiles
  vec2 w = fwidth(f); float fade = 1.0 - smoothstep(0.22, 0.75, max(w.x, w.y));
  float r0 = floor(f.y); vec3 c = c1;
  for (int k = 2; k >= 0; k--) {                  // the feather closest to the head lies on top
    float r = r0 - float(k); float cx = f.x + 0.5 * mod(r, 2.0); float ix = floor(cx); vec2 q = vec2((cx - ix) * 2.0 - 1.0, (f.y - r) / 2.45);
    float half_ = q.y > 0.55 ? sqrt(max(0.0, 1.0 - pow((q.y - 0.55) / 0.45, 2.0))) * 1.12 : 1.12;
    if (abs(q.x) < half_ && q.y < 1.0 || k == 0) { float id = ix * 17.13 + r * 5.77; return featherColor(q, id, c1, c2, fade, false); }
  }
  return c;
}`;
export const birdUniforms = { uTime: shared.uTime, uSun: shared.uSun, uSunColor: shared.uSunColor, uSunGlow: shared.uSunGlow };
export function featherMaterial(show) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide, vertexColors: true });
  m.userData.uFan = { value: 0 }; m.userData.uShake = { value: 0 }; m.userData.uWet = { value: 0 };
  m.customProgramCacheKey = () => (show ? "birdshow" : "bird");
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, birdUniforms, { uFan: m.userData.uFan, uShake: m.userData.uShake, uWet: m.userData.uWet });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 aF, aP1, aP2, aSh; attribute vec3 aC2; varying vec4 vF; varying vec3 vC2; varying vec4 vP1, vP2, vSh; uniform float uTime, uFan, uShake; ${show ? "attribute vec3 aFold, aFoldN;" : ""}`)
      .replace("#include <color_vertex>", "vColor = vec4(1.0); vColor.rgb = pow(color, vec3(2.2)); vC2 = pow(aC2, vec3(2.2)); vF = aF; vP1 = aP1; vP2 = aP2; vSh = vec4(pow(aSh.rgb, vec3(2.2)), aSh.a);");
    if (show) s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", "float fan = smoothstep(0.0, 1.0, uFan); vec3 objectNormal = normalize(mix(aFoldN, normal, fan) + 0.0001);")
      .replace("#include <begin_vertex>", "vec3 transformed = mix(aFold, position, fan); transformed.x += sin(uTime * 42.0 + aF.w * 40.0) * 0.012 * uShake * aF.y * fan; transformed.z += sin(uTime * 1.3 + aF.w * 9.0) * 0.01 * aF.y;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + FEATHER_GLSL + "\nuniform float uWet;")
      .replace("#include <color_fragment>", /* glsl */`
      float mode = floor(vF.z + 0.5); vec3 base = vColor.rgb, sheen = vec3(0.0); float sheenA = vSh.a; gTilt = vec2(0.0); gRough = 0.72; gEdge = 0.0;
      if (mode < 0.5) { base = plumage(vF.xy, base, vC2); }
      else if (mode < 1.5) { base = featherColor(vF.xy, vF.w * 37.0, base, vC2, 1.0, true); }
      else if (mode < 2.5) { vec2 k = vF.xy * 13.0, kw = fwidth(k); k += 0.9 * vec2(sin(k.y * 0.61 + 1.3), sin(k.x * 0.53)); vec2 ki = floor(k), near = vec2(9.0); float kd = 9.0;      // little pebbles, all different
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 c = ki + vec2(float(i), float(j)); c += vec2(hash1(c.x * 1.7 + c.y * 9.3), hash1(c.x * 7.1 + c.y * 2.9 + 4.0)); vec2 e = k - c; float q = dot(e, e); if (q < kd) { kd = q; near = e; } }
        float kf = 1.0 - smoothstep(0.35, 0.9, max(kw.x, kw.y)); base *= mix(0.95, 1.03 - 0.17 * smoothstep(0.1, 0.7, kd), kf); gTilt = near * 0.17 * kf; gRough = 0.5; }
      else if (mode < 3.5) { vec2 g = vec2(vF.x, vF.y * 2.6); float r = fract(g.y), e = smoothstep(0.0, 0.16, r) * smoothstep(0.0, 0.1, abs(fract(g.x + 0.5 * mod(floor(g.y), 2.0)) - 0.5)); base *= 0.62 + 0.45 * e; gTilt = vec2(0.0, (r - 0.5) * 0.7); gRough = 0.55; }
      else if (mode < 4.5) { base *= 0.94 + 0.08 * sin(vF.y * 30.0 + sin(vF.x * 4.0)); gRough = 0.34; }
      else if (mode < 5.5) { float r = length(vF.xy); base = mix(base * (0.7 + 0.6 * r), vec3(0.008), smoothstep(0.56, 0.5, r)); base = mix(base, vec3(0.01), smoothstep(0.84, 0.95, r)); gRough = 0.06; }
      else if (mode < 6.5) {                            // a peacock feather with its shimmering eye
        vec2 q = vF.xy; vec3 c0 = base; float barb = sin(q.y * 190.0 - abs(q.x) * 30.0); base = c0 * (0.75 + 0.3 * barb); base = mix(base, c0 * 0.35, smoothstep(0.09, 0.03, abs(q.x)));
        vec2 e = (q - vec2(0.0, 0.84)) * vec2(1.0, 7.2); float r = length(e), r2 = length(e - vec2(0.0, 0.14)); vec3 mid = vSh.rgb, core = pow(vP1.rgb, vec3(2.2));
        base = mix(base, c0 * 1.5 + 0.02, smoothstep(1.06, 0.98, r)); base = mix(base, vC2 * 1.15, smoothstep(0.84, 0.76, r)); base = mix(base, mid * 1.25, smoothstep(0.58, 0.52, r)); base = mix(base, core, smoothstep(0.36, 0.31, r2 + 0.16 * smoothstep(0.13, 0.0, abs(e.x)) * step(0.0, e.y)));
        if (q.y > 0.82 && length(vec2(q.x, (q.y - 0.82) / 0.18)) > 1.0) discard;
        if (q.y < 0.72 && abs(q.x) > 0.3 + 0.7 * abs(sin(q.y * 70.0))) discard; sheenA = 0.45; gRough = 0.4;
      }
      else { vec2 dp = vec2(vF.x * 9.0, vF.y * 2.2 + sin(vF.x * 5.0)); float ix = floor(dp.x), h = hash1(ix * 1.3 + floor(dp.y + hash1(ix)) * 7.1), s2 = sin(dp.x * 6.2832), df = 1.0 - smoothstep(0.2, 0.7, fwidth(dp.x)); base *= 1.0 + ((h - 0.5) * 0.2 + s2 * 0.07) * df; gTilt = vec2(s2 * 0.35, (fract(dp.y + hash1(ix)) - 0.5) * 0.3) * df; gRough = 0.95; }
      base = mix(vec3(dot(base, vec3(0.3, 0.59, 0.11))), base, 0.84) * mix(1.0, 0.86, smoothstep(0.1, 0.5, base.r - base.b));      // (real feathers aren't as bright as paint)
      base *= 1.0 - 0.3 * uWet; gRough *= 1.0 - 0.45 * uWet;
      diffuseColor.rgb = base;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); if (dot(normal, vViewPosition) < 0.0) normal = -normal; vec3 nonPerturbedNormal = normal;")
      .replace("#include <normal_fragment_maps>", /* glsl */`
      vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(vF.xy), duy = dFdy(vF.xy);
      vec3 p2 = cross(dpy, normal), p1 = cross(normal, dpx); vec3 TT = p2 * dux.x + p1 * duy.x, BB = p2 * dux.y + p1 * duy.y; float il = max(dot(TT, TT), dot(BB, BB));
      if (il > 0.0) { il = inversesqrt(il); normal = normalize(normal + (TT * gTilt.x + BB * gTilt.y) * il * 0.8); }
      { vec3 V = normalize(vViewPosition); float nv = abs(dot(normal, V)); vec3 Ls = normalize((viewMatrix * vec4(uSun, 0.0)).xyz); float h = pow(max(dot(normal, normalize(Ls + V)), 0.0), 7.0);
        if (mode < 1.5 && sheenA > 0.01) { vec3 irid = mix(vSh.rgb, vSh.brg, smoothstep(0.75, 0.2, nv) * 0.45); diffuseColor.rgb = mix(diffuseColor.rgb, irid * (0.35 + 1.1 * h), sheenA * (0.28 + 0.6 * h) * (0.5 + 0.5 * (1.0 - nv))); roughnessFactor = mix(roughnessFactor, 0.36, sheenA); } }`)
      .replace("#include <emissivemap_fragment>", `{ vec3 V = normalize(vViewPosition); float rim = pow(1.0 - abs(dot(normal, V)), 3.0); totalEmissiveRadiance += diffuseColor.rgb * uSunColor * rim * 0.28 * uSunGlow; }`);
  };
  return m;
}
export const birdMat = featherMaterial(false);

// ================================================================
//  PUTTING A BIRD TOGETHER
// ================================================================
const geoCache = new Map();
const u8 = (v) => Math.round(clamp(v) * 255);
function toGeometry(b, fn, extra) {
  const n = b.n, col = new Uint8Array(n * 3), c2 = new Uint8Array(n * 3), p1 = new Uint8Array(n * 4), p2 = new Uint8Array(n * 4), sh = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const o = fn(b.info[i]), ao = b.info[i].ao === undefined ? 1 : Math.min(1, 0.42 + 0.66 * b.info[i].ao); for (let k = 0; k < 3; k++) { col[i * 3 + k] = u8(o.c1[k] * ao); c2[i * 3 + k] = u8(o.c2[k]); } for (let k = 0; k < 4; k++) { p1[i * 4 + k] = u8(o.p1[k]); p2[i * 4 + k] = u8(o.p2[k]); sh[i * 4 + k] = u8(o.sh[k]); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute("aF", new THREE.Float32BufferAttribute(b.F, 4));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3, true)); g.setAttribute("aC2", new THREE.BufferAttribute(c2, 3, true)); g.setAttribute("aP1", new THREE.BufferAttribute(p1, 4, true)); g.setAttribute("aP2", new THREE.BufferAttribute(p2, 4, true)); g.setAttribute("aSh", new THREE.BufferAttribute(sh, 4, true));
  if (!extra) { g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(b.si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(b.sw, 4)); }
  else { g.setAttribute("aFold", new THREE.Float32BufferAttribute(extra.fold, 3)); g.setAttribute("aFoldN", new THREE.Float32BufferAttribute(extra.foldN, 3)); }
  g.setIndex(b.idx); return g;
}
// How far do the body and neck have to bend for the beak to touch the ground?
const LEAN = 0.4, REACH = [0, 0.62, 0.42, 0.14, 0.02];        // the bottom of the neck bends most, so the head reaches forward and down
function peckAngle(S) {
  const J = S.joints, run = (k) => {
    let y = S.beakTip[0], z = S.beakTip[1]; const bend = (j, a) => { const dy = y - j[1], dz = z - j[2], c = Math.cos(a), s = Math.sin(a); y = j[1] + dy * c - dz * s; z = j[2] + dz * c + dy * s; };
    bend(J[5], -0.12 * k); for (let i = 4; i >= 1; i--) bend(J[i], k * REACH[i]); bend(J[0], k * LEAN); return y;
  };
  for (let k = 0; k < 3; k += 0.02) if (run(k) < 0.012) return k; return 2.2;
}
export function lookKey(L, opt) { return JSON.stringify([opt.baby ? 1 : 0, opt.male ? 1 : 0, L]); }
export function birdKit(L, opt) {
  const key = lookKey(L, opt); let kit = geoCache.get(key); if (kit) { kit.used = performance.now(); return kit; }
  const S = buildShape(L, opt), fn = painter(L, opt); fn.head && fn.head(S.spec.head[0], S.spec.head[1]);
  kit = { S, near: toGeometry(S.b, fn), far: null, show: null, peck: peckAngle(S), used: performance.now() };
  kit.makeFar = () => kit.far || (kit.far = toGeometry(buildShape(L, { ...opt, lod: 1 }).b, fn));
  if (S.show) { const w = buildShow(S.show, S.fanRoot); kit.show = toGeometry(w.b, fn, w); }
  for (const g of [kit.near, kit.show]) if (g) { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, S.top * 0.5, 0), S.top * 1.2); }
  geoCache.set(key, kit);
  if (geoCache.size > 260) { const old = [...geoCache].sort((a, b) => a[1].used - b[1].used)[0]; old[1].near.dispose(); if (old[1].far) old[1].far.dispose(); geoCache.delete(old[0]); }
  return kit;
}
export function makeRig(L, opt) {
  const kit = birdKit(L, opt), J = kit.S.joints, bones = [];
  for (let i = 0; i < kit.S.parent.length; i++) { const b = new THREE.Bone(), p = kit.S.parent[i]; bones.push(b); if (p < 0) b.position.set(...J[i]); else { b.position.set(J[i][0] - J[p][0], J[i][1] - J[p][1], J[i][2] - J[p][2]); bones[p].add(b); } b.userData.home = b.position.clone(); }
  const group = new THREE.Group(), mesh = new THREE.SkinnedMesh(kit.near, birdMat); mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
  const rig = { group, mesh, bones, kit, L, opt, scale: kit.S.spec.scale, show: null, s: { yaw: 0, bob: 0, flap: 0, breath: Math.random() * 9 } };
  if (kit.show) { const m = featherMaterial(true); rig.show = new THREE.Mesh(kit.show, m); rig.show.castShadow = true; rig.show.frustumCulled = false; rig.show.position.set(-J[0][0], -J[0][1], -J[0][2]); bones[0].add(rig.show); }
  rig.dispose = () => { mesh.skeleton.dispose(); if (rig.show) rig.show.material.dispose(); };
  return rig;
}

// ================================================================
//  POSING: turn "walking" or "pecking" into bent bones
// ================================================================
// P is a simple list of numbers from 0 to 1 (see poseFromBird in flock.js)
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export function pose(rig, P, dt) {
  const b = rig.bones, s = rig.s, S = rig.kit.S, J = S.joints, T = shared.uTime.value, long = S.spec.sp === "goose" || S.spec.sp === "flamingo" || S.spec.sp === "peafowl" || S.spec.sp === "turkey";
  const walk = P.walk || 0, ph = P.phase || 0, down = P.down || 0, sit = P.sit || 0, sleep = P.sleep || 0, up = P.up || 0;
  s.breath += dt * (1.6 - sleep * 0.8); const br = Math.sin(s.breath * 2), legH = J[0][1];
  // body: leans when pecking, sinks when sitting, bobs when walking
  const body = b[0]; body.position.copy(body.userData.home); body.position.y += -sit * (legH * 0.66 - 0.03) + Math.abs(Math.sin(ph)) * 0.012 * walk - (P.sink || 0) + br * 0.0015;
  body.rotation.set(rig.kit.peck * LEAN * down - up * 0.2 + (P.pitch || 0) + (P.tip || 0) * 1.45, 0, Math.sin(ph) * 0.05 * walk + (P.roll || 0));
  const neck = rig.kit.peck * down, look = P.look || 0, pre = P.preen || 0, bob = Math.sin(ph * 2) * 0.1 * walk, side = P.preenSide || 1;
  for (let i = 1; i <= 4; i++) { const q = b[i]; let rx = neck * REACH[i] - up * 0.1 + (i === 1 ? bob : i === 4 ? -bob : 0), ry = look * 0.22 + pre * 0.52 * side; rx += pre * (long ? 0.42 : 0.24); if (sleep) { rx += sleep * (i < 3 ? -0.5 : 0.62) * (long ? 1.3 : 0.8); ry += sleep * 0.24; } rx += (P.neck || 0) * 0.25; if (P.call) rx += P.call * (i < 3 ? 0.14 : -0.24); q.rotation.set(rx, ry, 0); }
  b[5].rotation.set(-rig.kit.peck * 0.12 * down - (down > 0.5 ? 0 : bob * 0.5) + sleep * 0.35 - (P.call || 0) * 0.3 + pre * 0.3, look * 0.35 + pre * 0.4 * side, (P.tilt || 0) * 0.4 + Math.sin(T * 0.7 + s.breath) * 0.02);
  b[6].rotation.x = (P.beak || 0) * 0.42;
  { const shut = Math.max(P.blink || 0, sleep); b[16].scale.setScalar(shut < 0.06 ? 0.0001 : 1); b[16].scale.y = Math.max(0.0001, shut < 0.06 ? 0 : shut); }
  // wings: folded = flat against the body. flap 1 = stretched out and beating
  s.flap = damp(s.flap, P.flap || 0, 14, dt); const f = s.flap, beat = Math.sin(T * (P.flapSpeed || 26));
  for (const [i, g] of [[7, 1], [8, -1]]) { qa.setFromAxisAngle(Z, g * (f * (0.25 + beat * 0.85) + (P.puff || 0) * 0.18 + br * 0.004)); qb.setFromAxisAngle(Y, -g * f * 1.25); b[i].quaternion.copy(qa).multiply(qb); if (P.droop) { qb.setFromAxisAngle(X, -P.droop * 0.35); b[i].quaternion.multiply(qb); } b[i].scale.setScalar(1 + f * 0.28); }
  b[9].rotation.set((P.tailUp || 0) * 0.4 + down * 0.1 - sit * 0.08, Math.sin(T * 11) * 0.3 * (P.wag || 0), 0);
  // legs: when one foot swings forward, the other pushes back
  for (const [i, o] of [[10, 0], [13, Math.PI]]) {
    const q = ph + o, sw = Math.sin(q), lift = Math.max(0, Math.cos(q)), kick = i === 10 ? P.kick || 0 : 0, paddle = (P.swim || 0) * Math.sin(T * 5 + o) * 0.6; let th = -sw * 0.52 * walk - lift * 0.3 * walk + kick * 0.9 + paddle, sh = lift * 0.95 * walk + Math.max(0, kick) * 0.2, hide = 0;
    if (P.oneLeg && i === 13) { th -= P.oneLeg * 1.15; sh += P.oneLeg * 2; } if (P.air) { th += P.air * 0.9; sh += P.air * 0.5; }
    th -= sit * 0.9; sh += sit * 1.9; hide = P.tip || 0; if (P.tuck) { th -= P.tuck * 0.45; sh += P.tuck * 0.6; }      // tuck: feet pulled up when you carry a bird
    b[i].rotation.x = th - body.rotation.x * (1 - hide); b[i + 1].rotation.x = sh; b[i + 2].rotation.x = -(th + sh) * (P.air ? 0.3 : 1) + (walk ? lift * 0.5 * walk : 0); b[i].rotation.z = -body.rotation.z;
  }
  if (rig.show) { rig.show.material.userData.uFan.value = P.fan || 0; rig.show.material.userData.uShake.value = P.shake || 0; }
}
export { B, TAU };
