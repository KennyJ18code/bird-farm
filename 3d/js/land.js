/*
  ================================================================
   land.js — DRAWING THE GROUND, THE SKY AND THE WATER
  ================================================================
  "Shaders" are tiny programs that run on the graphics chip, once for
  every dot on the screen. They're written in a language called GLSL
  (the parts inside the `backticks`).
*/
import * as THREE from "../lib/three.module.js";
import { GRID, STEP, SIZE, HALF, heights, mask, recipe, heightAt, CREEK, LAKE, POOLS, SEA, clamp, lerp, smooth, creekAt, ridged } from "./world.js";
import { groundArrays, noiseTexture } from "./textures.js";

// ---------- Numbers that every shader shares ----------
// A map of where things have been built, so grass doesn't grow up through the floor.
// It covers the whole world with 1024 x 1024 little squares (each about as wide as your foot is long, twice).
const CN = 1024, clearData = new Uint8Array(CN * CN), clearTex = new THREE.DataTexture(clearData, CN, CN, THREE.RedFormat); clearTex.minFilter = clearTex.magFilter = THREE.LinearFilter; clearTex.unpackAlignment = 1; clearTex.needsUpdate = true;
const cellOf = (v) => Math.round(((v + HALF) / SIZE) * CN - 0.5);
export function clearGrass(rects) {       // rects: a list of [middle x, middle z, width, depth]
  clearData.fill(0); for (const [x, z, w, d] of rects) for (let j = cellOf(z - d / 2); j <= cellOf(z + d / 2); j++) for (let i = cellOf(x - w / 2); i <= cellOf(x + w / 2); i++) if (i >= 0 && j >= 0 && i < CN && j < CN) clearData[j * CN + i] = 255; clearTex.needsUpdate = true;
}
export const isClear = (x, z) => clearData[clamp(cellOf(z), 0, CN - 1) * CN + clamp(cellOf(x), 0, CN - 1)] > 0;
export const shared = { uMark: { value: 0 },      // (uMark: 1 while shine.js wants to know which dots are grass)
 
  uTime: { value: 0 }, uWind: { value: 1 }, uNoise: { value: null }, uHeights: { value: null }, uMask: { value: null }, uClear: { value: clearTex },
  uGrassA: { value: new THREE.Color("#52702c") }, uGrassB: { value: new THREE.Color("#8a9248") },   // lush and dry grass colors
  uSnow: { value: 0 }, uWet: { value: 0 },
  uSun: { value: new THREE.Vector3(0.4, 0.7, 0.3) }, uSunColor: { value: new THREE.Color("#fff2d8") }, uSunGlow: { value: 1 },
  uSkyTop: { value: new THREE.Color("#3f8fd6") }, uSkyLow: { value: new THREE.Color("#cfe6f2") }, uNight: { value: 0 }, uCloud: { value: 0.45 },
  uMoon: { value: new THREE.Vector3(-0.4, 0.6, -0.3) }, uCam: { value: new THREE.Vector3() },
};
export const GLSL_GRASS = /* glsl */`
uniform sampler2D uNoise; uniform vec3 uGrassA, uGrassB;
vec3 grassTint(vec2 p){
  float a = texture2D(uNoise, p * 0.0043).r, b = texture2D(uNoise, p * 0.021 + 0.3).g;
  vec3 c = mix(uGrassA, uGrassB, smoothstep(0.25, 0.8, a * 0.65 + b * 0.35));
  return c * (0.86 + 0.3 * texture2D(uNoise, p * 0.09).b);
}`;
const GLSL_HEIGHT = /* glsl */`
uniform sampler2D uHeights, uMask;
vec2 landUV(vec2 p){ return ((p + ${HALF.toFixed(1)}) / ${STEP.toFixed(4)} + 0.5) / ${GRID.toFixed(1)}; }
float landH(vec2 p){ return texture2D(uHeights, landUV(p)).r; }
vec4 landMask(vec2 p){ return texture2D(uMask, landUV(p)); }`;
export { GLSL_HEIGHT };

// ---------- Like a filter on a photo ----------
// Real grass is duller than you'd think, real shade is a little blue, and real sunshine is a
// little yellow. This runs on every dot of the finished picture, right before you see it.
THREE.ShaderChunk.tonemapping_fragment = /* glsl */`
#if defined( TONE_MAPPING )
 gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
 { vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
   float green = clamp((c.g - max(c.b, c.r * 0.92)) / max(c.g, 1e-4) * 1.6, 0.0, 1.0);
   c = mix(c, l * vec3(1.13, 0.98, 0.66), green * 0.3);                         // calm the greens down toward olive
   c = mix(vec3(l), c, 0.95);
   c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);                                    // a bit more light and dark
   c *= mix(vec3(0.95, 0.99, 1.07), vec3(1.025, 1.0, 0.965), smoothstep(0.02, 0.5, l));   // cool shade, warm sun
   gl_FragColor.rgb = clamp(c, 0.0, 1.0); }
#endif`;

// ---------- Softer, more real-looking distance haze (for every material) ----------
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogV;\n#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\n vFogV = mvPosition.xyz;\n#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogV; uniform float fogDensity;\n#endif`;
THREE.ShaderChunk.fog_fragment = /* glsl */`#ifdef USE_FOG
 float fogD = length(vFogV);
 float fogY = cameraPosition.y + dot(vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y) * 0.0 + vec3(viewMatrix[1].x, viewMatrix[1].y, viewMatrix[1].z), vFogV);
 float fogA = 1.0 - exp(-pow(fogD * fogDensity, 1.35));
 fogA *= mix(1.0, 0.55, smoothstep(10.0, 110.0, fogY));
 vec3 fogC = fogColor * mix(vec3(1.0), vec3(0.74, 0.88, 1.06), 0.75 * smoothstep(60.0, 700.0, fogD));      // far away things turn blue
 #if NUM_DIR_LIGHTS > 0 && (defined(STANDARD) || defined(LAMBERT))
  fogC += directionalLights[0].color * 0.055 * pow(max(dot(normalize(vFogV), directionalLights[0].direction), 0.0), 6.0);
 #endif
 gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, clamp(fogA, 0.0, 1.0));
#endif`;

export function makeLand(scene) {
  shared.uNoise.value = noiseTexture();
  const hd = new Float32Array(heights.length);
  hd.set(heights);
  const half = new Uint16Array(hd.length); for (let i = 0; i < hd.length; i++) half[i] = THREE.DataUtils.toHalfFloat(hd[i]);
  const ht = new THREE.DataTexture(half, GRID, GRID, THREE.RedFormat, THREE.HalfFloatType);
  ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true; shared.uHeights.value = ht;
  const mt = new THREE.DataTexture(mask, GRID, GRID); mt.minFilter = mt.magFilter = THREE.LinearFilter; mt.needsUpdate = true; shared.uMask.value = mt;

  const arr = groundArrays();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uGround: { value: arr.color }, uGroundN: { value: arr.normal } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vWN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */`#include <common>
      varying vec3 vW; varying vec3 vWN; uniform sampler2D uMask; uniform float uSnow, uWet; uniform highp sampler2DArray uGround, uGroundN;
      ${GLSL_GRASS}
      vec2 landUV(vec2 p){ return ((p + ${HALF.toFixed(1)}) / ${STEP.toFixed(4)} + 0.5) / ${GRID.toFixed(1)}; }
      vec3 gN; float gRough;`)
      .replace("#include <map_fragment>", /* glsl */`
      vec2 P = vW.xz; vec2 wob = texture2D(uNoise, P * 0.11).rg + texture2D(uNoise, P * 0.37).ba * 0.5 - 0.75; vec4 mk = texture2D(uMask, landUV(P + wob * 2.2)); vec3 wn = normalize(vWN);
      float nz = texture2D(uNoise, P * 0.031).r, nz2 = texture2D(uNoise, P * 0.17).g, far = smoothstep(18.0, 110.0, distance(vW, cameraPosition));
      float outer = smoothstep(0.0, 70.0, max(abs(P.x), abs(P.y)) - ${HALF.toFixed(1)}), fn = 0.0;
      if (outer > 0.0) { fn = texture2D(uNoise, vec2(P.x + vW.y * 1.7, P.y - vW.y * 1.1) * 0.0042).r - 0.5 + 0.5 * (texture2D(uNoise, vec2(P.x - vW.y * 2.3, P.y + vW.y) * 0.013).g - 0.5); wn = normalize(wn + outer * vec3(fn * 0.9, 0.0, (texture2D(uNoise, P * 0.0061 + 0.4).b - 0.5) * 0.9)); }
      float steep = 1.0 - wn.y;
      vec2 uv1 = P * 0.42, uv2 = mat2(0.8, -0.6, 0.6, 0.8) * P * 0.11;
      // each layer: its picture, and how much of it we want here
      float wRock = smoothstep(0.17, 0.33, steep + (nz - 0.5) * 0.16 + smoothstep(36.0, 70.0, vW.y) * 0.1);
      float wDirt = mk.r, wSand = mk.g, wWood = mk.b;
      vec4 gA = mix(texture(uGround, vec3(uv1, 0.0)), texture(uGround, vec3(uv2 * 1.7, 0.0)), 0.35 + far * 0.4);
      // Only look up mud, sand, leaves and rock where there is some. Skipping the rest makes the game much faster.
      // (dx, dy: how fast the ground goes by from one dot to the next. The computer needs that to pick a picture size.)
      vec3 dx = dFdx(vW), dy = dFdy(vW); vec2 d1 = dx.xz * 0.42, e1 = dy.xz * 0.42; mat2 M2 = mat2(0.8, -0.6, 0.6, 0.8) * 0.11; vec2 d2 = M2 * dx.xz, e2 = M2 * dy.xz;
      #define GT(uvv, idx, gx, gy) textureGrad(uGround, vec3(uvv, idx), gx, gy)
      vec4 dA = vec4(0.0), sA = vec4(0.0), fA = vec4(0.0), rA = vec4(0.0);
      if (wDirt > 0.004) dA = mix(GT(uv1 * 0.9, 1.0, d1 * 0.9, e1 * 0.9), GT(uv2, 1.0, d2, e2), 0.3 + far * 0.4);
      if (wSand > 0.004) sA = mix(GT(uv1 * 0.8, 3.0, d1 * 0.8, e1 * 0.8), GT(uv2, 3.0, d2, e2), 0.35);
      if (wWood > 0.004) fA = mix(GT(uv1 * 1.1, 4.0, d1 * 1.1, e1 * 1.1), GT(uv2 * 1.4, 4.0, d2 * 1.4, e2 * 1.4), 0.3);
      // rock is painted from the side so cliffs don't look stretched
      vec3 bw = pow(abs(wn), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
      if (wRock > 0.004) {
        rA = GT(vW.zy * 0.16, 2.0, dx.zy * 0.16, dy.zy * 0.16) * bw.x + GT(P * 0.16, 2.0, dx.xz * 0.16, dy.xz * 0.16) * bw.y + GT(vW.xy * 0.16, 2.0, dx.xy * 0.16, dy.xy * 0.16) * bw.z;
        vec4 rB = GT(vW.zy * 0.035, 2.0, dx.zy * 0.035, dy.zy * 0.035) * bw.x + GT(P * 0.035, 2.0, dx.xz * 0.035, dy.xz * 0.035) * bw.y + GT(vW.xy * 0.035, 2.0, dx.xy * 0.035, dy.xy * 0.035) * bw.z;
        rA = mix(rA, rB, 0.3 + far * 0.45);
      }
      vec3 col = grassTint(P) * (0.3 + gA.r * 2.5); float hgt = gA.a; vec3 nn = texture(uGroundN, vec3(uv1, 0.0)).xyz; gRough = 0.96;
      #define LAYER(w, tx, uvv, idx, rr, gx, gy) if ((w) > 0.004) { float k = smoothstep(0.0, 0.34, (w) * 1.34 - (1.0 - (w)) * 0.0 + (tx.a - hgt) * 0.5 * step(0.01, w) * (1.0 - w) - 0.17 + (w) * 0.17); k = clamp(k, 0.0, 1.0) * step(0.004, w); col = mix(col, tx.rgb, k); nn = mix(nn, textureGrad(uGroundN, vec3(uvv, idx), gx, gy).xyz, k); hgt = mix(hgt, tx.a, k); gRough = mix(gRough, rr, k); }
      LAYER(wWood * 0.9, fA, uv1 * 1.1, 4.0, 0.95, d1 * 1.1, e1 * 1.1)
      LAYER(wSand, sA, uv1 * 0.8, 3.0, 0.88, d1 * 0.8, e1 * 0.8)
      LAYER(wDirt, dA, uv1 * 0.9, 1.0, 0.94, d1 * 0.9, e1 * 0.9)
      vec3 mossy = mix(rA.rgb, grassTint(P) * 0.8, 0.35 * smoothstep(0.45, 0.8, nz2) * (1.0 - smoothstep(30.0, 60.0, vW.y)));
      { vec4 tx = vec4(mossy * 0.95, rA.a); LAYER(wRock, tx, P * 0.16, 2.0, 0.85, dx.xz * 0.16, dy.xz * 0.16) }
      // snow: always on the mountaintops, and everywhere in winter
      col = mix(col, mix(vec3(0.17, 0.165, 0.16), vec3(0.36, 0.34, 0.31), clamp(fn * 1.6 + 0.5, 0.0, 1.0)), outer * wRock * 0.75);
      float sn = smoothstep(56.0 + outer * 42.0, 74.0 + outer * 90.0, vW.y + (nz - 0.5) * 26.0 + fn * 90.0 * outer) * smoothstep(0.62, 0.8, wn.y + nz2 * 0.12 + fn * 0.3 * outer);
      sn = max(sn, uSnow * smoothstep(0.35, 0.75, wn.y * 0.9 + nz2 * 0.35 - hgt * 0.12 - wDirt * 0.25) * step(1.0, vW.y + 0.6));
      col = mix(col, vec3(0.86, 0.9, 0.96) * (0.92 + 0.1 * nz2), sn); nn = mix(nn, vec3(0.5, 0.5, 1.0), sn * 0.75); gRough = mix(gRough, 0.62, sn);
      // big soft light and dark patches so it never looks the same twice
      col *= 0.82 + 0.34 * texture2D(uNoise, P * 0.008 + 0.5).g;
      col *= 1.0 - 0.38 * uWet * (1.0 - sn); gRough *= 1.0 - 0.45 * uWet * wDirt;
      // damp sand and mud near the water line
      float wetEdge = smoothstep(0.55, 0.0, vW.y) * wSand; col *= 1.0 - 0.4 * wetEdge; gRough = mix(gRough, 0.35, wetEdge);
      gN = nn * 2.0 - 1.0;
      diffuseColor.rgb = col;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace("#include <normal_fragment_maps>", /* glsl */`
      { vec3 w2 = normalize(vWN + vec3(gN.x, 0.0, -gN.y) * (1.0 - 0.55 * smoothstep(20.0, 90.0, distance(vW, cameraPosition)))); normal = normalize((viewMatrix * vec4(w2, 0.0)).xyz); }`);
  };

  // The explorable land, cut into tiles (the graphics chip skips tiles you can't see)
  const land = new THREE.Group(); land.name = "land";
  const T = 8, per = (GRID - 1) / T;
  const nrm = (i, j) => { const h = (a, b) => heights[clamp(b, 0, GRID - 1) * GRID + clamp(a, 0, GRID - 1)]; const v = new THREE.Vector3(h(i - 1, j) - h(i + 1, j), 2 * STEP, h(i, j - 1) - h(i, j + 1)); return v.normalize(); };
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
    const n = per + 1, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx = new Uint32Array(per * per * 6);
    let q = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gi = ti * per + i, gj = tj * per + j, k = j * n + i, v = nrm(gi, gj);
      pos.set([-HALF + gi * STEP, heights[gj * GRID + gi], -HALF + gj * STEP], k * 3); nor.set([v.x, v.y, v.z], k * 3);
      if (i < per && j < per) { idx[q++] = k; idx[q++] = k + n; idx[q++] = k + 1; idx[q++] = k + 1; idx[q++] = k + n; idx[q++] = k + n + 1; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; land.add(m);
  }
  // Far-off land you can see but never reach
  {
    const N = 161, R = 1900, pos = new Float32Array(N * N * 3), idx = [], ax = (i) => { const t = (i / (N - 1)) * 2 - 1; return Math.sign(t) * Math.pow(Math.abs(t), 1.7) * R; };
    const crag = (x, z) => { const d = Math.max(Math.abs(x), Math.abs(z)) - HALF, h = recipe(x, z); return smooth(40, 320, d) * clamp((h - 14) / 60, 0, 1.3) * (ridged(x * 0.0052, z * 0.0052, 3) - 0.38) * 120; };      // sharp ridges on the far mountains
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ax(i), z = ax(j), inside = Math.abs(x) < HALF - 6 && Math.abs(z) < HALF - 6;
      pos.set([x, inside ? heightAt(x, z) - 14 : recipe(x, z) - 0.25 * smooth(HALF + 40, HALF, Math.max(Math.abs(x), Math.abs(z))) + smooth(500, 1500, -z) * 90 + crag(x, z), z], (j * N + i) * 3);
      if (i < N - 1 && j < N - 1) { const k = j * N + i; idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; land.add(m);
  }
  // Draw the ground almost last (and the sky after that), so we don't paint what a barn or a tree is covering anyway
  for (const m of land.children) m.renderOrder = 10;
  scene.add(land);
  return land;
}

// ================================================================
//  THE SKY: blue fading to the horizon, sun, moon, stars, clouds
// ================================================================
export const GLSL_SKY = /* glsl */`
uniform vec3 uSun, uSunColor, uSkyTop, uSkyLow, uMoon; uniform float uNight, uCloud, uTime, uSunGlow;
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(uSkyLow, uSkyTop, 1.0 - pow(1.0 - y, 3.2));
  float s = max(dot(d, uSun), 0.0);
  c += uSunColor * uSunGlow * (0.16 * pow(s, 5.0) * (1.0 - y * 0.6) + 0.25 * pow(s, 60.0));
  return c;
}`;
export function makeSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: shared,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`varying vec3 vD; uniform sampler2D uNoise; ${GLSL_SKY}
      float cloudAt(vec2 p){
        vec2 w = p + uTime * vec2(0.0011, 0.0004);
        float n = texture2D(uNoise, w * 0.55).r * 0.55 + texture2D(uNoise, w * 1.3 + uTime * 0.0004).g * 0.27 + texture2D(uNoise, w * 3.1 - uTime * 0.0006).b * 0.13 + texture2D(uNoise, w * 8.0).r * 0.06;
        return smoothstep(1.02 - uCloud, 1.42 - uCloud * 0.9, n * 1.35 + 0.1);
      }
      void main(){
        vec3 d = normalize(vD); vec3 c = skyBase(d);
        float s = dot(d, uSun);
        // stars come out at night
        if (uNight > 0.02 && d.y > 0.0) {
          vec3 q = d * 190.0; vec3 id = floor(q); float h = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float tw = 0.65 + 0.35 * sin(uTime * (1.5 + h * 3.0) + h * 90.0);
          float st = smoothstep(0.9965, 1.0, h) * smoothstep(0.62, 0.05, length(fract(q) - 0.5)) * tw;
          float band = texture2D(uNoise, vec2(d.x * 0.7 + d.y * 0.4, d.z * 0.7) * 0.9).r * exp(-pow((d.x * 0.6 + d.z * 0.5 - 0.15) * 3.2, 2.0));   // the Milky Way
          c += (vec3(0.9, 0.95, 1.0) * st * 2.2 + vec3(0.2, 0.22, 0.34) * band * 0.55) * uNight * smoothstep(0.0, 0.25, d.y);
          float m = dot(d, uMoon);
          float disk = smoothstep(0.99925, 0.99945, m);
          vec3 mc = vec3(1.0, 0.97, 0.88) * (0.72 + 0.42 * texture2D(uNoise, d.xy * 9.0).r);
          c = mix(c, mc * 1.25, disk * uNight); c += vec3(0.5, 0.58, 0.75) * 0.24 * pow(max(m, 0.0), 220.0) * uNight;
        }
        c += uSunColor * smoothstep(0.99955, 0.9998, s) * 14.0 * uSunGlow;
        // clouds: thicker parts are darker underneath, and edges near the sun glow
        if (d.y > 0.015) {
          vec2 p = d.xz / (d.y + 0.16); float k = cloudAt(p);
          if (k > 0.0) {
            float lit = cloudAt(p + uSun.xz * 0.11), edge = pow(max(s, 0.0), 8.0);
            vec3 cc = mix(uSkyLow * 1.05 + uSunColor * 0.52 * uSunGlow, mix(uSkyLow, uSkyTop, 0.35) * 0.9 + uSunColor * 0.1 * uSunGlow, lit * 0.75);
            cc += uSunColor * edge * (1.0 - lit) * 0.8 * uSunGlow;
            c = mix(c, cc, k * 0.94 * smoothstep(0.015, 0.16, d.y));
          }
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat);
  m.frustumCulled = false; m.renderOrder = 20; m.name = "sky";
  scene.add(m);
  return m;
}

// ================================================================
//  WATER: ripples, sky reflections, sparkles and foam on the shore
// ================================================================
export function waterMaterial({ flow = false, sea = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, lights: false, side: THREE.DoubleSide,
    uniforms: { ...shared, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, uDeep: { value: new THREE.Color(sea ? "#0b4a63" : "#1d4a46") }, uShallow: { value: new THREE.Color(sea ? "#3fb5b0" : "#5f9a86") } },
    vertexShader: /* glsl */`varying vec3 vW; varying vec2 vF; varying float vFall; attribute vec3 aFlow; uniform float uTime; varying vec3 vFogV;
      void main(){ vec3 p = position; ${sea ? "p.y += (sin(p.x * 0.11 + uTime * 0.9) + sin(p.z * 0.14 + uTime * 0.7)) * 0.07;" : ""}
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vF = ${flow ? "aFlow.xy" : "vec2(0.0)"}; vFall = ${flow ? "aFlow.z" : "0.0"};
        vec4 mvPosition = viewMatrix * w; vFogV = mvPosition.xyz; gl_Position = projectionMatrix * mvPosition; }`,
    fragmentShader: /* glsl */`varying vec3 vW; varying vec2 vF; varying float vFall; varying vec3 vFogV; uniform vec3 fogColor; uniform float fogDensity; uniform vec3 uDeep, uShallow; uniform sampler2D uNoise;
      ${GLSL_SKY} ${GLSL_HEIGHT}
      vec2 rip(vec2 p){ return texture2D(uNoise, p).rg - 0.5; }
      void main(){
        float depth = max(vW.y - landH(vW.xz), 0.0); ${sea ? "if (abs(vW.x) > 315.0 || abs(vW.z) > 315.0) depth = 8.0;" : ""}
        vec2 p = vW.xz; float t = uTime;
        vec2 n = vec2(0.0);
        ${flow ? `vec2 f = vF; float sp = 0.55 + vFall * 1.9;
        n += rip(vec2(f.x * 0.16, f.y * 0.09 - t * 0.09 * sp)) * 1.0 + rip(vec2(f.x * 0.4 + 0.3, f.y * 0.21 - t * 0.2 * sp)) * 0.7;`
        : `n += rip(p * 0.035 + t * vec2(0.008, 0.006)) + rip(p * 0.09 - t * vec2(0.011, -0.009)) * 0.8 + rip(p * 0.27 + t * vec2(0.02, 0.016)) * 0.45;`}
        vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        float calm = ${sea ? "0.34" : "0.2"} / (1.0 + dist * 0.012);
        vec3 N = normalize(vec3(n.x * calm, 1.0, n.y * calm));
        float fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 sky = skyBase(R); float day = 1.0 - uNight * 0.93;
        float thru = exp(-depth * ${sea ? "0.42" : "0.95"});
        vec3 body = mix(uDeep, uShallow, thru) * (0.25 + 0.85 * max(uSun.y, 0.0)) * day + uSkyLow * 0.05;
        vec3 c = mix(body, sky, fr * 0.9);
        float gl = pow(max(dot(R, uSun), 0.0), 420.0) * 9.0 + pow(max(dot(R, uSun), 0.0), 60.0) * 0.35;
        c += uSunColor * gl * uSunGlow; c += vec3(0.6, 0.7, 0.9) * pow(max(dot(R, uMoon), 0.0), 160.0) * uNight * 1.3;
        // foam where the water meets the land, and all down the waterfall
        float fn = texture2D(uNoise, p * 0.22 + t * 0.014).r * 0.6 + texture2D(uNoise, p * 0.7 - t * 0.02).g * 0.4;
        float foam = smoothstep(${sea ? "0.62" : "0.16"}, 0.0, depth + (fn - 0.5) * ${sea ? "0.5" : "0.14"} ${sea ? "+ sin(t * 0.8 + p.x * 0.05) * 0.14" : ""}) * ${sea ? "0.85" : "0.4"};
        ${flow ? `float fl = texture2D(uNoise, vec2(vF.x * 0.55, vF.y * 0.13 - t * 0.55)).r * 0.55 + texture2D(uNoise, vec2(vF.x * 1.3, vF.y * 0.3 - t * 0.95)).g * 0.45; foam = max(foam, vFall * smoothstep(0.25, 0.62, fl + vFall * 0.16)); foam = max(foam, smoothstep(0.66, 0.9, fl) * 0.3);` : ""}
        c = mix(c, mix(vec3(0.07, 0.09, 0.16), vec3(0.93, 0.97, 1.0), day), foam);
        float a = clamp(1.0 - thru * 0.86 + fr * 0.6 + foam, 0.0, 1.0) * smoothstep(0.0, 0.05, depth + foam * 0.05 ${flow ? "+ vFall" : ""});
        float fogA = 1.0 - exp(-pow(length(vFogV) * fogDensity, 1.35)); c = mix(c, fogColor, fogA);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
export function makeWater(scene) {
  const g = new THREE.Group(); g.name = "water";
  const still = waterMaterial(), sea = waterMaterial({ sea: true }), creek = waterMaterial({ flow: true });
  const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200, 90, 90).rotateX(-Math.PI / 2).translate(700, SEA, 900), sea);
  seaMesh.renderOrder = 1; g.add(seaMesh);
  const disc = (x, y, z, rx, rz) => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2).scale(rx, 1, rz), still); m.position.set(x, y, z); m.renderOrder = 2; g.add(m); return m; };
  disc(LAKE.x, LAKE.y, LAKE.z, LAKE.rx * 1.3, LAKE.rz * 1.3);
  for (const k in POOLS) { const p = POOLS[k]; disc(p.x, p.y, p.z, p.rx * 1.14, p.rz * 1.14); }
  // the creek is a long ribbon that follows its points downhill
  const pts = [], curve = new THREE.CatmullRomCurve3(CREEK.map((c) => new THREE.Vector3(c[0], 0, c[1])), false, "centripetal"), N = 420;
  for (let i = 0; i <= N; i++) { const p = curve.getPoint(i / N), c = creekAt(p.x, p.z); pts.push({ x: p.x, z: p.z, y: c.y, w: c.w }); }
  const pos = [], fl = [], idx = []; let s = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    if (i) s += Math.hypot(p.x - a.x, p.z - a.z, p.y - a.y);
    const inLake = Math.hypot((p.x - LAKE.x) / LAKE.rx, (p.z - LAKE.z) / LAKE.rz) < 1.0 ? 0.6 : 0, fall = smooth(0.35, 1.4, Math.abs(b.y - a.y) / l), w = p.w * (fall > 0.2 ? 0.62 : 0.95) + 0.5;
    for (let k = -2; k <= 2; k++) { pos.push(p.x + (dx / l) * fall * 1.3 - (dz / l) * w * k * 0.5, p.y - inLake + (fall > 0.2 ? 0.55 - Math.abs(k) * 0.08 : 0), p.z + (dz / l) * fall * 1.3 + (dx / l) * w * k * 0.5); fl.push(k * w * 0.5, s, fall); }
    if (i) for (let k = 0; k < 4; k++) { const o = (i - 1) * 5 + k; idx.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); }
  });
  const cg = new THREE.BufferGeometry(); cg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute("aFlow", new THREE.Float32BufferAttribute(fl, 3)); cg.setIndex(idx);
  const cm = new THREE.Mesh(cg, creek); cm.frustumCulled = false; cm.renderOrder = 3; g.add(cm);
  scene.add(g);
  return g;
}

// ================================================================
//  LIGHT: what the sun and sky look like at any time of day
// ================================================================
// game.time: 0 = just before sunrise, 0.08 = morning, 0.35 = noon, 0.75 = sunset, 0.85 = night
//          time, sky top,   sky low,   sun color, sun,  sky light
const KEYS = [
  [0.000, "#1a2a52", "#6d6a8e", "#ffb27a", 0.25, 0.42],
  [0.030, "#3f68a8", "#f0b48e", "#ffb070", 1.5, 0.62],
  [0.080, "#3d86cf", "#e6dccb", "#ffd6a0", 3.3, 0.86],
  [0.200, "#2b74c4", "#b9d6e8", "#ffedcf", 4.25, 1.0],
  [0.500, "#2b74c4", "#b9d6e8", "#ffedcf", 4.25, 1.0],
  [0.640, "#3a7cc4", "#e2d8c4", "#ffd394", 3.75, 0.88],
  [0.715, "#40609c", "#f2c8a4", "#ffc48a", 2.7, 0.75],
  [0.755, "#37457e", "#e79c80", "#ff9a66", 1.5, 0.6],
  [0.800, "#151d42", "#4c4468", "#8aa0d8", 0.35, 0.34],
  [0.850, "#070d24", "#182447", "#9db4ea", 0.55, 0.3],
  [0.960, "#070d24", "#182447", "#9db4ea", 0.55, 0.3],
  [1.000, "#1a2a52", "#6d6a8e", "#ffb27a", 0.25, 0.42],
].map((k) => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), new THREE.Color(k[3]), k[4], k[5]]);
const tmpA = new THREE.Color(), tmpB = new THREE.Color();
export function lightAt(t, gray = 0) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = smooth(0, 1, clamp((t - a[0]) / (b[0] - a[0])));
  const top = tmpA.copy(a[1]).lerp(b[1], k).clone(), low = a[2].clone().lerp(b[2], k), sun = a[3].clone().lerp(b[3], k);
  let power = lerp(a[4], b[4], k), amb = lerp(a[5], b[5], k);
  if (gray > 0) {       // rain and snow clouds turn everything soft and gray
    const g1 = tmpB.setRGB(0.3, 0.35, 0.42).multiplyScalar(lerp(0.08, 1, clamp(power / 3))), g2 = new THREE.Color(0.56, 0.62, 0.68).multiplyScalar(lerp(0.1, 1, clamp(power / 3)));
    top.lerp(g1, gray * 0.85); low.lerp(g2, gray * 0.85); power *= 1 - 0.78 * gray; amb *= 1 + 0.25 * gray;
  }
  // the sun rises in the east, swings through the south, and sets in the west
  const day = clamp((t - 0.008) / 0.757), ang = Math.PI * (0.035 + day * 0.93);
  const sunDir = new THREE.Vector3(Math.cos(ang), Math.sin(ang) * 0.86, 0.5).normalize();
  const nt = t > 0.765 ? (t - 0.765) / 0.245 : t < 0.01 ? 1 : 0, na = Math.PI * (0.16 + nt * 0.62);
  const moonDir = new THREE.Vector3(Math.cos(na), Math.sin(na) * 0.8, -0.45).normalize();
  const night = t < 0.03 ? 1 - smooth(0, 0.03, t) : smooth(0.752, 0.83, t);
  return { top, low, sun, power, amb, sunDir, moonDir, night };
}
