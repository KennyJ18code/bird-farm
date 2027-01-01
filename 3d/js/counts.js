/*
  ================================================================
   counts.js — WHAT YOU'RE CARRYING, AT THE TOP OF THE SCREEN
  ================================================================
  Next to your eggs you always see your wood and stone. Anything else
  in your backpack shows up beside them. If it doesn't all fit, the
  things you touched longest ago are hidden and "+3" means three more
  kinds are in your backpack. Tap the bar to open the backpack.
*/
import { THINGS, have, bag, onBag } from "./bag.js";
import { openJournal } from "./story.js";

const ALWAYS = ["wood", "stone"];                // these two show even when you have none
const bar = document.getElementById("basket"), box = document.createElement("span"); box.className = "mats"; bar.append(box);
bar.addEventListener("click", () => { const on = (c) => document.body.classList.contains(c); if (on("playing") && !on("building") && !on("talking") && !openSheet) { Sound.tick(); openJournal(); } });

const touched = {}; let turn = 0, drawn = "";    // touched remembers which things changed last
function one(k, n) {
  const d = document.createElement("span"); d.className = "mat" + (n ? "" : " none"); d.dataset.k = k; d.setAttribute("role", "img"); d.setAttribute("aria-label", `${THINGS[k][1]}: ${n}`);
  const i = document.createElement("i"), b = document.createElement("b"); i.textContent = THINGS[k][0]; b.textContent = n; d.append(i, b); return d;
}
export function drawCounts(changed) {
  const kinds = Object.keys(THINGS).filter((k) => ALWAYS.includes(k) || (bag()[k] || 0) > 0), key = kinds.map((k) => k + have(k)).join() + innerWidth + "x" + innerHeight; if (key === drawn && !changed) return; drawn = key;
  box.textContent = ""; const parts = kinds.map((k) => one(k, have(k))); box.append(...parts);
  // Too wide? Hide the ones you touched longest ago, until it fits
  const room = innerWidth * (innerWidth > innerHeight ? 0.66 : 1) - 32, rest = kinds.filter((k) => !ALWAYS.includes(k)).sort((a, b) => (touched[a] || 0) - (touched[b] || 0)); let hidden = 0, more = null;
  while (rest.length && bar.scrollWidth > 0 && bar.getBoundingClientRect().width > room) { const k = rest.shift(); parts[kinds.indexOf(k)].remove(); hidden++; if (!more) { more = document.createElement("span"); more.className = "mat more"; box.append(more); } more.textContent = `+${hidden}`; more.setAttribute("aria-label", `${hidden} more kinds in your backpack`); }
  if (changed) { const el = parts[kinds.indexOf(changed)]; if (el) el.classList.add("bump"); }
}
onBag.push((k) => { if (!THINGS[k]) return drawCounts(); touched[k] = ++turn; drawCounts(k); });
addEventListener("resize", () => drawCounts()); setInterval(() => drawCounts(), 1000); drawCounts();   // the once-a-second look catches everything else, like opening a saved farm
