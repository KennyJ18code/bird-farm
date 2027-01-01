/*
  ================================================================
   hud.js — THE TITLE SCREEN AND THE CHARACTER CREATOR
  ================================================================
  maker is the character creator. Tap a color or a picture and your
  farmer changes right away. Drag to spin around and see the back.
*/
import { CHOICES, START_LOOK, randomLook, startAs, posePerson } from "./people.js";
import { clamp, damp, heightAt, smooth } from "./world.js";
import { me, setLook } from "./player.js";
import { floorAt } from "./kit.js";

const $ = (id) => document.getElementById(id), G3 = window.BIRD3D;
export const maker = { on: false, look: null, spin: 0, auto: true, tab: 0, done: null, t: 0, saved: null, close: false };
const TABS = [
  ["🧒", "Me", [["kid", "Boy or girl?"], ["skin", "Skin"], ["height", "Height"]]],
  ["🙂", "Face", [["eyes", "Eyes"], ["glasses", "Glasses"]]],
  ["💇", "Hair", [["hair", "Style"], ["hairColor", "Color"]]],
  ["👕", "Clothes", [["outfit", "Outfit"], ["top", "Shirt"], ["pattern", "Pattern"], ["bottom", "Pants"], ["boots", "Boots"]]],
  ["🎩", "Hat", [["hat", "Hat"]]],
];
const WORDS = { kid: ["👦 Boy", "👧 Girl"], glasses: { none: "None", round: "Round", square: "Square" }, hat: { none: "None", straw: "Straw hat", cap: "Cap", cowboy: "Cowboy", beanie: "Beanie" }, height: ["Small", "Short", "Medium", "Tall", "Very tall"] };
const nice = (s) => s[0].toUpperCase() + s.slice(1);

function draw() {
  const tabs = $("makerTabs"), body = $("makerBody"); tabs.textContent = ""; body.textContent = "";
  TABS.forEach(([icon, name], i) => { const b = document.createElement("button"); b.type = "button"; b.className = "mk-tab" + (i === maker.tab ? " on" : ""); b.setAttribute("aria-pressed", String(i === maker.tab)); b.innerHTML = `<i>${icon}</i><span>${name}</span>`; b.addEventListener("click", () => { maker.tab = i; draw(); Sound.tick(); }); tabs.append(b); });
  for (const [key, title] of TABS[maker.tab][2]) {
    const h = document.createElement("div"); h.className = "mk-title"; h.textContent = title; const row = document.createElement("div"); row.className = "mk-row" + (key === "kid" ? " big" : ""); row.setAttribute("role", "group"); row.setAttribute("aria-label", title);
    CHOICES[key].forEach((v, i) => {
      const b = document.createElement("button"), on = maker.look[key] === i; b.type = "button"; b.setAttribute("aria-pressed", String(on)); if (typeof v === "string" && v[0] === "#") { b.className = "sw" + (on ? " on" : ""); b.style.background = v; b.setAttribute("aria-label", `${title} ${i + 1}`); } else { const w = WORDS[key]; b.className = "chip" + (on ? " on" : ""); b.textContent = Array.isArray(w) ? w[i] : w ? w[v] : nice(v); }
      b.addEventListener("click", () => { maker.look = { ...maker.look, ...(key === "kid" && maker.look.kid !== i ? startAs(i) : {}), [key]: i }; rebuild(); const y = body.scrollTop; draw(); body.scrollTop = y; Sound.pop(); }); row.append(b);
    });
    body.append(h, row);
  }
}
function rebuild() { setLook(window.world3 ? window.world3.scene : maker.world.scene, maker.look); maker.hop = 1; }

// first: true when somebody is making a brand new farmer
export function openMaker(first, done) {
  if (me.mode !== "walk") return; maker.on = true; maker.first = first; maker.done = done || null; maker.saved = G3.farmer.look; maker.look = { ...START_LOOK, ...(G3.farmer.look || (first ? randomLook() : {})) }; maker.spin = 0; maker.auto = true; maker.t = 0; maker.tab = 0; $("farmerName").value = G3.farmer.name || ""; $("maker").hidden = false; document.body.classList.add("making"); rebuild(); draw(); if (typeof hideSheet === "function") hideSheet();
}
function finish() {
  const name = $("farmerName").value.trim().slice(0, 14); G3.farmer.name = name || G3.farmer.name || "Farmer"; G3.farmer.look = maker.look; G3.keep(); $("maker").hidden = true; maker.on = false; document.body.classList.remove("making"); me.camD = 2; me.pitch = -0.1; $("farmerName").blur(); Sound.fanfare(); const d = maker.done; maker.done = null; if (d) d(); else toast(`Looking good, ${G3.farmer.name}!`, 1800);
}
$("makerDone").addEventListener("click", finish); $("makerDice").addEventListener("click", () => { maker.look = randomLook(maker.look.kid); rebuild(); draw(); Sound.sparkle(); });
$("farmerName").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") finish(); });
{ let x = null; const v = $("view"); v.addEventListener("pointerdown", (e) => { if (maker.on) { x = e.clientX; maker.auto = false; } }); addEventListener("pointermove", (e) => { if (x !== null) { maker.spin += (e.clientX - x) * 0.012; x = e.clientX; } }); addEventListener("pointerup", () => { x = null; }); }

// Runs while the title or the creator is showing: a slow, pretty camera
export function updateMaker(dt, cam, m, world) {
  maker.world = world; maker.t += dt; const wide = innerWidth > innerHeight;
  if (maker.on) {
    const p = m.person; if (!p) return; maker.hop = Math.max(0, (maker.hop || 0) - dt * 2.4); if (maker.auto) maker.spin = Math.sin(maker.t * 0.5) * 0.5; m.y = floorAt(m.x, m.z, m.y + 0.5, 1); const k = p.k, face = m.yaw + Math.PI; p.group.visible = true; p.J.head.visible = p.J.neck.visible = true; p.group.position.set(m.x, m.y + Math.sin(maker.hop * Math.PI) * 0.1, m.z); p.group.rotation.y = face + maker.spin; posePerson(p, { speed: 0, wave: clamp(Math.sin(maker.t * 0.7) * 4 - 2.6), turn: -clamp(maker.spin, -0.6, 0.6) }, dt);
    const headOn = maker.tab === 1 || maker.tab === 2 || maker.tab === 4, D = (headOn ? 1.25 : 2.7) * (wide ? 1 : 1.25), H = headOn ? 1.2 * k : 0.68 * k; maker.d = damp(maker.d || D, D, 5, dt); maker.h = damp(maker.h || H, H, 5, dt); const fx = Math.sin(face), fz = Math.cos(face), side = wide ? maker.d * 0.34 : 0, drop = wide ? 0 : maker.d * 0.3;
    cam.position.set(m.x + fx * maker.d + fz * side, m.y + maker.h + 0.08 - drop, m.z + fz * maker.d - fx * side); cam.lookAt(m.x + fz * side, m.y + maker.h - drop, m.z - fx * side); if (cam.fov !== 42) { cam.fov = 42; cam.updateProjectionMatrix(); }
    return;
  }
  // the title: drift around the backyard
  const a = 0.55 + Math.sin(maker.t * 0.06) * 0.5, r = 21, x = Math.sin(a) * r - 3, z = Math.cos(a) * r, y = heightAt(x, z) + 4.6; cam.position.set(x, y, z); cam.lookAt(-5, 9.3, -5); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); } if (m.person) m.person.group.visible = false; void smooth;
}

// ---------- The title ----------
export function titleScreen(world, play) {
  maker.world = world; const box = $("farmers"); box.textContent = ""; const go = () => { $("title").classList.add("gone"); play(); document.body.classList.add("playing"); };
  const start = () => { if (G3.fresh) { Sound.unlock(); $("title").classList.add("away"); openMaker(true, go); } else go(); };
  $("playBtn").textContent = G3.visit ? `Visit ${G3.visit.name}'s farm` : G3.fresh ? "Make your farmer" : `Play as ${G3.farmer.name}`; $("playBtn").addEventListener("click", start);
  if (G3.visit) { const b = document.createElement("button"); b.type = "button"; b.className = "farmer"; b.textContent = "🏠 Go back home"; b.addEventListener("click", () => { location.search = `?who=${G3.farmer.id}`; }); box.append(b); return; }
  for (const f of G3.farmers) { if (f.id === G3.farmer.id && !G3.fresh) continue; const b = document.createElement("button"); b.type = "button"; b.className = "farmer"; b.textContent = `🧑‍🌾 ${f.name}`; b.addEventListener("click", () => { location.search = `?who=${f.id}`; }); box.append(b); }
  if (G3.farmers.length && !G3.fresh && G3.farmers.length < 6) { const b = document.createElement("button"); b.type = "button"; b.className = "farmer"; b.textContent = "➕ New farmer"; b.addEventListener("click", () => { location.search = "?new"; }); box.append(b); }
}
