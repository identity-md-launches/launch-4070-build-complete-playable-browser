// Drives the built export (dist/) in Chromium. Run `npm run build` first.
// Uses CHROMIUM_PATH when set, otherwise an installed Chrome.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import * as A from "../src/game/actions.ts";
import { buildRig, createSeason, makePart, mint } from "../src/game/sim.ts";
import { resolveChoice, triggerEvent } from "../src/game/events.ts";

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
const season = (over = {}) => { const s = createSeason("test", 1, 100, 77, Date.now()); s.nextEvent = s.nextDrop = 1e9; s.legendaryDrops = 2; s.openingDone = true; s.sky.until = 1e9; for (const c of s.controllers) c.part.original = true; delete s.savedAt; return Object.assign(s, over); };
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
  await button(page, "Buy $152").click();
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
  await button(page, /^Scrap.*Zip-tied Box Fan/).click();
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
/** A garage at midday with three spare controller slots and some money. */
const garage = (over = {}) => {
  const s = season({ location: "garage", cash: 20000, t: 156, ...over });
  s.parts.push(makePart(s, "desktop")); A.installStored(s, s.parts[0].id);
  for (let i = 0; i < 2; i++) buildRig(s, [makePart(s, "lav60"), makePart(s, "tower"), makePart(s, "bronze")]);
  return s;
};
const dialog = (page, name) => page.getByRole("dialog", { name });
const meter = async (page, name) => Number((await page.locator(".power-meter.compact > div").filter({ hasText: name }).locator("dd").innerText()).replace(/[^0-9.]/g, ""));

check("build from storage: lists what is missing, repairs worn parts inline, then builds, logs and selects the rig", async () => {
  const s = garage();
  s.parts.push(makePart(s, "rustbucket", 0), makePart(s, "crackly", 0), makePart(s, "boxfan", 70));
  const page = await open({ state: s });
  await button(page, "Build a rig from storage").click();
  const d = dialog(page, "Build a rig from storage");
  await d.getByText("2 things to fix first:").waitFor();
  await d.getByText(/Your only stored miner is worn out/).waitFor();
  assert(await d.getByRole("button", { name: "Build this rig" }).isDisabled(), "build is enabled with worn parts");
  await d.getByRole("button", { name: /^Repair.*Rustbucket 580/ }).click();
  await d.getByText("One thing to fix first:").waitFor();
  await d.getByRole("button", { name: /^Repair.*Crackly 300/ }).click();
  await d.getByText(/Ready to build|overheat/).waitFor();
  const facts = () => d.locator(".facts.four").innerText(), before = await facts();
  await d.getByRole("radio", { name: /No cooling/ }).check();
  await d.getByText(/It will fry itself/).waitFor();
  assert((await facts()) !== before, "preview did not change with the parts");
  await d.getByRole("radio", { name: /Zip-tied Box Fan/ }).check();
  await d.getByRole("button", { name: "Build this rig" }).click();
  await page.getByRole("heading", { level: 2, name: "Rig 4" }).waitFor();
  const after = await saved(page);
  assert(after.rigs.length === 4 && after.parts.length === 0 && after.log.some((l) => l.text.startsWith("Built Rig 4: Rustbucket 580")), "rig not built or logged");
  await page.getByRole("list").getByText(/^Built Rig 4/).first().waitFor();
});
check("build from storage: names a full place and a missing controller", async () => {
  const s = season();
  buildRig(s, [makePart(s, "rustbucket"), makePart(s, "crackly"), makePart(s, "laptop")]);
  const page = await open({ state: s });
  await tab(page, "Workshop");
  await page.getByText("Every rig slot is full: 2 of 2 used.").waitFor();
  await button(page, "Build a rig from storage").click();
  const d = dialog(page, "Build a rig from storage");
  for (const text of ["4 things to fix first:", /Every rig slot is full/, /No miner in storage/, /No power supply in storage/, /No free controller capacity: 2 of 2/]) await d.getByText(text).waitFor();
});
check("build from storage: an offline controller is named beside the preview until it is rebooted", async () => {
  const s = garage(), pc = s.controllers[1];
  for (const m of ["rustbucket", "crackly", "boxfan"]) s.parts.push(makePart(s, m));
  pc.down = "Hacked"; pc.until = s.t + 300;
  const page = await open({ state: s });
  await tab(page, "Workshop");
  await page.getByText("You have every part, but Desktop Tower is offline: hacked. A new rig waits for it.").waitFor();
  await button(page, "Build a rig from storage").click();
  const foot = dialog(page, "Build a rig from storage").locator(".build-foot");
  await foot.getByText("Once the controller is online:").waitFor();
  await foot.getByText(/Desktop Tower is offline: hacked\. This rig earns nothing until it is back\. You can reboot it in \dm \d\ds\./).waitFor();
  assert(!(await foot.getByText("Ready to build").count()), "still says ready to build");
  const box = await foot.boundingBox();
  assert(box.y >= 0 && box.y + box.height <= 844, "the notice is off screen");
  // The same save once the lock has run out
  pc.until = s.t;
  const later = await open({ state: s });
  await button(later, "Build a rig from storage").click();
  const d2 = dialog(later, "Build a rig from storage"), foot2 = d2.locator(".build-foot");
  await foot2.getByText(/Reboot it to start mining/).waitFor();
  await d2.getByRole("button", { name: "Reboot Desktop Tower" }).click();
  await foot2.getByText("Ready to build. It stays cool and within its power supply.").waitFor();
  assert(!(await foot2.getByText("Once the controller is online:").count()), "label stays after the reboot");
});
check("controllers: a firewall and a hacker lock survive being stored and fitted again", async () => {
  for (const hacked of [false, true]) {
    const s = season({ cash: 10000 });
    s.parts.push(makePart(s, "minipc"));
    if (hacked) { triggerEvent(s, true, "intrusion"); resolveChoice(s, "risk"); }
    const page = await open({ state: s });
    if (!hacked) await button(page, "Firewall $20, Old Laptop").click();
    await button(page, "Swap controller").click();
    await dialog(page, "Swap controller").getByRole("button", { name: "Fit", exact: true }).click();
    await tab(page, "Workshop");
    await page.getByRole("region", { name: "Storage" }).getByText(hacked ? /Hacked, locked for/ : /Firewall fitted\./).waitFor();
    await button(page, "Fit Old Laptop").click();
    await button(page, "Fit to Inky Starter Rig").click();
    await tab(page, "Rigs");
    await page.getByRole("region", { name: "Controllers" }).getByText(hacked ? /Controller offline: hacked, \d+s left/ : "Online, behind a firewall").waitFor();
  }
});
check("workshop: storage shows slots, repairs at 0%, and Fit asks which rig", async () => {
  const s = garage();
  s.parts.push(makePart(s, "tower", 0));
  const page = await open({ state: s });
  await tab(page, "Workshop");
  const row = page.getByRole("region", { name: "Storage" }).getByRole("listitem").filter({ hasText: "Twin Tower Fans" });
  await row.getByText("Cooling").waitFor();
  assert(!(await row.getByRole("button", { name: /^Fit/ }).count()), "a worn-out part offers Fit");
  await row.getByRole("button", { name: /^Repair/ }).click();
  await row.getByRole("button", { name: /^Fit/ }).click();
  await dialog(page, "Fit Twin Tower Fans").getByRole("button", { name: "Fit to Inky Starter Rig" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  const after = await saved(page);
  assert(after.rigs[0].cooler.model === "tower" && after.parts[0].model === "boxfan", "part did not reach the chosen rig");
});
check("swap dialog lists every stored part and what is on the way", async () => {
  const s = garage({ region: "tundra" });
  for (let i = 0; i < 12; i++) s.parts.push(makePart(s, "boxfan", 50 + i));
  s.deliveries.push({ id: 7000, parts: [makePart(s, "loop")], kit: false, eta: s.t + 90 });
  const page = await open({ state: s });
  await button(page, "Swap cooling").click();
  const d = dialog(page, "Swap cooling");
  assert((await d.getByRole("button", { name: "Fit", exact: true }).count()) === 12, "stored parts are cut off");
  await d.getByText(/Liquid Loop, arrives in 1m/).waitFor();
});
check("controllers: a crash shows on the scene, reboots, and rigs move between controllers", async () => {
  const s = garage();
  s.controllers[0].down = "Crashed";
  const page = await open({ state: s });
  await page.getByText("Old Laptop offline: crashed").waitFor();
  await page.getByText("Controller offline: crashed").first().waitFor();
  await page.getByRole("list", { name: "Weather and active events" }).getByRole("button", { name: "Reboot" }).click();
  await page.getByText("Old Laptop offline: crashed").waitFor({ state: "detached" });
  await button(page, "Move rigs between controllers").click();
  await page.getByRole("combobox", { name: "Inky Starter Rig" }).selectOption({ label: "Desktop Tower" });
  await button(page, "Done").click();
  const row = page.getByRole("region", { name: "Controllers" }).getByRole("listitem");
  await row.filter({ hasText: "Desktop Tower" }).getByText("Runs 3 of 5 rigs: Inky Starter Rig, Rig 2, Rig 3").waitFor();
  await button(page, "Store it, Old Laptop").click();
  await row.filter({ hasText: "Desktop Tower" }).getByRole("button", { name: /^Firewall/ }).click();
  const after = await saved(page);
  assert(after.controllers.length === 1 && after.controllers[0].firewall && after.parts.some((p) => p.model === "laptop"), "controller changes not saved");
});
check("solar: a rooftop kit shows payback, starts the live meter and lowers the bill", async () => {
  const page = await open({ state: garage() });
  await tab(page, "Power");
  assert(!(await page.locator(".power-meter.compact").count()), "meter shows before there is solar");
  await page.getByText(/pays back in about .*, 3\d% of a season/).first().waitFor();
  await button(page, /^Fit the kit for/).click();
  await page.waitForTimeout(600);
  assert((await meter(page, "Solar")) > 200, "no solar output at midday");
  await button(page, /^Buy.*Forklift Battery/).click();
  await button(page, /^Fit for.*hail mesh/).click();
  const after = await saved(page);
  assert(after.solar.arrays.length === 8 && after.solar.inverters.length === 1 && after.solar.batteries.length === 1 && after.protect.mesh > 0 && after.solar.saved > 0, "solar setup not saved");
});
check("weather: the meter drops while clouds roll in", async () => {
  const s = garage();
  A.buyRoofKit(s);
  s.sky = { type: "storm", until: 1e9, cover: 0 };
  const page = await open({ state: s }), start = await meter(page, "Solar");
  await page.waitForTimeout(3000);
  const mid = await meter(page, "Solar");
  await page.waitForTimeout(9000);
  const end = await meter(page, "Solar");
  assert(start > mid && mid > end && end < start * 0.25, `meter went ${start}, ${mid}, ${end}`);
});
check("a version 1 save keeps its progress and every rig gets a controller", async () => {
  const s = garage({ cash: 7777, scrap: 42, goals: ["upgrade", "garage"] });
  s.v = 1;
  for (const k of ["controllers", "solar", "protect", "sky"]) delete s[k];
  for (const r of s.rigs) delete r.ctrl;
  const page = await open({ state: s });
  await page.getByText(/Every rig now needs a controller. Yours are connected to: Mini PC/).first().waitFor();
  const after = await saved(page);
  assert(after.v === 2 && after.cash > 7700 && after.scrap === 42 && after.rigs.length === 3 && after.goals.includes("garage"), "progress lost");
  assert(after.rigs.every((r) => after.controllers.some((c) => c.id === r.ctrl)), "a rig has no controller");
  assert(await page.evaluate(() => JSON.parse(localStorage.getItem("miner-tycoon:season-v1")).v === 1), "original save not kept");
});
check("no horizontal overflow on any tab or new dialog at 320, 360, 390, 768, 1024 and 1440", async () => {
  for (const [width, height] of [[320, 640], [360, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    const s = garage();
    A.buyRoofKit(s); A.buySolarPart(s, "batwall");
    for (const a of s.solar.arrays) { a.dirt = 0.5; a.cond = 60; }
    for (const m of ["hashboard", "gold", "loop", "minipc", "inv5", "batbank"]) s.parts.push(makePart(s, m, 0), makePart(s, m, 55));
    const page = await open({ width, height, state: s });
    for (const name of ["Rigs", "Store", "Market", "Workshop", "Power", "Places", "Ranking"]) {
      await tab(page, name);
      const wide = await page.evaluate(() => [document.documentElement, document.querySelector(".panel")].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
      assert(!wide, `${name} overflows at ${width}`);
    }
    await tab(page, "Workshop");
    for (const [opener, title] of [["Build a rig from storage", "Build a rig from storage"], ["Fit Violet Hashboard", "Fit Violet Hashboard"]]) {
      await button(page, opener).first().click();
      assert(await dialog(page, title).evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${title} overflows at ${width}`);
      await page.keyboard.press("Escape");
    }
    await tab(page, "Rigs");
    await button(page, "Swap controller").click();
    assert(await dialog(page, "Swap controller").evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `Swap controller overflows at ${width}`);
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
