/*
  ================================================================
   birdpaint.js — PAINTING A BIRD FROM ITS GENES
  ================================================================
  game.js works out what a bird's genes look like: "body is buff, neck is
  gold, feathers are laced in black". Here we decide which SPOT on the
  bird gets which color and pattern.

  For every spot we fill in:
    c1  the main color          c2  the pattern's color
    p1  how much barring, lacing, pencilling, spangling      (0 to 1 each)
    p2  how much mottling, dots, center stripe, splash       (0 to 1 each)
    sh  a shiny color (like the green gleam on a black rooster), and how strong
*/
import * as THREE from "../lib/three.module.js";
import { clamp, lerp, smooth } from "./world.js";

const cache = new Map(), tmp = new THREE.Color();
export function rgbOf(hex) {       // "#FF8800" -> [1, 0.53, 0]
  if (Array.isArray(hex)) return hex;
  let c = cache.get(hex); if (!c) { tmp.setStyle(hex, THREE.LinearSRGBColorSpace); c = [tmp.r, tmp.g, tmp.b]; cache.set(hex, c); }
  return c;
}
const mix = (a, b, t) => { a = rgbOf(a); b = rgbOf(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
const lum = (c) => { c = rgbOf(c); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; };
const dark = (c, t) => mix(c, "#000000", t), pale = (c, t) => mix(c, "#ffffff", t);
const GREEN = "#2f9a6a", PURPLE = "#6a4ab8", BLUE = "#2f6ad0";
// A blotchy random number that stays the same for the same spot
const blotch = (x, y, z) => Math.sin(x * 23 + Math.sin(z * 17) * 2) * Math.sin(y * 19 + 1.3) * Math.sin(z * 21 + Math.sin(x * 11) * 2);

const PATTERN = {        // pattern name -> which slider to push
  barred: ["p1", 0], laced: ["p1", 1], dlaced: ["p1", 2], pencil: ["p1", 2], spangled: ["p1", 3],
  mottled: ["p2", 0], flecks: ["p2", 0], dots: ["p2", 1], splash: ["p2", 3],
};
export function painter(L, { baby, male }) {
  const sp = L.species, O = { c1: null, c2: [0, 0, 0], p1: [0, 0, 0, 0], p2: [0, 0, 0, 0], sh: [0, 0, 0, 0] };
  const set = (c) => { O.c1 = rgbOf(c); }, over = (c, t) => { if (c && t > 0.004) O.c1 = mix(O.c1, c, clamp(t)); };
  const pat = (name, color, k = 1) => { const s = PATTERN[name]; if (s && color) { O[s[0]][s[1]] = clamp(k); O.c2 = rgbOf(color); } };
  const shine = (c, k) => { const q = rgbOf(c); O.sh = [q[0], q[1], q[2], k]; };
  const reset = () => { O.p1 = [0, 0, 0, 0]; O.p2 = [0, 0, 0, 0]; O.sh = [0, 0, 0, 0]; O.c2 = [0, 0, 0]; };
  const feather = (k) => k.part === "skin" || k.part === "hackle" || k.part === "saddle";
  const gloss = () => { const l = lum(O.c1); if (l < 0.24) shine(GREEN, (0.24 - l) * 3.2); };

  // parts that work the same on every kind of bird
  const common = (k) => {
    switch (k.part) {
      case "eye": set(L.eye || (baby ? "#1a120c" : sp === "chicken" ? "#c8641e" : sp === "duck" || sp === "goose" ? "#4a2a18" : "#6a3a1c")); return true;
      case "lid": set(mix(L.face || L.head || L.body, "#b08a78", 0.35)); return true;
      case "rim": set(dark(L.face || L.head || L.body, 0.22)); return true;
      case "leg": set(baby ? L.feet || L.legs || "#E8B070" : L.feet || L.legs || "#E8B84A"); return true;
      case "knee": set(L.knee || dark(L.legs, 0.1)); return true;
      case "claw": set(mix(L.feet || L.legs || "#8a7a60", "#3a3028", 0.55)); return true;
      case "comb": set(mix(L.comb, "#7a1010", 0.25 * (1 - k.t))); return true;
      case "wattle": set(L.wattle || L.comb || "#D8303A"); return true;
      case "lobe": set(L.earlobe || L.comb); return true;
      case "face": set(L.face || L.comb); return true;
      case "caruncle": set(L.caruncle); return true;
      case "knob": set(L.knob); return true;
      case "casque": set(L.casque); return true;
      case "dewlap": set(L.dewlap); return true;
      case "beak": set(mix(L.beak || "#D8C49A", "#4a3a28", 0.25 * smooth(0.5, 1, k.t))); return true;
      case "bill": set(L.bill); if (L.billTip) over(L.billTip, smooth(1 - L.billTipK - 0.1, 1 - L.billTipK + 0.06, k.t)); if (L.band) over(L.band, smooth(0.66, 0.74, k.t) * smooth(0.92, 0.85, k.t)); if (sp === "duck" && !L.caruncle) over("#2a2a26", smooth(0.93, 0.99, k.t) * 0.7); return true;
      case "crest": set(L.crestColor || L.crest); return true;
      case "muff": set(L.muffs); gloss(); return true;
      case "tuft": set(L.tufts); return true;
      case "beard": set(L.beard); return true;
      case "ear": set(L.ear); shine(PURPLE, 0.5); return true;
      case "plume": set(L.plume); return true;
      case "curl": set(L.curl); shine(GREEN, 0.5); return true;
      case "peacrest": set(k.t > 0.6 ? L.crest : mix(L.crest, "#d8d0c0", 0.5)); shine(BLUE, L.noStripes ? 0 : 0.5); return true;
    }
    return false;
  };
  if (baby) return (k) => {          // baby fluff, with stripes or a spot
    reset(); if (common(k)) return O; set(L.chick || "#F4DC8A");
    if (k.part === "skin") {
      over(pale(L.chick, 0.45), smooth(0.55, 0.85, k.a) * 0.8);
      if (L.chickStripe) { const a = k.a; over(L.chickStripe, smooth(0.13, 0.07, a) * 0.9); over(L.chickStripe, smooth(0.05, 0.02, Math.abs(a - 0.3)) * (k.h < 0.5 ? 0.85 : 0.5)); if (k.h > 0.4) over(L.chickStripe, smooth(0.012, 0.004, Math.abs(k.y - 0.342)) * 0.8); }
      if (L.chickSpot) { const r = L.chickSpotBig ? 0.055 : 0.034; over(L.chickSpot, smooth(r, r * 0.6, Math.hypot(k.x, k.z - 0.07, (k.y - 0.4) * 0.7)) * k.w); if (sp === "duck") over(L.chickSpot, smooth(0.5, 0.75, k.a) * smooth(0.5, 0, k.h)); }
    } else if (k.part === "wing" && L.chickStripe) over(L.chickStripe, 0.45);
    return O;
  };

  const P = {
    chicken(k) {
      const tone = lum(L.body), columbian = !L.pattern && tone > 0.3 && lum(L.hackle) < tone * 0.72, wild = male && !L.henny && lum(L.body) < 0.2 && lum(L.hackle) > 0.3;
      const bodyPat = (kk = 1) => { if (!L.pattern) return; pat(L.pattern, L.mark, (L.markA || 0.8) * kk * (L.pattern === "pencil" ? 1.2 : L.pattern === "flecks" ? 0.6 : 1.15)); };
      const neckish = () => { set(male ? L.hackle : mix(L.neck, L.hackle, 0.5)); if (columbian) { set(mix(L.body, "#ffffff", 0.05)); O.c2 = rgbOf(L.mark); O.p2[2] = 1; } else if (L.pattern && L.pattern !== "barred" && L.pattern !== "mottled" && L.pattern !== "flecks" && L.pattern !== "splash" && lum(L.mark) < lum(L.hackle) * 0.7) { O.c2 = rgbOf(L.mark); O.p2[2] = 0.85; } else bodyPat(); };
      if (k.part === "skin") {
        if (k.bare) { set(mix(L.comb, "#e88a70", 0.25)); return; }
        const nk = smooth(0.25, 0.75, k.w);
        if (nk > 0.5) { neckish(); if (male) over(L.body, smooth(0.62, 0.85, k.a) * (1 - k.h) * (wild ? 0.35 : 0.3)); }
        else {
          set(L.body); bodyPat();
          if (male && !L.henny) { over(L.wing, smooth(0.34, 0.2, k.a) * smooth(0.14, 0.04, k.z) * (wild ? 1 : 0.5)); if (k.z < -0.06) over(L.hackle, smooth(0.36, 0.2, k.a) * (columbian ? 0 : 1)); }
          over(L.light, smooth(0.72, 0.95, k.a) * 0.35);
          if (wild && k.a < 0.34) O.p1 = [0, 0, 0, 0];
        }
      } else if (k.part === "hackle" || k.part === "saddle") { neckish(); over(pale(O.c1, 0.25), smooth(0.4, 1, k.t || 0) * 0.3); if (lum(O.c1) > 0.2) shine("#ffcf80", 0.25); }
      else if (k.part === "wing") { set(L.wing); bodyPat(); if (wild) { over(L.mark, smooth(0.52, 0.6, k.i) * smooth(0.82, 0.74, k.i) * 0.9); if (k.i > 0.5 && k.i < 0.85) shine(GREEN, 0.7); } }
      else if (k.part === "flight") { set(mix(L.wing, L.tail, columbian ? 0.45 * (1 - k.i) : 0.12)); bodyPat(0.9); }
      else if (k.part === "tail" || k.part === "sickle" || k.part === "tail2") { set(k.part === "tail2" ? mix(L.tail2, L.body, 0.3) : L.tail); if (L.pattern && L.pattern !== "pencil") bodyPat(0.9); }
      else if (k.part === "thigh") { set(mix(L.body, L.light, 0.15)); bodyPat(0.8); }
      else if (k.part === "footfeather") { set(mix(L.body, L.tail, 0.3)); bodyPat(0.7); }
      gloss(); if (k.part === "sickle" && O.sh[3] > 0) O.sh[3] = Math.min(1, O.sh[3] * 1.5);
    },
    duck(k) {
      const scal = () => { if (L.scallop) { O.c2 = rgbOf(L.scallop); O.p1[1] = 0.75; } };
      if (k.part === "skin") {
        const nk = smooth(0.3, 0.7, k.w);
        set(L.body); scal(); over(L.light, smooth(0.6, 0.9, k.a) * 0.5);
        if (L.back) over(L.back, smooth(0.36, 0.3, k.a) * smooth(0.16, 0.08, k.z) * (1 - nk));
        if (L.chest) over(L.chest, smooth(0.02, 0.09, k.z) * Math.max(smooth(0.88, 0.7, k.a), smooth(0.12, 0.18, k.z)) * (1 - nk));
        over(L.neck, nk); over(L.head, smooth(0.32, 0.42, k.u) * nk); if (k.h > 0.3 || nk > 0.5) { O.p1[1] *= 0.3; }
        if (L.ring) over(L.ring, smooth(0.05, 0.03, Math.abs(k.u - 0.27)) * nk * smooth(0, 0.12, k.a));
        if (L.bib) over(L.bib, Math.max(smooth(0.05, 0.12, k.z) * smooth(0.45, 0.55, k.a) * (1 - nk), nk * smooth(0.6, 0.72, k.a) * smooth(0.6, 0.45, k.u)));
        if (L.cap) over(L.cap, k.h * smooth(0.3, 0.55, (k.y - headY) / 0.05 + 0.4));
        if (L.stripe && k.h > 0.3) over(L.stripe, Math.max(smooth(0.012, 0.006, Math.abs(k.y - headY - 0.012)), smooth(0.025, 0.045, k.y - headY)) * 0.9);
        if (male && L.ring && nk > 0.5 && k.u > 0.3) shine(GREEN, 0.9); else gloss();
      } else if (k.part === "wing") { set(L.back && !L.caruncle ? L.back : L.wing); scal(); if (L.wingPatch) over(L.wingPatch, smooth(0.5, 0.4, k.i) * smooth(0.5, 0.1, Math.abs(k.j))); gloss(); }
      else if (k.part === "flight") { set(dark(L.wing, 0.12)); if (L.speculum && k.i > 0.3 && k.i < 0.66) { set(L.speculum); shine(PURPLE, 0.8); over("#F6F4EE", smooth(0.86, 0.93, k.t)); } else gloss(); }
      else if (k.part === "tail") { set(L.tail); gloss(); } else set(L.body);
    },
    goose(k) {
      if (k.part === "skin") {
        const nk = smooth(0.3, 0.7, k.w); set(L.body); O.c2 = rgbOf(L.light); O.p1[1] = lum(L.body) < 0.75 ? 0.5 : 0;
        over(L.light, smooth(0.62, 0.9, k.a) * 0.7); if (L.back) { over(L.back, smooth(0.46, 0.38, k.a) * (1 - nk)); }
        over(L.neck, nk); over(L.head, k.h); if (L.back && nk > 0.5) over(L.back, smooth(0.35, 0.6, k.u));
        if (L.neckStripe) over(L.neckStripe, nk * smooth(0.26, 0.17, k.a)); if (L.face) over(L.face, k.h * smooth(-0.01, 0.02, k.z - headZ)); if (nk > 0.5) O.p1[1] *= 0.2;
        if (L.swan && lum(L.body) < 0.1) gloss();
      } else if (k.part === "wing") { set(L.back || L.wing); O.c2 = rgbOf(L.light); O.p1[1] = lum(L.wing) < 0.75 ? 0.7 : 0; }
      else if (k.part === "flight") { set(L.wingTip && k.i < 0.55 ? L.wingTip : dark(L.back || L.wing, 0.1)); O.c2 = rgbOf(L.light); O.p1[1] = lum(L.wing) < 0.75 && !L.wingTip ? 0.5 : 0; }
      else if (k.part === "tail") { set(L.tail); if (!L.swan && lum(L.tail) < 0.7) { O.c2 = rgbOf("#F4F2EC"); O.p1[3] = 0.9; } } else set(L.body);
    },
    quail(k) {
      const streak = L.pattern === "streak", scaled = L.pattern === "scaled", busy = (q) => { O.c2 = rgbOf(streak ? L.light : dark(L.shade, 0.1)); if (streak) { O.p2[2] = 0.6 * q; O.p1[2] = 0; } if (scaled) O.p1[1] = 0.75 * q; };
      if (k.part === "skin") {
        const nk = smooth(0.35, 0.75, k.w); set(mix(L.body, L.shade, streak ? 0.25 * smooth(0.4, 0.1, k.a) : 0)); busy(1);
        if (L.breast) { const t = smooth(0.34, 0.5, k.a) * smooth(-0.06, 0.05, k.z) * (1 - nk); over(L.breast, t); if (t > 0.5 && !scaled) O.p2[2] = 0; if (t > 0.5 && L.breastSpots) { O.c2 = rgbOf(L.breastSpots); O.p2[1] = 0.9; } }
        if (L.belly) over(L.belly, smooth(0.62, 0.78, k.a) * (1 - nk)); over(L.head, nk); if (nk > 0.5) { O.p2[2] *= 0.3; O.p1[1] *= 0.3; }
        if (L.face) over(L.face, k.w * smooth(-0.035, 0, k.z - headZ) * smooth(0.02, 0.0, k.y - headY)); if (L.brow) { over(L.brow, k.h * smooth(0.012, 0.006, Math.abs(k.y - headY - 0.026))); if (L.face) over(L.brow, nk * smooth(0.014, 0.007, Math.abs(k.y - headY + 0.04))); }
      } else if (k.part === "wing" || k.part === "flight") { set(L.wing); busy(1); if (k.part === "wing" && streak) { O.p1[0] = 0.3; } } else { set(L.body); busy(0.7); }
    },
    guinea(k) {
      const dots = () => { if (L.dot) { O.c2 = rgbOf(L.dot); O.p2[1] = 1; } else shine(PURPLE, 0.35); };
      if (k.part === "skin") { if (k.bare || k.h > 0.5) { set(mix(L.face, "#9ab4cc", 0.3 * smooth(0.3, 0.7, k.a))); return; } set(L.body); dots(); const nk = smooth(0.4, 0.8, k.w); over(dark(L.body, 0.3), nk); if (nk > 0.5) O.p2[1] = 0; if (L.pied) over("#F6F4EE", smooth(0.52, 0.62, k.a + blotch(k.x, k.y, k.z) * 0.2) * (L.pied === 2 ? 1 : 0.95) * (1 - nk)); if (L.pied && k.a > 0.6) O.p2[1] = 0; }
      else if (k.part === "flight") { set(dark(L.body, 0.12)); if (L.dot) { O.c2 = rgbOf(L.dot); O.p1[0] = 0.55; } } else { set(L.body); dots(); }
    },
    pheasant(k) {
      const scale = (c, t) => { if (c) { O.c2 = rgbOf(c); O.p1[1] = t; } }, edge = L.scallop || (male && !L.cape ? L.shade : null);
      if (k.part === "skin") {
        const nk = smooth(0.35, 0.7, k.w); set(L.body); scale(edge, 0.8); if (L.breast) over(L.breast, smooth(0.42, 0.56, k.a) * (1 - nk)); if (L.cape && male) { over("#E8B82A", smooth(0.33, 0.22, k.a) * smooth(0, -0.06, k.z)); if (k.a < 0.28 && k.z > -0.05) { over("#1E6A4A", 0.9); shine(GREEN, 0.8); } } else if (male && !L.mask && !L.crest && k.z < -0.14 && k.a < 0.4) over("#6E8A7A", 0.6);
        over(L.neck, nk); over(L.head, smooth(0.45, 0.6, k.u) * nk); if (nk > 0.5) O.p1[1] *= 0.15;
        if (L.ring) over(L.ring, smooth(0.07, 0.04, Math.abs(k.u - 0.2)) * nk); if (L.mask) { over(L.mask, k.h * smooth(0.016, 0.01, Math.abs(k.y - headY - 0.004))); over(L.mask, smooth(0.07, 0.04, Math.abs(k.u - 0.22)) * nk); }
        if (male && nk > 0.5 && lum(L.neck) < 0.5) shine(k.u > 0.6 ? PURPLE : GREEN, 0.9); else if (male && !L.cape && lum(L.body) < 0.5) shine("#d8603a", 0.35);
      } else if (k.part === "wing" || k.part === "flight") { set(L.wing); scale(edge || dark(L.wing, 0.4), 0.7); if (L.cape && male && lum(L.wing) < 0.35) shine(BLUE, 0.7); }
      else if (k.part === "tail") { set(L.tail); O.c2 = rgbOf(L.bars); O.p1[0] = 0.85; } else if (k.part === "cape") { set(L.cape); O.c2 = rgbOf(L.capeBar); O.p1[3] = 1; } else { set(mix(L.body, L.breast || L.body, 0.8)); scale(edge, 0.5); }
    },
    turkey(k) {
      if (k.part === "head") { set(L.head); return; }
      if (k.part === "skin") { if (k.bare || k.h > 0.5) { set(mix(L.wattle, L.head, smooth(0.5, 0.85, k.u + k.h * 0.4))); return; } set(mix(L.body, L.light, 0.12)); O.c2 = rgbOf(L.palm || dark(L.shade, 0.35)); O.p1[1] = L.palm ? 1 : lum(L.body) > 0.8 ? 0 : 0.85; if (lum(L.body) < 0.8) shine(mix(L.sheen, "#d08a3a", 0.35), clamp(L.sheenA * 2.4)); }
      else if (k.part === "flight") { set(L.wing); if (L.wingBar) { O.c2 = rgbOf(L.wingBar); O.p1[0] = 0.9; } } else if (k.part === "wing") { set(mix(L.body, L.wing, 0.35)); O.c2 = rgbOf(L.palm || L.shade); O.p1[1] = lum(L.body) > 0.8 && !L.palm ? 0 : 0.8; if (lum(L.body) < 0.8) shine(mix(L.sheen, "#d08a3a", 0.5), clamp(L.sheenA * 2.4)); }
      else if (k.part === "fan" || k.part === "tail") { set(L.tail); O.c2 = rgbOf(L.tailBand); O.p1[3] = 1; if (lum(L.tail) < 0.6) { O.p2[3] = 0.0; } shine("#c07a3a", lum(L.tail) < 0.5 ? 0.3 : 0); } else set(L.body);
    },
    flamingo(k) {
      if (k.part === "skin") { set(L.body); over(L.light, smooth(0.6, 0.95, k.a) * 0.4); over(L.neck, k.w); } else if (k.part === "wing") { set(mix(L.body, L.wing, smooth(0.1, 0.5, k.i))); O.c2 = rgbOf(L.light); O.p1[1] = 0.25; } else if (k.part === "flight") set(k.i < 0.35 ? L.wingTip : L.wing); else set(mix(L.body, L.wing, 0.35));
    },
    peafowl(k) {
      const pied = () => { if (L.pied && k.y !== undefined) over(L.pied, smooth(0.02, 0.12, blotch(k.x || 0.1, k.y, k.z) + (k.part === "flight" ? 0.1 : 0))); };
      if (k.part === "train") { const q = rgbOf(L.train), m = rgbOf(L.eyeMid), c = rgbOf(L.eyeCore); O.c1 = mix(L.train, L.trainDark, (k.i % 3) * 0.25); O.c2 = rgbOf(L.eyeRing); O.sh = [m[0], m[1], m[2], 1]; O.p1 = [c[0], c[1], c[2], 1]; void q; return; }
      if (k.part === "skin") {
        const nk = smooth(0.2, 0.6, k.w), eye = k.h * smooth(0.016, 0.009, Math.abs(k.y - headY - 0.004)); set(L.body); over(L.back, smooth(0.45, 0.25, k.a) * (1 - nk)); O.c2 = rgbOf(L.scales || dark(L.back, 0.45)); O.p1[1] = 0.8 * smooth(0.5, 0.3, k.a) * (1 - nk) + (L.scales ? nk * 0.5 : 0);
        over(L.neck, nk); over(L.head, k.h); if (!L.noStripes) { over("#F4F2EC", eye * smooth(-0.045, -0.01, k.z - headZ)); over("#F4F2EC", k.h * smooth(0.01, 0.005, Math.abs(k.y - headY - 0.026))); if (!male) over("#F0EADC", smooth(0.55, 0.75, k.a) * (1 - nk) * 0.8); } pied();
        if (male && !L.noStripes) shine(k.w > 0.3 ? (lum(L.neck) < 0.5 ? "#2aa0e0" : "#c8d8e0") : GREEN, 0.9); else if (!male && nk > 0.4) shine(GREEN, 0.5);
      } else if (k.part === "wing") { set(L.wing); if (L.wingBar) { O.c2 = rgbOf(L.wingBar); O.p1[0] = male ? 0.9 : 0.35; } pied(); gloss(); } else if (k.part === "flight") { set(male && !L.noStripes ? "#9A6A3E" : dark(L.wing, 0.1)); if (L.pied && k.i > 0.4) set(L.pied); } else if (k.part === "tail") set(male ? mix(L.back, "#6a5038", 0.5) : L.back); else { set(male ? mix(L.body, "#3a2e24", 0.4) : pale(L.body, 0.25)); }
    },
  };
  let headY = 0, headZ = 0;
  const fn = (k) => { reset(); if (k.part !== "head" && common(k)) return O; (P[sp] || P.chicken)(k); if (!O.c1) set(L.body); void feather; return O; };
  fn.head = (y, z) => { headY = y; headZ = z; };
  return fn;
}
