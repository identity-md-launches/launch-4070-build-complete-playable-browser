# Miner Tycoon design system

Describes the implemented source. Styles live in `src/styles.css`, shared components in `src/ui/bits.tsx`, art in `src/render/`.

## Overview

A dense but readable game interface for short, frequent visits. The isometric pixel-art room is the hero; the interface around it is dark, flat and quiet so the room and the numbers stand out. Violet marks what you can act on or have selected. Green, red and amber report state, always next to words.

Hierarchy, on every screen: status line, scene, then one panel. The panel shows one of six sections (Rigs, Store, Market, Workshop, Places, Ranking), each a stack of titled groups.

## Colors

Custom properties on `:root`. Primitives (`--ink-*`, `--violet-*`, `--green-300`, `--red-*`, `--amber-300`) are only read by role tokens; components use roles. Dark theme only.

| Role | Value | Use |
| --- | --- | --- |
| `--bg-page` | `#0f0e12` | Page, scene backdrop, wells inside panels, overlays on the scene |
| `--bg-panel` | `#17141f` | Side panel, dialogs |
| `--bg-row` | `#211c2d` | Rows and selectable cards |
| `--bg-control`, `--bg-control-hover` | `#2d263d`, `#4a4163` | Neutral buttons; the hover value also fills the selected segment |
| `--line`, `--line-control`, `--line-field` | `#2d263d`, `#4a4163`, `#8a80a8` | Navigation divider, button border, input border |
| `--text`, `--text-muted` | `#f5f2fc`, `#bdb5d1` | Primary and secondary text |
| `--accent-solid`, `--accent-solid-hover`, `--on-accent` | `#7132f5`, `#5b22d2`, `#fff` | The one main action in a group |
| `--accent-text`, `--focus` | `#b9a2ff` | Selection marks, current section icon, chart line, focus ring |
| `--good`, `--bad`, `--warn` | `#74e5a8`, `#ff8f9b`, `#ffc653` | Profit and success, loss and heat, attention |
| `--bad-solid` | `#b3203a` | Fill of a destructive confirmation |
| `--tier-rusty` to `--tier-legendary` | `#d9a57c`, `#c9bfe6`, `#c08bff`, `#7adcec`, `#ffc653` | Tier name labels only |

Contrast computed from these values (WCAG 2): text on panel 16.4, muted on panel 9.2, muted on row 8.4, white on accent 6.0, good on panel 11.7, bad on panel 8.3, Overclocked label on row 6.6, focus ring on panel 8.4. The ring is 2.8 against the accent fill, so it sits 2px outside the button, on the panel.

Scene colours are separate, in `src/render/`: violet and lavender rooms, near-black shadows, and one highlight per tier. `#7132f5` and `#b9a2ff` recur in Inky, the miner's hoodie and the tidy hardware; brown marks worn-out gear, teal marks Rare, and orange and gold mark Legendary.

## Typography

| Family | Role | Weight |
| --- | --- | --- |
| Pixelify Sans Variable (`--font-display`) | `h1`, `h2` only | 600 |
| DM Sans Variable (`--font-body`) | Everything else | 400, 600 |

Both are bundled `woff2` from Fontsource, imported in `src/main.tsx`, falling back to `system-ui`. Ligatures are off in the display face because its "fi" is hard to read.

| Token | Size | Use |
| --- | --- | --- |
| `--text-small` | 13px | Labels, details, notes, tables, navigation |
| `--text-body` | 15px | Body, buttons, row titles, `h3` |
| `--text-input` | 16px | Inputs and selects, so iOS does not zoom |
| `--text-title` | 20px | `h1`, `h2` |

Body line height is 1.45, display 1.15. Changing numbers use tabular figures. Headings use `text-wrap: balance`, paragraphs `pretty`. Text is sentence case with natural letter-spacing.

## Layout

Spacing: 6px between rows, 8px between controls (`--gap`), 12px inside a group, 28px between groups, 16px panel margin (`--pad`, 20px on wide screens).

| Condition | Layout |
| --- | --- |
| Default | Title, status, scene (40% of what is left), scrolling panel, bottom navigation |
| Up to 26.5rem | Rows with two buttons drop them under the text |
| Up to 22rem | All row buttons drop; navigation becomes three by two; logo and difficulty hide |
| 36rem to 56rem wide and at most 32rem tall | Scene and panel side by side; the second status row hides |
| 56rem and up | Status joins the title bar, utilities sit at the right edge, the panel is a 24 to 30rem column with navigation on top |

The page itself does not scroll above 34rem of height; the panel does. Day and difficulty are also in Ranking, so nothing is lost when they hide. Checked in a browser at 320, 390, 768, 844 by 390, 1024 and 1440.

## Elevation & Depth

Flat. Depth comes from four background steps. Only dialogs cast a shadow, over a dimmed backdrop. Things floating on the scene (event chips, choices, messages, zoom) use solid `--bg-page` rather than a shadow. No surface has both a border and a shadow; the selected segment uses a 2px inset lavender line.

## Shapes

`--radius` (6px) for controls, rows and icons; `--radius-large` (12px) for dialogs and the choice card. Meters are square-cornered to match the pixel art. Interface icons are 24-unit outlines with a 2px square-capped stroke (`Icon` in `bits.tsx`).

## Components

| Component | Source | Notes |
| --- | --- | --- |
| Button | `button` in `styles.css` | 44px tall. Neutral by default, `.primary` for the group's main action, `.danger` for destructive confirmation, `.icon-button` needs `aria-label`. Presses scale to 0.96. Disabled means dashed and a label such as "Sold out" |
| `PartRow` | `bits.tsx` | Icon, name, tier, stats, note, actions. Use it for any part |
| `Segmented` | `bits.tsx` | Native radios. Two to four short options |
| `Toggle` | `bits.tsx` | Native checkbox with `role="switch"`; the label describes the on state |
| `Dialog` | `bits.tsx` | Native modal `<dialog>`: focus moves in, Escape or a backdrop click closes, focus returns to the opener |
| `Meter` | `bits.tsx` | Condition bar; amber below 50, red below 25. Always beside the number |
| `.choices` | `styles.css` | Radio cards for places, regions and seasons |
| `.facts` | `styles.css` | Label and value grid |
| Event chip, choice card, message | `App.tsx` | Over the scene. Messages leave after 10 seconds and stay in News |
| `rigSprite`, `partIcon` | `src/render/sprites.ts` | Draw a rig from its fitted parts, or one part as an icon |
| `Scene` | `src/render/scene.ts` | Canvas with whole-number pixel scaling, drag to pan, buttons or wheel to zoom |

Errors appear where the action happened: in the dialog that caused them, or as a message over the scene. Empty lists say what belongs there and offer the next step.

Motion: controls transition colour and scale for 120ms. The scene animates fans, lights, sparks, the red heat pulse and the walking miner. It starts still under `prefers-reduced-motion`, and Settings can turn it on or off. Every animated state also has text.

## Do's and Don'ts

- Do keep one `.primary` button per group.
- Do pair every status colour with a word or number.
- Do keep Pixelify Sans for `h1` and `h2`; use DM Sans for numbers.
- Do draw new art with `Pix` in whole pixels, lit from the upper left like `box`.
- Don't put a row inside another filled card.
- Don't use lavender for static text. It means selected or interactive.
- Don't imply rivals are real people.

To add a section: add it to `TABS` in `App.tsx`, add an icon path in `bits.tsx`, and return `<section aria-labelledby>` groups with an `h2`, using `.rows`, `.facts` and `.button-row`. To add a part: add it to `MODELS` in `src/game/data.ts` and draw it in `sprites.ts`; supply, store, market and crafting pick it up.
