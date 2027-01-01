/*
  ================================================================
   boot.js — RUNS FIRST
  ================================================================
  Each kid can have their own farmer and their own farm. This picks whose
  farm to open BEFORE the farm rules (../game.js) load, so that file
  knows which save to use. The flat 2D game's save is never changed:
  the first 3D farmer just starts with a copy of it.
*/
(function () {
  const LIST = "birdfarm3d.farmers", LAST = "birdfarm3d.last", get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage is full or off */ } };
  let farmers = []; try { farmers = JSON.parse(get(LIST) || "[]").filter((f) => f && /^f\d+$/.test(f.id)); } catch (e) { /* start fresh */ }
  const q = new URLSearchParams(location.search), key = (id) => `birdfarm3d.${id}.v5`, free = () => { let n = 1; while (farmers.some((f) => f.id === "f" + n) || get(key("f" + n))) n++; return "f" + n; };
  const visit = farmers.find((f) => f.id === q.get("visit")), fresh = q.has("new") || !farmers.length, me = fresh ? { id: farmers.length ? free() : "f1", name: "", look: null } : farmers.find((f) => f.id === (q.get("who") || get(LAST))) || farmers[0];
  const first = !farmers.length; if (first && !get(key(me.id)) && get("backyardBirdFarm.v5")) set(key(me.id), get("backyardBirdFarm.v5"));
  window.BIRD3D = {
    farmers, farmer: me, fresh, visit: visit && visit.id !== me.id ? visit : null, keyOf: key, saveKey: key(visit ? visit.id : me.id), noSave: !!visit && visit.id !== me.id,
    w2s: (x, y) => ({ x: innerWidth / 2, y: innerHeight / 2 }), pan: () => 0,          // main.js replaces these two
    keep() { const i = farmers.findIndex((f) => f.id === me.id); if (i < 0) farmers.push(me); else farmers[i] = me; set(LIST, JSON.stringify(farmers)); set(LAST, me.id); this.fresh = false; },
  };
})();
