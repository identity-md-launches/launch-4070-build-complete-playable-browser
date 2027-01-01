import { ARRAYS, DAY, KWH, LOCATION, MODEL, PROTECTION, QUARTERS, REGION, SEASONS, SUNSET, WATT_PRICE } from "./data.ts";
import { controllerOf, dayPhase, fairValue, hasEvent, isNight, log, powerRate, range, rigStats, rnd, storePrice } from "./sim.ts";
import { triggerEvent } from "./events.ts";
import type { ArrayKind, EventType, Part, ProtectId, RegionId, Sky, SolarArray, State } from "./types.ts";

/* ---------- sun and sky ---------- */

export const quarter = (s: State) => Math.min(3, Math.floor((s.t / s.length) * 4));
export const quarterName = (s: State) => QUARTERS[quarter(s)];
/** 0 at night, a quick rise, full output around midday. */
export const sunCurve = (phase: number) => (phase < SUNSET ? Math.min(1, 1.6 * Math.sin((Math.PI * phase) / SUNSET)) : 0);
const yearFactor = (region: RegionId, q: number) => [1, 1.1, 0.95 - (1 - REGION[region].winter) * 0.4, REGION[region].winter][q];
const SKY_COVER: Record<Sky, number> = { sunny: 0, cloudy: 0.5, storm: 1 };
const SKY_SECONDS: Record<Sky, [number, number]> = { sunny: [60, 160], cloudy: [40, 100], storm: [30, 60] };
export const SKY_NAME: Record<Sky, string> = { sunny: "Sunny", cloudy: "Cloudy", storm: "Storm" };

/** Where the leading cloud is on its way across the site, 0 to 1. At 0.5 it is right above the panels. The scene uses the same number. */
export const cloudPhase = (s: State) => (s.t / (18 * SEASONS[s.kind].pace)) % 1;
/** Share of sunlight that gets through: 1 when sunny, about 0.5 when cloudy, about 0 in a storm. */
export function skyFactor(s: State): number {
  const c = s.sky.cover, patchy = Math.max(0, 1 - Math.abs(c - 0.5) * 2);
  const pass = 0.5 - 0.5 * Math.cos(cloudPhase(s) * 2 * Math.PI);
  return Math.max(0, Math.min(1, 1 - c + patchy * 0.2 * (1 - 2 * pass)));
}
export const skyLabel = (s: State) => (isNight(s) ? (s.sky.type === "sunny" ? "Clear night" : s.sky.type === "cloudy" ? "Cloudy night" : "Stormy night") : SKY_NAME[s.sky.type]);

/** Long-run share of sunlight that gets through the clouds in a region. */
export function averageSky(region: RegionId): number {
  let time = 0, light = 0;
  for (const k of ["sunny", "cloudy", "storm"] as Sky[]) { const t = (REGION[region].sky[k] * (SKY_SECONDS[k][0] + SKY_SECONDS[k][1])) / 2; time += t; light += t * (1 - SKY_COVER[k]); }
  return light / time;
}
const averageSun = (() => { let a = 0; for (let i = 0; i < 400; i++) a += sunCurve((i + 0.5) / 400); return a / 400; })();

/** About this many storms do real damage in a season, however long it is. */
const STRIKES = 12;
function strike(s: State, live: boolean) {
  const w = REGION[s.region].sky, region = s.region;
  const mean = (w.sunny * 110 + w.cloudy * 70 + w.storm * 45) / (w.sunny + w.cloudy + w.storm);
  const storms = (s.length / (mean * SEASONS[s.kind].events)) * (w.storm / (w.sunny + w.cloudy + w.storm));
  if (rnd(s) > Math.min(0.6, STRIKES / storms) || s.t < 300) return;
  const list: [EventType, number][] = [["hail", s.solar.arrays.length ? 4 : 1], ["lightning", 3], ["flood", s.location === "bedroom" ? 0 : region === "hydro" ? 4 : 1.5]];
  let roll = rnd(s) * list.reduce((a, [, x]) => a + x, 0), type: EventType = "hail";
  for (const [t, x] of list) { roll -= x; if (roll <= 0 && x > 0) { type = t; break; } }
  triggerEvent(s, live, type);
}
export function setSky(s: State, type: Sky, secs?: number) {
  const [a, b] = SKY_SECONDS[type];
  s.sky.type = type;
  s.sky.until = s.t + (secs ?? range(s, a, b)) * SEASONS[s.kind].events;
}
export function stepSky(s: State, dt: number, live: boolean) {
  const k = SEASONS[s.kind].events;
  if (s.sky.until <= s.t) {
    const w = REGION[s.region].sky;
    let roll = rnd(s) * (w.sunny + w.cloudy + w.storm), next: Sky = "sunny";
    for (const t of ["sunny", "cloudy", "storm"] as Sky[]) { roll -= w[t]; if (roll <= 0) { next = t; break; } }
    setSky(s, next);
    if (next === "storm") strike(s, live);
  }
  s.sky.cover += (SKY_COVER[s.sky.type] - s.sky.cover) * (1 - Math.exp(-dt / (5 * Math.sqrt(k))));
  const robot = s.protect.robot !== undefined, tilt = s.protect.tilt !== undefined, dust = (REGION[s.region].id === "desert" ? 1 : 0.25) * (dt / (s.length * 0.25)) * 0.3;
  for (const a of s.solar.arrays) {
    a.dirt = Math.min(0.9, a.dirt + dust);
    if (robot) { a.dirt = Math.max(0, a.dirt - dt / (60 * k)); a.snow = Math.max(0, a.snow - dt / (60 * k)); }
    if (tilt) a.snow = Math.max(0, a.snow - dt / (30 * k));
    a.cond = Math.max(0, a.cond - (dt / s.length) * 12);
  }
}

/* ---------- power flow ---------- */

export const covered = (a: SolarArray) => Math.min(0.95, Math.max(a.dirt, a.snow));
const siteFactor = (s: State) => (hasEvent(s, "heatwave") ? 0.75 : 1) * (s.protect.tilt !== undefined ? 1.05 : 1);
/** Panel output before the inverter, in watts. */
export function panelWatts(s: State): number {
  const light = sunCurve(dayPhase(s)) * skyFactor(s) * REGION[s.region].sun * yearFactor(s.region, quarter(s)) * siteFactor(s);
  return light > 0 ? s.solar.arrays.reduce((a, x) => a + ARRAYS[x.kind].peak * (x.cond / 100) * (1 - covered(x)), 0) * light : 0;
}
const live = (p: Part) => p.cond > 0;
export const inverterCap = (list: Part[]) => list.filter(live).reduce((a, p) => a + MODEL[p.model].cap!, 0);
/** Send panel power through the inverters, the most efficient first. */
function invert(list: Part[], dc: number): number {
  let left = dc, out = 0;
  for (const p of list.filter(live).sort((a, b) => MODEL[b.model].eff! - MODEL[a.model].eff!)) { const use = Math.min(left, MODEL[p.model].cap!); out += use * MODEL[p.model].eff!; left -= use; }
  return out;
}
/** Usable storage in watt-seconds. Worn batteries hold less. */
export const batteryCap = (list: Part[]) => list.reduce((a, p) => a + (p.cond > 0 ? MODEL[p.model].kwh! * KWH * (0.4 + (0.6 * p.cond) / 100) : 0), 0);
const CHARGE_LOSS = 0.92;

export interface Flow { load: number; solar: number; used: number; charge: number; discharge: number; grid: number; sold: number; wasted: number; stored: number; capacity: number; share: number }
/** Split the load between solar, battery and grid over the next `dt` seconds. Batteries save their charge for the night. */
export function split(load: number, solar: number, stored: number, capacity: number, sells: boolean, dt: number, night: boolean): Flow {
  const used = Math.min(load, solar), extra = solar - used, short = load - used;
  const charge = Math.min(extra, Math.max(0, capacity - stored) / CHARGE_LOSS / dt), discharge = night ? Math.min(short, stored / dt) : 0, rest = extra - charge;
  return { load, solar, used, charge, discharge, grid: short - discharge, sold: sells ? rest : 0, wasted: sells ? 0 : rest, stored, capacity, share: load > 0 ? (used + discharge) / load : 0 };
}
export function powerFlow(s: State, load: number, dt = 1): Flow {
  const capacity = batteryCap(s.solar.batteries);
  return split(load, invert(s.solar.inverters, panelWatts(s)), Math.min(s.solar.stored, capacity), capacity, REGION[s.region].sell > 0, dt, isNight(s));
}
/** What the grid charges by day before temporary deals. Panels are priced against it. */
const dayRate = (s: State) => LOCATION[s.location].power * REGION[s.region].power;
/** Dollars per watt-second for surplus solar. */
export const sellRate = (s: State) => WATT_PRICE * dayRate(s) * REGION[s.region].sell;

/** Move charge, wear the equipment and return the net cost of power for `dt` seconds. */
export function stepPower(s: State, load: number, dt: number): number {
  const f = powerFlow(s, load, dt), so = s.solar, rate = WATT_PRICE * powerRate(s);
  if (so.arrays.length || so.batteries.length) {
    so.stored = Math.max(0, Math.min(f.capacity, f.stored + (f.charge * CHARGE_LOSS - f.discharge) * dt));
    const income = f.sold * sellRate(s) * dt;
    so.sold += income;
    so.saved += (f.used + f.discharge) * rate * dt;
    if (f.solar > 0) for (const p of so.inverters) wearOut(s, p, (dt / lifeOf(p)) * 70, "The inverter");
    // One full charge and discharge ages a battery by a day of its life, used or not by a little
    const cycled = f.capacity ? ((f.charge + f.discharge) * dt) / (2 * f.capacity) : 0;
    for (const p of so.batteries) wearOut(s, p, ((cycled * DAY * 1.3 + dt * 0.1) / lifeOf(p)) * 100, "The battery");
    return f.grid * rate * dt - income;
  }
  return f.grid * rate * dt;
}
const LIFE = { rusty: 5, stock: 11, overclocked: 9, rare: 18, legendary: 40 };
const lifeOf = (p: Part) => LIFE[MODEL[p.model].tier] * 3600;
function wearOut(s: State, p: Part, by: number, what: string) {
  if (p.cond <= 0) return;
  p.cond = Math.max(0, p.cond - by);
  if (p.cond === 0) log(s, `${what} ${MODEL[p.model].name} wore out. Repair or replace it under Power.`, "bad");
}

/* ---------- prices and payback ---------- */

/** Local installers charge what the power is worth here, so an average site pays itself back in the same share of any season. */
export function arrayPrice(s: State, kind: ArrayKind): number {
  const a = ARRAYS[kind], home = averageSky("hometown") * ((1 + 1.1 + 0.85 + 0.75) / 4);
  return Math.max(3, Math.round(a.peak * averageSun * home * 0.88 * WATT_PRICE * dayRate(s) * s.length * a.payback));
}
export const countArrays = (s: State, kind: ArrayKind) => s.solar.arrays.filter((a) => a.kind === kind).length;
export const roomFor = (s: State, kind: ArrayKind) => LOCATION[s.location].solar[kind] - countArrays(s, kind);
/** Fill the roof and include an inverter if there is none. */
export function roofKit(s: State): { panels: number; inverter: boolean; price: number } | null {
  const panels = roomFor(s, "roof");
  if (panels <= 0) return null;
  const inverter = !s.solar.inverters.some(live), fee = storePrice(s, "invscrap");
  return { panels, inverter, price: Math.max(inverter ? Math.round(fee * 1.3) : 3, panels * arrayPrice(s, "roof") - (inverter ? 0 : fee)) };
}
export const protectPrice = (s: State, id: ProtectId): number => {
  const p = PROTECTION.find((x) => x.id === id)!;
  if (p.price) return p.price[s.location];
  const room = LOCATION[s.location].solar;
  return Math.max(4, Math.round((p.share ?? 0) * (room.roof * arrayPrice(s, "roof") + room.row * arrayPrice(s, "row") + countArrays(s, "field") * arrayPrice(s, "field") * 0.6)));
};
export const arrayValue = (a: SolarArray) => a.paid * (a.kind === "field" ? 0.4 + (0.35 * a.cond) / 100 : (0.7 * a.cond) / 100);
/** What a buyer pays for panels and protection left behind in a move. Inverters and batteries come along. */
export const siteValue = (s: State) => Math.round(s.solar.arrays.reduce((a, x) => a + arrayValue(x), 0) + Object.values(s.protect).reduce((a, x) => a + x * 0.5, 0));

/** Expected gain in dollars per second from a solar setup: average weather for the rest of the season, clean and undamaged panels, today's rigs. */
export function solarGain(s: State, arrays: { kind: ArrayKind; cond: number }[], inverters: Part[], batteries: Part[]): number {
  const t = s.t / s.length, steps = 8;
  let year = 0;
  for (let i = 0; i < steps; i++) year += yearFactor(s.region, Math.min(3, Math.floor((t + ((1 - t) * (i + 0.5)) / steps) * 4))) / steps;
  const light = REGION[s.region].sun * averageSky(s.region) * year * (s.protect.tilt !== undefined ? 1.05 : 1);
  const peak = arrays.reduce((a, x) => a + (ARRAYS[x.kind].peak * x.cond) / 100, 0), load = plannedLoad(s), capacity = batteryCap(batteries);
  const day = WATT_PRICE * dayRate(s), night = WATT_PRICE * LOCATION[s.location].power * REGION[s.region].night, n = 60, dt = DAY / n;
  let stored = 0, gain = 0;
  for (let i = 0; i < n * 2; i++) {
    const phase = ((i + 0.5) / n) % 1, f = split(load, invert(inverters, peak * light * sunCurve(phase)), stored, capacity, REGION[s.region].sell > 0, dt, phase > SUNSET);
    stored += (f.charge * CHARGE_LOSS - f.discharge) * dt;
    if (i >= n) gain += ((f.used + f.discharge) * (phase > SUNSET ? night : day) + f.sold * sellRate(s)) * dt;
  }
  return gain / DAY;
}
/** Watts the rigs draw when everything that is switched on runs. */
export function plannedLoad(s: State): number {
  const calm = { ...s, outage: null };
  return s.rigs.reduce((a, r) => a + (r.gpu && r.psu && controllerOf(s, r) ? rigStats(calm, { ...r, downUntil: 0 }).watts : 0), 0);
}
export interface Payback { cost: number; gain: number; seconds: number; season: number; inverter: string | null }
const ghost = (model: string): Part => ({ id: -1, model, cond: 100, max: 100 });
/** Cost and time to pay back `count` more arrays. Adds the cheapest inverter that fits when the connected ones are too small. */
export function arrayPayback(s: State, kind: ArrayKind, count: number, price?: number): Payback {
  const now = s.solar, more = [...now.arrays, ...Array.from({ length: count }, () => ({ kind, cond: 100 }))];
  const peak = more.reduce((a, x) => a + ARRAYS[x.kind].peak, 0) * Math.max(1, REGION[s.region].sun * 0.9);
  const kit = price !== undefined;
  const need = kit ? (now.inverters.some(live) ? null : "invscrap") : inverterCap(now.inverters) >= peak * 0.85 ? null : ["invscrap", "inv5", "inv20"].find((m) => MODEL[m].cap! + inverterCap(now.inverters) >= peak * 0.85) ?? "inv20";
  const cost = (price ?? arrayPrice(s, kind) * count) + (need && !kit ? storePrice(s, need) : 0);
  const gain = solarGain(s, more, need ? [...now.inverters, ghost(need)] : now.inverters, now.batteries) - solarGain(s, now.arrays, now.inverters, now.batteries);
  return { cost, gain, seconds: gain > 0 ? cost / gain : Infinity, season: gain > 0 ? cost / gain / s.length : Infinity, inverter: kit ? null : need };
}
export const batteryGain = (s: State, model: string) => {
  const { arrays, inverters, batteries } = s.solar;
  return solarGain(s, arrays, inverters, [...batteries, ghost(model)]) - solarGain(s, arrays, inverters, batteries);
};

/* ---------- weather damage ---------- */

const gearValue = (s: State) =>
  s.solar.arrays.reduce((a, x) => a + arrayValue(x), 0) +
  [...s.solar.inverters, ...s.solar.batteries, ...s.controllers.map((c) => c.part), ...s.rigs.flatMap((r) => [r.gpu, r.cooler, r.psu].filter((p): p is Part => !!p))].reduce((a, p) => a + fairValue(s, p), 0);
/** Run some damage and, if insured, pay out 80% of the value lost. Returns a sentence for the log. */
export function withInsurance(s: State, damage: () => void): string {
  const before = gearValue(s);
  damage();
  const lost = Math.max(0, before - gearValue(s)), paid = Math.round(lost * 0.8);
  if (!s.insured || paid < 1) return "";
  s.cash += paid;
  return ` Insurance paid $${paid.toLocaleString("en-US")}.`;
}
