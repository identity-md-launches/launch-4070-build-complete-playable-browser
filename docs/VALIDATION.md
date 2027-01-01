# Validation record

Worker-side checks of the delivered source and `dist/`, for the revision that adds building from storage, controllers, solar power and weather. They are not an independent certification.

## Scope and assumptions

- Reviewed: the one-page game, its seven sections, and the new or changed dialogs, in the production export. The Settings, New season and Help dialogs kept their layout and were last checked with axe in the first version.
- The patch mentioned for building from storage was not in the workspace, so that part was written from the description.
- This is still a single-player static export. Rivals, difficulty, store supply and the market are simulated in the browser, and the interface says so.
- Controllers, inverters and batteries follow the same tiers and supply caps as other parts. Panels are fixtures with no tier; each place has a limited amount of room for them.
- Panel prices follow the local electricity price and the season length, so the payback stays near a third of a season for roofs and half for fields whatever season is chosen. A field that is larger than the rigs can use pays back more slowly, and the offer shows that.
- A part at 0% can be repaired, and comes back at 40% or better.
- While the page is closed, controllers crash about a quarter as often, because nobody is there to reboot them.
- A controller keeps its firewall, and any crash or hacker lock, while it is in storage. Time still passes for the lock, and a machine that restarts itself recovers there too. Selling it gives the firewall up.
- Battery charge is saved for the night. It does not cover cloudy spells by day.

## Commands and results

All of these ran on the delivered source and build.

| Command | Result |
| --- | --- |
| `npm run build` (`tsc --noEmit`, then `vite build`) | Passed |
| `npm ci && npm run build` in a clean copy | Passed, and `dist/` came out byte-identical |
| `npm test` | 60 of 60 passed: 21 for the base rules, 39 for building, repair, controllers, solar, weather and migration |
| `npm run check:browser` | 27 of 27 passed, 0 console or network errors |
| `taste.mjs` design probe on `dist/` | 16 of 16 passed. It could not measure four text boxes that sit over the canvas |
| axe-core 4 (WCAG 2.0 to 2.2 A and AA, plus best practice) | 0 violations on seven sections and the Build, Fit, Controllers and Swap controller dialogs, at 320, 390 and 1440 |
| Share image address | `https://miner-tycoon.imd.site/og.png` returned a PNG when the first revision was checked. The image and its address have not changed since |

The browser was Chromium headless shell from Playwright. The probe was pointed at an installed Playwright release through its own setting; the script itself was unchanged. axe, screenshots and the balance runs used throwaway scripts that are not delivered.

New in `npm run check:browser`: building from storage (missing parts listed, inline repair, build, log entry, new rig selected), a full place and a missing controller by name, repair at 0% and Fit in the Workshop, every stored part and delivery in the swap dialog, a controller crash with reboot and moving rigs, a rooftop kit with payback and live meter, the meter falling as clouds arrive, a first-version save, an offline controller named beside the build preview, a firewall and a hacker lock kept through storage, and overflow on every tab and new dialog at six widths.

## Balance

| Check | Result |
| --- | --- |
| Payback quoted at the start of a season | Roof kit 0.36 of a season, panel rows 0.36 to 0.37, solar field 0.48 |
| Payback in a simulated full season, garage roof | A unit test requires between 0.24 and 0.42 |
| The same scripted player on both versions, three seeds, to the garage | 7 to 9 minutes in both |
| The same, to the business space | 41 to 54 minutes before, 50 to 67 now |
| A player who never touches the page | Finishes last. The laptop crashes early and waits for a reboot nearly all day |

That scripted player is crude and runs out of money later in both versions. These are a few seeds, not a tuning study, and no person has played a full day.

## Better Interface coverage

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | axe, keyboard use of dialogs, names and roles, live messages, reduced motion, 320px reflow. Not verified: a screen reader, native 200% zoom, forced colours |
| Layout | Checked | Screenshots at 320, 390, 440, 1024 and 1440, and sideways at 844 by 390 and 667 by 375; overflow at six widths. Not verified: right-to-left, translated text |
| Writing | Checked | New labels, errors, empty states and estimates read in place |
| Typography | Checked | Sizes and weights from the probe, wrapping in screenshots |
| Colors | Checked | Probe and axe contrast. Not verified: text over the moving scene beyond its solid backing |
| UI | Checked | Selected, disabled, worn-out, offline and empty states in screenshots; focus return in the browser check |

## Findings and fixes

Found while reviewing this revision. Each was fixed and checked again in the final build.

| Severity | Where | What was wrong | Fix and recheck |
| --- | --- | --- | --- |
| High | `src/game/power.ts:94` | Batteries emptied during cloudy daytime and had nothing left for the night | They discharge only at night. Unit tests pass |
| High | `src/styles.css:154` | The Build button was cut off at the bottom of its dialog | The sticky foot now meets the dialog edge. Seen at 320, 390 and 1440 |
| Medium | `src/render/scene.ts:126` | On phones the meter covered the roof panels it reports on | The scene keeps room for it |
| Medium | `src/ui/TradePanels.tsx:120`, `src/ui/RigsPanel.tsx:106`, `src/ui/PowerPanel.tsx:135` | Spoken names of some buttons did not start with their visible words, which breaks voice control | Names start with the visible text. axe reports 0 |
| Medium | `src/styles.css:212` | Two buttons squeezed a controller's details into a narrow column | Buttons sit under the text |
| Medium | `src/styles.css:37` | "Controller offline" in a detail line stayed grey | Status colour now applies. The words were already there |
| Low | `src/styles.css:13` | The grid bar used lavender, which means selected | It uses a neutral |
| Low | `src/styles.css:161` | "Controller" touched the edges of its segment | Segments size to their words and have padding |
| Low | `src/ui/Dialogs.tsx:295` | After time away with a crashed controller, the way to restart it was elsewhere | The summary offers "Reboot and go back" |

### Second revision, after an independent review

Each reported defect was reproduced on the earlier source first, then fixed and covered by a test.

| Severity | Where | What was wrong | Fix and recheck |
| --- | --- | --- | --- |
| High | `src/game/data.ts:54` | The Tuned Server Rack crashed more often than the Stock controllers below it. The Stock Server Rack also crashed more than the cheaper Desktop Tower | 1 in 24,000 and 1 in 20,000 a second. A test requires every dearer controller to crash less at equal condition |
| Medium | `src/game/sim.ts:101` | Storing a controller lost its paid firewall and cleared a hacker lock | Both stay with the part and come back with it. An attack in progress can no longer be dodged by storing the machine. Unit and browser tests |
| Medium | `src/ui/Dialogs.tsx:151`, `src/ui/TradePanels.tsx:132` | The build preview and the Workshop said "ready" while the picked controller was offline | The figures are labelled "Once the controller is online", the footer names the outage and when it ends, Reboot is offered in place, and a working stored controller is picked first. Seen at 320, 390 and 1440 |
| Medium | `src/game/events.ts:67` | Lightning, floods and eruptions lifted dead parts to 1% | Damage stops at 0%, dead parts stay dead, and the news names what was destroyed. Unit test |
| Low | `src/styles.css:229` | The slot picker of the swap dialog was cut off at 320 | It wraps in dialogs on very narrow screens. Now part of the overflow check |

## Limitations

- No shared multiplayer: standings and trades are not between real people.
- Saves live in one browser. Clearing site data ends the season, and playing in two tabs at once lets the last tab win. A player can edit their own save or clock.
- Tested in Chromium only. Safari, Firefox and physical phones were not available.
- Sound was not listened to.
- Migration was tested with saves built to the first version's format, not with a real player's save.
- The scene itself responds to pointer input only. Everything in it also has ordinary buttons.
- `og:image` is an absolute address on miner-tycoon.imd.site, as sharing services need. Hosting elsewhere means changing it in `index.html`. All other addresses are relative.

## Completion

Complete for the stated scope, with the limitations above.
