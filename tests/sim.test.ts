import { describe, expect, it } from "vitest";
import * as A from "../src/game/actions.ts";
import { GOALS, LOCATIONS, MODEL, MODELS, REGIONS, SEASONS, TIERS } from "../src/game/data.ts";
import { claimInky, resolveChoice, triggerEvent } from "../src/game/events.ts";
import { buildRig, createSeason, fairValue, makePart, mint, netWorth, ownedParts, rank, reward, rigStats, saleRate, standings, step, supplyCap, supplyLeft, totals } from "../src/game/sim.ts";
import type { EventType, State } from "../src/game/types.ts";

const fresh = (kind: State["kind"] = "test", players = 100) => createSeason(kind, 1, players, 1234, 0);
const run = (s: State, secs: number, dt = 1) => { for (let t = 0; t < secs && !s.ended; t += dt) step(s, dt); };
/** No random events, drops or weather, and a controller that never crashes, so a test only sees what it did itself. */
const quiet = (s: State) => { s.nextEvent = Infinity; s.nextDrop = Infinity; s.sky.until = Infinity; s.controllers.push({ id: 99999, name: "Test cluster", part: makePart(s, "hive"), down: "", until: 0, firewall: true }); for (const q of s.rigs) q.ctrl = 99999; return s; };

describe("season start", () => {
  it("gives everyone the same starter rig and cash", () => {
    const s = fresh();
    expect(s.rigs).toHaveLength(1);
    expect(s.rigs[0].name).toBe("Inky Starter Rig");
    expect(MODEL[s.rigs[0].cooler!.model].name).toBe("Zip-tied Box Fan");
    expect(s.location).toBe("bedroom");
    expect(s.rivals).toHaveLength(99);
    expect(new Set(s.rivals.map((r) => `${r.hash}/${r.cash}`)).size).toBe(1);
    expect(s.rivals[0].hash).toBe(MODEL.rustbucket.hash);
    expect(s.rivals[0].cash).toBe(s.cash);
    expect(new Set(s.rivals.map((r) => r.name)).size).toBe(99);
  });
  it("runs the test season for one real day", () => {
    expect(SEASONS.test.real).toBe(86400);
    expect(fresh().length).toBe(86400 * SEASONS.test.pace);
  });
});

describe("economy", () => {
  it("shares one block reward, so rival hashrate cuts your income", () => {
    const s = quiet(fresh()), before = totals(s).coins;
    s.rivals.forEach((r) => (r.hash *= 3));
    expect(totals(s).coins).toBeLessThan(before / 2.5);
    expect(totals(s).difficulty).toBeGreaterThan(2.5);
  });
  it("halves the reward at a quarter of the season", () => {
    const s = quiet(fresh()), full = reward(s);
    s.t = s.length * 0.25 - 1;
    step(s, 2);
    expect(reward(s)).toBeCloseTo(full / 2);
  });
  it("makes overclocking earn more, run hotter and wear faster", () => {
    const a = quiet(fresh()), b = quiet(fresh());
    A.setMode(b, b.rigs[0].id, "oc");
    expect(totals(b).hash / totals(a).hash).toBeCloseTo(1.35);
    run(a, 300); run(b, 300);
    expect(b.rigs[0].temp).toBeGreaterThan(a.rigs[0].temp + 10);
    expect(b.rigs[0].gpu!.cond).toBeLessThan(a.rigs[0].gpu!.cond);
  });
  it("fries an overclocked starter rig in a heatwave but spares a normal one", () => {
    let fried = 0, safe = 0;
    for (let i = 0; i < 12; i++) for (const mode of ["oc", "normal"] as const) {
      const s = quiet(createSeason("test", 1, 100, 100 + i, 0));
      A.setMode(s, s.rigs[0].id, mode);
      run(s, 60); triggerEvent(s, true, "heatwave"); run(s, 84);
      const hit = s.log.some((l) => l.text.includes("fried itself"));
      if (hit) mode === "oc" ? fried++ : safe++;
    }
    expect(fried).toBeGreaterThan(2);
    expect(safe).toBe(0);
  });
  it("wear lowers hashrate and used value, and dead parts stop the rig", () => {
    const s = fresh(), r = s.rigs[0], full = rigStats(s, r).hash, value = fairValue(s, r.gpu!);
    r.gpu!.cond = 20;
    expect(rigStats(s, r).hash).toBeLessThan(full);
    expect(fairValue(s, r.gpu!)).toBeLessThan(value);
    r.gpu!.cond = 0;
    expect(rigStats(s, r).running).toBe(false);
  });
});

describe("supply caps", () => {
  it("scales per-model caps with the player count", () => {
    const caps = (n: number) => ["lav60", "hyperink", "kraken", "molten"].map((m) => supplyCap(fresh("test", n), m));
    expect(caps(100)).toEqual([300, 50, 10, 3]);
    expect(caps(200)).toEqual([600, 100, 20, 6]);
    expect(supplyCap(fresh(), "rustbucket")).toBeNull();
  });
  it("never mints past a cap, and rivals hold what the player does not", () => {
    const s = fresh("sprint");
    run(s, s.length, 4);
    for (const m of MODELS) {
      const cap = supplyCap(s, m.id);
      if (cap !== null) expect(s.minted[m.id] ?? 0, m.id).toBeLessThanOrEqual(cap);
      expect(s.rivalOwned[m.id] ?? 0, m.id).toBeGreaterThanOrEqual(0);
    }
  });
  it("refuses sold-out, unreleased and over-limit parts", () => {
    const s = fresh();
    s.cash = 1e6;
    s.minted.lav60 = 300;
    expect(A.buyPart(s, "lav60")).toMatch(/sold out/);
    expect(A.buyPart(s, "molten")).toMatch(/never sold/);
    expect(A.buyPart(s, "hyperink")).toMatch(/timed drop/);
    s.drop = { model: "hyperink", left: 5, until: 999 };
    expect(A.buyPart(s, "hyperink")).toBeNull();
    expect(A.buyPart(s, "hyperink")).toBeNull();
    expect(A.buyPart(s, "hyperink")).toMatch(/Limit reached/);
    expect(TIERS.legendary.wallet).toBe(1);
  });
});

describe("market", () => {
  it("sells a listed rig and burns the resale fee", () => {
    const s = quiet(fresh());
    expect(A.sellRig(s, s.rigs[0].id, 100)).toBeNull();
    expect(s.rigs).toHaveLength(0);
    const cash = s.cash;
    run(s, 300);
    expect(s.cash).toBeCloseTo(cash + 95);
    expect(s.feeBurned).toBeCloseTo(5);
  });
  it("sells slower at higher prices and when you flood it", () => {
    expect(saleRate(0.9)).toBeGreaterThan(saleRate(1.3) * 5);
    expect(saleRate(1, 6)).toBeLessThan(saleRate(1, 1));
  });
  it("returns a cancelled rig to its slot", () => {
    const s = fresh();
    A.sellRig(s, s.rigs[0].id, 9999);
    A.cancelListing(s, s.listings.find((l) => l.mine)!.id);
    expect(s.rigs[0].name).toBe("Inky Starter Rig");
    expect(ownedParts(s)).toHaveLength(4);
    expect(s.rigs[0].ctrl).toBe(s.controllers[0].id);
  });
});

describe("places and events", () => {
  it("climbs the whole location ladder and enforces the lease", () => {
    const s = fresh();
    s.cash = 1e7;
    for (const l of LOCATIONS.slice(1)) { expect(A.move(s, l.id, "hometown")).toBeNull(); expect(s.location).toBe(l.id); }
    A.move(s, "business", "neon");
    expect(A.breakFee(s)).toBeGreaterThan(0);
  });
  it("evicts after three missed rents", () => {
    const s = quiet(fresh());
    s.location = "business"; s.cash = 0; s.rigs = [];
    s.goals = GOALS.map((g) => g.id); // otherwise the goal reward pays the rent
    run(s, 1900, 5);
    expect(s.location).toBe("garage");
  });
  it("trips the garage breaker above its limit and lets the player reset it", () => {
    const s = quiet(fresh());
    s.location = "garage"; s.cash = 1e5; s.rigs = [];
    for (let i = 0; i < 5; i++) { const r = buildRig(s, [makePart(s, "hashboard"), makePart(s, "loop"), makePart(s, "gold")])!; r.mode = "oc"; }
    for (let i = 0; i < 400 && !s.outage; i++) step(s, 1);
    expect(s.outage?.type).toBe("breaker");
    expect(A.resetBreaker(s)).toBeNull();
    expect(s.outage).toBeNull();
  });
  it("survives every event in every region, answered both ways", () => {
    const all: EventType[] = ["heatwave", "gridfail", "bull", "crash", "tariff", "shortage", "recall", "hack", "powerdeal", "inky", "family", "inspection", "theft", "flood", "sandstorm", "raid", "fire", "eruption", "blizzard"];
    for (const region of REGIONS) for (const answer of [0, 1]) {
      const s = quiet(fresh());
      s.location = "warehouse"; s.region = region.id; s.cash = 5000; s.blots = 50; s.autoSell = false;
      for (let i = 0; i < 4; i++) buildRig(s, [mint(s, "lav60"), mint(s, "tower"), mint(s, "bronze")]);
      for (const e of all) {
        triggerEvent(s, true, e);
        if (s.choice) resolveChoice(s, s.choice.options[answer].id);
        if (s.inky) claimInky(s);
        run(s, 20);
        expect(Number.isFinite(netWorth(s)), `${region.id} ${e}`).toBe(true);
        expect(s.cash).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("crafting, goals and season end", () => {
  it("crafts Rare from two Overclocked parts and scrap", () => {
    const s = fresh();
    s.scrap = 60;
    expect(A.craft(s, "kraken")).toMatch(/2 more Overclocked/);
    s.parts.push(mint(s, "hyperink"), mint(s, "turbine"));
    expect(A.craft(s, "kraken")).toBeNull();
    expect(s.parts.map((p) => p.model)).toEqual(["kraken"]);
    expect(s.scrap).toBe(0);
    expect(supplyLeft(s, "kraken")).toBe(9);
  });
  it("offers a way back when the player is broke with no rig", () => {
    const s = quiet(fresh());
    s.rigs = []; s.cash = 0;
    expect(A.handMeDown(s)).toBeNull();
    expect(rigStats(s, s.rigs[0]).running).toBe(true);
    expect(A.handMeDown(s)).not.toBeNull();
  });
  it("pays cash when a goal's limited part is already gone", () => {
    const s = quiet(fresh());
    s.minted.eye = 3; s.goals = GOALS.filter((g) => g.id !== "mined").map((g) => g.id);
    s.minedTotal = 60000;
    const cash = s.cash;
    run(s, 4);
    expect(s.goals).toContain("mined");
    expect(s.cash).toBeGreaterThan(cash + 10000);
    expect(s.minted.eye).toBe(3);
  });
  it("ends on time with a ranked board, and the save survives JSON", () => {
    let s = fresh("sprint");
    run(s, s.length / 2, 5);
    s = JSON.parse(JSON.stringify(s)) as State;
    run(s, s.length, 5);
    expect(s.ended).toBe(true);
    const board = standings(s);
    expect(board).toHaveLength(100);
    expect(board.findIndex((r) => r.you) + 1).toBe(rank(s));
    expect(board[0].worth).toBeGreaterThanOrEqual(board[99].worth);
  });
});
