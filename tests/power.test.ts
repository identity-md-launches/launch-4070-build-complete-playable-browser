import { describe, expect, it } from "vitest";
import * as A from "../src/game/actions.ts";
import { ARRAYS, LOCATIONS, MODEL, MODELS, REGIONS, SEASONS, TIERS } from "../src/game/data.ts";
import { resolveChoice, triggerEvent } from "../src/game/events.ts";
import { grantFor, migrate } from "../src/game/migrate.ts";
import { arrayPayback, averageSky, batteryCap, panelWatts, powerFlow, quarter, roofKit, sellRate, skyFactor, split } from "../src/game/power.ts";
import {
  buildRig, canRepair, controllerOf, createSeason, freeOn, isProtected, kitNeedsController, kitPrice, makePart, mint, money, netWorth, ownedParts, predictions, repairCost, rigStats, rigsOn, step, supplyCap, totals,
} from "../src/game/sim.ts";
import { KITS } from "../src/game/data.ts";
import type { State } from "../src/game/types.ts";

const fresh = (kind: State["kind"] = "test", seed = 1234) => { const s = createSeason(kind, 1, 100, seed, 0); s.nextEvent = s.nextDrop = Infinity; s.sky.until = Infinity; return s; };
const run = (s: State, secs: number, dt = 1) => { for (let t = 0; t < secs && !s.ended; t += dt) step(s, dt); };
/** Midday on day two with a settled sky. */
const noon = (s: State, sky: "sunny" | "cloudy" | "storm" = "sunny") => { s.t = 120 + 36; s.sky = { type: sky, until: Infinity, cover: { sunny: 0, cloudy: 0.5, storm: 1 }[sky] }; return s; };
const garage = (seed = 1234) => { const s = fresh("test", seed); s.location = "garage"; s.cash = 1e5; s.parts.push(makePart(s, "desktop")); A.installStored(s, s.parts[0].id); return s; };
const ids = (s: State, pick = A.defaultPick(s)) => A.buildProblems(s, pick).map((p) => p.id);

describe("building from storage", () => {
  it("lists every missing requirement at once", () => {
    const s = fresh();
    expect(ids(s)).toEqual(["gpu", "psu", "controller"]);
    expect(A.buildProblems(s, A.defaultPick(s))[2].text).toBe("No free controller capacity: 1 of 1 rigs connected. Buy another controller.");
    s.controllers = [];
    expect(A.buildProblems(s, A.defaultPick(s))[2].text).toMatch(/^No controller\./);
    buildRig(s, [makePart(s, "rustbucket"), makePart(s, "crackly"), makePart(s, "laptop")]);
    expect(ids(s)).toEqual(["slots", "gpu", "psu", "controller"]);
    expect(A.buildFromStorage(s)).toMatch(/Every rig slot is full: 2 of 2 used.*No miner in storage.*No power supply in storage.*No free controller capacity/);
  });
  it("defaults to the best working part of each kind and leaves worn cooling out", () => {
    const s = garage();
    s.parts.push(makePart(s, "lav80", 0), makePart(s, "rustbucket", 60), makePart(s, "lav60", 50), makePart(s, "boxfan", 0), makePart(s, "crackly", 30));
    const pick = A.defaultPick(s), at = (id: number | null) => s.parts.find((p) => p.id === id)?.model;
    expect([at(pick.gpu), at(pick.cooler), at(pick.psu)]).toEqual(["lav60", undefined, "crackly"]);
    expect(pick.ctrl).toBe(`c:${s.controllers[1].id}`);
    expect(A.buildProblems(s, pick)).toEqual([]);
  });
  it("names worn-out parts, then builds after an inline repair from 0%", () => {
    const s = garage();
    s.parts.push(makePart(s, "rustbucket", 0), makePart(s, "crackly", 0));
    expect(A.buildProblems(s, A.defaultPick(s)).map((p) => p.text)).toEqual([expect.stringMatching(/^Your only stored miner is worn out\. Repair it for \$/), expect.stringMatching(/^Your only stored power supply is worn out/)]);
    for (const p of s.parts.slice()) expect(A.service(s, [p])).toBeNull();
    expect(A.buildFromStorage(s)).toBeNull();
    expect(rigStats(s, s.rigs.at(-1)!).running).toBe(true);
  });
  it("previews heat and overload, builds the chosen parts, logs the rig and puts it last", () => {
    const s = garage();
    s.parts.push(makePart(s, "hashboard"), makePart(s, "boxfan"), makePart(s, "loop"), makePart(s, "crackly"), makePart(s, "gold"));
    const [board, fan, loop, crackly, gold] = s.parts.map((p) => p.id), ctrl = A.defaultPick(s).ctrl;
    const bad = A.buildPreview(s, { gpu: board, cooler: fan, psu: crackly, ctrl })!, good = A.buildPreview(s, { gpu: board, cooler: loop, psu: gold, ctrl })!;
    expect(bad.overloaded).toBe(true);
    expect(bad.target).toBeGreaterThan(98);
    expect(good.overloaded).toBe(false);
    expect(good.hash).toBeGreaterThan(bad.hash);
    expect(A.buildPreview(s, { gpu: board, cooler: null, psu: null, ctrl })).toBeNull();
    expect(A.buildFromStorage(s, { gpu: board, cooler: loop, psu: gold, ctrl })).toBeNull();
    expect(s.rigs.at(-1)!.gpu!.id).toBe(board);
    expect(s.parts.map((p) => p.id)).toEqual([fan, crackly]);
    expect(s.log[0].text).toBe("Built Rig 2: Violet Hashboard, Liquid Loop, Gold 1100. Desktop Tower runs it.");
  });
  it("installs a stored controller while building", () => {
    const s = fresh();
    s.parts.push(makePart(s, "rustbucket"), makePart(s, "crackly"), makePart(s, "minipc"));
    expect(A.buildFromStorage(s)).toBeNull();
    expect(controllerOf(s, s.rigs[1])!.name).toBe("Mini PC");
    expect(s.parts).toHaveLength(0);
  });
});

describe("repair", () => {
  it("brings every part back to a usable state from 0%, however often", () => {
    const s = fresh();
    s.cash = 1e7;
    for (const id of Object.keys(MODEL)) {
      const p = makePart(s, id);
      for (let i = 0; i < 12; i++) {
        p.cond = 0;
        const cost = repairCost(s, p), cash = s.cash;
        expect(canRepair(p), id).toBe(true);
        expect(A.service(s, [p])).toBeNull();
        expect(s.cash).toBeCloseTo(cash - cost);
        expect(p.cond).toBeGreaterThanOrEqual(40);
      }
    }
  });
  it("says how much money is missing", () => {
    const s = fresh(), p = makePart(s, "lav80", 0);
    s.cash = 1;
    expect(A.service(s, [p])).toMatch(/^You need \$/);
    expect(p.cond).toBe(0);
  });
});

describe("controllers", () => {
  it("starts everyone with the old laptop and follows the part caps", () => {
    const s = fresh();
    expect(controllerOf(s, s.rigs[0])!.part.model).toBe("laptop");
    expect(["laptop", "minipc", "rackoc", "blade", "hive"].map((m) => supplyCap(s, m))).toEqual([null, 300, 50, 10, 3]);
    expect([TIERS.overclocked.wallet, TIERS.legendary.wallet]).toEqual([2, 1]);
    expect(MODEL.laptop.rigs).toBe(1);
    for (const m of ["minipc", "desktop"]) { expect(MODEL[m].rigs).toBeGreaterThanOrEqual(3); expect(MODEL[m].rigs).toBeLessThanOrEqual(5); }
    for (const m of ["rack", "rackoc", "blade"]) { expect(MODEL[m].rigs).toBeGreaterThanOrEqual(10); expect(MODEL[m].rigs).toBeLessThanOrEqual(25); expect(MODEL[m].restart).toBeGreaterThan(0); }
    expect(MODEL.hive.rigs).toBeGreaterThanOrEqual(Math.max(...LOCATIONS.map((l) => l.slots)));
  });
  it("needs a controller to mine", () => {
    const s = fresh();
    A.removePart(s, s.rigs[0].id, "controller");
    expect(rigStats(s, s.rigs[0]).issue).toBe("No controller");
    expect(totals(s).hash).toBe(0);
    expect(A.connectRig(s, s.rigs[0].id, s.controllers[0].id)).toBeNull();
    expect(totals(s).hash).toBeGreaterThan(0);
  });
  it("crashes the laptop now and then, and keeps its rig offline until a reboot", () => {
    const s = fresh();
    for (let i = 0; i < 20000 && !s.controllers[0].down; i++) step(s, 1);
    const c = s.controllers[0];
    expect(c.down).toBe("Crashed");
    s.rigs[0].gpu!.cond = s.rigs[0].psu!.cond = 80;
    run(s, 600);
    expect(rigStats(s, s.rigs[0]).issue).toBe("Controller offline: crashed");
    expect(A.reboot(s, c.id)).toBeNull();
    expect(rigStats(s, s.rigs[0]).running).toBe(true);
  });
  it("restarts a server rack by itself", () => {
    const s = fresh();
    s.parts.push(makePart(s, "rack"));
    A.fitPart(s, s.rigs[0].id, s.parts[0].id);
    const c = controllerOf(s, s.rigs[0])!;
    c.down = "Crashed"; c.until = s.t + 30;
    run(s, 20);
    expect(rigStats(s, s.rigs[0]).running).toBe(false);
    run(s, 15);
    expect(rigStats(s, s.rigs[0]).running).toBe(true);
  });
  it("stops every connected rig, and only those, when a controller dies", () => {
    const s = garage();
    for (let i = 0; i < 3; i++) buildRig(s, [makePart(s, "rustbucket"), makePart(s, "boxfan"), makePart(s, "crackly")]);
    const pc = s.controllers[1];
    expect(rigsOn(s, pc)).toHaveLength(3);
    pc.part.cond = 0;
    expect(s.rigs.map((r) => rigStats(s, r).running)).toEqual([true, false, false, false]);
    expect(A.service(s, [pc.part])).toBeNull();
    expect(s.rigs.every((r) => rigStats(s, r).running)).toBe(true);
  });
  it("moves rigs between controllers and respects capacity", () => {
    const s = garage();
    const r = buildRig(s, [makePart(s, "rustbucket"), makePart(s, "crackly")])!, [laptop, desktop] = s.controllers;
    expect(A.connectRig(s, r.id, laptop.id)).toMatch(/full: it runs 1 rig/);
    expect(A.storeController(s, laptop.id)).toMatch(/still runs 1 rig/);
    expect(A.connectRig(s, s.rigs[0].id, desktop.id)).toBeNull();
    expect(freeOn(s, desktop)).toBe(3);
    expect(A.storeController(s, laptop.id)).toBeNull();
    expect(s.parts.map((p) => p.model)).toEqual(["laptop"]);
  });
  it("lets hackers into unprotected controllers only", () => {
    const s = fresh();
    triggerEvent(s, true, "intrusion");
    expect(s.choice?.title).toBe("Hackers are inside Old Laptop");
    resolveChoice(s, "risk");
    expect(A.reboot(s, s.controllers[0].id)).toMatch(/still hold it/);
    run(s, 61);
    expect(rigStats(s, s.rigs[0]).running).toBe(false);
    expect(A.reboot(s, s.controllers[0].id)).toBeNull();
    expect(A.addFirewall(s, s.controllers[0].id)).toBeNull();
    triggerEvent(s, true, "intrusion");
    expect(s.choice).toBeNull();
    expect(isProtected({ ...s.controllers[0], firewall: false, part: makePart(s, "blade") })).toBe(true);
  });
  it("crashes less with every step up, at the same condition", () => {
    const rates = MODELS.filter((m) => m.slot === "controller").sort((a, b) => a.price - b.price).map((m) => m.crash!);
    for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeLessThan(rates[i - 1]);
    expect(MODEL.rackoc.crash).toBeLessThan(Math.min(MODEL.rack.crash!, MODEL.desktop.crash!));
  });
  it("keeps the firewall and any outage when a controller is stored, swapped and built with", () => {
    const at = (s: State) => controllerOf(s, s.rigs[0])!;
    const swapOutAndBack = (s: State) => { s.parts.push(makePart(s, "minipc")); A.fitPart(s, s.rigs[0].id, s.parts.at(-1)!.id); A.fitPart(s, s.rigs[0].id, s.parts.find((p) => p.model === "laptop")!.id); };
    const safe = fresh();
    A.addFirewall(safe, at(safe).id);
    swapOutAndBack(safe);
    expect(at(safe)).toMatchObject({ name: "Old Laptop", firewall: true, down: "" });
    expect(at(safe).part).not.toHaveProperty("firewall");

    const s = fresh();
    triggerEvent(s, true, "intrusion"); resolveChoice(s, "risk");
    swapOutAndBack(s);
    expect(at(s)).toMatchObject({ down: "Hacked", until: 60 });
    expect(A.reboot(s, at(s).id)).toMatch(/still hold it/);
    A.fitPart(s, s.rigs[0].id, s.parts[0].id);
    const saved = JSON.parse(JSON.stringify(s)) as State;
    saved.nextEvent = saved.nextDrop = saved.sky.until = 1e9;
    run(saved, 61);
    saved.parts.push(makePart(saved, "rustbucket"), makePart(saved, "crackly"));
    const laptop = saved.parts.find((p) => p.model === "laptop")!, pick = { ...A.defaultPick(saved), ctrl: `p:${laptop.id}` };
    expect(A.pickedOutage(saved, pick)).toMatchObject({ down: "Hacked", left: 0, restarts: false });
    expect(A.buildFromStorage(saved, pick)).toBeNull();
    const back = controllerOf(saved, saved.rigs[1])!;
    expect(rigStats(saved, saved.rigs[1]).issue).toBe("Controller offline: hacked");
    expect(A.reboot(saved, back.id)).toBeNull();
    expect(rigStats(saved, saved.rigs[1]).running).toBe(true);
  });
  it("does not let an attack be dodged by storing the controller", () => {
    const s = fresh(), id = s.controllers[0].id;
    triggerEvent(s, true, "intrusion");
    s.parts.push(makePart(s, "minipc"));
    A.fitPart(s, s.rigs[0].id, s.parts[0].id);
    expect(A.storeController(s, id)).toMatch(/Answer the attack first/);
    resolveChoice(s, "risk");
    expect(s.controllers.find((c) => c.id === id)!.down).toBe("Hacked");
    expect(A.storeController(s, id)).toBeNull();
  });
  it("says in the build preview when the picked controller is offline, and prefers one that is not", () => {
    const s = garage(), pc = s.controllers[1];
    pc.down = "Hacked"; pc.until = s.t + 60;
    s.parts.push(makePart(s, "rustbucket"), makePart(s, "crackly"), makePart(s, "boxfan"));
    const pick = A.defaultPick(s);
    expect(pick.ctrl).toBe(`c:${pc.id}`);
    expect(A.pickedOutage(s, pick)).toEqual({ name: "Desktop Tower", down: "Hacked", left: 60, restarts: false });
    s.parts.push(makePart(s, "minipc"));
    expect(A.defaultPick(s).ctrl).toBe(`p:${s.parts.at(-1)!.id}`);
    expect(A.pickedOutage(s, A.defaultPick(s))).toBeNull();
    pc.down = ""; pc.until = 0;
    expect(A.defaultPick(s).ctrl).toBe(`c:${pc.id}`);
    expect(A.pickedOutage(s, pick)).toBeNull();
  });
  it("warns about failures before they happen with the mining OS only", () => {
    const s = fresh();
    s.rigs[0].psu!.cond = 0.2;
    expect(predictions(s)).toHaveLength(0);
    s.parts.push(makePart(s, "hive"));
    A.fitPart(s, s.rigs[0].id, s.parts.find((p) => p.model === "hive")!.id);
    expect(predictions(s)[0].part).toBe(s.rigs[0].psu);
    run(s, 4);
    expect(s.log.some((l) => l.text.startsWith("Mining OS alert: Crackly 300"))).toBe(true);
  });
  it("adds a controller to a kit only when none has room", () => {
    const s = fresh(), kit = KITS[0];
    s.cash = 1e4;
    expect(kitNeedsController(s)).toBe(true);
    expect(A.buyKit(s, kit.id)).toBeNull();
    expect(s.controllers).toHaveLength(2);
    const g = garage();
    expect(kitNeedsController(g)).toBe(false);
    expect(kitPrice(g, kit)).toBeLessThan(kitPrice(s, kit));
    A.buyKit(g, kit.id);
    expect(controllerOf(g, g.rigs[1])!.name).toBe("Desktop Tower");
  });
});

describe("saved games from version 1", () => {
  /** What v1 wrote: no controllers, no solar, no sky. */
  const v1 = (rigs: number) => {
    const s = fresh();
    s.location = "warehouse"; s.rigs = []; s.controllers = [];
    for (let i = 0; i < rigs; i++) buildRig(s, [makePart(s, "lav60", 77), makePart(s, "tower"), makePart(s, "bronze")]);
    const o = JSON.parse(JSON.stringify(s));
    o.v = 1; o.cash = 4321; o.goals = ["garage"];
    for (const k of ["controllers", "solar", "protect", "sky"]) delete o[k];
    for (const r of o.rigs) delete r.ctrl;
    return o as State;
  };
  it("gives every rig a working controller and keeps progress", () => {
    for (const n of [1, 2, 4, 5, 6, 17, 60]) {
      const s = migrate(v1(n))!;
      expect(s.v).toBe(2);
      expect(s.cash).toBe(4321);
      expect(s.goals).toEqual(["garage"]);
      expect(s.rigs).toHaveLength(n);
      expect(s.rigs.every((r) => rigStats(s, r).running), `${n} rigs`).toBe(true);
      for (const c of s.controllers) expect(rigsOn(s, c).length).toBeLessThanOrEqual(MODEL[c.part.model].rigs!);
      run(s, 300, 5);
      expect(Number.isFinite(netWorth(s))).toBe(true);
    }
    expect(grantFor(1)).toEqual(["laptop"]);
  });
  it("covers rigs on sale and on the way, and rejects rubbish", () => {
    const o = v1(1);
    o.deliveries = [{ id: 900, parts: [makePart(o, "rustbucket"), makePart(o, "boxfan"), makePart(o, "crackly")], kit: true, eta: 5 }];
    o.listings.push({ id: 901, seller: "You", mine: true, parts: [makePart(o, "rustbucket"), makePart(o, "crackly")], title: "Old rig", price: 999999, until: Infinity });
    const s = migrate(o)!;
    run(s, 10);
    A.cancelListing(s, 901);
    expect(s.rigs).toHaveLength(3);
    expect(s.rigs.every((r) => controllerOf(s, r))).toBe(true);
    expect(migrate(null)).toBeNull();
    expect(migrate({ v: 7 } as State)).toBeNull();
  });
});

describe("solar", () => {
  it("needs an inverter, and lowers the bill by the share it covers", () => {
    const s = noon(garage()), full = totals(s).power;
    for (let i = 0; i < 2; i++) expect(A.buyArray(s, "roof")).toBeNull();
    expect(totals(s).power).toBeCloseTo(full);
    expect(A.buySolarPart(s, "invscrap")).toBeNull();
    const t = totals(s);
    expect(t.flow.solar).toBeGreaterThan(60);
    expect(t.flow.share).toBeCloseTo(t.flow.solar / t.watts);
    expect(t.power).toBeCloseTo(full * (1 - t.flow.share));
  });
  it("gives 100%, about 50% and about 0% in sun, cloud and storm, and nothing at night", () => {
    const s = noon(garage());
    A.buyRoofKit(s);
    const sunny = panelWatts(s);
    expect(sunny).toBeCloseTo(8 * ARRAYS.roof.peak);
    let sum = 0;
    for (let i = 0; i < 180; i++) { const c = noon(s, "cloudy"); c.t += i / 10; sum += skyFactor(c); }
    expect(sum / 180).toBeCloseTo(0.5, 1);
    expect(panelWatts(noon(s, "storm"))).toBeLessThan(sunny * 0.05);
    noon(s); s.t = 120 + 100;
    expect(panelWatts(s)).toBe(0);
  });
  it("stores daytime surplus for the night, and sells the rest only where the grid buys", () => {
    expect(split(100, 300, 0, 1e6, true, 1, false)).toMatchObject({ used: 100, grid: 0, sold: 0 });
    expect(split(100, 300, 1e6, 1e6, true, 1, false)).toMatchObject({ used: 100, sold: 200, wasted: 0 });
    expect(split(100, 300, 1e6, 1e6, false, 1, false)).toMatchObject({ sold: 0, wasted: 200 });
    expect(split(300, 100, 1e6, 1e6, true, 1, false)).toMatchObject({ grid: 200, discharge: 0 });
    const s = noon(garage());
    A.buyRoofKit(s); A.buySolarPart(s, "batwall");
    run(s, 30);
    expect(s.solar.stored).toBeGreaterThan(1000);
    s.t = 120 + 80;
    const f = powerFlow(s, 170);
    expect(f).toMatchObject({ solar: 0, discharge: 170, grid: 0 });
    s.region = "hydro"; expect(sellRate(s)).toBe(0);
    s.region = "desert"; expect(sellRate(s)).toBeGreaterThan(0);
  });
  it("wears batteries out with use", () => {
    const s = garage();
    A.buyRoofKit(s); A.buySolarPart(s, "batlead");
    run(s, 3600, 2);
    const b = s.solar.batteries[0];
    expect(b.cond).toBeLessThan(95);
    expect(batteryCap([b])).toBeLessThan(batteryCap([{ ...b, cond: 100 }]));
  });
  it("rates Desert best and Tundra worst in winter", () => {
    const at = (region: State["region"], winter: boolean) => { const s = noon(garage()); A.buyRoofKit(s); s.region = region; if (winter) s.t = s.length * 0.75 + 36 + 120; expect(quarter(s)).toBe(winter ? 3 : 0); return panelWatts(s) * averageSky(region); };
    for (const winter of [false, true]) {
      const all = REGIONS.map((r) => [r.id, at(r.id, winter)] as const).sort((a, b) => b[1] - a[1]);
      expect(all[0][0]).toBe("desert");
      expect(all.at(-1)![0]).toBe("tundra");
    }
    expect(at("tundra", true)).toBeLessThan(at("tundra", false) * 0.5);
  });
  it("only offers fields from the business space up", () => {
    const s = garage();
    expect(A.buyArray(s, "field")).toMatch(/do not fit/);
    for (const id of ["business", "warehouse", "datacenter"] as const) { s.location = id; s.cash = 1e6; expect(A.buyArray(s, "field"), id).toBeNull(); }
  });
  it("sells panels with the place on a move and takes inverters and batteries along", () => {
    const s = garage();
    A.buyRoofKit(s); A.buySolarPart(s, "batlead");
    const before = netWorth(s), cost = A.moveCost(s, "business", "desert");
    expect(A.move(s, "business", "desert")).toBeNull();
    expect(s.cash + cost).toBeGreaterThan(0);
    expect(s.solar.arrays).toHaveLength(0);
    expect(s.parts.map((p) => p.model).sort()).toEqual(["batlead", "invscrap"]);
    expect(netWorth(s)).toBeLessThan(before);
    expect(ownedParts(s).filter((p) => p.model === "batlead")).toHaveLength(1);
  });
});

describe("payback", () => {
  it("quotes about a third of any season for a rooftop kit and half for a field", () => {
    for (const kind of Object.keys(SEASONS) as State["kind"][]) {
      const s = fresh(kind);
      s.location = "garage";
      for (let i = 0; i < 3; i++) buildRig(s, [makePart(s, "lav60"), makePart(s, "tower"), makePart(s, "bronze"), makePart(s, "minipc")]);
      const kit = roofKit(s)!;
      expect(arrayPayback(s, "roof", kit.panels, kit.price).season, kind).toBeGreaterThan(0.25);
      expect(arrayPayback(s, "roof", kit.panels, kit.price).season, kind).toBeLessThan(0.42);
    }
    const s = fresh();
    s.location = "warehouse";
    for (let i = 0; i < 20; i++) buildRig(s, [makePart(s, "lav80"), makePart(s, "loop"), makePart(s, "bronze"), ...(i % 10 ? [] : [makePart(s, "rack")])]);
    s.solar.inverters.push(makePart(s, "inv20"));
    const f = arrayPayback(s, "field", 1);
    expect(f.season).toBeGreaterThan(0.4);
    expect(f.season).toBeLessThan(0.62);
  });
  it("matches what a simulated garage really saves with typical weather", () => {
    let share = 0;
    for (const seed of [1, 2, 3, 4]) {
      const s = garage(seed);
      for (let i = 0; i < 3; i++) buildRig(s, [makePart(s, "lav60"), makePart(s, "tower"), makePart(s, "bronze")]);
      const cost = roofKit(s)!.price;
      s.cash = 1e9; s.sky.until = 0;
      A.buyRoofKit(s);
      let paid = 0;
      // Panels are kept clean and everything else is kept running, as the quote assumes
      while (!s.ended) {
        step(s, 5);
        for (const p of ownedParts(s)) p.cond = 100;
        for (const a of s.solar.arrays) { a.cond = 100; a.dirt = a.snow = 0; }
        for (const c of s.controllers) c.down = "";
        if (!paid && s.solar.saved + s.solar.sold >= cost) paid = s.t / s.length;
      }
      share += (paid || 1) / 4;
    }
    expect(share).toBeGreaterThan(0.24);
    expect(share).toBeLessThan(0.42);
  }, 60000);
});

describe("weather", () => {
  const solar = () => { const s = noon(garage()); A.buyRoofKit(s); return s; };
  it("cracks panels with hail unless there is mesh", () => {
    const s = solar(), before = panelWatts(s);
    triggerEvent(s, true, "hail");
    expect(s.solar.arrays.every((a) => a.cond < 95)).toBe(true);
    noon(s);
    expect(panelWatts(s)).toBeLessThan(before);
    expect(A.repairPanels(s)).toBeNull();
    expect(panelWatts(s)).toBeCloseTo(before);
    A.buyProtection(s, "mesh");
    triggerEvent(s, true, "hail");
    expect(s.solar.arrays.every((a) => a.cond === 100)).toBe(true);
  });
  it("blocks panels with sand and snow until cleaned by hand, robot or tilt", () => {
    for (const [event, fix] of [["sandstorm", "robot"], ["snow", "robot"], ["snow", "tilt"]] as const) {
      const s = solar(), before = panelWatts(s);
      triggerEvent(s, true, event); noon(s); s.active = [];
      expect(panelWatts(s)).toBeLessThan(before * 0.7);
      run(s, 10); noon(s);
      expect(panelWatts(s)).toBeLessThan(before * 0.7);
      expect(A.cleanPanels(s)).toBeNull();
      expect(panelWatts(s)).toBeGreaterThan(before * 0.98);
      A.buyProtection(s, fix);
      triggerEvent(s, true, event);
      run(s, 90); noon(s); s.active = [];
      expect(panelWatts(s)).toBeGreaterThan(before * 0.95);
    }
  });
  it("cuts panel output and heats rigs in a heatwave", () => {
    const s = solar(), before = panelWatts(s), heat = rigStats(s, s.rigs[0]).target;
    triggerEvent(s, true, "heatwave");
    expect(panelWatts(s)).toBeCloseTo(before * 0.75);
    expect(rigStats(s, s.rigs[0]).target).toBeCloseTo(heat + 14);
  });
  it("fries gear with lightning and soaks it with floods, unless protected", () => {
    const s = solar(), wear = () => [...s.rigs.flatMap((r) => [r.psu!]), ...s.solar.inverters].reduce((a, p) => a + p.cond, 0);
    let before = wear();
    triggerEvent(s, true, "lightning");
    expect(wear()).toBeLessThan(before - 20);
    expect(rigStats(s, s.rigs[0]).issue).toBe("Struck by lightning");
    A.buyProtection(s, "surge"); A.buyProtection(s, "racks");
    before = wear();
    triggerEvent(s, true, "lightning"); triggerEvent(s, true, "flood");
    expect(wear()).toBe(before);
  });
  it("never revives dead parts, and can finish off worn ones", () => {
    for (const event of ["lightning", "flood", "eruption"] as const) {
      const s = fresh(), r = s.rigs[0], all = [r.gpu!, r.psu!, r.cooler!, s.controllers[0].part, makePart(s, "invscrap", 0)];
      s.solar.inverters.push(all[4]);
      for (const p of all) p.cond = 0;
      for (let i = 0; i < 12; i++) triggerEvent(s, true, event);
      expect(all.map((p) => p.cond), event).toEqual([0, 0, 0, 0, 0]);
      expect(s.log.some((l) => l.text.startsWith("Damaged beyond use"))).toBe(false);
      s.outage = null;
      run(s, 90);
      expect(rigStats(s, r).running, event).toBe(false);
    }
    const s = fresh(), r = s.rigs[0];
    r.psu!.cond = 5;
    triggerEvent(s, true, "lightning");
    expect(r.psu!.cond).toBe(0);
    expect(s.log[0].text).toBe("Damaged beyond use: Crackly 300. Repair or replace it.");
  });
  it("pays out 80% of weather damage when insured", () => {
    const s = solar();
    expect(A.toggleInsurance(s)).toBeNull();
    const cash = s.cash;
    triggerEvent(s, true, "hail");
    expect(s.cash).toBeGreaterThan(cash);
    expect(s.log[0].text).toMatch(/Insurance paid \$/);
  });
  it("changes the sky over time, with about a dozen damaging storms in a season", () => {
    const s = fresh(), seen = new Set<string>();
    s.sky.until = 0; s.location = "garage"; s.cash = 1e6;
    let hits = 0;
    const count = (t: string) => (/^(Hail|Lightning|Flood)/.test(t) ? 1 : 0);
    let last = 0;
    while (!s.ended) { step(s, 5); seen.add(s.sky.type); for (const l of s.log) if (l.id > last) hits += count(l.text); last = s.log[0]?.id ?? 0; }
    expect([...seen].sort()).toEqual(["cloudy", "storm", "sunny"]);
    expect(hits).toBeGreaterThan(3);
    expect(hits).toBeLessThan(28);
  });
  it("keeps a full season finite in every region with everything installed", () => {
    for (const region of REGIONS) {
      const s = createSeason("sprint", 1, 100, 9, 0);
      s.location = "warehouse"; s.region = region.id; s.cash = 1e6;
      for (let i = 0; i < 6; i++) buildRig(s, [mint(s, "lav60"), mint(s, "tower"), mint(s, "bronze"), ...(i ? [] : [mint(s, "rack")])]);
      for (const k of ["row", "field"] as const) A.buyArray(s, k);
      A.buySolarPart(s, "inv20"); A.buySolarPart(s, "batbank");
      while (!s.ended) { step(s, 4); if (s.choice) resolveChoice(s, s.choice.options[0].id); }
      expect(Number.isFinite(netWorth(s)), region.id).toBe(true);
      expect(s.solar.saved, region.id).toBeGreaterThan(0);
      expect(money(netWorth(s))).not.toMatch(/NaN/);
    }
  }, 60000);
});
