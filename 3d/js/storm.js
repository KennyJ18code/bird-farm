/*
  ================================================================
   storm.js — LIGHTNING AND THUNDER
  ================================================================
  The lightning is always far away, up in the mountains. First you see
  the flash, and THEN you hear the rumble. That's real: light gets to
  you right away, but sound is slow. Count the seconds in between!
  Three seconds means the lightning was one kilometer away.
*/
import * as THREE from "../lib/three.module.js";
import { heightAt, clamp } from "./world.js";
import { me } from "./player.js";

// The flash is one soft glow that fades away. Never make it blink fast: quick flashing can make some people sick.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;      // some people don't like flashing lights
export function makeThunder(world) {
  const glow = new THREE.AmbientLight("#cfdcff", 0), mat = new THREE.MeshBasicMaterial({ color: "#eef3ff", transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide }); world.scene.add(glow);
  let bolt = null, t = 6, flash = 0, rumble = -1, far = 0;
  const strike = () => {
    if (bolt) { world.scene.remove(bolt); bolt.geometry.dispose(); } const a = Math.random() * Math.PI * 2, d = 420 + Math.random() * 500, x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d, pos = [], idx = []; far = d;
    // a zigzag from the cloud to the ground, with a few little forks
    const zig = (x0, y0, z0, y1, w, fork) => { let X = x0, Z = z0, p = 0; const n = Math.ceil((y0 - y1) / 16); for (let i = 0; i <= n; i++) { const y = y0 + ((y1 - y0) * i) / n, k = w * (1 - (i / n) * 0.6), cs = Math.cos(a), sn = -Math.sin(a), o = pos.length / 3; pos.push(X - cs * k, y, Z - sn * k, X + cs * k, y, Z + sn * k); if (i) idx.push(p, p + 1, o, p + 1, o + 1, o); p = o; const j = (Math.random() - 0.5) * 24; X += cs * j; Z += sn * j; if (fork && i > 1 && Math.random() < 0.3) zig(X, y, Z, y - 50 - Math.random() * 60, w * 0.4, false); } };
    zig(x, 300, z, heightAt(x, z) - 5, 1.9, true); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); bolt = new THREE.Mesh(g, mat); bolt.frustumCulled = false; world.scene.add(bolt); flash = 0.55; rumble = far / 340;
  };
  const boom = (inside) => { const v = (inside ? 0.45 : 1) * clamp(1.25 - far / 1100, 0.3, 1); for (let i = 0; i < 5; i++) Sound.noise({ t: i * 0.34 + Math.random() * 0.2, dur: 1.5 + Math.random(), gain: 0.2 * v * (1 - i * 0.14), type: "lowpass", f: 190 - i * 22 }); };
  return { strike, update(dt, on, inside) {
    if (on) { t -= dt; if (t <= 0) { t = 12 + Math.random() * 26; strike(); } }
    if (rumble > 0) { rumble -= dt; if (rumble <= 0) boom(inside); }
    flash = Math.max(0, flash - dt); const f = flash > 0 ? clamp(flash * 2) * (0.85 + 0.15 * Math.sin(flash * 12)) : 0; glow.intensity = calm || inside ? 0 : f * 1.4; mat.opacity = clamp(f * 1.4);
  } };
}
