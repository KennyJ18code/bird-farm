/*
  ================================================================
   livestock.js — COWS, GOATS, SHEEP, HORSES AND BISON
  ================================================================
  Real breeds with real coat-color genes, just like the birds. Every
  animal has two copies of each gene, one from mom and one from dad.
  coatOf() reads the genes and decides what the animal looks like.

  Nobody here is ever food. Cows and goats give milk, sheep give wool,
  horses take you riding, and bison are just magnificent.
*/
import * as THREE from "../lib/three.module.js";
import { clamp, damp, lerp, heightAt, waterAt, normalAt, TAU, SPOTS } from "./world.js";
import { makeAnimal, poseAnimal } from "./animals.js";
import { bump, floorAt, V3 } from "./kit.js";
import { inFarm } from "./farms.js";
import { me, walkTo3 } from "./player.js";
import { puff } from "./fx.js";
import { X, clock, give, have, take } from "./bag.js";

// has(g, "S", "s"): does it have at least one s?    two(g, "S", "s"): two of them?
const has = (g, l, a) => g[l] && (g[l][0] === a || g[l][1] === a), two = (g, l, a) => g[l] && g[l][0] === a && g[l][1] === a, count = (g, l, a) => (g[l] ? (g[l][0] === a) + (g[l][1] === a) : 0);
/* Each kind: words for girls, boys and babies; what it gives; its genes ("normal" first);
   breeds: [genes that are different, price in eggs (0 = not for sale), a fun fact] */
export const KINDS3 = {
  goat: {
    name: "Goat", emoji: "🐐", words: ["doe", "buck", "kid"], gives: "milk", every: 0.5, babySize: 0.42, speed: 1.1, room: 1, price: 40,
    genes: { W: "w", E: "E", B: "B", S: "S", N: "n", T: "T", Z: "Z", H: "h" }, say: "goat",
    breeds: {
      Saanen: [{ W: "W" }, 40, "Saanen goats come from Switzerland and can give a gallon of milk in one day."],
      Alpine: [{ E: "e" }, 45, "Alpine goats love to climb, and they come in more color patterns than almost any goat."],
      Nubian: [{ B: "b", N: "N" }, 60, "Nubians have long floppy ears and the loudest voices in the barnyard."],
      "Nigerian Dwarf": [{ Z: "z", S: "s" }, 0, "These tiny goats are about as tall as a big dog."],
      LaMancha: [{ B: "b", T: "t" }, 0, "LaManchas look like somebody forgot their ears. They hear just fine!"],
      Boer: [{ H: "H", N: "N" }, 0, "Boer goats have a white body and a red head, like they dipped their face in paint."],
    },
    look(g, m) {
      const L = { belly: 0.4, horns: "back", beard: 1, size: 1.02 * (m ? 1.1 : 1) * [1, 0.85, 0.66][count(g, "Z", "z")], ears: has(g, "N", "N") ? "drop" : two(g, "T", "t") ? "tiny" : "", patch: "#f6f0e4", patchAmt: two(g, "S", "s") ? 0.42 : 0, patchSize: 1.9, udder: m ? 0 : 1 };
      if (has(g, "W", "W")) return Object.assign(L, { base: "#f3ece0", patchAmt: 0, name: "White" }); const brown = two(g, "B", "b"); if (has(g, "H", "H")) return Object.assign(L, { base: "#f4ede0", point: "#8a3a1c", pointAmt: 0, redHead: 1, name: "Traditional" });
      if (two(g, "E", "e")) return Object.assign(L, { base: brown ? "#9a5a30" : "#a87848", point: "#1c1512", pointAmt: 1, face: 2, patch: "#f2e8d6", name: brown ? "Red Chamoisée" : "Chamoisée" }); return Object.assign(L, { base: brown ? "#8a4a28" : "#241c19", face: two(g, "S", "s") ? 2 : 0, name: (brown ? "Chestnut" : "Black") + (two(g, "S", "s") ? " Pinto" : "") });
    },
  },
  sheep: {
    name: "Sheep", emoji: "🐑", words: ["ewe", "ram", "lamb"], gives: "wool", every: 1.5, babySize: 0.42, speed: 1, room: 1, price: 35,
    genes: { W: "w", B: "B", S: "S", F: "f", H: "h", V: "v" }, say: "sheep",
    breeds: {
      Suffolk: [{ W: "W", F: "F" }, 35, "Suffolk sheep have black faces and black legs, like they're wearing socks."],
      Merino: [{ W: "W", H: "H" }, 45, "Merino wool is so fine and soft that it's used for baby clothes."],
      Shetland: [{ B: "b" }, 50, "Shetland sheep come from windy islands near Scotland. Their brown color is called moorit."],
      Jacob: [{ S: "s", H: "H" }, 0, "Jacob sheep are spotted, and some of them grow four horns!"],
      "Valais Blacknose": [{ W: "W", V: "V", H: "H" }, 0, "People call Valais Blacknose the cutest sheep in the world. They look like stuffed animals."],
      "Black Welsh": [{}, 0, "Black Welsh Mountain sheep are black all the way through. Their wool never needs dye."],
    },
    look(g, m) {
      const L = { wool: 1, size: m ? 1.12 : 1, horns: has(g, "H", "H") && (m || two(g, "S", "s")) ? "curl" : "", nose: "#2a2422" }; if (has(g, "W", "W")) { Object.assign(L, { base: "#efe7d6", point: "#efe7d6", name: "White" }); if (has(g, "F", "F")) Object.assign(L, { point: "#211c1a", pointAmt: 1, faceDark: 1, name: "Black-faced" }); if (has(g, "V", "V")) Object.assign(L, { point: "#1a1614", pointAmt: 1, faceDark: 1, wool: 1.5, name: "Blacknose" }); return L; }
      const br = two(g, "B", "b"); Object.assign(L, { base: br ? "#7a4e34" : "#2b2523", point: br ? "#54331f" : "#1a1615", pointAmt: 1, faceDark: 1, name: br ? "Moorit" : "Black" }); if (two(g, "S", "s")) Object.assign(L, { patch: "#f2ebdc", patchAmt: 0.6, patchSize: 1.8, name: br ? "Lilac Spotted" : "Spotted" }); return L;
    },
  },
  cow: {
    name: "Cow", emoji: "🐄", words: ["cow", "bull", "calf"], gives: "milk", every: 0.5, amount: 2, babySize: 0.46, speed: 1, room: 2, price: 90,
    genes: { E: "E+", S: "S+", T: "t", D: "d+", L: "l", P: "P", Z: "Z" }, say: "cow",
    breeds: {
      Jersey: [{ P: "p" }, 90, "Jersey cows are small and sweet, and their creamy milk makes the best ice cream."],
      Holstein: [{ E: "ED", S: "s" }, 110, "Every Holstein has different spots, just like you have different fingerprints."],
      Hereford: [{ E: "e", S: "SH", P: "p" }, 120, "You can spot a Hereford anywhere: red coat, white face."],
      Angus: [{ E: "ED" }, 0, "Angus come from Scotland and never grow horns. That's called being polled."],
      "Highland Cow": [{ E: "e", L: "L", P: "p" }, 0, "Highland cows have two layers of hair. The shaggy outside can be over a foot long!"],
      "Belted Galloway": [{ E: "ED", T: "T" }, 0, "People call them Oreo cows. Can you guess why?"],
      Charolais: [{ E: "e", D: "Dc" }, 0, "Charolais look like they were carved out of cream cheese. One copy of their gene turns red into gold."],
      Dexter: [{ E: "ED", Z: "z", P: "p" }, 0, "Dexters are one of the smallest cows in the world. They fit right in on a little farm."],
    },
    look(g, m) {
      const e = has(g, "E", "ED") ? "ED" : has(g, "E", "E+") ? "E+" : "e", d = count(g, "D", "Dc"), L = { size: (m ? 1.1 : 1) * [1, 0.9, 0.78][count(g, "Z", "z")], patch: "#f4efe4", hair: has(g, "L", "L") ? "shaggy" : "", horns: two(g, "P", "p") ? (has(g, "L", "L") ? "long" : "short") : "", udder: m ? 0 : 1, horn: "#d8c9a4", bulk: m ? 1.08 : 1 }, D = d === 2 ? 2 : d;
      const c = { ED: ["#1b1716", "#6e625a", "#cfc4b4"], "E+": ["#a06a3a", "#c9a070", "#e8dcc4"], e: ["#8a3316", "#d8a865", "#efe4cf"] }[e][D]; L.base = c; L.name = { ED: ["Black", "Dun", "Silver"], "E+": ["Fawn", "Gold", "Cream"], e: ["Red", "Yellow", "White"] }[e][D]; if (e === "E+") Object.assign(L, { point: "#3a261a", pointAmt: 0.85, belly: 0.6, nose: "#2a2220" }); else L.nose = e === "ED" && !D ? "#2a2423" : "#d49a88";
      if (two(g, "S", "s")) { Object.assign(L, { patchAmt: 0.5, patchSize: 1.9, socks: 0.2 }); L.name += " and White"; } if (has(g, "S", "SH")) { Object.assign(L, { face: 1, socks: 0.3 }); L.name += " White-faced"; } if (has(g, "T", "T")) { L.belt = 1; L.name = "Belted " + L.name; } return L;
    },
  },
  horse: {
    name: "Horse", emoji: "🐴", words: ["mare", "stallion", "foal"], gives: null, babySize: 0.58, speed: 1.3, room: 2, price: 160, ride: true,
    genes: { E: "E", A: "A", C: "C", D: "d", G: "g", T: "t", L: "l", R: "r", F: "F", Z: "Z", H: "h", K: "k" }, say: "horse",
    breeds: {
      "Quarter Horse": [{ E: "e", K: "K" }, 160, "Quarter Horses are the fastest horses in the world for a quarter of a mile."],
      Morgan: [{}, 180, "All Morgan horses trace back to one amazing horse named Figure."],
      "Shetland Pony": [{ Z: "z", A: "a" }, 120, "Shetland ponies are tiny, but for their size they're stronger than big horses."],
      Appaloosa: [{ E: "e", L: "LP" }, 0, "Appaloosa spots come from a gene called leopard complex. The Nez Perce people made these horses famous."],
      "Paint Horse": [{ T: "TO" }, 0, "This pattern is called tobiano. White usually crosses over the horse's back."],
      Friesian: [{ A: "a", H: "H" }, 0, "Friesians are shiny black with long wavy manes. Knights liked horses like these."],
      Arabian: [{ G: "G" }, 0, "Gray horses are born dark and get lighter every year."],
      Clydesdale: [{ K: "K", H: "H", R: "SB" }, 0, "Clydesdales weigh as much as a car and have fluffy feet called feathers."],
      "Fjord Horse": [{ E: "E", D: "D", Z: "zf" }, 0, "Vikings rode Fjord horses. A dark stripe runs from their nose to their tail."],
      Haflinger: [{ E: "e", F: "f" }, 0, "Haflingers come from the mountains and look like they have golden hair."],
      Lusitano: [{ C: "Cr" }, 0, "Two copies of the cream gene make a pale horse with blue eyes, called a cremello."],
    },
    look(g, m) {
      const cr = count(g, "C", "Cr"), ee = two(g, "E", "e"), aa = two(g, "A", "a"), L = { hair: "mane", gloss: 1, size: [1, 0.92, 0.66][count(g, "Z", "z")] * (m ? 1.04 : 1) * (two(g, "H", "H") ? 1.1 : 1), bulk: 1 + count(g, "Z", "z") * 0.08 + count(g, "H", "H") * 0.05, patch: "#f6f2ea", feather: two(g, "H", "H") ? 1 : 0, nose: "#3a302c" }; let n;
      if (ee) { const fl = two(g, "F", "f"); [L.base, L.mane, n] = [["#8a4220", fl ? "#ecdcb4" : "#7a3818", fl ? "Flaxen Chestnut" : "Chestnut"], ["#d9a04e", "#f4ead2", "Palomino"], ["#f2e4c8", "#fbf6ea", "Cremello"]][cr]; } else if (aa) { [L.base, L.mane, n] = [["#191516", "#100d0e", "Black"], ["#241c1a", "#120e0e", "Smoky Black"], ["#ead8ba", "#dfc9a6", "Smoky Cream"]][cr]; } else { [L.base, L.mane, n] = [["#7c3c1c", "#151010", "Bay"], ["#cf9a55", "#191212", "Buckskin"], ["#f0dfc0", "#dcb990", "Perlino"]][cr]; if (cr < 2) Object.assign(L, { point: "#151010", pointAmt: 1 }); }
      if (has(g, "D", "D")) { L.base = ee ? "#d08a58" : aa ? "#8a8684" : "#d6b184"; L.point = ee ? "#8a4a2a" : "#2a2220"; L.pointAmt = 0.9; L.mane = ee ? "#a8603a" : "#2a2422"; n = ee ? "Red Dun" : aa ? "Grullo" : "Dun"; if (has(g, "Z", "zf")) L.hair = "roach"; }
      if (has(g, "G", "G")) { Object.assign(L, { base: "#c9c7c4", dapple: 1, point: "#5a5856", pointAmt: 0.7, mane: "#e4e2de" }); n = "Dapple Gray"; } if (has(g, "K", "K")) { L.face = 2; L.socks = 0.2; } if (has(g, "R", "SB")) { L.face = 2; L.socks = 0.42; } if (has(g, "R", "RN")) { L.roan = 0.6; n = ee ? "Red Roan" : aa ? "Blue Roan" : "Bay Roan"; }
      if (has(g, "T", "TO")) { Object.assign(L, { patchAmt: 0.52, patchSize: 1.25, socks: 0.5 }); n += " Tobiano"; } if (has(g, "L", "LP")) { Object.assign(L, { spots: two(g, "L", "LP") ? 1 : 2, spot: L.base }); if (L.spots === 2) L.patch = "#f4eee4"; n += two(g, "L", "LP") ? " Blanket Appaloosa" : " Leopard Appaloosa"; } return Object.assign(L, { name: n });
    },
  },
  bison: {
    name: "Bison", emoji: "🦬", words: ["cow", "bull", "calf"], gives: "wool", every: 3, amount: 2, babySize: 0.42, speed: 1.2, room: 3, price: 0,
    genes: { W: "W", G: "G" }, say: "bison",
    breeds: { "Plains Bison": [{}, 0, "Bison are the biggest land animals in North America, and they can run as fast as a horse."], "White Bison": [{ W: "w" }, 0, "A white bison is incredibly rare. Many Native nations consider one sacred."] },
    look(g, m) { const w = two(g, "W", "w"), y = two(g, "G", "g"); return { base: w ? "#ece2d0" : y ? "#b88a50" : "#6a4528", mane: w ? "#d9cbb2" : y ? "#8a5a30" : "#3a2416", point: w ? "#cbb994" : "#2a1a10", pointAmt: 1, horns: "short", horn: "#4a4038", size: m ? 1.08 : 0.94, name: w ? "White" : y ? "Golden" : "Brown" }; },
  },
};
const NAMES3 = ["Clover", "Buttons", "Willow", "Moose", "Duke", "Bluebell", "Oreo", "Honey", "Thunder", "Misty", "Patches", "Biscuits", "Dolly", "Chief", "Nutmeg", "Scout", "Pearl", "Rusty", "Dandelion", "Gus", "Marigold", "Shadow", "Juno", "Cocoa", "Banjo", "Opal", "Huck", "Sage", "Bramble", "Star", "Tulip", "Ranger", "Molasses", "Fern", "Domino", "Peanut"];

// ---------- The herd: saved in game.x3.herd ----------
export const herd = () => X().herd || (X().herd = []);
export const genesOf = (kind, breed) => { const K = KINDS3[kind], over = K.breeds[breed][0], g = {}; for (const l in K.genes) { const a = over[l] || K.genes[l]; g[l] = [a, a]; } return g; };
export const grown = (c) => clamp((clock() - (c.born === undefined ? -99 : c.born)) / 3);       // babies take 3 farm days to grow up
export const isLittle = (c) => grown(c) < 0.99;
export const wordFor = (c) => KINDS3[c.kind].words[isLittle(c) ? 2 : c.sex === "m" ? 1 : 0];
export const coatOf = (c) => KINDS3[c.kind].look(c.geno, c.sex === "m");
export function addAnimal(kind, breed, sex, o = {}) {
  const used = new Set(herd().map((h) => h.name)), free = NAMES3.filter((n) => !used.has(n)), c = Object.assign({ id: "h" + Math.random().toString(36).slice(2, 9), kind, breed, sex, geno: o.geno || genesOf(kind, breed), name: free[Math.floor(Math.random() * free.length)] || "Buddy", love: 0.25, given: clock() - 0.4, born: -99, seed: Math.random() }, o);
  herd().push(c); const seen = X().seen3 || (X().seen3 = {}); seen[kind + ":" + c.breed] = 1; save(); return c;
}
export const roomLeft = () => homes().reduce((n, h) => n + h.room, 0) - herd().reduce((n, c) => n + (c.kind === "bison" ? 0 : KINDS3[c.kind].room), 0);
// Where the animals live. build.js adds more when you build more barns.
export const homeList = []; export const homes = () => homeList.filter((h) => h.ready());
export function makeBaby(mom, dad) {
  const K = KINDS3[mom.kind], geno = {}; for (const l in K.genes) geno[l] = [mom.geno[l][Math.random() < 0.5 ? 0 : 1], dad.geno[l][Math.random() < 0.5 ? 0 : 1]]; const sex = Math.random() < 0.5 ? "f" : "m"; let breed = mom.breed === dad.breed ? mom.breed : `${dad.breed} × ${mom.breed}`;
  if (mom.breed !== dad.breed) { const look = JSON.stringify(Object.entries(K.look(geno, false)).filter(([k]) => k !== "udder")); for (const b in K.breeds) if (JSON.stringify(Object.entries(K.look(genesOf(mom.kind, b), false)).filter(([k]) => k !== "udder")) === look && Object.keys(K.genes).every((l) => { const q = genesOf(mom.kind, b)[l][0]; return geno[l][0] === q && geno[l][1] === q; })) { breed = b; break; } } else if (mom.kind === "bison") breed = two(geno, "W", "w") ? "White Bison" : "Plains Bison"; if (breed.length > 34 || (breed.match(/×/g) || []).length > 1) breed = K.name + " Mix";
  const c = addAnimal(mom.kind, breed, sex, { geno, born: clock(), love: 0.5, mom: mom.id, ped: [dad.name, mom.name] }); return c;
}
export const ready3 = (c) => { const K = KINDS3[c.kind]; return K.gives && !isLittle(c) && (K.gives !== "milk" || c.sex === "f") && clock() - (c.given || 0) >= K.every; };

// ================================================================
//  BRINGING THEM TO LIFE
// ================================================================
export const beasts = new Map();      // id -> what each one is doing right now
let root = null; const nrm = V3();
export function startHerd(scene) { root = scene; }
const goodSpot = (x, z) => waterAt(x, z) < heightAt(x, z) + 0.05 && normalAt(x, z, nrm).y > 0.86 && !FARM_ORDER.some((f) => inFarm(f, x, z, -1)) && floorAt(x, z, heightAt(x, z) + 0.5, 0.3) < heightAt(x, z) + 0.3;
function spotNear(h, far = 1) { for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * h.r * far, x = h.px + Math.cos(a) * d, z = h.pz + Math.sin(a) * d; if (goodSpot(x, z)) return [x, z]; } return [h.px, h.pz]; }
// Everybody has one home: the one they were given, or the first one with space
const homeOf = (c) => { const H = homes(); let h = H.find((q) => q.id === c.spot); if (!h) { h = H.find((q) => q.room > herd().filter((o) => o.spot === q.id).reduce((n, o) => n + KINDS3[o.kind].room, 0)) || H[0]; if (h) c.spot = h.id; } return h || null; };
function spawn(c, i) {
  const look = coatOf(c); if (look.redHead) { look.point = "#8a3a1c"; look.face = 3; } if (look.faceDark) look.face = 4; const little = isLittle(c); if (little) { look.horns = ""; look.beard = 0; look.udder = 0; look.wool = look.wool ? 0.6 : 0; if (c.kind === "bison") Object.assign(look, { base: "#b8703a", mane: "#9a5a2c" }); if (look.dapple) { look.base = "#5a5654"; look.dapple = 0.4; } } if (look.wool && !ready3(c) && !little) look.wool = 0.35;
  const A = makeAnimal(c.kind, look, c.seed || 0.5), h = homeOf(c) || { px: SPOTS.redbarn.x, pz: SPOTS.redbarn.z + 20, r: 10 }, [x, z] = c.at || spotNear(h); delete c.at; A.base = A.size; root.add(A.group);
  return { c, A, x, z, y: heightAt(x, z), yaw: Math.random() * TAU, state: "graze", t: Math.random() * 6, goal: null, speed: 0, joy: 0, look: 0, big: Math.floor(grown(c) * 99), wooly: ready3(c), h };
}
export function updateHerd(dt, cam, night) {
  const list = herd(); for (const [id, b] of beasts) if (!list.includes(b.c)) { root.remove(b.A.group); b.A.dispose(); beasts.delete(id); }
  list.forEach((c, i) => {
    let b = beasts.get(c.id); if (b && ((KINDS3[c.kind].gives === "wool" && c.kind === "sheep" && b.wooly !== ready3(c) && b.state !== "ride") || (b.little && !isLittle(c)))) { const n = spawn(c, i); Object.assign(n, { x: b.x, z: b.z, yaw: b.yaw, state: b.state, t: b.t, stall: b.stall }); root.remove(b.A.group); b.A.dispose(); beasts.set(c.id, n); b = n; } if (!b) { b = spawn(c, i); b.little = isLittle(c); beasts.set(c.id, b); }
    b.little = isLittle(c); b.h = homeOf(c) || b.h; const g = grown(c); b.A.group.scale.setScalar(b.A.base * lerp(KINDS3[c.kind].babySize, 1, g)); b.A.size = b.A.group.scale.x; if (b.state !== "ride") think(b, dt, night, list);
    const far = Math.hypot(b.x - cam.position.x, b.z - cam.position.z); b.A.group.visible = far < 190; if (!b.A.group.visible) return; b.skip = (b.skip || 0) + dt; if (far > 60 && b.skip < 0.07) return; move(b, b.skip); b.skip = 0;
  });
  // Personal space: nobody stands inside anybody else, and big animals gently nudge you aside
  const all = [...beasts.values()].filter((b) => b.A.group.visible && b.state !== "sleep"), R = (b) => b.A.height * 0.55;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, gap = R(a) + R(b) - d; if (gap <= 0) continue; const k = Math.min(gap, dt * 0.9) / d; if (a.state !== "ride") { a.x -= dx * k * 0.5; a.z -= dz * k * 0.5; } if (b.state !== "ride") { b.x += dx * k * 0.5; b.z += dz * k * 0.5; } }
  if (me.mode === "walk") for (const b of all) { const dx = me.x - b.x, dz = me.z - b.z, d = Math.hypot(dx, dz) || 0.01, r = 0.3 + b.A.height * 0.28; if (d < r && Math.abs(me.y - b.y) < b.A.height) { me.x += (dx / d) * (r - d); me.z += (dz / d) * (r - d); } }
}
function think(b, dt, night, list) {
  const c = b.c, K = KINDS3[c.kind]; b.t -= dt; b.joy = Math.max(0, b.joy - dt); const dMe = Math.hypot(me.x - b.x, me.z - b.z); b.look = 0;
  if (b.follow) { if (dMe > 60) b.follow = false; b.goal = dMe > 2.6 + b.A.height ? [me.x, me.z, dMe > 9 ? 4.2 : 1.9] : null; b.state = b.goal ? "walk" : "stand"; return; }
  if (b.held > 0) { b.held -= dt; b.goal = null; b.state = "stand"; return; }
  const bed = night > 0.45 && b.h && b.h.stalls; if (bed) { const st3 = b.h.stalls, i = list.filter((q) => q.spot === c.spot).indexOf(c), n = st3.length, s = st3[i % n], [wx, wz] = s, off = Math.floor(i / n); const tx = wx + (off % 2) * 0.9, tz = wz + off * 0.5, d = Math.hypot(tx - b.x, tz - b.z); if (b.state !== "sleep") { if (d < 0.9 || b.bedT > 40) { if (d > 2) { b.x = tx; b.z = tz; } b.state = "sleep"; b.goal = null; b.bedT = 0; } else { b.bedT = (b.bedT || 0) + dt; const door = b.h.door, inl = b.h.inside(b.x, b.z); b.goal = inl ? [tx, tz, 1.5] : [door[0], door[1], 1.8]; if (!inl && Math.hypot(door[0] - b.x, door[1] - b.z) < 1.6) { b.goal = [tx, tz, 1.5]; b.ghost = 6; } b.state = "walk"; } } return; }
  if (b.state === "sleep") { b.state = "stand"; b.t = Math.random() * 8; } if (b.h && b.h.inside && b.h.inside(b.x, b.z) && !b.goal) { b.goal = [b.h.out[0] + (Math.random() - 0.5) * 2, b.h.out[1] + (Math.random() - 0.5) * 2, K.speed]; b.ghost = 8; b.state = "walk"; return; }
  if (isLittle(c) && c.mom && b.t < 0) { const m = beasts.get(c.mom); if (m && Math.hypot(m.x - b.x, m.z - b.z) > 3.5) { b.goal = [m.x + Math.random() * 2 - 1, m.z + Math.random() * 2 - 1, K.speed * 1.7]; b.state = "walk"; b.t = 6; return; } }
  if (dMe < 5 && c.love > 0.6 && b.state !== "walk" && Math.random() < dt * 0.08) { b.goal = [me.x + (b.x - me.x) * 0.45, me.z + (b.z - me.z) * 0.45, K.speed]; b.state = "walk"; b.t = 5; }
  if (b.t > 0) return; const r = Math.random(); if (b.state !== "walk" && r < 0.4) { const [x, z] = spotNear(b.h); b.goal = [x, z, K.speed * (isLittle(c) && Math.random() < 0.5 ? 2.4 : 1)]; b.state = "walk"; b.t = 20; } else if (r < 0.8) { b.state = "graze"; b.goal = null; b.t = 6 + Math.random() * 14; } else if (r < 0.9) { b.state = "rest"; b.goal = null; b.t = 15 + Math.random() * 20; } else { b.state = "stand"; b.goal = null; b.t = 3 + Math.random() * 6; }
}
const P2 = { x: 0, z: 0 };
function move(b, dt) {
  const ride = b.state === "ride"; let want = 0; if (b.goal && !ride) { const dx = b.goal[0] - b.x, dz = b.goal[1] - b.z, d = Math.hypot(dx, dz); if (d < 0.5) { b.goal = null; if (b.state === "walk") { b.state = "graze"; b.t = 5 + Math.random() * 10; } } else { want = b.goal[2]; const y = Math.atan2(dx, dz); b.yaw += Math.atan2(Math.sin(y - b.yaw), Math.cos(y - b.yaw)) * Math.min(1, dt * 2.6); if (Math.abs(Math.atan2(Math.sin(y - b.yaw), Math.cos(y - b.yaw))) > 1) want *= 0.35; } }
  if (!ride) { b.speed = damp(b.speed, want, 3, dt); if (b.speed > 0.02) { const ox = b.x, oz = b.z; P2.x = b.x + Math.sin(b.yaw) * b.speed * dt; P2.z = b.z + Math.cos(b.yaw) * b.speed * dt; b.ghost = Math.max(0, (b.ghost || 0) - dt); if (!b.ghost) bump(P2, 0.38 * b.A.height, b.y, 1.2); if (waterAt(P2.x, P2.z) > heightAt(P2.x, P2.z) + 0.25) { b.goal = null; b.t = 0; } else { b.x = P2.x; b.z = P2.z; } if (Math.hypot(b.x - ox, b.z - oz) < b.speed * dt * 0.25) { b.stuck = (b.stuck || 0) + dt; if (b.stuck > 1.5) { b.stuck = 0; b.goal = null; b.t = 0; b.ghost = 1.2; } } else b.stuck = 0; } b.y = damp(b.y, floorAt(b.x, b.z, b.y + 0.4, 0.4), 12, dt); }
  const near = Math.hypot(me.x - b.x, me.z - b.z) < 4 && !ride; let look = 0; if (near && b.state !== "graze") { const a = Math.atan2(me.x - b.x, me.z - b.z) - b.yaw; look = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.9, 0.9); }
  const G = b.A.group; G.position.set(b.x, b.y, b.z); const n = normalAt(b.x, b.z, nrm), fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), tip = -Math.atan2(-(n.x * fx + n.z * fz), n.y) * 0.8; G.rotation.set(0, b.yaw, 0); G.rotateX(b.y > heightAt(b.x, b.z) + 0.06 ? 0 : tip);
  const sp = ride ? b.speed : b.speed; poseAnimal(b.A, { speed: sp, graze: b.state === "graze" && b.t > 0.6 ? 1 : 0, lie: b.state === "rest" || b.state === "sleep" ? 1 : 0, sleep: b.state === "sleep", look: ride ? b.steer || 0 : look, up: b.joy > 0 || ride ? 0.4 : 0, wag: b.joy > 0 ? 0.7 : 0, tilt: b.joy > 0 ? 0.5 : 0 }, dt);
}
// ---------- What you can do together ----------
export const loveUp = (c, n) => { c.love = clamp((c.love || 0) + n); };
export function hearts(b, n = 4) { for (let i = 0; i < n; i++) puff("heart", b.x + (Math.random() - 0.5) * 0.7, b.y + b.A.height + 0.1 + Math.random() * 0.3, b.z + (Math.random() - 0.5) * 0.7, { life: 1.3, size: 0.2, vy: 0.5, color: "#ff6a8a" }); }
export function petBeast(b) { b.joy = 2.2; b.held = 2.5; loveUp(b.c, 0.04); hearts(b); voice(b.c, 0.7); me.reach = 1.2; }
export function feedBeast(b) { const k = ["carrot", "hay", "corn", "lettuce", "pumpkin"].find((q) => have(q)); if (!k) { toast("Bring hay or vegetables from the garden to feed your animals", 2400); return; } take(k); b.joy = 3; b.held = 3; loveUp(b.c, 0.1); hearts(b, 7); Sound.munch ? Sound.munch() : Sound.pop(); me.reach = 1; toast(`${b.c.name} loves that!`, 1400); }
export function gather3(b) {
  const c = b.c, K = KINDS3[c.kind]; if (!ready3(c)) { const left = Math.ceil((K.every - (clock() - c.given)) * 24); toast(`${c.name} will have more ${K.gives} in about ${left} farm ${left === 1 ? "hour" : "hours"}`, 2200); return; }
  b.held = 3; b.joy = 1.5; me.reach = 1.6; c.given = clock(); loveUp(c, 0.03); const n = (K.amount || 1) + (c.love > 0.7 ? 1 : 0); setTimeout(() => { give(K.gives, n); if (K.gives === "wool") { for (let i = 0; i < 16; i++) puff("wool", b.x + (Math.random() - 0.5) * 0.8, b.y + 0.5 + Math.random() * 0.4, b.z + (Math.random() - 0.5) * 0.8, { life: 1.6, size: 0.2, vx: Math.random() - 0.5, vz: Math.random() - 0.5, vy: 0.6, grav: 1, color: "#f4eee0" }); } Sound.pop(); voice(c, 0.5); choreTick("egg"); }, 700); Sound.tick();
}
export function mount(b) { if (isLittle(b.c)) { toast(`${b.c.name} is still a baby`, 1800); return false; } if (b.c.love < 0.35) { toast(`${b.c.name} doesn't know you well enough yet. Try petting and carrots!`, 2800); voice(b.c, 0.8); return false; } me.goal = null; me.mode = "ride"; me.horse = b; me.rideRun = 4.6 + b.A.size * 3.2; me.trot = 0; me.saddle = b.A.height * 0.985 - 0.575 * me.person.k; me.x = b.x; me.z = b.z; me.y = b.y; me.face = b.yaw; me.yaw = b.yaw + Math.PI; b.state = "ride"; b.goal = null; b.follow = false; voice(b.c, 0.8); return true; }
export function dismount() { const b = me.horse; if (!b) return; me.mode = "walk"; me.horse = null; b.state = "stand"; b.t = 5; b.speed = 0; me.x = b.x + Math.cos(b.yaw) * 1.1; me.z = b.z - Math.sin(b.yaw) * 1.1; me.y = floorAt(me.x, me.z, b.y + 0.6, 0.5); loveUp(b.c, 0.03); }
let hoof = 0; export function rideAlong(dt) { const b = me.horse; if (!b) return; b.x = me.x; b.z = me.z; b.y = me.y; const t = Math.atan2(Math.sin(me.face - b.yaw), Math.cos(me.face - b.yaw)); b.steer = damp(b.steer || 0, clamp(t * 2, -0.5, 0.5), 5, dt); b.yaw = me.face; b.speed = me.real; loveUp(b.c, dt * 0.001 * Math.min(4, me.real)); me.saddleBob = Math.sin(b.A.s.ph * TAU * (me.real > 4 ? 1 : 2)) * clamp(me.real / 6) * 0.06; const half = Math.floor(b.A.s.ph * 2); if (half !== hoof && me.real > 0.4) { hoof = half; if (half === 0 || me.real <= 5) clop(me.real > 5); } }

// ---------- Their voices (made out of math, like all the sounds here) ----------
function clop(fast) { const S = Sound; if (!S.ctx || S.muted) return; for (const d of fast ? [0, 0.09, 0.2] : [0, 0.28]) tone(150 + Math.random() * 60, 0.05, d, "triangle", 0.12, 60); }
function tone(f, len, delay, type, vol, to, wob) { const S = Sound, c = S.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); if (wob) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = wob; lg.gain.value = f * 0.09; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + len); } fl.type = "lowpass"; fl.frequency.value = Math.min(4000, f * 7); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * 0.18); g.gain.setValueAtTime(vol, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(fl).connect(g).connect(S.master); o.start(t); o.stop(t + len + 0.02); }
export function voice(c, vol = 1) {
  const S = Sound; if (!S.ctx || S.muted) return; const hi = isLittle(c) ? 1.7 : 1, v = 0.13 * vol, r = 0.94 + Math.random() * 0.12;
  if (c.kind === "cow") { tone(105 * hi * r, 1.25, 0, "sawtooth", v, 150 * hi); tone(210 * hi * r, 1.1, 0.1, "triangle", v * 0.5, 290 * hi); } else if (c.kind === "goat") tone(430 * hi * r, 0.62, 0, "sawtooth", v * 0.7, 360 * hi, 13); else if (c.kind === "sheep") tone(310 * hi * r, 0.72, 0, "sawtooth", v * 0.75, 270 * hi, 9); else if (c.kind === "horse") { tone(900 * r, 0.75, 0, "sawtooth", v * 0.45, 420, 16); tone(140, 0.35, 0.8, "sawtooth", v * 0.5, 90, 24); } else { tone(70 * hi * r, 0.9, 0, "sawtooth", v * 1.3, 55, 21); }
}
export { walkTo3, THREE };
