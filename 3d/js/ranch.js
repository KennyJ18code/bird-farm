/*
  ================================================================
   ranch.js — BUTTONS AND CARDS FOR ANIMALS, COOKING AND SLEEPING
  ================================================================
  livestock.js decides how the animals act. This file is what you see
  when you tap one, when June shows you who needs a home, when you cook,
  and when you go to bed.
*/
import { clamp, heightAt, SPOTS } from "./world.js";
import { KINDS3, herd, beasts, addAnimal, roomLeft, homeList, makeBaby, ready3, isLittle, grown, wordFor, coatOf, genesOf, petBeast, feedBeast, gather3, mount, dismount, rideAlong, hearts, voice, loveUp, homes } from "./livestock.js";
import { makeAnimal } from "./animals.js";
import { me, walkTo3 } from "./player.js";
import { X, clock, give, take, have, canPay, pay, costText, icon, THINGS, pop } from "./bag.js";
import { did, fixed, S, STEP, speak } from "./story.js";

const $ = (id) => document.getElementById(id), el = (tag, cls, text, to) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (to) to.append(e); return e; };
const btn = (cls, icon3, text, fn) => { const b = el("button", cls); b.type = "button"; b.innerHTML = `<i>${icon3}</i><span></span>`; b.lastChild.textContent = text; b.addEventListener("click", fn); return b; };
let W = null, chosen = null, baby = null;

// ---------- Where they live ----------
const barnSpot = (id, name, place, s, room) => ({ id, name, room, ready: () => fixed(id === "redbarn" ? "barn" : "oldbarn"), px: s.x, pz: s.z + 21, r: 13, get stalls() { const B = place(); return (B.stalls || []).map((q) => { const p = B.at(q[0], 0, q[1]); return [p.x, p.z]; }); }, door: [s.x, s.z + 5.2], out: [s.x, s.z + 9], inside: (x, z) => { const [a, b] = place().local(x, z); return Math.abs(a) < place().S.o.w / 2 && b < 0.3 && b > -place().S.o.d; } });
export function startRanch(world) {
  W = world; homeList.push(barnSpot("redbarn", "the red barn", () => W.places.redbarn, SPOTS.redbarn, 10), barnSpot("oldbarn", "the barn in the woods", () => W.places.oldbarn, SPOTS.oldbarn, 8), { id: "range", name: "the range", room: 0, ready: () => herd().some((c) => c.kind === "bison"), px: SPOTS.range.x, pz: SPOTS.range.z, r: 20 });
  W.beasts = beasts; W.openHerdShop = openHerdShop; W.openCook = openCook; W.sleep = sleep; W.place3 = (c, x, z) => { c.at = [x, z]; c.spot = c.kind === "bison" ? "range" : "oldbarn"; }; W.dismount = () => { dismount(); W.hud(); }; W.onTap.push(tapBeast); W.things.push(near3);
}
// ---------- Tap an animal ----------
function beastAt(x, y) { let best = null, bd = 1e9; for (const b of beasts.values()) { if (!b.A.group.visible || b.state === "ride") continue; const d = W.cam.position.distanceTo(b.A.group.position); if (d > 40) continue; const s = W.onScreen(b.x, b.y + b.A.height * 0.55, b.z), r = Math.max(30, (b.A.height * 0.75 * innerHeight) / (2 * Math.tan((W.cam.fov * Math.PI) / 360) * d)), m = Math.hypot(s.x - x, s.y - y); if (s.front && m < r && d < bd) { bd = d; best = b; } } return best; }
function tapBeast(x, y) { if (me.mode !== "walk") return false; const b = beastAt(x, y); if (!b) { if (chosen) pickBeast(null); return false; } W.select(null); pickBeast(b); if (Math.hypot(b.x - me.x, b.z - me.z) > 3) go(b, () => {}); return true; }
const go = (b, then) => { const r = 1.5 + b.A.height * 0.75; b.held = Math.max(b.held || 0, 4); if (Math.hypot(b.x - me.x, b.z - me.z) < r + 0.7) { then(); return; } walkTo3(b.x, b.z, r, () => { b.held = Math.max(b.held || 0, 3); if (Math.hypot(b.x - me.x, b.z - me.z) < r + 1.4) then(); else go(b, then); }); };
function near3(add) { if (me.mode !== "walk") return; for (const b of beasts.values()) { if (Math.hypot(b.x - me.x, b.z - me.z) > 4) continue; const K = KINDS3[b.c.kind], r = !window.BIRD3D.visit && ready3(b.c); add(b.x, b.y + b.A.height * 0.6, b.z, b.A.height * 0.5, r ? (K.gives === "milk" ? `🥛 Milk ${b.c.name}` : `🧶 ${b.c.kind === "bison" ? "Brush" : "Shear"} ${b.c.name}`) : `🖐️ Pet ${b.c.name}`, () => { pickBeast(b); if (r) milk(b); else petBeast(b); }, 1.9 + b.A.height * 0.7, { first: r ? 0.2 : -0.5 }); } }
const milk = (b) => { const was = b.c.given; gather3(b); if (b.c.given !== was) did("gather3"); setTimeout(() => chosen === b && pickBeast(b), 900); };
export function pickBeast(b) {
  chosen = b; const bar = $("birdBar"); bar.textContent = ""; bar.hidden = !b; if (!b) return; const c = b.c, K = KINDS3[c.kind], head = el("div", "bird-head", undefined, bar); el("b", "", c.name, head); const t = el("span", "trust", undefined, head); t.setAttribute("role", "img"); t.setAttribute("aria-label", `Loves you ${Math.round(c.love * 100)} percent`); for (let i = 0; i < 5; i++) el("i", "", undefined, t).style.setProperty("--f", clamp(c.love * 5 - i) * 100 + "%");
  const row = el("div", "acts", undefined, bar), again = () => setTimeout(() => chosen === b && pickBeast(b), 150); row.append(btn("act", "🖐️", "Pet", () => go(b, () => { petBeast(b); again(); })), btn("act", "🥕", "Feed", () => go(b, () => { feedBeast(b); again(); }))); if (K.gives && !isLittle(c) && (K.gives !== "milk" || c.sex === "f")) row.append(btn("act" + (ready3(c) ? " be" : ""), icon(K.gives), K.gives === "milk" ? "Milk" : c.kind === "bison" ? "Brush" : "Shear", () => go(b, () => milk(b)))); if (K.ride && !isLittle(c)) row.append(btn("act be", "🏇", "Ride", () => go(b, () => { if (mount(b)) { pickBeast(null); W.hud(); toast("Hold on! Push the stick all the way to gallop.", 2400); } })));
  if (c.kind !== "bison") row.append(btn("act", b.follow ? "✋" : "👣", b.follow ? "Stay" : "Follow me", () => { b.follow = !b.follow; b.t = 0; Sound.pop(); toast(b.follow ? `${c.name} will follow you` : `${c.name} will stay here`, 1400); pickBeast(b); })); row.append(btn("act", "📖", "Card", () => openStock(c)));
}
// ---------- A picture of an animal ----------
const shots = new Map();
function photo(cv, kind, look, key) { cv.width = 300; cv.height = 240; const g = cv.getContext("2d"); let p = shots.get(key); if (!p) { const A = makeAnimal(kind, look, 0.4); p = document.createElement("canvas"); p.width = 300; p.height = 240; W.photo(p, A); A.dispose(); shots.set(key, p); } g.drawImage(p, 0, 0); }
const lookFor = (kind, l, m) => { if (l.redHead) { l.point = "#8a3a1c"; l.face = 3; } if (l.faceDark) l.face = 4; void kind; void m; return l; };

// ---------- An animal's card: its name, its genes, and babies ----------
function openStock(c) {
  const b = $("stockBody"), K = KINDS3[c.kind], L = coatOf(c); b.textContent = ""; const top = el("div", "stock-top", undefined, b), cv = el("canvas", "stock-pic", undefined, top), info = el("div", "stock-info", undefined, top); photo(cv, c.kind, lookFor(c.kind, L), c.id + isLittle(c)); const nm = el("input", "stock-name", undefined, info); nm.value = c.name; nm.maxLength = 14; nm.setAttribute("aria-label", "Name"); nm.addEventListener("change", () => { c.name = nm.value.trim().slice(0, 14) || c.name; save(); });
  el("p", "stock-breed", `${c.breed}${isLittle(c) ? ` · ${Math.round(grown(c) * 100)}% grown` : ""}`, info); el("p", "sheet-note", `${L.name} ${wordFor(c)}${c.ped ? ` · Dad: ${c.ped[0]}, Mom: ${c.ped[1]}` : ""}`, info); const f = K.breeds[c.breed]; if (f) el("p", "stock-fact", "💡 " + f[2], b);
  el("h3", "", "Genes", b); const gs = el("div", "gene-row", undefined, b); for (const l in c.geno) { const [x, y] = c.geno[l], same = x === y; if (same && x === K.genes[l] && !GENE3[c.kind][l]) continue; const q = GENE3[c.kind] && GENE3[c.kind][l]; if (!q) continue; const d = el("span", "gene" + (same ? "" : " mix"), undefined, gs); el("b", "", q, d); el("i", "", `${x} / ${y}`, d); }
  el("p", "sheet-note", "Every animal has two copies of each gene, one from Mom and one from Dad. When the two are different, one might be hiding!", b); if (!isLittle(c)) { el("h3", "", "Have a baby", b); const mates = herd().filter((m) => m.kind === c.kind && m.sex !== c.sex && !isLittle(m)), row = el("div", "acts", undefined, b); if (!mates.length) el("p", "sheet-note", `${c.name} needs a grown-up ${K.words[c.sex === "f" ? 1 : 0]} to have a ${K.words[2]} with.`, row); const mom = c.sex === "f" ? c : null; for (const m of mates) { const M = mom || m, D = mom ? m : c; row.append(btn("act", "💕", `with ${m.name}`, () => { if (M.due) { toast(`${M.name} is already having a ${K.words[2]}!`, 2000); return; } if (c.love < 0.4 || m.love < 0.4) { toast(`They need to trust you more first. ${c.love < 0.4 ? c.name : m.name} would love some pets and snacks!`, 2800); return; } if (roomLeft() < K.room) { toast("The barn is full! Build another barn to make room.", 2400); return; } M.due = clock() + 0.6; M.dadId = D.id; hideSheet($("stock")); Sound.sparkle(); const q = beasts.get(M.id); if (q) hearts(q, 9); toast(`${M.name} is going to have a ${K.words[2]}! Check back soon.`, 2800); save(); })); } }
  if (herd().length > 1) { const r = el("div", "acts", undefined, b); let sure = false; const x = btn("act", "🏡", `Find ${c.name} a new home`, () => { if (!sure) { sure = true; x.lastChild.textContent = "Are you sure? Tap again"; return; } const i = herd().indexOf(c); if (i >= 0) herd().splice(i, 1); pickBeast(null); hideSheet($("stock")); give("egg", Math.round(KINDS3[c.kind].price * 0.3) + 10); toast(`${c.name} moved to a friendly farm down the road. They promise to write!`, 3200); save(); }); r.append(x); } showSheet($("stock"));
}
const GENE3 = { goat: { W: "White coat", E: "Color pattern", B: "Black or brown", S: "Spots", N: "Long ears", T: "Tiny ears", Z: "Small size", H: "Red head" }, sheep: { W: "White wool", B: "Black or brown", S: "Spots", F: "Black face", H: "Horns", V: "Extra fluffy" }, cow: { E: "Black or red", S: "White markings", T: "White belt", D: "Lighter color", L: "Shaggy hair", P: "No horns", Z: "Small size" }, horse: { E: "Black or red", A: "Black legs (agouti)", C: "Cream", D: "Dun stripe", G: "Turns gray", T: "Tobiano patches", L: "Leopard spots", R: "Roan", F: "Golden mane", Z: "Pony size", H: "Feathered feet", K: "White markings" }, bison: { W: "White", G: "Golden" } };

// ---------- June knows who needs a home ----------
function openHerdShop() {
  const b = $("herdBody"); b.textContent = ""; const room = roomLeft(); el("p", "sheet-note", `You have room for ${room} more small ${room === 1 ? "animal" : "animals"}. Cows and horses take 2 spots. Rarer breeds only come from raising babies or exploring!`, b); const done = S().step; for (const kind in KINDS3) { const K = KINDS3[kind]; if (kind === "horse" && done <= STEP.fixOld) continue; const L = Object.entries(K.breeds).filter(([, v]) => v[1] > 0); if (!L.length) continue; const h = el("h3", "", `${K.emoji} ${K.name}${K.name === "Sheep" ? "" : "s"}`, b); void h; const g = el("div", "grid", undefined, b); for (const [br, v] of L) { const d = el("div", "item", undefined, g), cv = el("canvas", "shop-pic", undefined, d); photo(cv, kind, lookFor(kind, K.look(genesOf(kind, br), false)), kind + br); el("h3", "", br, d); el("p", "stock-fact", v[2], d); const price = first() ? 0 : v[1], r = el("div", "acts", undefined, d); for (const [sex, w] of [["f", K.words[0]], ["m", K.words[1]]]) { const q = btn("act be", "🥚", `${price || "Free"} · ${w}`, () => { if (roomLeft() < K.room) { toast("Your barns are full. You can build another one!", 2400); return; } if (have("egg") < price) { toast(`You need ${price} eggs`, 1600); return; } const gift = !price; if (price) take("egg", price); if (gift) X().gift3 = 1; const c = addAnimal(kind, br, sex, { love: 0.3 }); c.at = [SPOTS.redbarn.x + Math.random() * 5 - 2, SPOTS.redbarn.z + 12 + Math.random() * 3]; c.spot = "redbarn"; did("adopt"); hideSheet($("herd")); Sound.fanfare(); voice(c); toast(`${c.name} the ${wordFor(c)} is waiting by the red barn!`, 3000); save(); }); r.append(q); } } } showSheet($("herd"));
}
const first = () => !X().gift3;        // the very first one is a present from June

// ---------- Cooking ----------
const RECIPES = { bread: [{ corn: 2, egg: 1 }, "Cornbread"], salad: [{ lettuce: 2, tomato: 1, carrot: 1 }, "Garden salad"], jam: [{ berry: 4 }, "Berry jam"], cheese: [{ milk: 2 }, "Cheese"], pie: [{ pumpkin: 1, egg: 2, milk: 1 }, "Pumpkin pie"], cake: [{ strawberry: 3, egg: 3, milk: 1 }, "Strawberry cake"], scarf: [{ wool: 2 }, "Scarf (knitting, not cooking!)"] }, VALUE = { bread: 14, salad: 16, jam: 12, cheese: 12, pie: 22, cake: 30, scarf: 16 };
function openCook() { const b = $("cookBody"); b.textContent = ""; for (const k in RECIPES) { const [c, n] = RECIPES[k], ok = canPay(c), d = el("div", "ask" + (ok ? " ok" : ""), undefined, b); el("b", "", `${THINGS[k][0]} ${n}`, d); el("span", "", Object.entries(c).map(([q, m]) => `${icon(q)} ${Math.min(have(q), m)}/${m}`).join("   "), d); const r = el("div", "acts", undefined, d); if (ok) r.append(btn("act be", "🍳", "Make it", () => { pay(c); hideSheet($("cook")); me.reach = 3; let i = 0; const go2 = () => { Sound.tick(); if (++i < 7) setTimeout(go2, 260); else { give(k, 1); did("cook"); Sound.sparkle(); toast(`Fresh ${n.toLowerCase().replace(" (knitting, not cooking!)", "")}! Mmm.`, 2000); } }; go2(); })); if (have(k)) r.append(btn("act", "🥚", `Sell one for ${VALUE[k]}`, () => { take(k); give("egg", VALUE[k]); openCook(); Sound.pop(); })); } showSheet($("cook")); }

// ---------- Good night! ----------
function sleep() {
  // Like Minecraft: you can sleep at night or in a thunderstorm, and the rain is gone when you wake up.
  if (me.held) return; const day = game.time > 0.06 && game.time < 0.7; if (day && !isStorming()) { speak("Your bed", ["It's still daytime. Do you want to nap until the sun goes down?"], [["😴 Nap", () => snooze(0.77, "The sun is going down 🌙")], ["Not now", null]]); return; }
  snooze(0.07);
}
function snooze(until, say) {
  Sound.sleepy && Sound.sleepy(0); W.blink(() => { let left = (((until - game.time) % 1) + 1) % 1; while (left > 0) { const hop = dayStep(5); left -= hop; game.time += hop; if (game.time >= 1) { game.time -= 1; game.day++; game.stats.seasons[SEASONS[seasonIndex()].id] = true; } for (const id of FARM_ORDER) if (farms[id].unlocked) simulateFarm(id, 5); } Object.assign(weather, { left: 0, storm: 0, next: Math.max(weather.next, 600) }); updateHud(); save(); toast(say || ["Good morning! ☀️", "Rise and shine! ☀️", "The rooster says hello! 🐓"][Math.floor(Math.random() * 3)], 2400); Sound.crow && Sound.crow(0); }, 900);
}
// ---------- Every frame ----------
let t = 0, rode = 0;
export function updateRanch(dt) {
  if (me.mode === "ride") { rideAlong(dt); rode += me.real * dt; if (rode > 2) { did("ride", rode); rode = 0; } } t -= dt; if (t > 0) return; t = 1; if (chosen && (!herd().includes(chosen.c) || Math.hypot(chosen.x - me.x, chosen.z - me.z) > 26)) pickBeast(null); else if (chosen && beasts.get(chosen.c.id) !== chosen) chosen = beasts.get(chosen.c.id) || null;
  for (const m of [...herd()]) if (m.due && clock() > m.due) { const d = herd().find((q) => q.id === m.dadId); m.due = 0; if (!d) continue; const c = makeBaby(m, d), b = beasts.get(m.id); if (b) { c.at = [b.x + 1, b.z + 0.5]; hearts(b, 10); } c.spot = m.spot; baby = c; Sound.fanfare(); toast(`💛 ${m.name} had a baby ${KINDS3[m.kind].words[2]}! It's a ${c.breed} named ${c.name}.`, 4200); did("babyanimal"); save(); }
}
void loveUp; void homes; void heightAt; void pop; void baby;
