import {
  DAY, FRY, GOALS, HOT, KITS, KIT_DISCOUNT, LOCATION, LOCATIONS, MARKET_FEE, MODEL, MODELS, MODES, REGION,
  RENT_PERIOD, REWARD_PER_PLAYER, SEASONS, START_CASH, START_PRICE, TIERS, WATT_PRICE, rivalName,
} from "./data.ts";
import { finishHeatwave, triggerEvent, expireChoice } from "./events.ts";
import type { EventType, Listing, LogEntry, Part, Rig, Rival, SeasonKind, State } from "./types.ts";

/* ---------- random and small helpers ---------- */

export function rnd(s: State): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (s: State, a: number, b: number) => a + rnd(s) * (b - a);
export const pick = <T,>(s: State, list: T[]): T => list[Math.floor(rnd(s) * list.length)];
/** Chance over `dt` seconds of something that happens with probability `p` each second. */
export const chance = (s: State, p: number, dt: number) => rnd(s) < 1 - Math.pow(1 - Math.min(p, 0.999), dt);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const gauss = (s: State) => Math.sqrt(-2 * Math.log(rnd(s) + 1e-9)) * Math.cos(6.2832 * rnd(s));

export function log(s: State, text: string, tone: LogEntry["tone"] = "info") {
  s.log.unshift({ id: s.nextId++, t: s.t, text, tone });
  if (s.log.length > 40) s.log.length = 40;
}
export const money = (n: number): string => {
  const a = Math.abs(n), sign = n < 0 ? "-" : "";
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e5) return `${sign}$${(a / 1e3).toFixed(0)}k`;
  if (a >= 1e4) return `${sign}$${(a / 1e3).toFixed(1)}k`;
  if (a >= 100) return `${sign}$${Math.round(a).toLocaleString("en-US")}`;
  return `${sign}$${Number.isInteger(a) ? a : a.toFixed(2)}`;
};

/* ---------- season setup ---------- */

export const makePart = (s: State, model: string, cond = 100, original = false): Part => ({
  id: s.nextId++, model, cond, max: cond, ...(original ? { original } : {}),
});

/** Supply cap for one part model in this season, or null when unlimited. */
export const supplyCap = (s: State, model: string): number | null => {
  const per = TIERS[MODEL[model].tier].per100;
  return per === null ? null : Math.max(1, Math.round((per * s.players) / 100));
};
export const supplyLeft = (s: State, model: string): number => {
  const cap = supplyCap(s, model);
  return cap === null ? Infinity : Math.max(0, cap - (s.minted[model] ?? 0));
};
export const mint = (s: State, model: string, cond = 100): Part => {
  s.minted[model] = (s.minted[model] ?? 0) + 1;
  return makePart(s, model, cond);
};

export function createSeason(kind: SeasonKind, season: number, players = 100, seed = Date.now() & 0x7fffffff, now = Date.now()): State {
  const def = SEASONS[kind];
  const s: State = {
    v: 1, seed, nextId: 1, season, kind, players, startedAt: now, savedAt: now, t: 0, length: def.real * def.pace, ended: false, openingDone: false,
    cash: START_CASH, blots: 0, autoSell: true, autoService: false, insured: false, scrap: 0, minedTotal: 0, feeBurned: 0,
    location: "bedroom", region: "hometown", movedAt: 0, rentDue: RENT_PERIOD, arrears: 0, missed: 0,
    rigs: [], parts: [], deliveries: [],
    price: START_PRICE, drift: 0, shock: 0, halvings: 0, history: [START_PRICE],
    minted: {}, rivalOwned: {}, rivals: [], listings: [], drop: null, nextDrop: 150,
    active: [], choice: null, nextEvent: 100 * def.events, outage: null, inky: null, legendaryDrops: 0, powerDealUntil: 0,
    goals: [], log: [], acc: { rivals: 0, market: 0, sample: 0 },
  };
  s.rigs.push({
    id: s.nextId++, slot: 0, name: "Inky Starter Rig",
    gpu: makePart(s, "rustbucket", 72, true), cooler: makePart(s, "boxfan", 68, true), psu: makePart(s, "crackly", 80, true),
    mode: "normal", on: true, temp: 60, downUntil: 0, downReason: "",
  });
  // Every rival opens with the same starter rig and the same cash as the player.
  for (let i = 0; i < players - 1; i++) {
    const skill = Math.pow(rnd(s), 1.6);
    s.rivals.push({ name: rivalName(i), skill, thrift: range(s, 0.35, 0.95), hash: 10, cash: START_CASH });
  }
  for (let i = 0; i < 7; i++) addRivalListing(s);
  log(s, `Season ${season} is open. All ${players} miners start with the same Inky Starter Rig.`);
  return s;
}

/* ---------- derived numbers ---------- */

export const hasEvent = (s: State, type: EventType) => s.active.some((e) => e.type === type && e.until > s.t);
export const dayPhase = (s: State) => (s.t % DAY) / DAY;
export const isNight = (s: State) => dayPhase(s) > 0.6;
export const seasonDay = (s: State) => Math.floor(s.t / DAY) + 1;

export function ambient(s: State): number {
  const loc = LOCATION[s.location];
  const running = s.rigs.filter((r) => r.on && r.gpu).length;
  return loc.ambient + REGION[s.region].ambient + (hasEvent(s, "heatwave") ? 14 : 0) + (7 * running) / loc.slots;
}
/** Power price multiplier against the home rate. */
export function powerRate(s: State): number {
  const r = REGION[s.region];
  const base = LOCATION[s.location].power * (isNight(s) ? r.night : r.power);
  return base * (s.powerDealUntil > s.t ? 0.6 : 1);
}
export const reward = (s: State) => (REWARD_PER_PLAYER * s.players) / Math.pow(2, s.halvings);

export interface RigStats {
  hash: number; watts: number; load: number; temp: number; target: number; running: boolean; hot: boolean; overloaded: boolean; issue: string;
}
export function rigStats(s: State, r: Rig, amb = ambient(s)): RigStats {
  const off: RigStats = { hash: 0, watts: 0, load: 0, temp: r.temp, target: amb, running: false, hot: r.temp > HOT, overloaded: false, issue: "" };
  if (!r.gpu) return { ...off, issue: "No miner fitted" };
  if (!r.psu) return { ...off, issue: "No power supply" };
  if (r.gpu.cond <= 0) return { ...off, issue: "Miner is dead" };
  if (r.psu.cond <= 0) return { ...off, issue: "Power supply is dead" };
  const g = MODEL[r.gpu.model], p = MODEL[r.psu.model], c = r.cooler && r.cooler.cond > 0 ? MODEL[r.cooler.model] : null;
  const mode = MODES[r.mode];
  const draw = g.watts! * mode.watts + (c ? c.watts! : 0);
  const cap = p.cap! * (0.7 + (0.3 * r.psu.cond) / 100);
  const load = draw / cap;
  const cool = c ? c.cool! * (0.55 + (0.45 * r.cooler!.cond) / 100) : 4;
  const target = Math.min(140, amb + (60 * g.heat! * mode.heat) / cool);
  const issueOff = !r.on ? "Switched off" : s.outage ? s.outage.reason : r.downUntil > s.t ? r.downReason : "";
  if (issueOff) return { ...off, load, issue: issueOff };
  const hot = r.temp > HOT, overloaded = load > 1;
  const recalled = s.active.some((e) => e.type === "recall" && e.until > s.t && e.model === r.gpu!.model);
  const hash = g.hash! * mode.hash * (0.5 + (0.5 * r.gpu.cond) / 100) * (1 + p.bonus!) * (hot ? 0.8 : 1) * (overloaded ? 0.6 : 1) * (recalled ? 0.7 : 1);
  return {
    hash, watts: draw / p.eff!, load, temp: r.temp, target, running: true, hot, overloaded,
    issue: hot ? "Overheating" : overloaded ? "Power supply overloaded" : recalled ? "Recalled: running at 70%" : "",
  };
}

/** What a rig would do with a different part fitted and the power on. */
export function preview(s: State, r: Rig, p: Part): RigStats {
  const slot = MODEL[p.model].slot, now = { ...r, [slot]: p, on: true, downUntil: 0, temp: 0 };
  return rigStats({ ...s, outage: null }, now);
}

export interface Totals {
  hash: number; watts: number; net: number; share: number; coins: number; gross: number; power: number; rent: number; profit: number; perHash: number; difficulty: number;
}
export function totals(s: State): Totals {
  const amb = ambient(s);
  let hash = 0, watts = 0;
  for (const r of s.rigs) { const x = rigStats(s, r, amb); hash += x.hash; watts += x.watts; }
  const rivals = s.rivals.reduce((a, r) => a + r.hash, 0);
  const net = Math.max(1, hash + rivals);
  const coins = (reward(s) * hash) / net;
  const gross = coins * s.price;
  const power = watts * WATT_PRICE * powerRate(s);
  const rent = rentAmount(s) / RENT_PERIOD;
  return {
    hash, watts, net, share: hash / net, coins, gross, power, rent, profit: gross - power - rent,
    perHash: (reward(s) * s.price) / net, difficulty: net / (s.players * 10),
  };
}
export function rentAmount(s: State): number {
  const l = LOCATION[s.location];
  const insurance = s.insured ? l.rent * 0.12 : 0;
  return l.rent * REGION[s.region].rent + insurance;
}

const storeMult = (s: State) => (hasEvent(s, "tariff") ? 1.35 : 1) * (s.region === "neon" ? 0.9 : 1);
export function storePrice(s: State, model: string): number {
  const m = MODEL[model];
  return Math.round(m.price * storeMult(s) * (m.slot === "gpu" && hasEvent(s, "shortage") ? 1.5 : 1));
}
export const kitPrice = (s: State, kit: (typeof KITS)[number]) =>
  Math.round(kit.parts.reduce((a, p) => a + storePrice(s, p), 0) * KIT_DISCOUNT);

/** Going rate on the player marketplace: condition plus how much of the supply is gone. */
export function fairValue(s: State, p: Part): number {
  const m = MODEL[p.model], cap = supplyCap(s, p.model);
  const gone = cap === null ? 0 : (s.minted[p.model] ?? 0) / cap;
  const scarce = cap === null ? 0.8 : 0.85 + 0.75 * gone * gone;
  const v = m.price * scarce * (0.12 + (0.88 * p.cond) / 100) * (0.7 + (0.3 * p.max) / 100);
  return Math.max(2, Math.round(p.original ? v * 2.6 : v));
}
export const partsValue = (s: State, parts: Part[]) => parts.reduce((a, p) => a + fairValue(s, p), 0);
export const rigParts = (r: Rig): Part[] => [r.gpu, r.cooler, r.psu].filter((p): p is Part => !!p);
export const ownedParts = (s: State): Part[] => [
  ...s.parts, ...s.rigs.flatMap(rigParts), ...s.deliveries.flatMap((d) => d.parts), ...s.listings.filter((l) => l.mine).flatMap((l) => l.parts),
];
export function netWorth(s: State): number {
  const l = LOCATION[s.location];
  const property = l.owned ? l.setup * 0.85 : l.deposit;
  return s.cash + s.blots * s.price + partsValue(s, ownedParts(s)) * 0.9 + property - s.arrears;
}
/** Rivals are modelled as one hashrate figure; hardware resells at about $9 per MH/s. */
export const rivalWorth = (r: Rival) => r.cash + r.hash * 9;
export function standings(s: State): { name: string; you: boolean; worth: number; hash: number }[] {
  const t = totals(s);
  return [
    { name: "You", you: true, worth: netWorth(s), hash: t.hash },
    ...s.rivals.map((r) => ({ name: r.name, you: false, worth: rivalWorth(r), hash: r.hash })),
  ].sort((a, b) => b.worth - a.worth);
}
export function rank(s: State): number {
  const w = netWorth(s);
  return 1 + s.rivals.filter((r) => rivalWorth(r) > w).length;
}
export const repairCost = (s: State, p: Part): number => Math.ceil(storePrice(s, p.model) * 0.3 * Math.max(0, (p.max - 8 - p.cond) / 100) + 1);
export const canRepair = (p: Part) => p.max > 44 && p.max - 8 - p.cond > 4;
export function repair(s: State, p: Part, mult = 1): boolean {
  const cost = repairCost(s, p) * mult;
  if (!canRepair(p) || s.cash < cost) return false;
  s.cash -= cost;
  p.max -= 8;
  p.cond = p.max;
  return true;
}
/** A cheap way back when there is nothing left to mine with, sell or spend. */
export const isStranded = (s: State) =>
  s.cash + s.blots * s.price < 60 && !s.deliveries.length && !s.listings.some((l) => l.mine) && !s.parts.some((p) => p.cond > 0 && MODEL[p.model].slot === "gpu") &&
  !s.rigs.some((r) => r.gpu && r.gpu.cond > 0 && r.psu && r.psu.cond > 0);

/* ---------- awards ---------- */

/** Hand over a limited part if the season still has one, otherwise pay cash. */
export function award(s: State, model: string, why: string) {
  const m = MODEL[model], limit = TIERS[m.tier].wallet;
  const have = ownedParts(s).filter((p) => p.model === model).length;
  if (supplyLeft(s, model) <= 0 || (limit !== null && have >= limit)) {
    const cash = Math.round(m.price * 0.35);
    s.cash += cash;
    log(s, `${why}: ${m.name} is ${have ? "already at your limit" : "all claimed"}, so you get ${money(cash)}.`, "good");
    return;
  }
  s.parts.push(mint(s, model));
  log(s, `${why}: you received ${m.name}. Fit it from any rig.`, "good");
}

function checkGoals(s: State, t: Totals) {
  const done = (id: string) => s.goals.includes(id);
  const running = s.rigs.filter((r) => r.gpu && r.gpu.cond > 0 && r.on).length;
  const hit: Record<string, boolean> = {
    upgrade: s.rigs.some((r) => rigParts(r).some((p) => !p.original)),
    garage: s.location !== "bedroom",
    hash100: t.hash >= 100,
    business: LOCATIONS.findIndex((l) => l.id === s.location) >= 2,
    hash500: t.hash >= 500,
    warehouse: LOCATIONS.findIndex((l) => l.id === s.location) >= 3 && running >= 20,
    rigs50: running >= 50,
    datacenter: s.location === "datacenter",
    mined: s.minedTotal >= 60000,
  };
  for (const g of GOALS) if (!done(g.id) && hit[g.id]) completeGoal(s, g.id);
}
export function completeGoal(s: State, id: string) {
  if (s.goals.includes(id)) return;
  const g = GOALS.find((x) => x.id === id)!;
  s.goals.push(id);
  const why = `Goal met, ${g.text.charAt(0).toLowerCase()}${g.text.slice(1)}`;
  const cash: Record<string, number> = { upgrade: 60, business: 800, hash500: 2500 };
  const scrap: Record<string, number> = { garage: 20, hash100: 60, warehouse: 250 };
  if (cash[id]) { s.cash += cash[id]; log(s, `${why}: +${g.reward}.`, "good"); }
  else if (scrap[id]) { s.scrap += scrap[id]; log(s, `${why}: +${g.reward}.`, "good"); }
  else award(s, { cool: "molten", rigs50: "frostbite", datacenter: "socket", mined: "eye" }[id]!, why);
}

/* ---------- market ---------- */

function sellerName(s: State) { return s.rivals.length ? pick(s, s.rivals).name : "ghostminer"; }

export function addRivalListing(s: State) {
  // Rivals can only list limited parts that really exist and that rivals hold.
  const pool: string[] = [];
  for (const m of MODELS) {
    if (m.tier === "rusty") pool.push(m.id);
    else {
      const n = s.rivalOwned[m.id] ?? 0;
      if (n > 0) for (let i = 0; i < Math.min(5, m.tier === "stock" ? 4 : Math.ceil(n / 2)); i++) pool.push(m.id);
    }
  }
  const model = pick(s, pool), tier = MODEL[model].tier;
  const listed = s.listings.filter((l) => !l.mine && l.parts[0].model === model).length;
  if (tier !== "rusty") { if (listed >= 4) return; s.rivalOwned[model]--; }
  const part = makePart(s, model, Math.round(range(s, tier === "rusty" ? 35 : 45, 98)));
  part.max = Math.min(100, part.cond + Math.round(range(s, 0, 20)));
  const deal = rnd(s) < 0.22 ? range(s, 0.62, 0.85) : range(s, 0.9, 1.4);
  s.listings.push({
    id: s.nextId++, seller: sellerName(s), mine: false, parts: [part], title: MODEL[model].name,
    price: Math.max(5, Math.round(fairValue(s, part) * deal)), until: s.t + range(s, 160, 520) * SEASONS[s.kind].events,
  });
}
export const askRatio = (s: State, l: Listing) => l.price / Math.max(1, partsValue(s, l.parts));
/** Per-second chance that a rival buys a listing at this asking ratio. Your listings share one pool of buyers. */
export const saleRate = (ratio: number, listed = 1) => clamp(0.045 * Math.exp(-5.2 * (ratio - 0.9)), 0, 0.12) / Math.max(1, listed);

function stepMarket(s: State, dt: number) {
  const speed = 1 / SEASONS[s.kind].events, mine = s.listings.filter((l) => l.mine).length;
  for (const l of [...s.listings]) {
    if (l.mine) {
      if (chance(s, saleRate(askRatio(s, l), mine), dt)) {
        const fee = l.price * MARKET_FEE;
        s.cash += l.price - fee;
        s.feeBurned += fee;
        for (const p of l.parts) if (MODEL[p.model].tier !== "rusty") s.rivalOwned[p.model] = (s.rivalOwned[p.model] ?? 0) + 1;
        s.listings = s.listings.filter((x) => x !== l);
        log(s, `${sellerName(s)} bought your ${l.title} for ${money(l.price)}. You keep ${money(l.price - fee)}.`, "good");
      }
    } else if (l.until <= s.t || chance(s, saleRate(askRatio(s, l)) * 0.12 * speed, dt)) {
      const id = l.parts[0].model;
      if (MODEL[id].tier !== "rusty") s.rivalOwned[id] = (s.rivalOwned[id] ?? 0) + 1;
      s.listings = s.listings.filter((x) => x !== l);
    }
  }
  const others = s.listings.filter((l) => !l.mine).length;
  if (others < 14 && chance(s, 0.06 * speed, dt)) addRivalListing(s);
}

/* ---------- rivals ---------- */

function stepRivals(s: State, dt: number, net: number) {
  const perHash = (reward(s) * s.price) / net;
  const stock = MODELS.filter((m) => m.tier === "stock");
  let bought = 0;
  for (const r of s.rivals) {
    // Bigger operations pay less for power per MH/s, just like the player's ladder.
    const cost = 0.007 / (1 + Math.pow(r.hash / 60, 0.4));
    const margin = perHash - cost;
    r.cash += r.hash * margin * dt * (0.45 + 0.55 * r.skill) * (r.cash > 0 ? 1 : 0.4);
    if (r.cash < 0) r.cash = 0;
    const appetite = clamp(margin / perHash, -0.6, 1);
    const ceiling = 45 + 3000 * Math.pow(r.skill, 5);
    const speed = (0.00016 + 0.0005 * r.skill * r.skill) * (s.kind === "sprint" ? 1.6 : 1) * Math.max(0, 1 - r.hash / ceiling);
    let grow = r.hash * speed * appetite * dt * range(s, 0.3, 1.7);
    if (grow > 0) {
      grow = Math.min(grow, (r.cash * r.thrift) / 17);
      r.cash -= grow * 17;
      bought += grow;
    }
    r.hash = Math.max(6, r.hash + grow - r.hash * 0.0000035 * dt);
  }
  // Part of that growth is new Stock hardware, which drains the shared store.
  if (!hasEvent(s, "shortage")) {
    for (const m of stock) {
      const per = m.slot === "gpu" ? (bought * 0.5) / (m.hash! * 1.6) : (bought * 0.5) / 70;
      let n = Math.floor(per) + (rnd(s) < per % 1 ? 1 : 0);
      n = Math.min(n, supplyLeft(s, m.id));
      if (n > 0) {
        s.minted[m.id] = (s.minted[m.id] ?? 0) + n;
        s.rivalOwned[m.id] = (s.rivalOwned[m.id] ?? 0) + n;
        if (supplyLeft(s, m.id) === 0) log(s, `${m.name} is sold out in the store. The marketplace is now the only source.`, "bad");
      }
    }
  }
  // Rivals craft and win rare hardware as the season goes on.
  const p = s.t / s.length;
  for (const m of MODELS) {
    if (m.tier !== "rare" && m.tier !== "legendary") continue;
    const cap = supplyCap(s, m.id)!, target = cap * (m.tier === "rare" ? clamp(p * 0.9, 0, 0.75) : clamp((p - 0.3) * 0.8, 0, 0.5));
    if ((s.rivalOwned[m.id] ?? 0) + 1 <= target && supplyLeft(s, m.id) > 1 && rnd(s) < 0.02) {
      s.minted[m.id] = (s.minted[m.id] ?? 0) + 1;
      s.rivalOwned[m.id] = (s.rivalOwned[m.id] ?? 0) + 1;
      if (m.tier === "legendary") log(s, `${pick(s, s.rivals.slice().sort((a, b) => b.hash - a.hash).slice(0, 8)).name} claimed ${m.name}. ${supplyLeft(s, m.id)} left this season.`);
    }
  }
}

function stepDrops(s: State, dt: number) {
  const k = SEASONS[s.kind].events;
  if (s.drop) {
    const pace = 0.055 / k;
    if (s.drop.left > 0 && chance(s, pace, dt)) {
      s.drop.left--;
      s.minted[s.drop.model] = (s.minted[s.drop.model] ?? 0) + 1;
      s.rivalOwned[s.drop.model] = (s.rivalOwned[s.drop.model] ?? 0) + 1;
    }
    if (s.drop.left <= 0 || s.drop.until <= s.t) {
      log(s, `The ${MODEL[s.drop.model].name} drop is over.`);
      s.drop = null;
    }
  } else if (s.t >= s.nextDrop) {
    const models = MODELS.filter((m) => m.tier === "overclocked" && supplyLeft(s, m.id) > 0);
    s.nextDrop = s.t + range(s, 400, 660) * Math.sqrt(k);
    if (models.length) {
      const m = pick(s, models);
      const left = Math.min(supplyLeft(s, m.id), Math.max(2, Math.round((4 * s.players) / 100)));
      s.drop = { model: m.id, left, until: s.t + (s.region === "neon" ? 160 : 90) * k };
      log(s, `Store drop: ${left} ${m.name} on sale for a short time.`, "good");
    }
  }
}

/* ---------- main step ---------- */

export const HALVING_POINTS = [0.25, 0.5, 0.75];
export const nextHalving = (s: State): number | null => {
  const p = HALVING_POINTS[s.halvings];
  return p === undefined ? null : p * s.length - s.t;
};

export function sellBlots(s: State): number {
  const got = s.blots * s.price;
  s.cash += got;
  s.blots = 0;
  return got;
}

/** Advance the season by `dt` simulated seconds. `live` is false while catching up on time away. */
export function step(s: State, dt: number, live = true) {
  if (s.ended) return;
  dt = Math.min(dt, s.length - s.t);
  s.t += dt;
  const k = SEASONS[s.kind].events, loc = LOCATION[s.location], region = REGION[s.region];

  // Price: a slow trend that climbs with adoption and after each halving, noise around it, and event shocks that fade.
  const since = s.halvings ? s.t / s.length - HALVING_POINTS[s.halvings - 1] : 0;
  const adoption = Math.pow(s.rivals.reduce((a, r) => a + r.hash, 0) / Math.max(1, s.rivals.length * 10), 0.35);
  const trend = START_PRICE * adoption * Math.pow(1.7, Math.max(0, s.halvings - 1) + (s.halvings ? Math.min(1, since * 7) : 0));
  s.drift += -s.drift * 0.0025 * dt + gauss(s) * 0.0085 * Math.sqrt(Math.min(dt, 10));
  s.shock *= Math.exp(-dt / (150 * k));
  s.price = Math.max(0.5, trend * Math.exp(clamp(s.drift, -0.55, 0.55) + s.shock));
  s.acc.sample += dt;
  if (s.acc.sample >= 5 * k) {
    s.acc.sample = 0;
    s.history.push(+s.price.toFixed(3));
    if (s.history.length > 90) s.history.shift();
  }

  // Halvings
  if (s.halvings < HALVING_POINTS.length && s.t >= HALVING_POINTS[s.halvings] * s.length) {
    s.halvings++;
    s.active.push({ type: "halving", until: s.t + 45 * k });
    log(s, `Halving day: block rewards drop to ${reward(s).toFixed(2)} blots a second for the whole network.`, "bad");
  }

  // Timed state
  if (s.outage && s.outage.until <= s.t) { log(s, `Power is back after: ${s.outage.reason.toLowerCase()}.`); s.outage = null; }
  for (const e of s.active) if (e.until <= s.t && e.type === "heatwave") finishHeatwave(s);
  s.active = s.active.filter((e) => e.until > s.t);
  if (s.choice && s.choice.until <= s.t) expireChoice(s);
  if (s.inky && s.inky.until <= s.t) {
    if (s.inky.legendary) log(s, "Inky left with a Legendary crate. Watch for the next visit.", "bad");
    s.inky = null;
  }
  for (const d of [...s.deliveries]) if (d.eta <= s.t) receive(s, d);

  // Rigs
  const amb = ambient(s);
  let hash = 0, watts = 0;
  for (const r of s.rigs) {
    const x = rigStats(s, r, amb);
    hash += x.hash;
    watts += x.watts;
    r.temp += ((x.running ? x.target : amb) - r.temp) * (1 - Math.exp(-dt / (12 * Math.sqrt(k))));
    if (r.downUntil && r.downUntil <= s.t) { r.downUntil = 0; r.downReason = ""; }
    if (!x.running) continue;
    const mode = MODES[r.mode];
    const heatWear = clamp((r.temp - 30) / 40, 0.5, 1.6) * (r.temp > HOT ? 2.2 : 1);
    const w = mode.wear * region.wear * (hasEvent(s, "sandstorm") ? 3 : 1) * dt * 100;
    const wear = (p: Part | null, m: number) => {
      if (!p || p.cond <= 0) return;
      p.cond = Math.max(0, p.cond - (w * m) / TIERS[MODEL[p.model].tier].life);
      if (p.cond === 0) log(s, `${MODEL[p.model].name} in ${r.name} wore out. Swap it or scrap it.`, "bad");
    };
    wear(r.gpu, heatWear);
    wear(r.cooler, 1.1);
    wear(r.psu, x.overloaded ? 6 : 0.7);
    if (r.temp > FRY && r.gpu && chance(s, 0.011 / k, dt)) {
      r.gpu.cond = Math.max(0, r.gpu.cond - range(s, 25, 45));
      r.gpu.max = Math.max(r.gpu.cond, r.gpu.max - 15);
      r.downUntil = s.t + 40 * k;
      r.downReason = "Fried: cooling down";
      if (r.mode === "oc") r.mode = "normal";
      log(s, `${r.name} fried itself at ${Math.round(r.temp)}°C. The miner took heavy damage.`, "bad");
    } else if (x.overloaded && chance(s, 0.006 / k, dt)) {
      r.downUntil = s.t + 25 * k;
      r.downReason = "Power supply tripped";
      log(s, `${r.name} tripped its power supply. Fit a bigger one.`, "bad");
    }
    if (s.autoService) for (const p of rigParts(r)) if (p.cond > 0 && p.cond < 38 && canRepair(p)) repair(s, p, 1.25);
  }

  // Income and power
  const net = Math.max(1, hash + s.rivals.reduce((a, r) => a + r.hash, 0));
  const coins = ((reward(s) * hash) / net) * dt;
  s.minedTotal += coins;
  if (s.autoSell) s.cash += coins * s.price; else s.blots += coins;
  const bill = watts * WATT_PRICE * powerRate(s) * dt;
  if (s.cash >= bill) s.cash -= bill;
  else if (s.blots > 0) { sellBlots(s); s.cash = Math.max(0, s.cash - bill); log(s, "Sold your held blots to cover the power bill."); }
  else {
    s.cash = 0;
    if (!s.outage && coins * s.price < bill) {
      s.outage = { reason: "Power bill unpaid", until: s.t + 45 * k, type: "gridfail" };
      for (const r of s.rigs) r.mode = "eco";
      log(s, "You ran out of cash for power. Every rig is off for a moment and set to Eco.", "bad");
    }
  }

  // Breaker
  if (!s.outage && watts > loc.breaker && chance(s, (0.03 * (watts / loc.breaker)) / k, dt)) {
    s.outage = { reason: "Breaker tripped", until: s.t + 90 * k, type: "breaker" };
    log(s, `The breaker tripped at ${(watts / 1000).toFixed(1)} kW. Limit here is ${(loc.breaker / 1000).toFixed(1)} kW.`, "bad");
  }

  // Rent
  if (s.t >= s.rentDue) {
    s.rentDue += RENT_PERIOD;
    const due = rentAmount(s) + s.arrears;
    if (due > 0) {
      if (s.cash < due && s.blots > 0) sellBlots(s);
      if (s.cash >= due) {
        s.cash -= due; s.arrears = 0; s.missed = 0;
        if (live) log(s, `Paid ${money(due)} for five days of ${loc.owned ? "upkeep" : "rent"}.`);
      } else {
        s.missed++;
        s.arrears = due * 1.1;
        if (s.missed >= 3) evict(s);
        else log(s, `Missed ${loc.owned ? "upkeep" : "rent"}. You owe ${money(s.arrears)}. ${3 - s.missed} more and you are out.`, "bad");
      }
    }
  }

  // Shared world
  s.acc.rivals += dt;
  if (s.acc.rivals >= 10) { stepRivals(s, s.acc.rivals, net); s.acc.rivals = 0; }
  s.acc.market += dt;
  if (s.acc.market >= 2) { stepMarket(s, s.acc.market); stepDrops(s, s.acc.market); s.acc.market = 0; checkGoals(s, totals(s)); }
  if (s.t >= s.nextEvent) {
    s.nextEvent = s.t + (live ? range(s, 95, 175) : range(s, 700, 1300)) * k;
    triggerEvent(s, live);
  }
  // Two mid-season visits carry a Legendary crate.
  const due = [0.45, 0.8][s.legendaryDrops];
  if (due !== undefined && s.t >= due * s.length && !s.inky) {
    s.legendaryDrops++;
    s.inky = { until: s.t + 90 * k, x: rnd(s), legendary: true };
    log(s, "Inky is here with a Legendary crate. Select Inky in the scene to claim it.", "good");
  }

  if (s.t >= s.length - 1e-6) {
    s.ended = true;
    sellBlots(s);
    s.choice = null; s.drop = null; s.inky = null;
    log(s, `Season ${s.season} is over. You finished number ${rank(s)} of ${s.players}.`, "good");
  }
}

function evict(s: State) {
  const here = LOCATIONS.findIndex((l) => l.id === s.location);
  const deposit = LOCATION[s.location].deposit;
  s.cash += Math.max(0, deposit - s.arrears);
  s.arrears = 0; s.missed = 0;
  relocate(s, here > 1 ? "garage" : "bedroom", "hometown");
  s.rentDue = s.t + RENT_PERIOD;
  log(s, `Evicted after three missed payments. You are back in the ${LOCATION[s.location].name.toLowerCase()}, with extra rigs in storage.`, "bad");
}

/** Move everything; rigs that do not fit are taken apart into storage. */
export function relocate(s: State, id: State["location"], region: State["region"]) {
  s.location = id;
  s.region = region;
  s.movedAt = s.t;
  s.outage = null;
  s.insured = false;
  const slots = LOCATION[id].slots;
  s.rigs.sort((a, b) => a.slot - b.slot);
  for (const r of s.rigs.slice(slots)) s.parts.push(...rigParts(r));
  s.rigs = s.rigs.slice(0, slots);
  s.rigs.forEach((r, i) => (r.slot = i));
}

export function freeSlot(s: State): number {
  const used = new Set(s.rigs.map((r) => r.slot));
  for (let i = 0; i < LOCATION[s.location].slots; i++) if (!used.has(i)) return i;
  return -1;
}
export function buildRig(s: State, parts: Part[], slot = freeSlot(s)): Rig | null {
  if (slot < 0) return null;
  const by = (k: string) => parts.find((p) => MODEL[p.model].slot === k) ?? null;
  const r: Rig = {
    id: s.nextId++, slot, name: `Rig ${slot + 1}`, gpu: by("gpu"), cooler: by("cooler"), psu: by("psu"),
    mode: "normal", on: true, temp: ambient(s), downUntil: 0, downReason: "",
  };
  s.rigs.push(r);
  return r;
}
export function receive(s: State, d: { id: number; parts: Part[]; kit: boolean }) {
  s.deliveries = s.deliveries.filter((x) => x.id !== d.id);
  if (d.kit && freeSlot(s) >= 0) buildRig(s, d.parts);
  else s.parts.push(...d.parts);
  if ("eta" in d) log(s, `Delivery arrived: ${d.kit ? "a new rig" : MODEL[d.parts[0].model].name}.`, "good");
}
