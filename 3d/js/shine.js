/*
  ================================================================
   shine.js — MAKING THE PICTURE BEAUTIFUL
  ================================================================
  The world is drawn into a hidden picture first. Then we do what a movie
  studio does to a film before you see it:

    1. SOFT SHADE   corners, and spots where things touch, get a bit darker
    2. GLOW         bright things (sun, fire, crystals) spill light around them
    3. SUNBEAMS     light streams between the trees when you look at the sun
    4. COLOR        richer color, and darker picture corners

  Want to change the look? Try the numbers in LOOK, right below!
*/
import * as THREE from "../lib/three.module.js";

const LOOK = { shade: 1.0, shadeSize: 1.1, glow: 0.55, beams: 0.5, color: 1.07, corners: 0.2 };

const VERT = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false, blending: THREE.NoBlending });
const u = (value) => ({ value });

// How far away is this dot? (the depth picture remembers)
const DEPTH = `uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan;
float far(vec2 p){ float d = texture2D(tDepth, p).x; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 spot(vec2 p){ float z = far(p); return vec3((p * 2.0 - 1.0) * uTan * z, -z); }`;

export function makeShine(renderer, scene, cam, sunPos, sunColor, mark) {
  const gl = renderer.getContext(); if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;      // a very old tablet: just draw the plain picture
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const quad = new THREE.Mesh(tri, null), stage = new THREE.Scene(); quad.frustumCulled = false; stage.add(quad);
  const soft = (type = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const ao = soft(THREE.UnsignedByteType), ao2 = soft(THREE.UnsignedByteType), rays = soft(THREE.UnsignedByteType), rays2 = soft(THREE.UnsignedByteType), N = 5, down = [], up = []; for (let i = 0; i < N; i++) { down.push(soft()); up.push(soft()); }
  const nf = u(new THREE.Vector2()), tan = u(new THREE.Vector2()), depth = u(main.depthTexture);

  // ---------- 1. Soft shade ----------
  // Look at 10 dots around each dot. If they stick out in front of it, less light gets in there.
  // Grass doesn't count (it marks itself with a see-through number of 0), or every blade would leave a dark squiggle on the ground.
  const mAO = pass(`${DEPTH} varying vec2 vUv; uniform sampler2D tPic; uniform vec2 uPx; uniform float uSize;
    void main(){ vec3 P = spot(vUv); float z = -P.z; bool lawn = z < 50.0; float me = lawn ? texture2D(tPic, vUv).a : 1.0; if (z > 70.0 || me < 0.05) { gl_FragColor = vec4(1.0); return; }
      vec3 r = spot(vUv + vec2(uPx.x, 0.0)) - P, l = P - spot(vUv - vec2(uPx.x, 0.0)), t = spot(vUv + vec2(0.0, uPx.y)) - P, b = P - spot(vUv - vec2(0.0, uPx.y));
      vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float size = uSize * (1.0 + z * 0.03), spin = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))), sum = 0.0; vec2 R = min(vec2(0.16), size / (uTan * z * 2.0));
      for (int i = 0; i < 10; i++) { float f = (float(i) + 0.5) / 10.0, a = spin + f * 15.08; vec2 at = vUv + vec2(cos(a), sin(a)) * R * f; vec3 v = spot(at) - P; float d2 = dot(v, v); sum += (lawn ? texture2D(tPic, at).a : 1.0) * max(0.0, dot(v, N) - 0.012 * z * 0.25 - 0.02) / (d2 + 0.03) * pow(max(0.0, 1.0 - d2 / (size * size * 1.6)), 2.0); }
      gl_FragColor = vec4(mix(clamp(1.0 - sum * 0.2 * size * me, 0.0, 1.0), 1.0, smoothstep(40.0, 70.0, z))); }`, { tDepth: depth, tPic: u(main.texture), uNF: nf, uTan: tan, uPx: u(new THREE.Vector2()), uSize: u(LOOK.shadeSize) });
  const mBlur = pass(`${DEPTH} varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir;
    void main(){ float z = far(vUv), s = 0.0, w = 0.0; for (int i = -3; i <= 3; i++) { vec2 p = vUv + uDir * float(i); float k = exp(-float(i * i) * 0.14) * max(0.0, 1.0 - abs(far(p) - z) / (0.06 * z + 0.05)) + 1e-4; s += texture2D(tMap, p).r * k; w += k; } gl_FragColor = vec4(s / w); }`, { tDepth: depth, uNF: nf, uTan: tan, tMap: u(null), uDir: u(new THREE.Vector2()) });

  // ---------- 2. Glow: shrink the bright parts again and again, then grow them back, soft and wide ----------
  const mDown = pass(`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uFirst;
    vec3 g(vec2 o){ vec3 c = min(texture2D(tMap, vUv + o * uPx).rgb, vec3(12.0)); if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= max(0.0, l - 1.0) / max(l, 1e-3) / (1.0 + l * 0.25); } return c; }
    void main(){ gl_FragColor = vec4(g(vec2(0.0)) * 0.25 + (g(vec2(-1.0, -1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0, 1.0))) * 0.1875, 1.0); }`, { tMap: u(null), uPx: u(new THREE.Vector2()), uFirst: u(0) });
  const mUp = pass(`varying vec2 vUv; uniform sampler2D tMap, tAdd; uniform vec2 uPx;
    vec3 g(float x, float y){ return texture2D(tMap, vUv + vec2(x, y) * uPx).rgb; }
    void main(){ vec3 c = g(0.0, 0.0) * 4.0 + (g(1.0, 0.0) + g(-1.0, 0.0) + g(0.0, 1.0) + g(0.0, -1.0)) * 2.0 + g(1.0, 1.0) + g(-1.0, 1.0) + g(1.0, -1.0) + g(-1.0, -1.0); gl_FragColor = vec4(c / 16.0 + texture2D(tAdd, vUv).rgb, 1.0); }`, { tMap: u(null), tAdd: u(null), uPx: u(new THREE.Vector2()) });

  // ---------- 3. Sunbeams: smear the bright sky away from the sun. Trees in the way leave gaps ----------
  const mSky = pass(`uniform sampler2D tDepth, tMap; varying vec2 vUv; uniform vec2 uSun; uniform float uWide; void main(){ float d = length((vUv - uSun) * vec2(uWide, 1.0)); gl_FragColor = vec4(step(0.99995, texture2D(tDepth, vUv).x) * smoothstep(0.75, 0.0, d)); }`, { tDepth: depth, tMap: u(null), uSun: u(new THREE.Vector2()), uWide: u(1) });
  const mRays = pass(`uniform sampler2D tMap; varying vec2 vUv; uniform vec2 uSun; void main(){ vec2 s = (uSun - vUv) / 20.0 * 0.85, p = vUv + s * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))); float c = 0.0, k = 1.0; for (int i = 0; i < 20; i++) { c += texture2D(tMap, p).r * k; k *= 0.95; p += s; } gl_FragColor = vec4(c / 12.8); }`, { tMap: u(null), uSun: mSky.uniforms.uSun });

  // ---------- 4. Put it all together ----------
  const mOut = pass(`#define TONE_MAPPING
    uniform float toneMappingExposure; uniform sampler2D tMap, tAO, tGlow, tRays; uniform float uShade, uGlow, uBeams, uColor, uCorners; uniform vec3 uSunCol; varying vec2 vUv;
    vec3 toneMapping(vec3 c){ c *= toneMappingExposure; float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24, n = 1.0 - d * d / (p + d - 0.76); c *= n / p; return mix(c, vec3(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0)); }
    void main(){ vec3 c = max(texture2D(tMap, vUv).rgb, 0.0); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), a = texture2D(tAO, vUv).r;
      a = mix(1.0, a, uShade * (1.0 - 0.35 * smoothstep(0.35, 1.3, l))); a = mix(a, 1.0, 0.7 * clamp((c.g - max(c.b, c.r * 0.92)) / max(c.g, 1e-4) * 3.0, 0.0, 1.0));      // (go easy on grass, or every blade gets a smudge)
      c *= mix(vec3(a), vec3(1.0), (1.0 - a) * vec3(0.16, 0.1, 0.06));
      c += texture2D(tGlow, vUv).rgb * uGlow; c += uSunCol * texture2D(tRays, vUv).r * uBeams; gl_FragColor = vec4(c, 1.0);
      ${THREE.ShaderChunk.tonemapping_fragment}
      c = gl_FragColor.rgb; l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(l), c, uColor)); vec2 q = vUv - 0.5; c *= 1.0 - uCorners * smoothstep(0.18, 0.62, dot(q, q) * 1.5);
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(0.41666)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5) / 255.0, 1.0); }`,
    { toneMappingExposure: u(1), tMap: u(main.texture), tAO: u(ao.texture), tGlow: u(up[0].texture), tRays: u(rays2.texture), uShade: u(0), uGlow: u(0), uBeams: u(0), uColor: u(LOOK.color), uCorners: u(LOOK.corners), uSunCol: u(new THREE.Color()) });

  const draw = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(stage, flat); };
  const size = new THREE.Vector2(), sp = new THREE.Vector3(); let w = 0, h = 0;
  const fit = () => { renderer.getDrawingBufferSize(size); if (size.x === w && size.y === h) return; w = size.x; h = size.y; main.setSize(w, h); for (const t of [ao, ao2]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); for (const t of [rays, rays2]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); for (let i = 0; i < N; i++) { const s = 2 << i; down[i].setSize(Math.max(2, Math.ceil(w / s)), Math.max(2, Math.ceil(h / s))); up[i].setSize(Math.max(2, Math.ceil(w / s)), Math.max(2, Math.ceil(h / s))); } };

  // parts: { shade, glow, beams } — which extras to do. sun: how strong the sunshine is, 0 to 1
  return { look: LOOK, main, draw(parts, sun) {
    fit(); const clean = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, O = mOut.uniforms; renderer.setRenderTarget(main); mark.value = 1; renderer.render(scene, cam); mark.value = 0; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    nf.value.set(cam.near, cam.far); tan.value.y = Math.tan((cam.fov * Math.PI) / 360); tan.value.x = tan.value.y * cam.aspect;
    if (parts.shade) { mAO.uniforms.uPx.value.set(1 / w, 1 / h); draw(mAO, ao); const B = mBlur.uniforms; B.tMap.value = ao.texture; B.uDir.value.set(2 / w, 0); draw(mBlur, ao2); B.tMap.value = ao2.texture; B.uDir.value.set(0, 2 / h); draw(mBlur, ao); }
    if (parts.glow) { const D = mDown.uniforms, U = mUp.uniforms; let from = main, fw = w, fh = h; for (let i = 0; i < N; i++) { D.tMap.value = from.texture; D.uPx.value.set(1 / fw, 1 / fh); D.uFirst.value = i ? 0 : 1; draw(mDown, down[i]); from = down[i]; fw = from.width; fh = from.height; } from = down[N - 1]; for (let i = N - 2; i >= 0; i--) { U.tMap.value = from.texture; U.uPx.value.set(1 / from.width, 1 / from.height); U.tAdd.value = down[i].texture; draw(mUp, up[i]); from = up[i]; } }
    sp.copy(sunPos.value).multiplyScalar(1000).add(cam.position).project(cam); const near = Math.max(0, 1 - Math.max(0, Math.hypot(sp.x, sp.y) - 0.8) / 0.9), beam = parts.beams && sp.z < 1 ? near * sun * LOOK.beams : 0;
    if (beam > 0.01) { mSky.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); mSky.uniforms.uWide.value = cam.aspect; draw(mSky, rays); mRays.uniforms.tMap.value = rays.texture; draw(mRays, rays2); }
    O.toneMappingExposure.value = renderer.toneMappingExposure; O.uShade.value = parts.shade ? LOOK.shade : 0; O.uGlow.value = parts.glow ? LOOK.glow / 2.5 : 0; O.uBeams.value = beam; O.uSunCol.value.copy(sunColor.value); draw(mOut, null);
    renderer.autoClear = clean; renderer.shadowMap.autoUpdate = shadows; } };
}
