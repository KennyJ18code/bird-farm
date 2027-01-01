// A work-in-progress viewer: drag to look around. (main.js replaces this when the game is ready.)
import * as THREE from "../lib/three.module.js";
import { buildLand, heightAt } from "./world.js";
import { makeLand, makeSky, makeWater, shared, lightAt } from "./land.js";
const cv = document.getElementById("view"), dev = document.getElementById("dev");
import { makeGrass, makeForest, makeSmallThings, QUALITY } from "./plants.js";
const t0 = performance.now();
buildLand(); const t1 = performance.now();
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.1, 4000);
scene.fog = new THREE.FogExp2("#bcdcee", 0.0019);
makeLand(scene); makeSky(scene); makeWater(scene);
const Q = QUALITY.high, grass = makeGrass(scene, Q.grass, Q.grassR), forest = makeForest(scene, Q), small = makeSmallThings(scene, Q, forest.mats);
const t2 = performance.now();
const sun = new THREE.DirectionalLight("#fff", 3); sun.castShadow = true; scene.add(sun, sun.target);
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 260 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
const hemi = new THREE.HemisphereLight("#bcdcee", "#6b6a45", 1); scene.add(hemi);
const V = { x: 0, y: 24, z: 48, yaw: 0, pitch: -0.25, time: 0.3, gray: 0 };
function fit() { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener("resize", fit); fit();
let drag = null;
cv.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; });
addEventListener("pointermove", (e) => { if (!drag) return; V.yaw -= (e.clientX - drag[0]) * 0.004; V.pitch -= (e.clientY - drag[1]) * 0.004; drag = [e.clientX, e.clientY]; });
addEventListener("pointerup", () => { drag = null; });
const start = performance.now();
function draw() {
  shared.uTime.value = (performance.now() - start) / 1000;
  const L = lightAt(V.time, V.gray);
  shared.uSkyTop.value.copy(L.top); shared.uSkyLow.value.copy(L.low); shared.uSun.value.copy(L.sunDir); shared.uMoon.value.copy(L.moonDir); shared.uSunColor.value.copy(L.sun); shared.uNight.value = L.night; shared.uSunGlow.value = 1 - L.night;
  scene.fog.color.copy(L.low); hemi.color.copy(L.low); hemi.intensity = L.amb * 1.5;
  const d = L.night > 0.5 ? L.moonDir : L.sunDir; sun.position.copy(cam.position).addScaledVector(d, 100); sun.target.position.copy(cam.position); sun.color.copy(L.sun); sun.intensity = L.power;
  cam.position.set(V.x, V.y, V.z); cam.rotation.set(V.pitch, V.yaw, 0, "YXZ");
  shared.uCam.value.copy(cam.position); forest.update(cam.position, V.yaw); small.update(cam.position);
  sun.target.position.set(V.x - Math.sin(V.yaw) * 30, heightAt(V.x, V.z), V.z - Math.cos(V.yaw) * 30); sun.position.copy(sun.target.position).addScaledVector(d, 130);
  renderer.render(scene, cam);
}
Object.assign(window, { forest, small, grass, V, draw, THREE, scene, cam, renderer, shared, heightAt });
window.shot = async (name, o = {}) => { Object.assign(V, o); if (o.up !== undefined) V.y = heightAt(V.x, V.z) + o.up; draw(); const b = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.85)); await fetch("/__shot/" + name + ".jpg", { method: "POST", body: b }); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
renderer.setAnimationLoop(draw);
dev.textContent = `land ${Math.round(t1 - t0)} ms · plants ${Math.round(t2 - t1)} ms · ${forest.total} trees · drag to look around`;

// WATCH MODE: open index.html?watch and the page reloads itself whenever a file changes.
// It remembers where you were looking, so you stay in the same spot.
if (new URLSearchParams(location.search).has("watch")) {
  try { Object.assign(V, JSON.parse(sessionStorage.getItem("watchView") || "{}")); } catch (e) { /* first visit */ }
  const files = ["index.html", "js/preview.js", "js/world.js", "js/land.js", "js/textures.js", "js/plants.js"];
  const stamp = async () => (await Promise.all(files.map((f) => fetch(f, { method: "HEAD", cache: "no-store" }).then((r) => r.headers.get("last-modified"))))).join("|");
  let seen = null;
  setInterval(async () => {
    try {
      const now = await stamp();
      if (seen && now !== seen) { sessionStorage.setItem("watchView", JSON.stringify(V)); location.reload(); }
      seen = now;
    } catch (e) { /* the server is resting; try again soon */ }
  }, 2500);
  dev.textContent += " · watching for changes";
}
