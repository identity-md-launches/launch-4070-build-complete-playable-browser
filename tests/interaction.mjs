// Drives the built export (dist/) in Chromium. Run `npm run build` first.
// Uses CHROMIUM_PATH when set, otherwise an installed Chrome.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { buildRig, createSeason, makePart, mint } from "../src/game/sim.ts";
import { triggerEvent } from "../src/game/events.ts";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/some\/sub\/path/, "");
  if (path.endsWith("/")) path += "index.html";
  try { const body = await readFile(join("dist", path)); res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/some/sub/path/`;
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" });

const SAVE = "miner-tycoon:season";
const problems = [], results = [];
async function open({ width = 390, height = 844, state, reducedMotion, target = url, scale = 1 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: reducedMotion ? "reduce" : "no-preference", deviceScaleFactor: scale });
  if (state) await context.addInitScript(([key, s]) => { if (!localStorage.getItem(key)) { s.savedAt ??= Date.now(); localStorage.setItem(key, JSON.stringify(s)); } }, [SAVE, state]);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  await page.goto(target);
  await page.getByRole("heading", { level: 1, name: "Miner Tycoon" }).waitFor();
  return page;
}
const saved = async (page) => { await page.waitForTimeout(300); await page.evaluate(() => window.dispatchEvent(new Event("pagehide"))); return page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE); };
const tab = (page, name) => page.getByRole("navigation").getByRole("button", { name }).click();
const button = (page, name) => page.getByRole("button", { name });
const assert = (ok, message) => { if (!ok) throw new Error(message); };
/** A calm season: no random events, so a check only sees what it did itself. */
const season = (over = {}) => { const s = createSeason("test", 1, 100, 77, Date.now()); s.nextEvent = s.nextDrop = 1e9; s.legendaryDrops = 2; s.openingDone = true; delete s.savedAt; return Object.assign(s, over); };
const checks = [];
const check = (name, fn) => checks.push([name, fn]);

check("first screen at 390 shows the scene and all five opening moves", async () => {
  const page = await open();
  for (const name of [/Overclock it/, /Grind safe/, /Upgrade a part/, /Save for a garage/, /Flip the starter rig/]) {
    const box = await button(page, name).boundingBox();
    assert(box && box.y + box.height <= 844, `${name} is below the fold`);
  }
  const colours = await page.locator("canvas").evaluate((c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, set = new Set(); for (let i = 0; i < d.length; i += 400) set.add(`${d[i]},${d[i + 1]},${d[i + 2]}`); return set.size; });
  assert(colours > 20, `scene drew only ${colours} colours`);
});
check("overclock opening raises hashrate and survives a reload", async () => {
  const page = await open();
  await button(page, /Overclock it/).click();
  assert(await page.getByRole("radio", { name: "Overclock" }).isChecked(), "mode not selected");
  assert((await saved(page)).rigs[0].mode === "oc", "mode not saved");
  await page.reload();
  assert(await page.getByRole("radio", { name: "Overclock" }).isChecked(), "mode lost on reload");
});
check("buying a kit spends cash, adds a second rig and meets the first goal", async () => {
  const page = await open();
  await tab(page, "Store");
  await button(page, "Buy $119").click();
  await tab(page, "Rigs");
  await page.getByText("2 of 2 slots").waitFor();
  const s = await saved(page);
  assert(s.rigs.length === 2 && s.cash < 220, "rig or cash wrong");
  await page.waitForTimeout(2500);
  assert((await saved(page)).goals.includes("upgrade"), "goal not met");
});
check("upgrade opening fits a new cooler from the dialog", async () => {
  const page = await open();
  await button(page, /Upgrade a part/).click();
  await page.getByRole("dialog").getByRole("listitem").filter({ hasText: "Twin Tower Fans" }).getByRole("button").first().click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  const s = await saved(page);
  assert(s.rigs[0].cooler.model === "tower" && s.parts[0].model === "boxfan", "cooler not swapped");
});
check("dialog keyboard path: Escape closes and focus returns to the opener", async () => {
  const page = await open();
  const opener = button(page, "How to play");
  await opener.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog", { name: "How to play" }).waitFor();
  assert(await page.evaluate(() => !!document.activeElement.closest("dialog")), "focus left behind the dialog");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  assert(await opener.evaluate((e) => e === document.activeElement), "focus not returned");
});
check("flip opening: bad price is explained, good price lists and sells the rig", async () => {
  const page = await open();
  await button(page, /Flip the starter rig/).click();
  await page.getByLabel("Asking price in dollars").fill("0");
  await button(page, "List for sale").click();
  await page.getByText("Enter a price of at least $1.").waitFor();
  assert(await page.getByLabel("Asking price in dollars").evaluate((e) => e === document.activeElement && e.getAttribute("aria-invalid") === "true"), "field not focused and marked");
  await page.getByLabel("Asking price in dollars").fill("20");
  await button(page, "List for sale").click();
  await page.getByRole("heading", { name: "No rigs running" }).waitFor();
  await page.waitForFunction((k) => { window.dispatchEvent(new Event("pagehide")); return JSON.parse(localStorage.getItem(k)).feeBurned >= 1; }, SAVE, { timeout: 90000, polling: 500 });
});
check("market: filter and buy a used part", async () => {
  const page = await open({ state: season({ cash: 9000 }) });
  await tab(page, "Market");
  await page.getByRole("listitem").getByRole("button", { name: /^Buy/ }).first().click();
  assert((await saved(page)).parts.length === 1, "part not received");
  await page.getByRole("radio", { name: "Cooling" }).check();
  const names = await page.getByRole("region", { name: "For sale by other miners" }).getByRole("listitem").allInnerTexts();
  assert(names.every((n) => /Fan|Loop|Turbine|Tank|Tentacle/.test(n)), "filter let other parts through");
});
check("places: too little cash is explained, enough cash moves to a region", async () => {
  const page = await open({ state: season({ cash: 9000 }) });
  await tab(page, "Places");
  await page.getByRole("radio", { name: /Rented warehouse/ }).check();
  await button(page, /^Move here for/).click();
  await page.getByRole("status").filter({ hasText: /You need \$/ }).waitFor();
  await page.getByRole("radio", { name: /^Garage/ }).check();
  await page.getByRole("radio", { name: /Tundra/ }).check();
  await button(page, "Move here for $600").click();
  await page.getByRole("heading", { name: "You are in: garage, Tundra" }).waitFor();
});
check("workshop: crafting explains what is missing, then crafts and scraps", async () => {
  const s = season({ scrap: 100 });
  s.parts.push(mint(s, "hyperink"), mint(s, "turbine"), makePart(s, "boxfan", 0));
  const page = await open({ state: s });
  await tab(page, "Workshop");
  await button(page, /^Scrap Zip-tied Box Fan/).click();
  await button(page, "Craft Kraken ASIC").click();
  await page.waitForTimeout(200);
  assert((await saved(page)).parts.map((p) => p.model).join() === "kraken", "craft failed");
  await button(page, "Craft Kraken ASIC").click();
  await page.getByRole("status").filter({ hasText: /more scrap/ }).waitFor();
});
check("events: answer a choice, reset the breaker, take Inky's gift, grab a drop", async () => {
  const s = season({ cash: 9000 });
  triggerEvent(s, true, "family"); triggerEvent(s, true, "inky");
  s.outage = { type: "breaker", reason: "Breaker tripped", until: 9000 };
  s.drop = { model: "turbine", left: 3, until: 9000 };
  const page = await open({ state: s });
  await button(page, /Pay the bill/).click();
  await button(page, "Reset breaker").click();
  await button(page, "Take the gift").click();
  await button(page, "See the drop").click();
  await button(page, /^Buy \$1,700/).click();
  const after = await saved(page);
  assert(!after.choice && !after.outage && !after.inky && after.parts.some((p) => p.model === "turbine"), "an event action did not land");
});
check("selecting a rig in the scene opens its card", async () => {
  const s = season({ location: "garage" });
  for (let i = 0; i < 4; i++) buildRig(s, [mint(s, "lav60"), mint(s, "tower"), mint(s, "bronze")]);
  const page = await open({ width: 1440, height: 900, state: s });
  await tab(page, "Store");
  const box = await page.locator("canvas").boundingBox();
  for (const [x, y] of [[0.44, 0.5], [0.5, 0.55], [0.6, 0.6], [0.4, 0.6]]) { await page.mouse.click(box.x + box.width * x, box.y + box.height * y); if (await page.getByRole("heading", { name: "All rigs" }).count()) return; }
  throw new Error("no rig reacted");
});
check("holding blots stops the automatic sale, then sells on demand", async () => {
  const page = await open({ state: season() });
  await button(page, "Hold blots").click();
  await page.waitForTimeout(1500);
  assert((await saved(page)).blots > 0, "no blots held");
  await button(page, /^Sell \$/).click();
  assert((await saved(page)).blots < 0.2, "blots not sold");
});
check("time away is simulated and summarised", async () => {
  const s = season();
  s.savedAt = Date.now() - 3600_000;
  const page = await open({ state: s });
  await page.getByRole("dialog", { name: "While you were away" }).getByText(/ran for 1h/).waitFor();
  assert((await saved(page)).t > 3590, "season did not advance an hour");
});
check("a season that ends shows the result and resets everyone for the next", async () => {
  const s = season();
  s.t = s.length - 2; s.halvings = 3;
  const page = await open({ state: s });
  await page.getByRole("dialog").getByText(/You finished number/).waitFor();
  await button(page, "Choose the next season").click();
  assert(await page.getByRole("radio", { name: /One-week season/ }).isChecked(), "one week is not the default after a test season");
  await button(page, "Start season 2").click();
  await page.getByRole("heading", { name: "Pick your first move" }).waitFor();
  const next = await saved(page);
  assert(next.season === 2 && next.rigs[0].name === "Inky Starter Rig" && next.kind === "week", "season did not reset");
  await tab(page, "Ranking");
  await page.getByText(/^Season 1, test season: number/).waitFor();
});
check("no horizontal overflow on any tab at 320, 390, 768, 1024 and 1440", async () => {
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    const page = await open({ width, height, state: season() });
    for (const name of ["Rigs", "Store", "Market", "Workshop", "Places", "Ranking"]) {
      await tab(page, name);
      const wide = await page.evaluate(() => [document.documentElement, document.querySelector(".panel")].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
      assert(!wide, `${name} overflows at ${width}`);
    }
    await page.context().close();
  }
});
check("reduced motion starts with a still scene", async () => {
  const page = await open({ reducedMotion: true });
  await page.waitForTimeout(600);
  const frame = () => page.locator("canvas").evaluate((c) => c.toDataURL());
  const a = await frame();
  await page.waitForTimeout(1200);
  assert(a === (await frame()), "scene still moving");
});
check("dist/index.html runs when opened from disk", async () => {
  const page = await open({ target: pathToFileURL(resolve("dist/index.html")).href });
  await button(page, /Grind safe/).click();
  await page.getByRole("heading", { name: "Next goal" }).waitFor();
});

await Promise.all(checks.map(async ([name, fn]) => { try { await fn(); results.push([true, name]); } catch (e) { results.push([false, `${name}\n     ${String(e.message).split("\n").slice(0, 4).join("\n     ")}`]); } }));
await browser.close();
server.close();
for (const [ok, name] of results) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
for (const p of new Set(problems)) console.log(`FAIL console or network: ${p}`);
const failed = results.filter(([ok]) => !ok).length + problems.length;
console.log(`${results.filter(([ok]) => ok).length}/${results.length} interaction checks passed, ${problems.length} console or network errors`);
process.exit(failed ? 1 : 0);
