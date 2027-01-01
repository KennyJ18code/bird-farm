/*
  ================================================================
   friends.js — THE MAILBOX, VISITING, AND TRADING HATCHING EGGS
  ================================================================
  Every farmer on this iPad has a mailbox by their house. In it you can:
    • read notes, and take out eggs that other farmers sent you
    • visit somebody else's farm (look, pet and play; nothing you do
      there is saved, so you can't mess up their farm by accident)
    • send a hatching egg to another farmer on this iPad, or turn one
      into a LINK you can send to a cousin or a friend far away

  An egg carries its mom's and dad's genes inside it, just like a real
  one. So the chick that hatches at your friend's house is really the
  baby of YOUR birds!
*/
import * as THREE from "../lib/three.module.js";
import { Kit } from "./kit.js";
import { put } from "./carpenter.js";
import { buildPerson, posePerson } from "./people.js";
import { heightAt, FARM_SPOTS, clamp } from "./world.js";
import { me } from "./player.js";
import { speak, talking } from "./story.js";

const G3 = window.BIRD3D, $ = (id) => document.getElementById(id), V = G3.visit;
const KEY = (id) => `birdfarm3d.${id}.mail`, MAX = 12;
const NOTES = ["I love your birds! 🐔", "Your farm is beautiful! 🌻", "Your rooster is so fancy! 👑", "I petted everybody! 🖐️", "Come visit my farm too! 🏡", "You are the best farmer! ⭐"];
let W = null, owner = null, flag = null, flagT = 0, box = null;

// ---------- The mail itself (kept on this iPad, one pile for each farmer) ----------
export function mailOf(id) { try { const m = JSON.parse(localStorage.getItem(KEY(id)) || "[]"); return Array.isArray(m) ? m.filter((x) => x && (x.t === "note" || (x.t === "egg" && cleanGift(x.egg)))).slice(0, MAX) : []; } catch (e) { return []; } }
function setMail(id, m) { try { localStorage.setItem(KEY(id), JSON.stringify(m.slice(0, MAX))); return true; } catch (e) { return false; } }
function post(id, letter) { const m = mailOf(id); if (m.length >= MAX) { const i = m.findIndex((x) => x.t === "note"); if (i < 0) return false; m.splice(i, 1); } m.push({ ...letter, at: Date.now() }); return setMail(id, m); }
const myMail = () => mailOf(G3.farmer.id);

// An egg as a little package: its breed, its color, and both parents' genes.
// It might have come from far away, so check every bit of it before using it.
function pack(mom, dad) { const rec = (b) => ({ ...parentRec(b), id: -1, ped: null }); return { breed: mom.breed, mom: rec(mom), dad: rec(dad), egg: eggLookOf(mom) }; }
function cleanGift(g) { if (!g || typeof g !== "object" || !BREEDS[g.breed]) return null; const mom = cleanRec(g.mom), dad = cleanRec(g.dad); if (!mom || !dad || canMate(kindOfBreed(mom.breed), kindOfBreed(dad.breed)) === "no" || farmOfBreed(mom.breed) !== farmOfBreed(g.breed)) return null; mom.id = dad.id = -1; return { breed: g.breed, mom, dad, egg: cleanEgg(g.egg) || undefined }; }
const from64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
const to64 = (t) => { let s = ""; for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const eggLink = (g, from) => `${location.origin}${location.pathname}#egg=${to64(JSON.stringify({ ...g, from, k: Math.random().toString(36).slice(2, 10) }))}`;
// Somebody opened (or pasted) an egg link: put it in the mailbox, but only once
export function openLink(text) {
  const m = /egg=([\w-]{40,12000})/.exec(text || ""); if (!m) return "bad"; let d; try { d = JSON.parse(from64(m[1])); } catch (e) { return "bad"; } const egg = cleanGift(d); if (!egg) return "bad";
  const key = typeof d.k === "string" ? d.k.slice(0, 12) : "?", gk = `birdfarm3d.${G3.farmer.id}.got`; let got = []; try { got = JSON.parse(localStorage.getItem(gk) || "[]"); } catch (e) { /* none yet */ } if (!Array.isArray(got)) got = []; if (got.includes(key)) return "again";
  if (!post(G3.farmer.id, { t: "egg", from: typeof d.from === "string" ? d.from.slice(0, 14) : "A friend", egg })) return "full"; try { localStorage.setItem(gk, JSON.stringify([...got, key].slice(-60))); } catch (e) { /* storage is full */ } return "ok";
}

// ---------- The mailbox sheet ----------
const el = (tag, cls, text, to) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (to) to.append(e); return e; };
const btn = (text, fn, to, cls = "act wide") => { const b = el("button", cls, text, to); b.type = "button"; b.addEventListener("click", fn); return b; };
const moms = () => FARM_ORDER.flatMap((id) => farms[id].birds).filter((c) => c.growth >= 1 && canLay(c) && !c.broody), dadsFor = (m) => FARM_ORDER.flatMap((id) => farms[id].birds).filter((c) => c.growth >= 1 && isRooster(c) && canMate(kindOf(m), kindOf(c)) !== "no");
let mom = null, dad = null;
export function openMail() {
  const b = $("mailBody"); b.textContent = ""; const mail = myMail(), others = G3.farmers.filter((f) => f.id !== G3.farmer.id);
  el("h3", "", mail.length ? "Your mail" : "No mail right now", b);
  for (const m of mail) { const d = el("div", "ask", undefined, b); el("b", "", m.t === "egg" ? `🥚 An egg from ${String(m.from).slice(0, 14)}!` : `💌 ${String(m.from).slice(0, 14)}`, d); if (m.t === "egg") { const g = cleanGift(m.egg); el("span", "", `Mom is ${g.mom.name || "a hen"}, a ${recName(g.mom)}. Dad is ${g.dad.name || "a rooster"}, a ${recName(g.dad)}.`, d); const r = el("div", "acts", undefined, d); btn("🐣 Put it in the incubator", () => hatchGift(m), r); } else { el("span", "", String(m.text || "").slice(0, 120), d); btn("👍 Thanks!", () => { drop(m); openMail(); }, el("div", "acts", undefined, d)); } }
  el("h3", "", "Visit a farm", b); if (!others.length) el("p", "sheet-note", "When somebody else makes a farmer on this iPad, you can visit their farm! Tap \"New farmer\" on the first screen.", b);
  { const r = el("div", "acts left", undefined, b); for (const f of others) btn(`🏡 ${f.name || "Farmer"}'s farm`, () => { save(); location.search = `?who=${G3.farmer.id}&visit=${f.id}`; }, r); }
  // send an egg
  el("h3", "", "Send a hatching egg", b); const ms = moms(); if (!ms.length) { el("p", "sheet-note", "You need a grown-up hen first.", b); } else {
    if (!ms.includes(mom)) { mom = ms.find((m) => dadsFor(m).length) || ms[0]; } const ds = dadsFor(mom); if (!ds.includes(dad)) dad = ds.find((d) => kindOf(d) === kindOf(mom)) || ds[0] || null;
    const p = el("div", "hatch-pick", undefined, b); p.append(chipRow("Mom", ms, mom, (c) => { mom = c; openMail(); })); if (ds.length) p.append(chipRow("Dad", ds, dad, (c) => { dad = c; openMail(); })); else el("p", "sheet-note", "This egg needs a dad to hatch.", b);
    if (dad) { const cost = eggValueOf(mom.breed, false), r = el("div", "acts left", undefined, b), go = (fn) => () => { if (game.eggs < cost) { toast(`You need ${cost} eggs in your basket to send one`, 2200); return; } fn(cost); };
      for (const f of others) btn(`🎁 Send to ${f.name || "Farmer"}`, go((c) => { if (post(f.id, { t: "egg", from: G3.farmer.name, egg: pack(mom, dad) })) { spend(c); save(); Sound.chime(); toast(`${mom.name}'s egg is in ${f.name}'s mailbox!`, 2600); } else toast(`${f.name}'s mailbox is full`, 2200); }), r);
      btn("🔗 Make an egg link", go(async (c) => { const url = eggLink(pack(mom, dad), G3.farmer.name || "A friend"); let ok = false; try { if (navigator.share) { await navigator.share({ title: "A hatching egg from Bird Farm!", url }); ok = true; } } catch (e) { if (e && e.name === "AbortError") return; } if (!ok) try { await navigator.clipboard.writeText(url); ok = true; toast("The egg link is copied. Paste it in a message!", 3000); } catch (e) { /* show it below */ } if (!ok) { const t = el("textarea", "egg-link", undefined, b); t.readOnly = true; t.value = url; t.focus(); t.select(); toast("Copy this link and send it to a friend", 3000); } spend(c); save(); Sound.chime(); }), r);
      el("p", "sheet-note", `Sending an egg costs ${cost} ${cost === 1 ? "egg" : "eggs"}. A link works on any iPad or phone. Ask a grown-up before sending it.`, b); } }
  el("h3", "", "Did somebody send you a link?", b); const row = el("div", "paste", undefined, b), inp = el("input", "", undefined, row); inp.type = "text"; inp.placeholder = "Paste the egg link here"; inp.autocomplete = "off"; inp.setAttribute("aria-label", "Egg link"); btn("Open it", () => { const r = openLink(inp.value); if (r === "ok") { Sound.fanfare(); openMail(); } else toast(SAYS[r], 2600); }, row);
  showSheet($("mail")); Sound.tick();
}
const SAYS = { bad: "Hmm, that doesn't look like an egg link", again: "You already got this egg!", full: "Your mailbox is full. Take something out first!", ok: "An egg is in your mailbox!" };
const drop = (m) => { const all = myMail(), i = all.findIndex((x) => x.at === m.at && x.t === m.t && x.from === m.from); if (i >= 0) { all.splice(i, 1); setMail(G3.farmer.id, all); } };
function hatchGift(m) {
  const g = cleanGift(m.egg), id = farmOfBreed(g.breed), st = farms[id]; if (!st.unlocked) { toast(`You need the ${FARMS[id].name} to hatch this one. It will wait for you here!`, 3200); return; }
  if (st.incubator.length >= incSlots(st)) { toast("Your incubator is full. The egg will wait here!", 2600); return; } if (capacityOf(id) - st.birds.length - st.incubator.filter((e) => !e.baby && e.fertile !== false).length <= 0) { toast("There's no room for another bird right now. The egg will wait here!", 3000); return; }
  st.incubator.push({ ...g, startedAt: Date.now(), delay: 0, fertile: true, crack: 0, wobble: 0.8 }); drop(m); save(); Sound.chime(); choreTick("set"); toast(`The egg is warm and cozy in the incubator at the ${FARMS[id].name}!`, 3000); openMail();
}

// ---------- At somebody else's farm ----------
function hello() {
  const n = V.name || "Farmer"; if (owner) owner.wave = 2; speak(n, [["Hi! Welcome to my farm!", "You came! Come pet my birds!", "Hi there! Look around all you like."][Math.floor(Math.random() * 3)]], [["📝 Leave a note", () => note()], ["🥚 How do I get an egg?", () => speak(n, ["Tap a hen you like, then tap \"Ask for an egg\". It will be in your mailbox when you get home!"])], ["🏠 Go home", goHome], ["👋 Bye!", null]], owner);
}
let noteAt = 0; function note() { const shown = [0, 1, 2].map((i) => NOTES[(noteAt + i) % NOTES.length]); noteAt += 3; speak("Your note", ["What do you want to say?"], [...shown.map((t) => [t, () => { if (post(V.id, { t: "note", from: G3.farmer.name || "A friend", text: t })) { Sound.chime(); toast(`Your note is in ${V.name}'s mailbox!`, 2400); } }]), ["More…", () => note()]]); }
export const goHome = () => { location.search = `?who=${G3.farmer.id}`; };
// Ask for an egg from this hen (when you're visiting)
export function askEgg(c) {
  const ds = dadsFor(c); if (!ds.length) { speak(V.name, [`${c.name} would love to, but her eggs need a dad to hatch, and I don't have one for her yet.`]); return; } if (myMail().filter((m) => m.t === "egg").length >= 4) { toast("You already have 4 eggs waiting in your mailbox. Hatch those first!", 3000); return; }
  const list = ds.sort(() => Math.random() - 0.5).slice(0, 4); speak(V.name || "Farmer", [`An egg from ${c.name}? Sure! Who should be the dad?`], [...list.map((d) => [`${d.name} (${lookOf(d).name})`, () => { if (post(G3.farmer.id, { t: "egg", from: V.name || "A friend", egg: pack(c, d) })) { post(V.id, { t: "note", from: G3.farmer.name || "A friend", text: `I visited your farm and took home one of ${c.name}'s eggs. Thank you! 🥚` }); Sound.fanfare(); toast("The egg will be in your mailbox when you get home!", 3200); } }]), ["Never mind", null]], owner);
}

// ---------- Getting started, and every frame ----------
export function startFriends(world) {
  W = world;
  if (V) {
    document.body.classList.add("visiting"); const f = FARM_SPOTS.backyard, P = buildPerson(V.look || {}); owner = { P, x: f.x + 3, z: f.z + 6, face: 0, wave: 3, k: 1 }; world.scene.add(P.group); owner.y = heightAt(owner.x, owner.z); const q = $("quest"); q.hidden = false; q.innerHTML = "<i>🏠</i><span><b></b><em></em></span>"; q.querySelector("b").textContent = `You're visiting ${V.name || "a friend"}'s farm`; q.querySelector("em").textContent = "Tap here to go home"; q.addEventListener("click", goHome);
    world.things.push((add) => { if (!talking()) add(owner.x, owner.y + 1.2, owner.z, 0.5, `💬 ${V.name || "Farmer"}`, hello, 2.8, { first: 0.8 }); }); return;
  }
  const h = world.home, p = h.at(1.6, 0, 6.2), k = new Kit(); k.box("wood", 0.11, 1.05, 0.11, 0, -0.1, 0, { color: "#8a5f3c" }); k.box("plain", 0.26, 0.17, 0.5, 0, 0.95, 0, { color: "#3d74b8" }); k.cyl("plain", 0.13, 0.13, 0.5, 0, 1.12, -0.25, { color: "#3d74b8", rx: Math.PI / 2 }); k.box("plain", 0.19, 0.15, 0.012, 0, 0.98, 0.253, { color: "#f4f0e6" }); k.ball("gold", 0.018, 0, 1.1, 0.265, { color: "#e6b23a" }); box = { ...p, x: p.x, z: p.z }; put(world.scene, k, { walls: [{ x0: -0.14, x1: 0.14, z0: -0.26, z1: 0.26, y0: -1, y1: 1.25 }], floors: [] }, p.x, p.z);
  flag = new THREE.Group(); const red = new THREE.MeshStandardMaterial({ color: "#e0402c", roughness: 0.5 }), a = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.3, 0.025).translate(0, 0.15, 0), red), c = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.1, 0.13).translate(0, 0.26, 0.05), red); flag.add(a, c); flag.position.set(p.x + 0.145, heightAt(p.x, p.z) + 1.08, p.z - 0.05); world.scene.add(flag); box.y = heightAt(p.x, p.z);
  world.things.push((add) => { const n = myMail().length; add(box.x, box.y + 1, box.z, 0.5, n ? "📬 You have mail!" : "📪 Mailbox", openMail, 2.1, { first: 0.3 }); });
  const r = openLink(location.hash); if (/egg=/.test(location.hash)) { history.replaceState(null, "", location.pathname + location.search); G3.mailSay = SAYS[r]; }
}
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);
let told = false, count = 0;
export function updateFriends(dt, on) {
  if (owner) { const d = Math.hypot(me.x - owner.x, me.z - owner.z); owner.face = turn(owner.face, Math.atan2(me.x - owner.x, me.z - owner.z), dt * 3); owner.wave = Math.max(0, owner.wave - dt); owner.P.group.position.set(owner.x, owner.y, owner.z); owner.P.group.rotation.y = owner.face; if (d < 60) posePerson(owner.P, { speed: 0, wave: owner.wave > 0 ? 1 : 0 }, dt); return; }
  if (!flag) return; flagT -= dt; if (flagT <= 0) { flagT = 1.5; count = myMail().length; } flag.rotation.x += ((count ? 0 : 1.5) - flag.rotation.x) * clamp(dt * 5);
  if (on && !told) { told = true; if (G3.mailSay || count) setTimeout(() => toast(G3.mailSay && G3.mailSay !== SAYS.ok ? G3.mailSay : "📬 You have mail! Look in the mailbox by your house.", 4200), 5200); }
}
