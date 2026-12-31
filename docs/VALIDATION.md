# Validation record

Worker-side checks of the delivered source and `dist/`. They are not an independent certification.

## Scope and assumptions

- Reviewed: the one-page game, all six sections, and every dialog, in the production export.
- The brief allows simulated competitors when the platform is single-player. A static export is, so rivals, difficulty, store supply and the market are simulated in the browser, and the interface says so.
- The in-game coin is called "blots". The brief rules out a token, so it exists only as a game number.
- Added beyond the brief: a 30-minute sprint season for practice, a 50, 100 or 200 miner choice that scales supply caps, auto-repair for time away, and a free hand-me-down rig if a player runs out of everything.
- "Fast parts" in Neon City is a 10% store discount and Overclocked drops that stay open longer, because shipping is already instant outside Tundra.

## Commands and results

| Command | Result |
| --- | --- |
| `npm run build` (`tsc --noEmit`, then `vite build`) | Passed |
| `npm ci && npm run build` in a clean copy | Passed. The final source rebuilt in that copy gives a byte-identical `dist/` |
| `npm test` | 21 of 21 passed |
| `npm run check:browser` | 17 of 17 passed, 0 console or network errors |
| `taste.mjs` design probe on `dist/` | 16 of 16 passed |
| axe-core 4 (WCAG 2.0 to 2.2 A and AA, plus best practice) | 0 violations on six sections at 390 and 1440, and on Settings, New season and Help at 390 |
| Random-input soak: four sprint seasons, 35 seconds each | About 1,800 inputs, 0 errors, no bad numbers in the text, about 60 frames a second with 90 rigs in headless Chromium |

The browser was Chromium headless shell from Playwright. The probe asks for a different browser build than the one installed, so a small launcher outside the delivery pointed it at the installed one. The probe script itself was unchanged. axe, the soak and the balance runs used throwaway scripts that are not delivered.

`npm run check:browser` covers: the first screen at 390, all five opening moves (two of them end to end into a sale or an upgrade), buying a rig, saving and reloading, dialog keyboard use and focus return, price validation, market buying and filtering, moving, crafting, event choices, breaker reset, Inky, a timed drop, selecting a rig in the scene, holding and selling blots, an hour away, the end of a season and the reset, overflow on every section at five widths, reduced motion, and opening `dist/index.html` from disk.

## Balance

A scripted player that acts every ten simulated seconds went from bedroom to garage in 5 to 11 minutes, to a business space in about half an hour, a warehouse in about an hour and a data center in about three and a half. It finished first in the full-day seasons tried (about $1.8M; the best rival reached about $1.5M in a run where the player did nothing, under slightly earlier rival tuning) and between 6th and 8th in the final sprint tuning. A player who never touches the starter rig finishes near the bottom. These are a few seeds, not a tuning study, and no person has played a full day.

## Better Interface coverage

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | axe, keyboard walk of dialogs, names and roles, live message region, reduced motion, 320px reflow. Not verified: a screen reader, native 200% zoom, forced colours |
| Layout | Checked | Screenshots at 320, 390, 844 by 390, 1024 and 1440; overflow at 768 too. Not verified: right-to-left, translated text |
| Writing | Checked | All labels, errors, empty states and dialogs read in place |
| Typography | Checked | Rendered sizes and weights from the probe, wrapping in screenshots |
| Colors | Checked | Probe and axe contrast, plus token pairs computed in DESIGN.md. Not verified: text contrast over the moving scene beyond its solid backing |
| UI | Checked | Focus, press, disabled and selected states |

## Findings and fixes

| Severity | Where | What was wrong | Fix and recheck |
| --- | --- | --- | --- |
| High | `src/game/data.ts:128` | Goals gave Overclocked and Rare parts, which the brief limits to drops, events, crafting and the market | Goals now pay cash, scrap or a Legendary. Unit tests pass |
| High | `src/game/sim.ts:285` | Rivals bought every listing independently, so reselling store stock could out-earn mining | Your listings share one pool of buyers. Unit test added |
| Medium | `src/ui/App.tsx:117` | The blot controls pushed the fifth opening move below the fold at 390 | Hidden until the first move. Browser check covers it |
| Medium | `src/ui/Dialogs.tsx:19` | Choosing a part meant comparing raw heat and watt numbers | Each option shows earnings, temperature and overload for that rig |
| Medium | `src/styles.css:9` | Input borders measured 1.9:1 against the panel | New field border colour, above 3:1 |
| Medium | `src/styles.css:128` | The selected segment relied on a faint fill | Added a lavender line under it |
| Medium | `src/styles.css:204` | On a phone held sideways the controls fell below the screen | Scene and panel sit side by side |
| Medium | `src/styles.css:149` | The sticky move button covered text behind it | It has a solid backing and margins |
| Low | `src/styles.css:25` | "first" rendered with an unreadable ligature in the display face | Ligatures off for headings |
| Low | `src/render/scene.ts:61` | A one-pixel gap ran down the room corner | Wall extended by a pixel |
| Low | `src/render/sprites.ts:156` | Large coolers hid the unique Legendary art | Those coolers are drawn behind the body |

## Limitations

- No shared multiplayer: standings and trades are not between real people.
- Saves live in one browser. Clearing site data ends the season, and playing in two tabs at once lets the last tab win. A player can edit their own save or clock.
- Tested in Chromium only. Safari, Firefox and physical phones were not available.
- Sound was not listened to.
- The scene itself responds to pointer input only. Every rig, Inky and the breaker also have ordinary buttons for keyboard use.
- `og:image` is a relative path because the public address is not known yet. Some services need an absolute one after hosting.

## Completion

Complete for the stated scope, with the limitations above.
