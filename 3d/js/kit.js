/*
  ================================================================
   kit.js — THE WOODSHOP
  ================================================================
  A "Kit" is a box of building pieces: boards, poles, balls, tubes.
  We snap pieces together, then glue() joins everything made from the
  same material into one shape, so the iPad has less work to do.

  This file also remembers what's SOLID: walls you bump into, and
  surfaces (floors, ramps, roofs) you can stand on.
*/
import * as THREE from "../lib/three.module.js";
import { TAU, heightAt, clamp } from "./world.js";
import { merge, tube, pushOut } from "./plants.js";
import { shared } from "./land.js";
import { photoOf, tex, normalTex, planksCanvas, shinglesCanvas, strawCanvas, thatchCanvas, stoneWallCanvas, plainNoiseCanvas } from "./textures.js";

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Materials ----------
let M = null;
// Rafters and hanging lanterns fade out when they get between you and the camera.
// uCut: how high your head is, and how far away the camera is (0 = never fade)
export const cut3 = { uCut: { value: new THREE.Vector2(0, 0) } };
function stepAside(m) {
  m.customProgramCacheKey = () => "aside" + (m.map ? 1 : 0);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, cut3); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCutW;").replace("#include <project_vertex>", "#include <project_vertex>\nvCutW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 uCut; varying vec3 vCutW;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      if (uCut.y > 0.0) { float q = distance(vCutW, cameraPosition) / uCut.y; if (fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(0.0671, 0.00584)))) > smoothstep(0.85, 1.25, q)) discard; }`);
  }; return m;
}
// Rock gets its picture pressed on from three sides (front, side and top) and blended, so it
// never looks stretched, no matter how lumpy the rock is.
export function threeSides(m, size, moss = 0) {
  m.customProgramCacheKey = () => "three" + size + "," + moss;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP3, vN3;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP3 = position; vN3 = normal;\n#ifdef USE_INSTANCING\nvP3 *= length(instanceMatrix[0].xyz);\n#endif");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vP3, vN3; vec3 side3(){ vec3 w = pow(abs(normalize(vN3)), vec3(4.0)); return w / (w.x + w.y + w.z); }`)
      .replace("#include <map_fragment>", `vec3 w3 = side3(), p3 = vP3 * ${size.toFixed(3)};
      vec3 r3 = texture2D(map, p3.zy).rgb * w3.x + texture2D(map, p3.xz).rgb * w3.y + texture2D(map, p3.xy).rgb * w3.z, big3 = texture2D(map, p3.zy * 0.17).rgb * w3.x + texture2D(map, p3.xz * 0.17).rgb * w3.y + texture2D(map, p3.xy * 0.17).rgb * w3.z;
      diffuseColor.rgb *= r3 * mix(vec3(1.0), big3 * 1.35, 0.6);${moss ? `
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.24, 0.06) * (0.5 + r3.g), smoothstep(0.35, 0.95, vN3.y + (big3.g - 0.6) * 1.6) * ${moss.toFixed(2)});      // moss on top` : ""}`)
      .replace("#include <normal_fragment_maps>", `{ vec3 a3 = texture2D(normalMap, p3.zy).xyz * 2.0 - 1.0, b3 = texture2D(normalMap, p3.xz).xyz * 2.0 - 1.0, c3 = texture2D(normalMap, p3.xy).xyz * 2.0 - 1.0;
      vec3 bend = vec3(0.0, a3.y, a3.x) * w3.x + vec3(b3.x, 0.0, b3.y) * w3.y + vec3(c3.xy, 0.0) * w3.z; normal = normalize(normal + (viewMatrix * vec4(bend, 0.0)).xyz * normalScale.x); }`);
  }; return m;
}
export function materials() {
  if (M) return M;
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.85 }, o));
  const wood = planksCanvas("#b9a58c", 4, 9, 0.6), sh = shinglesCanvas("#a89c94"), st = strawCanvas(), th = thatchCanvas(), sw = stoneWallCanvas(), pl = plainNoiseCanvas("#d8d4cc", 0.035);
  const rk = plainNoiseCanvas("#dcd7cc", 0.13, 5);
  M = {
    rock: threeSides(std({ ...(photoOf("boulder", 1024) || { map: tex(rk), normalMap: normalTex(rk, 2) }), roughness: 0.96 }), 0.36), leaf: std({ map: tex(pl), roughness: 0.9, side: THREE.DoubleSide }),
    wood: std(photoOf("planks") || { map: tex(wood), normalMap: normalTex(wood, 1.6) }), shingle: std({ map: tex(sh), normalMap: normalTex(sh, 2.2) }),
    straw: std({ map: tex(st), normalMap: normalTex(st, 1.6), roughness: 1 }), thatch: std({ ...(photoOf("thatch") || { map: tex(th), normalMap: normalTex(th, 2.4) }), roughness: 1 }),
    stone: std({ ...(photoOf("stones") || { map: tex(sw), normalMap: normalTex(sw, 2.4) }), roughness: 0.95 }), plain: std({ map: tex(pl), normalMap: normalTex(pl, 0.3), roughness: 0.75 }),
    smooth: std({ roughness: 0.35 }), metal: std({ map: tex(pl), roughness: 0.38, metalness: 0.75 }), gold: std({ roughness: 0.24, metalness: 0.9, emissive: "#5a3a08", emissiveIntensity: 0.5 }),
    cloth: std({ ...(photoOf("cloth") || { map: tex(pl) }), roughness: 1, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: "#bcd6e0", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.34, emissive: "#ffb65c", emissiveIntensity: 0, depthWrite: false }),
    glow: new THREE.MeshStandardMaterial({ vertexColors: true, color: "#ffffff", emissive: "#ffc069", emissiveIntensity: 0.4 }),
    water: new THREE.MeshStandardMaterial({ color: "#5aa6bd", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.82 }),
    beam: stepAside(std(photoOf("planks") || { map: tex(wood), normalMap: normalTex(wood, 1.6) })), lamp: stepAside(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: "#ffc069", emissiveIntensity: 0.4 })), lampTop: stepAside(std({ roughness: 0.4, metalness: 0.7 })),
    wire: std({ map: wireTex(), transparent: false, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 }),
  };
  return M;
}
function wireTex() {       // chicken wire: six-sided holes
  const c = document.createElement("canvas"); c.width = 128; c.height = 222; const g = c.getContext("2d"); g.strokeStyle = "#c8ccce"; g.lineWidth = 7;
  for (const [x, y] of [[0, 0], [128, 0], [64, 111], [0, 222], [128, 222]]) { g.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; g.lineTo(x + Math.cos(a) * 73.9, y + Math.sin(a) * 73.9); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 5.2); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function nightGlow() {      // windows and lanterns light up after dark
  const n = shared.uNight.value; M.glass.emissiveIntensity = n * 0.85; M.glass.opacity = 0.34 + n * 0.3; M.glow.emissiveIntensity = M.lamp.emissiveIntensity = 0.35 + n * 2.4;
}

// ---------- The kit ----------
const col = new THREE.Color(), mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler();
let wob = 0.37;
export class Kit {
  constructor() { this.parts = {}; }
  // Add any shape. o: color, x y z (where), rx ry rz (turned how much)
  add(mat, g, o = {}) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(o.color || "#ffffff"); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.applyMatrix4(mtx.compose(V3(o.x || 0, o.y || 0, o.z || 0), quat.setFromEuler(eul.set(o.rx || 0, o.ry || 0, o.rz || 0, "YXZ")), V3(1, 1, 1)));
    (this.parts[mat] = this.parts[mat] || []).push(g); return g;
  }
  // A board. x and z are the middle, y is the BOTTOM. flat: true turns the wood grain sideways.
  // lined: true makes the pattern carry on from one board to the next
  box(mat, w, h, d, x, y, z, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, u = g.attributes.uv, k = o.scale || 0.8; wob = (wob * 7.31 + 0.13) % 1;
    for (let i = 0; i < 24; i++) { const f = Math.floor(i / 4), X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); let a = f < 2 ? Z : X, b = f === 2 || f === 3 ? Z : Y; if (o.lined) { a += f < 2 ? z : x; b += f === 2 || f === 3 ? z : y + h / 2; } if (o.flat) [a, b] = [b, a]; u.setXY(i, a * k + (o.lined ? 0 : wob), b * k + (o.lined ? 0 : wob * 3)); }
    return this.add(mat, g, Object.assign({}, o, { x, y: y + (o.rx || o.rz ? 0 : h / 2), z }));
  }
  cyl(mat, r0, r1, h, x, y, z, o = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, h, o.sides || 12, 1, !!o.open), u = g.attributes.uv, k = Math.max(1, Math.round(r0 * 5)); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * k, u.getY(i) * h * 0.8);
    return this.add(mat, g, Object.assign({}, o, { x, y: y + (o.rx || o.rz ? 0 : h / 2), z }));
  }
  ball(mat, r, x, y, z, o = {}) { const g = new THREE.SphereGeometry(r, o.sides || 14, o.rows || 10); if (o.sx || o.sy || o.sz) g.scale(o.sx || 1, o.sy || 1, o.sz || 1); return this.add(mat, g, Object.assign({}, o, { x, y, z })); }
  tube(mat, pts, r, o = {}) { const p = pts.map((q) => V3(q[0], q[1], q[2])); return this.add(mat, tube(p, p.map((_, i) => (Array.isArray(r) ? r[i] : r)), o.sides || 7, 0.8), o); }
  // A flat shape from a list of corners [x, y, z]
  poly(mat, pts, o = {}) {
    const pos = [], uv = [], idx = [], k = o.scale || 0.8; for (const q of pts) { pos.push(...q); uv.push((o.uvz ? q[2] : q[0]) * k, (o.uvy === false ? q[2] : q[1]) * k); } for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return this.add(mat, g, o);
  }
  // A shape spun around a pole, like clay on a potter's wheel. pts: [radius, height]
  lathe(mat, pts, o = {}) { return this.add(mat, new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), o.sides || 18), o); }
  glue(shadow = true) {
    const group = new THREE.Group(), mats = materials();
    for (const k in this.parts) { const m = new THREE.Mesh(merge(this.parts[k]), mats[k]); m.castShadow = shadow && k !== "glass"; m.receiveShadow = true; group.add(m); }
    return group;
  }
}

// ================================================================
//  WHAT'S SOLID
// ================================================================
// A "place" is one building or toy: where it is, how big, its walls and its floors
export const solidPlaces = new Set();
export function addPlace(x, z, r, walls = [], floors = []) { const p = { x, z, r, walls, floors }; solidPlaces.add(p); return p; }
// walls: { x0, x1, z0, z1, y0, y1 }    floors: { x0, x1, z0, z1, y: number or (x, z) => number }
const inside = (f, x, z) => (f.has ? f.has(x, z) : x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1);
// How high is the thing under your feet? You can step up onto anything lower than "step".
export function floorAt(x, z, feet, step = 0.42) {
  let h = heightAt(x, z);
  for (const p of solidPlaces) {
    if (Math.abs(x - p.x) > p.r || Math.abs(z - p.z) > p.r) continue;
    for (const f of p.floors) if (inside(f, x, z)) { const y = typeof f.y === "function" ? f.y(x, z) : f.y; if (y > h && y <= feet + step) h = y; }
  }
  return h;
}
// Roofs and ceilings are solid for the camera, so it can't float up through them
const nearRoof = (x, z, fn) => { for (const p of solidPlaces) { if (Math.abs(x - p.x) > p.r || Math.abs(z - p.z) > p.r) continue; for (const f of p.floors) if (f.roof && inside(f, x, z)) { const y = typeof f.y === "function" ? f.y(x, z) : f.y; if (fn(y, f)) return true; } } return false; };
export const roofAt = (x, y, z) => nearRoof(x, z, (ry, f) => y > ry - (f.under || 0.3) && y < ry + 0.14);
// Are you in a building right now? (under a roof, and not out on a porch)
export const underRoof = (x, y, z) => nearRoof(x, z, (ry, f) => !f.porch && y < ry && y > ry - 9 && x > f.x0 + 0.4 && x < f.x1 - 0.4 && z > f.z0 + 0.4 && z < f.z1 - 0.4);
// Push a round person (or bird) out of walls and tree trunks
export function bump(p, rad, feet, tall) {
  pushOut(p, rad);
  for (const q of solidPlaces) {
    if (Math.abs(p.x - q.x) > q.r + rad || Math.abs(p.z - q.z) > q.r + rad) continue;
    for (const w of q.walls) {
      if (w.off || feet + 0.3 > w.y1 || feet + tall < w.y0) continue;
      const nx = clamp(p.x, w.x0, w.x1), nz = clamp(p.z, w.z0, w.z1), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d >= rad) continue;
      if (d > 1e-5) { p.x = nx + (dx / d) * rad; p.z = nz + (dz / d) * rad; }
      else { const o = [p.x - w.x0, w.x1 - p.x, p.z - w.z0, w.z1 - p.z], m = Math.min(...o); if (m === o[0]) p.x = w.x0 - rad; else if (m === o[1]) p.x = w.x1 + rad; else if (m === o[2]) p.z = w.z0 - rad; else p.z = w.z1 + rad; }
    }
  }
}
