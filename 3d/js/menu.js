/*
  ================================================================
   menu.js — THE BACKPACK AND ALL ITS PAGES
  ================================================================
  There is one button for everything: the backpack at the end of the
  hotbar. It opens a wooden board with pages, and the tabs on its side
  flip between them. Keyboard: I opens and closes it.

  The wood and paper aren't picture files. They're painted by the same
  code that paints the barn (see textures.js).
*/
import { planksCanvas, plainNoiseCanvas } from "./textures.js";
import { openJournal } from "./story.js";
import { openMaker } from "./hud.js";
import { me, pad3, setPad } from "./player.js";
import { troubles } from "./taps.js";

const $ = (id) => document.getElementById(id), G3 = window.BIRD3D;
// icon, name, what it opens, which sheet that is, and when to show a red dot
const PAGES = [
  ["🎒", "Backpack", () => openJournal(), "journal"],
  ["✅", "Chores", () => $("choreBtn").click(), "chores", () => $("choreBtn").classList.contains("ready")],
  ["🐔", "Flock", () => openFlock(), "flock"],
  ["🗺️", "Map", () => openMap(), "map", () => $("farmBtn").classList.contains("has-eggs")],
  ["⭐", "Stickers", () => openBook(), "book", () => $("bookBtn").classList.contains("new")],
  ["🛒", "Market", () => openMarket(), "market"],
  ["👕", "Farmer", () => { hideSheet(); openMaker(false); }, null],
  ["⚙️", "Settings", () => openSettings(), "opts"],
];
const rail = document.createElement("nav"); rail.className = "rail"; rail.setAttribute("aria-label", "Backpack pages");
let last = 0; const tabs = PAGES.map(([icon, name, open], i) => {
  const b = document.createElement("button"); b.type = "button"; b.className = "rail-tab"; b.innerHTML = `<i>${icon}</i><span>${name}</span>`; b.setAttribute("aria-label", name);
  b.addEventListener("click", () => { Sound.unlock(); open(); }); rail.append(b); return b;
});

// Every time a page opens, hang the tabs on it
const plain = window.showSheet;
window.showSheet = function (sheet) {
  const i = PAGES.findIndex((p) => p[3] === sheet.id), flip = i >= 0 && openSheet && openSheet.classList.contains("hub");
  sheet.classList.toggle("hub", i >= 0); sheet.classList.toggle("flip", !!flip);
  if (i >= 0) { last = i; sheet.prepend(rail); tabs.forEach((b, n) => { b.classList.toggle("on", n === i); b.setAttribute("aria-current", n === i ? "page" : "false"); }); }
  plain(sheet); me.goal = null; dots();
};
function dots() { let any = false; PAGES.forEach((p, i) => { const on = !!(p[4] && p[4]()); tabs[i].classList.toggle("dot", on); any = any || on; }); $("btnMenu").classList.toggle("dot", any); }

export function openMenu() { if (openSheet) { hideSheet(); return; } Sound.unlock(); PAGES[last === 6 ? 0 : last][2](); }

// ---------- Settings ----------
function openSettings() {
  const b = $("optsBody"), touch = matchMedia("(pointer: coarse)").matches; b.textContent = "";
  const row = (name, picks) => { const r = document.createElement("div"); r.className = "opt"; const t = document.createElement("b"); t.textContent = name; const s = document.createElement("div"); s.className = "segmented"; for (const [label, on, go] of picks) { const c = document.createElement("button"); c.type = "button"; c.className = "seg" + (on ? " on" : ""); c.textContent = label; c.setAttribute("aria-pressed", String(!!on)); c.addEventListener("click", () => { if (!on) go(); Sound.tick(); openSettings(); }); s.append(c); } r.append(t, s); b.append(r); };
  const mute = () => $("soundBtn").click();
  row("Sound", [["On", !game.muted, mute], ["Off", game.muted, mute]]);
  if (touch) row("Walking", [["Arrows", pad3.kind === "dpad", () => setPad("dpad")], ["Joystick", pad3.kind === "stick", () => setPad("stick")]]);
  row("Look through", [["Behind me", me.third, () => $("btnView").click()], ["My eyes", !me.third, () => $("btnView").click()]]);
  const h = document.createElement("h3"); h.textContent = "How to play"; b.append(h); const list = document.createElement("div"); list.className = "keys"; b.append(list);
  for (const [k, t] of touch ? [["▲", "Walk. Tap it twice fast to sprint"], ["◆", "Sneak, so shy birds don't run"], ["⬆️", "Jump. Hold it to keep hopping"], ["👆", "Tap a bird or a thing to use it"], ["👉", "Drag anywhere to look around"]] : [["W A S D", "Walk. Tap W twice fast to sprint"], ["Shift", "Sneak, so shy birds don't run"], ["Space", "Jump. Hold it to keep hopping"], ["E", "Use what's in front of you"], ["V", "See through your own eyes"], ["I", "Open your backpack"]]) { const d = document.createElement("div"), x = document.createElement("kbd"), s = document.createElement("span"); x.textContent = k; s.textContent = t; d.append(x, s); list.append(d); }
  // For grown-ups: if the game tripped over something, it says so here
  const L = troubles(); if (L.length) { const d = document.createElement("details"), s = document.createElement("summary"), p = document.createElement("pre"); d.className = "oops"; s.textContent = "For grown-ups: trouble list"; p.textContent = L.map((q) => q.when + "\n" + q.text).join("\n\n"); d.append(s, p); b.append(d); }
  const out = document.createElement("button"); out.type = "button"; out.className = "buy leave"; out.textContent = "Save and go to the title screen"; out.addEventListener("click", () => { save(); G3.keep(); location.href = location.pathname; }); b.append(out);
  window.showSheet($("opts"));
}

export function startMenu() {
  // paint the wood and the paper, and hand them to the style sheet
  const root = document.documentElement.style, url = (c, q) => `url(${c.toDataURL("image/jpeg", q)})`;
  const turn = document.createElement("canvas"); turn.width = turn.height = 512; const g = turn.getContext("2d"); g.translate(256, 256); g.rotate(Math.PI / 2); g.drawImage(planksCanvas("#7d5230", 5, 12, 0.5), -256, -256);
  root.setProperty("--wood", url(turn, 0.82)); root.setProperty("--parch", url(plainNoiseCanvas("#e7d6b0", 0.05, 33), 0.8));
  $("btnMenu").addEventListener("click", openMenu); setInterval(dots, 1500);
  addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "i" && !e.target.closest("input, textarea") && document.body.classList.contains("playing") && !document.body.classList.contains("making")) openMenu(); });
}
