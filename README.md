# Miner Tycoon

An isometric pixel-art tycoon game about running a crypto mining operation. You start with one beat-up "Inky Starter Rig" in your bedroom and compete with 99 other miners for the same block reward. The highest net worth at the end of the season wins.

Every rig needs a controller to run it, power can come from the grid or from your own solar panels, and the weather has a say in both.

It uses game money only. Nothing can be bought with real money, there is no betting, and there is no token.

## Play

Open `dist/index.html`. It runs from a folder, any static host or a subpath, with no server code.

- **Goal:** finish the season with the highest net worth (cash, blots, parts and property).
- **First move:** overclock, grind safe, upgrade a part, save for a garage, or sell the starter rig.
- **Build your own:** the Workshop and the Rigs tab open "Build a rig from storage". It lists every stored part by slot, repairs worn ones in place (even at 0%), previews the result and says exactly what is still missing.
- **Controllers:** an Old Laptop runs one rig and waits for you to reboot it when it crashes. Mini PCs and desktops run 3 to 5, server racks 10 to 25 and restart themselves, and the Legendary cluster runs the whole place and warns you about failures.
- **Solar:** roof panels at home, panel rows and a field from the business space up. Panels need an inverter, batteries carry the day's surplus into the night, and some regions buy what is left. Each offer shows its payback first.
- **Weather:** clouds, storms, snow and night cut the output; hail, sandstorms, heatwaves, lightning and floods do damage. Buy protection or insurance in the Power tab, or take the risk.
- **Season clock:** the test season lasts one real day and keeps running while the page is closed. You get a summary when you come back.
- **Later seasons:** after a season ends you choose one week, two weeks, another test day, or a 30-minute sprint for practice. Everyone resets to the starter rig.
- **Old saves:** a season started in the first version carries on. Cash, rigs, parts and goals are kept, and every rig gets a controller. The old save is kept beside the new one.

## Single-player, with simulated rivals

This is a static export, so there is no server and nothing is shared between visitors. The other miners, the shared difficulty, the store's shrinking stock and the marketplace buyers and sellers are all simulated in the player's browser. The Ranking and Market tabs say so. Progress lives in that browser's `localStorage`.

Real multiplayer would need a server that owns the season state. `src/game/sim.ts` and `src/game/actions.ts` have no browser dependencies, so they could move to one.

## Install, preview and rebuild

Requires Node 22.18 or newer (built with Node 24).

```sh
npm ci              # install from the lockfile
npm run dev         # develop with live reload
npm run build       # typecheck, then write dist/
npm run preview     # serve dist/ locally
```

`dist/` is committed on purpose: the host serves it as is. Rebuild it after every source change.

## Check

```sh
npm run typecheck
npm test                                              # simulation rules, controllers, solar, weather, saves
CHROMIUM_PATH=/path/to/chromium npm run check:browser # drives dist/ in a browser
```

Without `CHROMIUM_PATH`, the browser check uses an installed Chrome.

Results for the delivered build:

| Check | Result |
| --- | --- |
| `npm run build` (runs `tsc --noEmit` first) | Passed |
| `npm test` | 55 of 55 passed |
| `npm run check:browser` | 25 of 25 passed, no console or network errors |
| `taste@1` design probe | 16 of 16 passed |

The full record, with findings and limitations, is in [docs/VALIDATION.md](docs/VALIDATION.md). The design system is in [DESIGN.md](DESIGN.md).

## Source map

| Path | What it holds |
| --- | --- |
| `src/game/data.ts` | Balance numbers: parts, tiers, places, regions, seasons, goals, panels, protection |
| `src/game/sim.ts` | Season state and the `step` function: mining, heat, wear, rivals, market, rent |
| `src/game/power.ts` | Sky, panels, inverters, batteries, selling to the grid, payback, insurance |
| `src/game/migrate.ts` | Brings a first-version save up to date |
| `src/game/events.ts` | Events and the choices they offer |
| `src/game/actions.ts` | Everything the player can do |
| `src/game/store.ts` | Real-time clock, saving, catching up after time away |
| `src/render/` | Pixel painter, rig and part sprites, panels and clouds, the isometric scene |
| `src/ui/` | React panels and dialogs; `PowerPanel.tsx` is the Power tab and the meter |
| `tests/` | Simulation tests and the browser check |

All art is drawn in code; there are no image assets apart from the icon and share card in `public/`. Fonts are Pixelify Sans and DM Sans, bundled from Fontsource under the SIL Open Font License.
