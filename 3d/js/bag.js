/*
  ================================================================
   bag.js — YOUR BACKPACK
  ================================================================
  Eggs are your money (game.js keeps count of those). Everything else
  you gather goes in the backpack: wood, stone, milk, wool, vegetables.
  It's all saved with the farm in game.x3.
*/
export const THINGS = {
  wood: ["🪵", "Wood"], stone: ["🪨", "Stone"], milk: ["🥛", "Milk"], wool: ["🧶", "Wool"], feather: ["🪶", "Rare feather"], hay: ["🌾", "Hay"],
  carrot: ["🥕", "Carrot"], corn: ["🌽", "Corn"], tomato: ["🍅", "Tomato"], pumpkin: ["🎃", "Pumpkin"], strawberry: ["🍓", "Strawberry"], sunflower: ["🌻", "Sunflower"], lettuce: ["🥬", "Lettuce"], potato: ["🥔", "Potato"],
  berry: ["🫐", "Wild berries"], mushroom: ["🍄", "Mushroom"], shell: ["🐚", "Seashell"], lantern: ["🏮", "Lantern"], pie: ["🥧", "Pie"], cheese: ["🧀", "Cheese"], scarf: ["🧣", "Scarf"], bread: ["🍞", "Cornbread"], salad: ["🥗", "Garden salad"], jam: ["🫙", "Berry jam"], cake: ["🍰", "Strawberry cake"],
};
export const VEG = ["carrot", "lettuce", "potato", "tomato", "corn", "strawberry", "sunflower", "pumpkin"];
// Everything the 3D farm remembers
export const X = () => game.x3 || (game.x3 = {});
export const bag = () => X().bag || (X().bag = {});
export const have = (k) => (k === "egg" ? game.eggs : k === "veg" ? VEG.reduce((n, v) => n + (bag()[v] || 0), 0) : bag()[k] || 0);
// Farm time: how many days old is this farm? 3.5 means halfway through day 3
export const clock = () => game.day + game.time;
const pops = []; export const onBag = [];
export function give(k, n = 1, quiet) { if (k === "egg") { game.eggs += n; game.totalEggs += n; updateHud(); } else bag()[k] = (bag()[k] || 0) + n; if (!quiet) pop(`+${n} ${icon(k)}`); for (const f of onBag) f(k, n); save(); }
export function take(k, n = 1) { if (have(k) < n) return false; if (k === "egg") { game.eggs -= n; updateHud(); } else if (k === "veg") { for (const v of VEG) { const t = Math.min(n, bag()[v] || 0); bag()[v] = (bag()[v] || 0) - t; n -= t; } } else bag()[k] -= n; for (const f of onBag) f(k, -n); save(); return true; }
export const icon = (k) => (k === "egg" ? "🥚" : k === "veg" ? "🥕" : THINGS[k] ? THINGS[k][0] : "✨");
export const nameOf = (k) => (k === "egg" ? "Eggs" : k === "veg" ? "Vegetables" : THINGS[k] ? THINGS[k][1] : k);
// Can you pay? cost is like { wood: 6, stone: 2 }
export const canPay = (c) => Object.entries(c).every(([k, n]) => have(k) >= n);
export const pay = (c) => canPay(c) && Object.entries(c).every(([k, n]) => take(k, n));
export const costText = (c) => Object.entries(c).map(([k, n]) => `${n} ${icon(k)}`).join("  ");
// A little "+1" that floats up near the middle of the screen
export function pop(text) { const d = document.createElement("div"); d.className = "pop"; d.textContent = text; d.style.marginLeft = (pops.length % 3 - 1) * 70 + "px"; document.body.append(d); pops.push(d); setTimeout(() => { d.remove(); pops.shift(); }, 1300); }
