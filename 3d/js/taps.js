/*
  ================================================================
   taps.js — WHEN SOMETHING GOES WRONG, KEEP PLAYING
  ================================================================
  If one part of the game trips over something, the other parts keep
  going, and we write down what happened so a grown-up can fix it.
  (The buttons themselves are looked after in ../game.js: search for
  BUTTONS THAT ALWAYS WORK.)
*/
const KEY = "birdfarm3d.oops"; let n = 0;
export const troubles = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; } };
export function oops(where, e) {
  if (n++ > 20) return; console.warn(where, e); const text = `${where}: ${(e && (e.stack || e.message)) || e}`.slice(0, 400), L = troubles(); if (L.some((q) => q.text === text)) return;
  L.push({ when: new Date().toLocaleString(), text }); try { localStorage.setItem(KEY, JSON.stringify(L.slice(-5))); } catch (x) { /* storage is full */ }
}
addEventListener("error", (e) => oops("page", e.error || e.message)); addEventListener("unhandledrejection", (e) => oops("promise", e.reason));
// Do one part of the game. If it breaks, the other parts keep going
export const safely = (where, f) => { try { return f(); } catch (e) { oops(where, e); } };

// A busy iPad sometimes throws the 3D picture away. Save, wait for it to come back, and if it doesn't, start the page again
export function watchPicture(cv, keep) {
  let timer = 0; cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); oops("picture", "the iPad ran out of room for the 3D picture"); keep(); timer = setTimeout(() => location.reload(), 4000); });
  cv.addEventListener("webglcontextrestored", () => clearTimeout(timer));
}
