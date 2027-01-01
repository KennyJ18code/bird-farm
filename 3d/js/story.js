/*
  ================================================================
   story.js — BRINGING THE VALLEY BACK TO LIFE
  ================================================================
  There's always one clear next step. STEPS is the whole story, in
  order. Each step has:
    ch      which chapter it's in
    text    what it says at the top of the screen
    at      where to go (the sparkly trail leads there)
    need    how you finish it. One of these:
              { ev: "hatch", n: 1 }          do something n times
              { have: { wood: 6 } }          gather things
              { act: "Fix it", cost: {...}}  press the button there
              { talk: "tobin" }              talk to a neighbor
              { reach: 8 }                   just get there
    say     what the neighbor says   done   what happens when it's finished

  When the last chapter ends, a new year starts with a new theme and new
  goals. So the story has big finishes, but it never runs out.
*/
import * as THREE from "../lib/three.module.js";
import { SPOTS, FARM_SPOTS, PATHS, TAU, clamp, damp, lerp, heightAt, seeded, smooth } from "./world.js";
import { V3, floorAt } from "./kit.js";
import { buildPerson, posePerson } from "./people.js";
import { me, walkTo3 } from "./player.js";
import { puff } from "./fx.js";
import { X, clock, give, have, take, pay, canPay, costText, icon, nameOf, onBag, THINGS } from "./bag.js";
import { herd, addAnimal } from "./livestock.js";

const $ = (id) => document.getElementById(id);
let W = null;                                     // the world (from main.js)
export const S = () => X().story || (X().story = { step: 0, n: 0, year: 1, stars: 0, met: {}, req: {}, done: 0 });
export const fixed = (k) => !!(X().fixed && X().fixed[k]);
const setFixed = (k) => { (X().fixed = X().fixed || {})[k] = 1; W.places.fix(k); };

// ---------- The neighbors ----------
export const PEOPLE = {
  tobin: { name: "Mr. Tobin", job: "Carpenter", look: { kid: 0, skin: 4, hair: 10, hairColor: 7, eyes: 0, outfit: 0, top: 3, pattern: 2, bottom: 2, boots: 3, hat: 2, glasses: 0, height: 4 }, from: 6, hi: ["Measure twice, cut once!", "That bridge is holding up nicely.", "I can smell fresh sawdust. Best smell there is."] },
  june: { name: "June", job: "Rancher", look: { kid: 1, skin: 2, hair: 6, hairColor: 6, eyes: 2, outfit: 1, top: 0, pattern: 2, bottom: 1, boots: 3, hat: 3, glasses: 0, height: 4 }, from: 11, hi: ["Animals know who's kind to them.", "Did you brush anybody today?", "Goats will eat your hat if you let them."] },
  nell: { name: "Nell", job: "Knitter", look: { kid: 1, skin: 1, hair: 7, hairColor: 8, eyes: 4, outfit: 3, top: 4, pattern: 0, bottom: 5, boots: 5, hat: 0, glasses: 1, height: 3 }, from: 15, hi: ["Every sheep's wool feels a little different.", "I'm knitting tiny sweaters. Don't ask who for."] },
  rosa: { name: "Rosa", job: "Baker", look: { kid: 1, skin: 3, hair: 2, hairColor: 0, eyes: 0, outfit: 4, top: 6, pattern: 1, bottom: 4, boots: 1, hat: 0, glasses: 0, height: 3 }, from: 17, hi: ["The secret is always fresh eggs.", "Come back when the bread's out!"] },
  wren: { name: "Dr. Wren", job: "Bird scientist", look: { kid: 1, skin: 5, hair: 1, hairColor: 1, eyes: 0, outfit: 1, top: 2, pattern: 0, bottom: 1, boots: 6, hat: 0, glasses: 2, height: 3 }, from: 23, hi: ["Genes are like a recipe with two cooks.", "A chick can hide a color its parents never show!", "I have been counting feathers all morning."] },
  pip: { name: "Pip", job: "Explorer", look: { kid: 0, skin: 0, hair: 9, hairColor: 6, eyes: 3, outfit: 2, top: 1, pattern: 1, bottom: 3, boots: 1, hat: 0, glasses: 0, height: 0 }, from: 24, hi: ["I found a frog! I let it go. It was busy.", "Race you to the fair!", "Have you climbed up to the lookout yet?"] },
  marlow: { name: "Captain Marlow", job: "Lighthouse keeper", look: { kid: 0, skin: 1, hair: 0, hairColor: 7, eyes: 3, outfit: 1, top: 3, pattern: 1, bottom: 1, boots: 2, hat: 4, glasses: 0, height: 4 }, from: 34, hi: ["The sea's calm today.", "On a clear night you can see my light from your porch."] },
};
// Where each neighbor likes to stand: [x, z, which way they face]
const POST = () => { const M = SPOTS.market, c = W.places.cottages.map((q) => q.at(1.9, 0, 2.1)), st = S().step; return {
  tobin: st <= STEP.fixBridge ? [W.places.bridge.x + W.places.bridge.half * 0.95 + 1.5, W.places.bridge.z + 1.4] : [M.x - 5, M.z + 4], june: st < STEP.fixBarn + 1 ? [SPOTS.redbarn.x + 3.2, SPOTS.redbarn.z + 7] : [SPOTS.redbarn.x + 7.5, SPOTS.redbarn.z + 7], nell: [M.x + 5, M.z + 4.2], rosa: st <= STEP.fixMill ? [88, -109.5] : fixed("market") ? [c[0].x, c[0].z] : [M.x, M.z + 4.4],
  wren: fixed("market") ? [c[2].x, c[2].z] : [M.x + 1.8, M.z + 5.5], pip: [M.x - 1.5, M.z + 7], marlow: st <= STEP.lightIt ? [SPOTS.lighthouse.x - 4, SPOTS.lighthouse.z + 3.6] : [SPOTS.lighthouse.x - 4, SPOTS.lighthouse.z + 3.6] }; };

// ---------- The story, step by step ----------
export const CHAPTERS = ["The Farmyard", "Over the Creek", "The Red Barn", "Wind and Seeds", "Market Street", "The Barn in the Woods", "Light the Lighthouse", "The Grand Valley Fair"];
const spot = (k, dx = 0, dz = 0) => () => [SPOTS[k].x + dx, SPOTS[k].z + dz], yard = () => [0, 4], home = (x, z) => () => { const p = W.home.at(x, 0, z); return [p.x, p.z]; };
const LETTER = ["Dear friend,", "If you're reading this, the farm is yours now. Look after the hens. They'll look after you.", "This whole valley used to be full of neighbors. Once a year we had a fair so grand you could see its lights from the mountain.", "Then the big storms came. The bridge washed out, the barn fell apart, the windmill stopped, and one by one everybody moved away.", "I think it could all come back. It just needs somebody to start.", "With love, the farmer who lived here before you"];
export const STEPS = [
  { ch: 0, text: "Go inside your house and read the letter on the table", at: home(1.2, -4), need: { act: "✉️ Read the letter", letter: true }, r: 2.2 },
  { ch: 0, text: "Say hello to your birds: pet them or pick them up", at: yard, need: { ev: "pet", n: 2 } },
  { ch: 0, text: "Collect eggs from the nests in the coop or hiding in the grass", at: yard, need: { ev: "collect", n: 3 } },
  // (You set the egg first, so it can keep warm while you work on the house)
  { ch: 0, text: "Put an egg in the incubator in the coop", at: () => { const B = W.houses[game.farm], p = B.at(B.N.incubator.x, 0, B.N.incubator.z); return [p.x, p.z]; }, need: { check: () => game.stats.hatched > 0 || FARM_ORDER.some((f) => farms[f].incubator.length) } },
  { ch: 0, text: "Gather fallen branches for wood", at: () => near("wood"), need: { have: { wood: 6 } } },
  { ch: 0, text: "Fix up your farmhouse", at: home(1.5, 3.4), need: { act: "🔨 Fix the house", cost: { wood: 6 } }, done: () => { setFixed("home"); W.rebuildHome(); } },
  { ch: 0, text: "Your egg is almost ready! Peek in the incubator and cheer for your baby", at: () => { const B = W.houses[game.farm], p = B.at(B.N.incubator.x, 0, B.N.incubator.z); return [p.x, p.z]; }, need: { check: () => game.stats.hatched > 0 }, star: "Your farm has its first new baby!", gift: { egg: 15 } },
  { ch: 1, id: "meetTobin", text: "Somebody is standing by the broken bridge. Go see who it is!", at: () => POST().tobin, need: { talk: "tobin" }, say: ["Well, hello! I'm Tobin. I built this bridge when I was young, and the storm took it in one night.", "I'd love to fix it, but these old knees can't haul wood anymore.", "Bring me 10 wood and 6 stone, and I'll show you how to put it back together."] },
  { ch: 1, text: "Gather wood and stone for the bridge", at: () => near(have("wood") < 10 ? "wood" : "stone"), need: { have: { wood: 10, stone: 6 } } },
  { ch: 1, id: "fixBridge", text: "Fix the bridge", at: () => [W.places.bridge.x + W.places.bridge.half * 0.95, W.places.bridge.z], need: { act: "🔨 Build the bridge", cost: { wood: 10, stone: 6 } }, done: () => setFixed("bridge"), r: 6 },
  { ch: 1, text: "Cross the bridge and explore the woods", at: spot("clearing"), need: { reach: 12 } },
  { ch: 1, id: "wild", text: "Wild birds! Offer them treats, slowly and gently", at: spot("clearing"), need: { check: () => !!X().wild && Object.keys(X().wild).length > 0 }, star: "Red Junglefowl live with you now. Every chicken in the world comes from birds like these!", gift: { egg: 10 }, done: () => openFarm("pond") },
  { ch: 2, id: "meetJune", text: "There's a rancher at the old red barn", at: () => POST().june, need: { talk: "june" }, say: ["Howdy! Tobin told me somebody was fixing up the valley. I'm June.", "This barn used to be full of goats and sheep and the nicest cows you ever met.", "If you can get it standing straight again, I know some animals who need a home."] },
  { ch: 2, text: "Gather wood and stone for the barn", at: () => near(have("wood") < 14 ? "wood" : "stone"), need: { have: { wood: 14, stone: 8 } } },
  { ch: 2, id: "fixBarn", text: "Fix the red barn", at: spot("redbarn", 0, 6), need: { act: "🔨 Fix the barn", cost: { wood: 14, stone: 8 } }, r: 5, done: () => setFixed("barn") },
  { ch: 2, text: "Ask June about bringing home a goat or a sheep", at: () => POST().june, need: { ev: "adopt", n: 1 } },
  { ch: 2, text: "Take care of your new animals: get some milk or wool", at: spot("redbarn", 0, 14), need: { ev: "gather3", n: 2 }, done: () => toast("Nell heard about your farm. She's at the Market!", 3000) },
  { ch: 2, text: "Say hello to Nell at the Market", at: () => POST().nell, need: { talk: "nell" }, say: ["Is that hay in your hair? You must be the farmer! I'm Nell. I knit.", "When your sheep are woolly, bring me some. I'll trade you for it.", "I'm so glad there are neighbors again."], star: "The red barn is full of life again!", gift: { egg: 20, wool: 2 } },
  { ch: 3, text: "Somebody is looking up at the old windmill", at: () => POST().rosa, need: { talk: "rosa" }, say: ["Oh, hello! I'm Rosa. My grandmother ground flour right here in this windmill.", "I want to open a bakery, but without the mill there's no flour.", "It needs new wood, and wool cloth for the sails. Could you help?"] },
  { ch: 3, text: "Gather wood and wool for the windmill", at: () => near(have("wood") < 12 ? "wood" : "wool"), need: { have: { wood: 12, wool: 2 } } },
  { ch: 3, id: "fixMill", text: "Fix the windmill", at: () => [84, -111], need: { act: "🔨 Fix the windmill", cost: { wood: 12, wool: 2 } }, r: 4.5, done: () => setFixed("mill"), gift: { wood: 6 } },      // (planks for the garden bed you build next)
  { ch: 3, text: "Press 🔨 and build a garden bed anywhere you like", at: () => null, need: { check: () => (X().built || []).some((b) => b.k === "bed") } },
  { ch: 3, text: "Plant some seeds, water them, and watch them grow", at: () => null, need: { ev: "harvest", n: 4 } },
  { ch: 3, text: "Cook something on the stove in your kitchen (4 berries make jam!)", at: home(-3.6, -6.8), need: { ev: "cook", n: 1 }, star: "The windmill is turning, and something smells delicious!", gift: { egg: 20 }, done: () => openFarm("meadow") },
  { ch: 4, text: "A scientist just arrived at the Market", at: () => POST().wren, need: { talk: "wren" }, say: ["Fascinating! Simply fascinating! I'm Dr. Wren, and I study birds.", "I'd move here tomorrow, but the cottages are all boarded up.", "Fix them, and I'll bring my microscope. And my cousin Pip, who never sits still."] },
  { ch: 4, text: "Gather wood and stone for the cottages", at: () => near(have("wood") < 20 ? "wood" : "stone"), need: { have: { wood: 20, stone: 14 } } },
  { ch: 4, id: "fixMarket", text: "Fix up the cottages by the Market", at: spot("market", 0, 8), need: { act: "🔨 Fix the cottages", cost: { wood: 20, stone: 14 } }, r: 9, done: () => setFixed("market") },
  { ch: 4, text: "Help your neighbors with what they need", at: () => reqSpot(), need: { ev: "request", n: 3 } },
  { ch: 4, text: "Dr. Wren wonders: can you raise a hen that lays blue or green eggs?", at: () => POST().wren, need: { check: () => anyBird((L, c) => c.sex !== "rooster" && /Blue|Green|Olive/.test(L.egg.name) && c.growth > 0.9) }, tip: "Market hens like the Araucana or Easter Egger carry the blue egg gene. Their daughters can lay blue eggs too.", star: "Market Street is a real street again!", gift: { egg: 30 } },
  { ch: 5, id: "tracks", text: "June found strange hoofprints past the bridge. Follow them!", at: () => trackSpot(), need: { ev: "track", n: 3 } },
  { ch: 5, text: "Gather wood and stone for the barn in the woods", at: () => near(have("wood") < 22 ? "wood" : "stone"), need: { have: { wood: 22, stone: 16 } } },
  { ch: 5, id: "fixOld", text: "Fix the barn in the woods", at: spot("oldbarn", 0, 7), need: { act: "🔨 Fix the barn", cost: { wood: 22, stone: 16 } }, r: 6, done: () => { setFixed("oldbarn"); const c = addAnimal("horse", "Morgan", "f", { name: "Hazel", love: 0.1 }); W.place3(c, SPOTS.oldbarn.x + 3, SPOTS.oldbarn.z + 12); } },
  { ch: 5, text: "A shy horse came to the barn! Win her trust with hay, carrots and gentle pets", at: () => { const c = herd().find((h) => h.kind === "horse"), b = c && W.beasts.get(c.id); return b ? [b.x, b.z] : spot("oldbarn", 0, 12)(); }, need: { check: () => herd().some((c) => c.kind === "horse" && c.love >= 0.35) } },
  { ch: 5, text: "Go for a ride!", at: () => null, need: { ev: "ride", n: 200, unit: "m" } },
  { ch: 5, text: "Ride out past the barn to the big meadow in the west", at: spot("range"), need: { reach: 20 }, star: "Bison! They used to roam here by the thousands. Now a little herd calls your valley home.", gift: { egg: 30 }, done: () => { const a = addAnimal("bison", "Plains Bison", "m", { love: 0.1 }), b = addAnimal("bison", "Plains Bison", "f", { love: 0.1 }), c = addAnimal("bison", "Plains Bison", "f", { love: 0.1, born: clock() - 0.4 }); [a, b, c].forEach((q, i) => W.place3(q, SPOTS.range.x + i * 3 - 3, SPOTS.range.z - 6 + i)); } },
  { ch: 6, text: "The lighthouse is dark. Somebody is waiting there", at: () => POST().marlow, need: { talk: "marlow" }, say: ["Ahoy. I'm Marlow. I kept this light for thirty years.", "The big lens broke apart in the storm. The pieces could be anywhere.", "I've seen something sparkling by the waterfall, up at the lookout, and near the old barn. If you find all three, we can shine again."] },
  { ch: 6, text: "Find the three pieces of the lens", at: () => lensSpot(), need: { ev: "lens", n: 3 } },
  { ch: 6, text: "Gather stone to fix the tower", at: () => near("stone"), need: { have: { stone: 18 } } },
  { ch: 6, id: "lightIt", text: "Light the lighthouse", at: spot("lighthouse", -3, 3), need: { act: "💡 Light the lamp", cost: { stone: 18 } }, r: 5, done: () => setFixed("light"), star: "The light is back. Birds are flying in from far away!", gift: { egg: 40 }, after: () => openFarm("lagoon") },
  { ch: 7, text: "Everybody wants a fair! Find the lanterns that blew away", at: () => lanternSpot(), need: { ev: "lantern", n: 6 } },
  { ch: 7, text: "Gather food for the feast", at: () => null, need: { have: { veg: 6, milk: 3 } } },
  { ch: 7, text: "Bring the food to the fairground", at: spot("fair", 0, 6), need: { act: "🧺 Set out the feast", cost: { veg: 6, milk: 3 } }, r: 6, done: () => setFixed("fair") },
  { ch: 7, text: "Win a ribbon with one of your birds at the fair", at: spot("fair", 0, 3), need: { ev: "ribbon", n: 1 } },
  { ch: 7, id: "fair", text: "Come to the fairground tonight. Everyone will be there!", at: spot("fair", 0, 6), need: { act: "🎆 Start the Grand Fair", night: true }, r: 12, star: "You did it. The whole valley is alive again!", done: () => festival(), gift: { egg: 100 } },
];
export const STEP = {}; STEPS.forEach((s, i) => { s.i = i; if (s.id) STEP[s.id] = i; }); for (const k in PEOPLE) PEOPLE[k].from = Math.min(...STEPS.filter((s) => s.need.talk === k).map((s) => s.i), k === "pip" ? STEP.fixMarket + 1 : 99);
function openFarm(id) { if (farms[id].unlocked) { give("egg", 20); return; } farms[id].unlocked = true; FARMS[id].starter.forEach((key, i) => { const c = addBirdToFarm(id, key, 1, i === 0 && FARMS[id].starter.length > 1 ? "rooster" : "hen"); c.eggClock = 20; c.needsSpot = true; game.maleGift[kindOfBreed(key)] = true; }); save(); setTimeout(() => toast(`${FARMS[id].emoji} The ${FARMS[id].name} is open! Follow the path to see it.`, 4200), 4600); }

// ---------- After the story: every year brings a new theme ----------
const TRAITS = { crest: ["a fluffy crest on its head", (L) => L.crest >= 1], feet: ["feathers on its feet", (L) => L.featherFeet], blueegg: ["the blue egg gene (a hen that lays blue eggs)", (L, c) => c.sex !== "rooster" && L.egg.name === "Blue"], choco: ["dark chocolate eggs", (L, c) => c.sex !== "rooster" && /Choc/.test(L.egg.name)], beard: ["a fluffy beard and muffs", (L) => !!L.muffs], lace: ["laced feathers, like every feather is outlined in ink", (L) => /laced/.test(L.pattern || "") && L.species === "chicken"], silk: ["silky fur instead of feathers", (L) => L.silkie], toes: ["five toes instead of four", (L) => L.toes5], tail: ["a long, flowing tail", (L) => L.longTail], green: ["olive or green eggs", (L, c) => c.sex !== "rooster" && /Olive|Green/.test(L.egg.name)] };
const THEMES = ["the Blue Egg", "Fancy Feathers", "the Good Harvest", "Woolly Friends", "Wild Birds", "Fluffy Feet", "the Full Barn", "Long Tails"];
export function yearSteps(year) {
  const R = seeded(year * 991), k = Object.keys(TRAITS), pick = () => k.splice(Math.floor(R(k.length)), 1)[0], a = pick(), b = pick(), q = Math.min(3, 1 + (year - 2) * 0.25), n = (v) => Math.round(v * q), mk = (t) => ({ text: `Raise a bird with ${TRAITS[t][0]}`, at: () => POST().wren, need: { check: () => anyBird((L, c) => TRAITS[t][1](L, c) && (c.x3.year3 || 0) >= year) }, tip: "It has to be a bird that hatched this year. Peek at the gene chips on your birds' cards to find good parents." });
  return [{ text: `Help your neighbors get ready for the fair`, at: () => reqSpot(), need: { ev: "request", n: n(3) } }, mk(a), { text: "Grow food for the feast", at: () => null, need: { have: { veg: n(8), milk: n(4) } } }, { text: "Bring the food to the fairground", at: spot("fair", 0, 6), need: { act: "🧺 Set out the feast", cost: { veg: n(8), milk: n(4) } }, r: 6 }, { text: "Welcome a baby animal to the barn", at: spot("redbarn", 0, 10), need: { ev: "babyanimal", n: 1 } }, mk(b), { text: "Win a ribbon at the fair", at: spot("fair", 0, 3), need: { ev: "ribbon", n: Math.min(3, year - 1) } }, { text: "Come to the fairground tonight!", at: spot("fair", 0, 6), need: { act: "🎆 Start the Grand Fair", night: true }, r: 12, star: `Year ${year} was the best one yet!`, done: () => festival(), gift: { egg: 100 + year * 20 } }].map((s, i) => ({ ...s, ch: 8, i }));
}
export const themeOf = (y) => THEMES[(y - 2) % THEMES.length];
export const nowStep = () => { const s = S(); return s.step < STEPS.length ? STEPS[s.step] : yearSteps(s.year)[s.step - STEPS.length]; };
const anyBird = (f) => FARM_ORDER.some((id) => farms[id].birds.some((c) => { try { return f(lookOf(c), c); } catch (e) { return false; } })) ? 1 : 0;
export function progress(st = nowStep()) { const n = st.need; if (n.ev) return [Math.min(n.n, Math.floor(S().n)), n.n]; if (n.have) { const e = Object.entries(n.have); return [e.reduce((t, [k, v]) => t + Math.min(v, have(k)), 0), e.reduce((t, [, v]) => t + v, 0)]; } return null; }

// Things that happen anywhere in the game get reported here
export function did(ev, n = 1) { if (window.BIRD3D.visit) return; const st = nowStep(); if (st && st.need.ev === ev) { S().n += n; check(); } for (const k in S().req) { const q = S().req[k]; if (q && q.ev === ev) q.got = (q.got || 0) + n; } drawQuest(); }
let busy = 0;
function check() {
  const st = nowStep(); if (!st || busy > 0 || window.BIRD3D.visit) return; const n = st.need; let ok = false; if (n.ev) ok = S().n >= n.n; else if (n.have) ok = canPay(n.have); else if (n.check) ok = !!n.check(); else if (n.reach) { const p = st.at(); ok = Math.hypot(me.x - p[0], me.z - p[1]) < n.reach; } if (ok) finish(st);
}
function finish(st) {
  const s = S(); s.step++; s.n = 0; busy = 1.2; if (st.done) st.done(); if (st.gift) for (const k in st.gift) give(k, st.gift[k], true); if (st.star) { s.stars++; big("⭐", st.ch < 8 ? `Chapter ${st.ch + 1} finished!` : `Year ${s.year} finished!`, st.star, st.gift); if (st.after) st.after(); if (s.step >= STEPS.length + (s.step > STEPS.length ? yearSteps(s.year).length : 0)) { s.year++; s.step = STEPS.length; } } else { Sound.chime ? Sound.chime(0) : Sound.sparkle(); pop3("✓ Done!"); } save(); drawQuest(true);
}
const pop3 = (t) => { const d = document.createElement("div"); d.className = "pop good"; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 1300); };
// The big "you did it!" card
export function big(emoji, title, text, gift) {
  const el = $("bigCard"); el.innerHTML = `<div class="big-emoji"></div><h2></h2><p></p><div class="big-gift"></div>`; el.children[0].textContent = emoji; el.children[1].textContent = title; el.children[2].textContent = text; el.children[3].textContent = gift ? "You got " + Object.entries(gift).map(([k, n]) => `${n} ${icon(k)}`).join("  ") : ""; el.hidden = false; requestAnimationFrame(() => el.classList.add("on")); Sound.fanfare(); for (let i = 0; i < 40; i++) puff("confetti", me.x + (Math.random() - 0.5) * 3, me.y + 2.4 + Math.random() * 1.4, me.z + (Math.random() - 0.5) * 3, { life: 2.6, size: 0.09, vy: 0.4, grav: 1.1, vx: Math.random() - 0.5, vz: Math.random() - 0.5, vr: 5, color: ["#f2c14e", "#e8556a", "#5aa8e0", "#7ac46a", "#b46ad8"][i % 5] }); clearTimeout(big.t); big.t = setTimeout(() => { el.classList.remove("on"); setTimeout(() => { el.hidden = true; }, 500); }, 4200);
}

// ================================================================
//  NEIGHBORS: standing around, waving, and asking for things
// ================================================================
const folk = new Map();
const here = () => Object.keys(PEOPLE).filter((k) => S().step >= PEOPLE[k].from);
// Little requests. Each neighbor who has moved in can have one at a time.
const ASK = {
  nell: [["wool", 2, "My knitting basket is empty. Could you bring me some wool?"], ["wool", 3, "I'm making scarves for the scarecrows. I need more wool!"], ["berry", 4, "I want to dye some wool purple. Could you find wild berries?"]], rosa: [["egg", 6, "I have a big cake to bake. Could I have some eggs?"], ["milk", 2, "I'm out of milk for the morning buns!"], ["strawberry", 3, "Strawberry tarts. That's all I can think about."], ["pumpkin", 2, "It's never too early for pumpkin bread."], ["corn", 3, "I'd love to make cornbread. Got any corn?"]],
  tobin: [["wood", 6, "I'm building a rocking chair. Could you spare some wood?"], ["stone", 6, "My garden wall has a hole in it. I could use some stone."], ["pie", 1, "You know what would help these knees? Pie."]], june: [["carrot", 3, "The horses on the far side are hungry. Any carrots?"], ["corn", 4, "My chickens heard yours get corn. Now they want some!"], ["milk", 2, "There's a little lamb who needs a bottle. Could you bring milk?"]],
  pip: [["lost", 1, "I saw a lost duckling! It was all alone. Can you find it?"], ["shell", 3, "I'm making a necklace for my frog. I need seashells from the beach!"], ["mushroom", 3, "Dr. Wren says I can't touch wild mushrooms. But YOU know which ones are okay!"], ["feather", 1, "I've never seen a really rare feather up close!"]],
  wren: [["trait", 1]], marlow: [["bread", 1, "Haven't had a proper loaf of cornbread in years."], ["wood", 8, "Storm's coming someday. I should fix my rowboat. I need wood."], ["jam", 1, "Berry jam on toast, watching the sunrise. That's living."]],
};
function newRequest(k) { const L = ASK[k], o = L[Math.floor(Math.random() * L.length)]; if (o[0] === "trait") { const ks = Object.keys(TRAITS), t = ks[Math.floor(Math.random() * ks.length)]; return { kind: "trait", t, n: 1, text: `I'm studying something special. Could you show me a bird with ${TRAITS[t][0]}?`, pay: 25, at: clock() }; } const value = { wool: 4, berry: 2, egg: 1.5, milk: 4, strawberry: 4, pumpkin: 5, corn: 3, carrot: 3, wood: 1.5, stone: 1.5, pie: 14, jam: 12, bread: 12, shell: 3, mushroom: 3, feather: 12, lost: 15 }[o[0]] || 4; return { kind: o[0], n: o[1], text: o[2], pay: Math.round(o[1] * value + 4), at: clock() }; }
export const reqReady = (q) => q && (q.kind === "trait" ? anyBird(TRAITS[q.t][1]) : q.kind === "lost" ? q.found : have(q.kind) >= q.n);
function refresh() { const s = S(); if (s.step < STEP.fixMarket && s.step < STEP.fixMill) return; for (const k of here()) { if (!ASK[k]) continue; const q = s.req[k]; if (q && q.rest && clock() < q.rest) continue; if (!q || q.rest) { s.req[k] = newRequest(k); if (s.req[k].kind === "lost") placeLost(s.req[k]); } } }
function placeLost(q) { const M = SPOTS.market; for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, d = 18 + Math.random() * 30, x = M.x + Math.cos(a) * d, z = M.z + Math.sin(a) * d; if (!FARM_ORDER.some((f) => Math.abs(x - FARM_SPOTS[f].x) < 26 && Math.abs(z - FARM_SPOTS[f].z) < 20)) { q.x = x; q.z = z; return; } } q.x = M.x + 12; q.z = M.z + 12; }
const reqSpot = () => { const s = S(), P = POST(), ks = here().filter((k) => s.req[k] && !s.req[k].rest); ks.sort((a, b) => !!reqReady(s.req[b]) - !!reqReady(s.req[a]) || Math.hypot(P[a][0] - me.x, P[a][1] - me.z) - Math.hypot(P[b][0] - me.x, P[b][1] - me.z)); return ks.length ? (ks[0] === "pip" && !reqReady(s.req.pip) && SPOT3.lost()) || P[ks[0]] : spot("market", 0, 4)(); };

export function talkTo(k) {
  const P = PEOPLE[k], s = S(), st = nowStep(), q = s.req[k]; s.met[k] = (s.met[k] || 0) + 1; const f = folk.get(k); if (f) f.wave = 1.5;
  if (st.need.talk === k) return speak(P.name, st.say, [["👍 Okay!", () => { finish(st); }]], f);
  const more = []; if (k === "june" && fixed("barn")) more.push(["🐐 See animals", () => W.openHerdShop()]);
  if (q && !q.rest) { const ok = reqReady(q), line = q.kind === "trait" || q.kind === "lost" ? q.text : `${q.text} (${Math.min(have(q.kind), q.n)} of ${q.n} ${icon(q.kind)})`; return speak(P.name, [line], [...(ok ? [[q.kind === "trait" ? "🐔 Show the bird" : q.kind === "lost" ? "🐥 Here's the duckling" : `${icon(q.kind)} Give ${q.n}`, () => { if (q.kind !== "trait" && q.kind !== "lost") take(q.kind, q.n); give("egg", q.pay); s.req[k] = { rest: clock() + 0.7 }; s.met[k] += 3; s.done++; did("request"); speak(P.name, [["Oh, thank you! This is perfect.", "You're the best neighbor anybody could ask for.", "Just what I needed! Here, these are for you."][Math.floor(Math.random() * 3)]], null, f); Sound.sparkle(); if (f) for (let i = 0; i < 6; i++) puff("heart", f.x + (Math.random() - 0.5) * 0.6, f.y + 1.7, f.z + (Math.random() - 0.5) * 0.6, { life: 1.4, size: 0.18, vy: 0.5, color: "#ff6a8a" }); save(); }]] : []), ...more, ...(ok ? [] : [["Something else?", () => { const was = q.kind; for (let i = 0; i < 9 && s.req[k].kind === was; i++) s.req[k] = newRequest(k); if (s.req[k].kind === "lost") placeLost(s.req[k]); save(); talkTo(k); }]]), [ok ? "Later" : "I'll look!", null]], f); }
  speak(P.name, [P.hi[Math.floor(Math.random() * P.hi.length)]], [...more, ["👋 Bye!", null]], f);
}
// The talking box at the bottom. lines: one at a time. choices: [[button, what it does]]
let talk = null;
export function speak(name, lines, choices, who) { talk = { name, lines, choices, who, i: 0 }; me.goal = null; showLine(); }
function showLine() {
  const el = $("talk"), t = talk; if (!t) { el.hidden = true; document.body.classList.remove("talking"); return; } document.body.classList.add("talking"); el.hidden = false; el.textContent = ""; const h = document.createElement("b"), p = document.createElement("p"), r = document.createElement("div"); h.textContent = t.name; p.textContent = t.lines[t.i]; r.className = "talk-row"; const last = t.i >= t.lines.length - 1, add = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "talk-btn"; b.textContent = label; b.addEventListener("click", fn); r.append(b); };
  if (!last) add("Next ›", () => { t.i++; showLine(); Sound.tick(); }); else for (const [label, fn] of t.choices || [["👍", null]]) add(label, () => { talk = null; showLine(); Sound.pop(); if (fn) fn(); }); el.append(h, p, r); blip(t.name);
}
export const talking = () => !!talk; export const hush = () => { talk = null; showLine(); };
function blip(name) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 97; for (let i = 0; i < 5; i++) setTimeout(() => Sound.tone && Sound.tone({ f0: 220 + h * 3 + Math.random() * 90, dur: 0.07, type: "triangle", vol: 0.05 }), i * 85); }

// ---------- Places to look for things (explore.js fills these in) ----------
export const SPOT3 = { lost: () => null };      // where the lost duckling is
export const look = { near: () => null, track: () => null, lens: () => null, lantern: () => null };
const near = (k) => look.near(k), trackSpot = () => look.track(), lensSpot = () => look.lens(), lanternSpot = () => look.lantern();

// ================================================================
//  THE SPARKLY TRAIL, AND THE QUEST BOX
// ================================================================
// The paths are like a connect-the-dots. This finds the shortest way along them.
const nodes = [], links = [];
{ const id = (p) => { let i = nodes.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 5); if (i < 0) { nodes.push([p[0], p[1]]); links.push([]); i = nodes.length - 1; } return i; }; for (const P of PATHS) for (let i = 1; i < P.length; i++) { const a = id(P[i - 1]), b = id(P[i]), d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); links[a].push([b, d]); links[b].push([a, d]); } }
function route(x, z, X1, Z1) {
  const straight = Math.hypot(X1 - x, Z1 - z); if (straight < 30) return [[x, z], [X1, Z1]]; const D = nodes.map(() => 1e9), from = nodes.map(() => -1), open = new Set(nodes.keys()); nodes.forEach((n, i) => { const d = Math.hypot(n[0] - x, n[1] - z); if (d < 70) D[i] = d * 1.25; }); if (D.every((d) => d > 1e8)) return [[x, z], [X1, Z1]];
  while (open.size) { let b = -1; for (const i of open) if (b < 0 || D[i] < D[b]) b = i; open.delete(b); if (D[b] > 1e8) break; for (const [j, d] of links[b]) if (D[b] + d < D[j]) { D[j] = D[b] + d; from[j] = b; } } let end = -1, best = straight * 1.5; nodes.forEach((n, i) => { const d = D[i] + Math.hypot(n[0] - X1, n[1] - Z1) * 1.25; if (d < best) { best = d; end = i; } }); const out = [[X1, Z1]]; while (end >= 0) { out.unshift(nodes[end]); end = from[end]; } out.unshift([x, z]);
  while (out.length > 2 && Math.hypot(out[2][0] - x, out[2][1] - z) < Math.hypot(out[2][0] - out[1][0], out[2][1] - out[1][1]) + 2) out.splice(1, 1); return out;
}
let beam = null, way = null, wayT = 0, crumb = 0, slow = 0;
function trail(dt) {
  wayT -= dt; const st = nowStep(), p = st && !talk && party <= 0 && st.at ? st.at() : null; if (!p) { beam.visible = false; way = null; return; } const d = Math.hypot(p[0] - me.x, p[1] - me.z); if (wayT <= 0) { wayT = 0.8; way = d > 4 ? route(me.x, me.z, p[0], p[1]) : null; }
  beam.visible = d > 7 && me.mode !== "bird"; beam.position.set(p[0], heightAt(p[0], p[1]), p[1]); beam.material.opacity = (0.13 + Math.sin(slow * 2) * 0.03) * smooth(6, 16, d); beam.scale.set(1 + d * 0.006, 1, 1 + d * 0.006); crumb -= dt; if (!way || crumb > 0 || me.mode === "bird") return; crumb = 0.11; slow += 0.11;
  const go = ((slow * 5) % 15) + 1.6; let left = go; for (let i = 1; i < way.length; i++) { const a = way[i - 1], b = way[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (left < l) { const t = left / l, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), y = floorAt(x, z, me.y + 1.5, 1.5); puff("sparkle", x + (Math.random() - 0.5) * 0.25, y + 0.22, z + (Math.random() - 0.5) * 0.25, { life: 1.5, size: 0.17, vy: 0.12, color: "#ffe27a", vr: 1 }); return; } left -= l; }
}
const qEl = $("quest"); let seenText = "";
export function drawQuest(flash) {
  if (!qEl || !W || window.BIRD3D.visit) return; const st = nowStep(); if (!st) return; const p = progress(st), t = st.text + (p && p[1] > 1 ? ` (${p[0]}/${p[1]}${st.need.unit || ""})` : ""), full = st.need.have ? Object.entries(st.need.have).map(([k, n]) => `${icon(k)} ${Math.min(n, have(k))}/${n}`).join("   ") : ""; const txt = (st.need.have ? st.text : t) + full; if (txt === seenText && !flash) return; seenText = txt;
  qEl.hidden = false; qEl.innerHTML = `<i>⭐</i><span><b></b><em></em></span>`; qEl.querySelector("b").textContent = st.need.have ? st.text : t; qEl.querySelector("em").textContent = full || (st.ch < 8 ? `${st.ch + 1}. ${CHAPTERS[st.ch]}` : `Year ${S().year}: The Year of ${themeOf(S().year)}`); if (flash) { qEl.classList.remove("new"); void qEl.offsetWidth; qEl.classList.add("new"); }
}
onBag.push(() => { check(); drawQuest(); });

// ---------- The journal ----------
export function openJournal() {
  const b = $("journalBody"), s = S(), cur = nowStep(), ch = cur ? cur.ch : 8; b.textContent = ""; const el = (tag, cls, text, to = b) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; to.append(e); return e; };
  // item slots: what you have, and some empty ones waiting to be filled
  const g = el("div", "slots"), mine = Object.keys(THINGS).filter((k) => have(k) > 0), many = Math.max(18, Math.ceil(mine.length / 9) * 9), note = el("p", "sheet-note slot-note", mine.length ? "Tap something to see what it is." : "Your backpack is empty. Look for branches, stones and berries around the valley.");
  for (let n = 0; n < many; n++) { const k = mine[n], d = el(k ? "button" : "div", "slot", undefined, g); if (!k) continue; d.type = "button"; d.setAttribute("aria-label", `${nameOf(k)}: ${have(k)}`); el("i", "", icon(k), d); if (have(k) > 1) el("b", "", String(have(k)), d); d.addEventListener("click", () => { note.textContent = `${icon(k)} ${nameOf(k)}: you have ${have(k)}`; Sound.tick(); }); }
  const asks = here().filter((k) => s.req[k] && !s.req[k].rest); if (asks.length) { el("h3", "", "What the neighbors need"); for (const k of asks) { const q = s.req[k], d = el("div", "ask" + (reqReady(q) ? " ok" : "")); el("b", "", PEOPLE[k].name, d); el("span", "", q.text, d); el("em", "", reqReady(q) ? "Ready! Go see them" : q.kind === "trait" || q.kind === "lost" ? "" : `${Math.min(q.n, have(q.kind))}/${q.n} ${icon(q.kind)}`, d); } }
  el("h3", "", "The story so far"); CHAPTERS.forEach((c, i) => { const d = el("div", "chap" + (i < ch ? " did" : i === ch ? " now" : " later")); el("i", "", i < ch ? "⭐" : String(i + 1), d); el("b", "", i <= ch ? c : "?", d); if (i === ch) el("span", "", cur.text, d); if (i === ch && cur.tip) el("span", "tip", "💡 " + cur.tip, d); });
  for (let y = 2; y <= s.year; y++) { const d = el("div", "chap" + (y < s.year || ch < 8 ? " did" : " now")); el("i", "", y < s.year ? "⭐" : "🌟", d); el("b", "", `Year ${y}: The Year of ${themeOf(y)}`, d); if (y === s.year && cur) { el("span", "", cur.text, d); if (cur.tip) el("span", "tip", "💡 " + cur.tip, d); } } showSheet($("journal")); Sound.tick();
}

// ---------- The Grand Fair at night: everybody comes! ----------
let party = 0, sky3 = []; export const partying = () => party > 0;
export function festival() { party = 75; for (const f of folk.values()) f.spot = null; W.places.fair.still = false; toast("The whole valley is here. Look up!", 3600); }
const rocket = () => { const F = SPOTS.fair, c = ["#ff6a5a", "#ffd24a", "#6ad0ff", "#9aff8a", "#ff8af0", "#ffffff"][Math.floor(Math.random() * 6)], x = F.x + (Math.random() - 0.5) * 46, z = F.z - 30 - Math.random() * 24, y = F.y + 24 + Math.random() * 16; for (let i = 0; i < 12; i++) puff("glow", x, F.y + (i / 12) * (y - F.y), z, { life: 0.3 + i * 0.05, size: 0.3, a: 0.5, color: "#ffe2a0" }); sky3.push([0.65, () => { const n = 64, big3 = 11 + Math.random() * 6; for (let i = 0; i < n; i++) { const q = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - q * q), a = i * 2.4; puff("glow", x, y, z, { vx: Math.cos(a) * r * big3, vy: q * big3 + 1, vz: Math.sin(a) * r * big3, grav: 3.6, life: 1.5 + Math.random() * 0.8, size: 1.7, color: i % 5 ? c : "#ffffff", bright: 1 }); } Sound.noise && !Sound.muted && boom(); }]); };
function boom() { const S3 = Sound, c = S3.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.5); g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7); o.connect(g).connect(S3.master); o.start(t); o.stop(t + 0.75); }

// ================================================================
//  EVERY FRAME
// ================================================================
export function startStory(world) {
  W = world; beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 20, 12, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: "#ffd75a", vertexColors: true, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); { const q = beam.geometry.attributes.position, c = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) c.fill(Math.pow(1 - q.getY(i) / 60, 1.6), i * 3, i * 3 + 3); beam.geometry.setAttribute("color", new THREE.BufferAttribute(c, 3)); } beam.visible = false; world.scene.add(beam); if (!window.BIRD3D.visit) qEl.addEventListener("click", openJournal);
  world.things.push((add) => {
    const st = nowStep(), P = POST(); if (!st || window.BIRD3D.visit) return;
    if (st.need.act) { const p = st.at(), y = floorAt(p[0], p[1], me.y + 1, 1), dark = !st.need.night || game.time > 0.74 || game.time < 0.01, can = (!st.need.cost || canPay(st.need.cost)) && dark; add(p[0], y + 0.9, p[1], 0.8, can ? st.need.act : !dark ? "🌙 Come back tonight" : `Needs ${costText(st.need.cost)}`, () => { if (!can) { if (!dark) toast("The fair starts when it gets dark. You can sleep in your bed, or wait for sunset!", 3000); else drawQuest(true); return; } if (st.need.letter) { speak("The letter", LETTER, [["I'll do it!", () => finish(st)]]); return; } if (st.need.cost && !pay(st.need.cost)) return; building(p, () => finish(st), !!st.need.cost); }, st.r || 2.5, { first: 4, ride: !st.need.letter }); }
    for (const k of here()) { const f = folk.get(k), p = f ? [f.x, f.z] : P[k]; if (Math.hypot(p[0] - me.x, p[1] - me.z) < 14 && !talk) add(p[0], heightAt(p[0], p[1]) + 1.2, p[1], 0.5, `💬 ${PEOPLE[k].name}`, () => talkTo(k), 2.6, { first: 0.6, ride: true }); }
  });
}
// Hammering, dust and a flash: then it's fixed!
function building(p, then, hammer) { if (!hammer) { then(); return; } me.reach = 2.2; let i = 0; const go = () => { Sound.thunk && Sound.thunk(); for (let q = 0; q < 9; q++) puff("dust", p[0] + (Math.random() - 0.5) * 5, heightAt(p[0], p[1]) + Math.random() * 2, p[1] + (Math.random() - 0.5) * 5, { life: 1.1, size: 0.5, grow: 0.8, a: 0.5, color: "#d8c4a0" }); if (++i < 7) setTimeout(go, 260); else then(); }; go(); }
let reqT = 0;
export function updateStory(dt, cam, night, on) {
  if (!W) return; busy = Math.max(0, busy - dt); reqT -= dt; if (reqT <= 0) { reqT = 1; if (on) { refresh(); check(); drawQuest(); } } if (on) trail(dt); else beam.visible = false;
  const P = POST(), F = SPOTS.fair; here().forEach((k, i) => {
    let p = P[k]; if (party > 0) { const a = (i / 7) * Math.PI - 0.2; p = [F.x + Math.cos(a) * 6, F.z + 9 + Math.sin(a) * 4]; } const far = Math.hypot(p[0] - me.x, p[1] - me.z); let f = folk.get(k); if (far > 75) { if (f) { f.P.group.visible = false; } if (!f) return; } if (!f) { f = { P: buildPerson(PEOPLE[k].look), x: p[0], z: p[1], face: 0, wave: 0, seen: 0, ph: i * 1.7 }; W.scene.add(f.P.group); folk.set(k, f); f.tag = bubble(); W.scene.add(f.tag); }
    f.P.group.visible = far < 75; const dx = p[0] - f.x, dz = p[1] - f.z, d = Math.hypot(dx, dz); let sp = 0; if (d > 30) { f.x = p[0]; f.z = p[1]; } else if (d > 0.3) { sp = 1.7; f.x += (dx / d) * sp * dt; f.z += (dz / d) * sp * dt; f.face = turn3(f.face, Math.atan2(dx, dz), dt * 6); } f.y = floorAt(f.x, f.z, heightAt(f.x, f.z) + 1, 1); const near3 = Math.hypot(me.x - f.x, me.z - f.z); if (!sp && near3 < 9) { f.face = turn3(f.face, Math.atan2(me.x - f.x, me.z - f.z), dt * 3); if (!f.seen) { f.wave = 2; f.seen = 1; } } else if (near3 > 22) f.seen = 0; f.wave = Math.max(0, f.wave - dt); const hop = party > 0 ? Math.abs(Math.sin(f.ph + performance.now() * 0.006)) * 0.12 : 0; f.P.group.position.set(f.x, f.y + hop, f.z); f.P.group.rotation.y = f.face + (party > 0 ? Math.sin(performance.now() * 0.003 + f.ph) * 0.5 : 0); posePerson(f.P, { speed: sp, wave: f.wave > 0 || (party > 0 && Math.sin(performance.now() * 0.002 + f.ph) > 0.2) ? 1 : 0 }, dt);
    const q = S().req[k], st = nowStep(), need = st.need.talk === k, show = need || (q && !q.rest); f.tag.visible = !!show && f.P.group.visible && party <= 0; if (show) { f.tag.material.map = tagTex(need || reqReady(q) ? "!" : "?"); f.tag.position.set(f.x, f.y + 1.72 * f.P.k + 0.12 + Math.sin(performance.now() * 0.003) * 0.04, f.z); }
  });
  sky3 = sky3.filter((b) => (b[0] -= dt) > 0 || (b[1](), false));   // rockets that are ready to burst
  if (party > 0) { party -= dt; if (Math.random() < dt * 1.1) rocket(); if (Math.random() < dt * 3) { const a = Math.random() * TAU; puff("lantern", F.x + Math.cos(a) * 16, F.y + 2, F.z + Math.sin(a) * 16, { life: 9, size: 0.5, vy: 1.3, vx: 0.3, color: "#ffb45a", bright: 1 }); } }
}
const turn3 = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);
const tags = {}; function tagTex(t) { if (tags[t]) return tags[t]; const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.fillStyle = t === "!" ? "#f2b632" : "#fffaf0"; g.beginPath(); g.arc(64, 54, 46, 0, TAU); g.moveTo(48, 92); g.lineTo(64, 122); g.lineTo(80, 92); g.fill(); g.fillStyle = "#4a3420"; g.font = "900 74px ui-rounded, Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 64, 58); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return (tags[t] = x); }
const bubble = () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex("?"), transparent: true, depthWrite: false, fog: false, toneMapped: false })); s.scale.setScalar(0.42); return s; };
export { damp, clamp, walkTo3, sky3, V3 };
