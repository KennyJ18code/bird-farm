# Backyard Bird Farm 🐔

A cozy bird-farming game for iPad. Raise chickens, ducks, quail, turkeys,
flamingos and peacocks across four farms, collect their eggs, and decorate
the coop.

**Play:** https://kennyj18code.github.io/bird-farm/

## The 3D version

There's a bigger 3D game too: **https://kennyj18code.github.io/bird-farm/3d/**

Walk your own farm, carry your birds, ride horses, build fences and gardens,
fix up a house, and bring a forgotten valley back to life. It lives in the `3d`
folder and uses the same bird rules as the flat game (`game.js`). When you
change it, bump the `VERSION` in `3d/sw.js`. It has its own save, so nothing
you do there changes the flat game.

A day lasts 20 minutes, like in Minecraft, and so do the walking, sprinting and
jumping. On a touch screen use the arrows (push forward twice to sprint, tap the
middle to sneak). On a keyboard use W A S D, Space and Shift. Everything else is
in the Backpack. To change the speeds, look at the top of `3d/js/player.js`; the
length of a day is `DAY_PARTS` in `game.js`.

Everything from the Market's Yard and Coop pages is in the 3D game too (see
`3d/js/toys.js`, where every toy is its own little recipe). The cat, dog, frog,
bunny, crab, fox and hawk live in `3d/js/guests.js`.

## Play without internet

- **iPad or iPhone:** open the link in Safari, tap **Share**, then
  **Add to Home Screen**. Open the new Bird Farm icon once while you still
  have internet; after that it works with no internet at all.
- **Computer:** download
  [BackyardBirdFarm.html](https://kennyj18code.github.io/bird-farm/download/BackyardBirdFarm.html)
  and double-click it. The whole game is in that one file.

## How it's built

Plain HTML, CSS and JavaScript. No frameworks, no build step.

- `index.html` — the page and its buttons
- `style.css` — how the floating buttons and panels look
- `game.js` — the game itself: the birds' brains, the drawings, the sounds
- `sw.js` — keeps a copy on the device so it works offline
- `download/BackyardBirdFarm.html` — the whole game in one file, for offline play
- `tools/build_offline.py` — rebuilds that file (`python tools/build_offline.py`)

Want to change something? Open `game.js` and look at `SETTINGS`, `FARMS`,
`SPECIES` and `BREEDS` near the top. When you change the game, bump the
`VERSION` in `sw.js` so installed copies pick up the update, and run
`python tools/build_offline.py` to refresh the download.
