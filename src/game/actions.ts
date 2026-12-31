import { FRY, HOT, KITS, LOCATION, LOCATIONS, MODEL, MODELS, MODES, RECIPES, REGION, RENT_PERIOD, SEASONS, TIERS } from "./data.ts";
import {
  buildRig, canRepair, freeSlot, hasEvent, isStranded, kitPrice, log, makePart, mint, money, ownedParts, partsValue, receive, relocate, repair, repairCost,
  rigParts, sellBlots, storePrice, supplyLeft,
} from "./sim.ts";
import type { LocationId, Mode, Part, RegionId, Rig, Slot, State, Tier } from "./types.ts";

/** Every action returns null when it worked, or one sentence saying how to fix the problem. */
export type Result = string | null;

const short = (s: State, cost: number): Result => (s.cash < cost ? `You need ${money(cost - s.cash)} more.` : null);
export const findRig = (s: State, id: number) => s.rigs.find((r) => r.id === id);

export function walletLimit(s: State, model: string, extra = 0): Result {
  const limit = TIERS[MODEL[model].tier].wallet;
  if (limit === null) return null;
  const have = ownedParts(s).filter((p) => p.model === model).length + extra;
  return have >= limit ? `Limit reached: ${limit} ${MODEL[model].name} per miner.` : null;
}

const deliver = (s: State, parts: Part[], kit: boolean) => {
  const wait = REGION[s.region].shipping + (hasEvent(s, "blizzard") ? 120 : 0);
  if (wait) s.deliveries.push({ id: s.nextId++, parts, kit, eta: s.t + wait * SEASONS[s.kind].events });
  else receive(s, { id: -1, parts, kit });
};

/** Buy a new part. When `rigId` is given and shipping is instant, it is fitted right away. */
export function buyPart(s: State, model: string, rigId?: number): Result {
  const m = MODEL[model];
  const drop = m.tier === "overclocked" && s.drop?.model === model ? s.drop : null;
  if (m.tier === "overclocked" && !drop) return `${m.name} is only sold during a timed drop.`;
  if (m.tier === "rare" || m.tier === "legendary") return `${m.name} is never sold in the store.`;
  if (supplyLeft(s, model) <= 0) return `${m.name} is sold out. Check the market.`;
  const err = walletLimit(s, model) ?? short(s, storePrice(s, model));
  if (err) return err;
  s.cash -= storePrice(s, model);
  if (drop) { drop.left--; if (drop.left <= 0) s.drop = null; }
  const part = mint(s, model);
  deliver(s, [part], false);
  if (rigId !== undefined && s.parts.includes(part)) return fitPart(s, rigId, part.id);
  return null;
}

export function buyKit(s: State, id: string): Result {
  const kit = KITS.find((k) => k.id === id)!;
  const pending = s.deliveries.filter((d) => d.kit).length;
  if (s.rigs.length + pending >= LOCATION[s.location].slots) return "No free slot here. Move to a bigger place or sell a rig.";
  const out = kit.parts.find((p) => supplyLeft(s, p) <= 0);
  if (out) return `${MODEL[out].name} is sold out. Build this rig from market parts.`;
  const price = kitPrice(s, kit), err = short(s, price);
  if (err) return err;
  s.cash -= price;
  deliver(s, kit.parts.map((p) => mint(s, p)), true);
  return null;
}

export function fitPart(s: State, rigId: number, partId: number): Result {
  const r = findRig(s, rigId), p = s.parts.find((x) => x.id === partId);
  if (!r || !p) return "That part is no longer in storage.";
  const slot = MODEL[p.model].slot, old = r[slot];
  s.parts = s.parts.filter((x) => x !== p);
  if (old) s.parts.push(old);
  r[slot] = p;
  return null;
}
export function removePart(s: State, rigId: number, slot: Slot): Result {
  const r = findRig(s, rigId);
  if (!r || !r[slot]) return "Nothing is fitted there.";
  s.parts.push(r[slot]!);
  r[slot] = null;
  if (!rigParts(r).length) s.rigs = s.rigs.filter((x) => x !== r);
  return null;
}
/** Build a rig from the best stored part of each kind. */
export function assemble(s: State): Result {
  if (freeSlot(s) < 0) return "No free slot here. Move to a bigger place or sell a rig.";
  const best = (slot: Slot) => s.parts.filter((p) => MODEL[p.model].slot === slot && p.cond > 0).sort((a, b) => MODEL[b.model].price - MODEL[a.model].price)[0];
  const parts = [best("gpu"), best("cooler"), best("psu")];
  if (!parts[0] || !parts[2]) return "You need a stored miner and a stored power supply.";
  const use = parts.filter(Boolean) as Part[];
  s.parts = s.parts.filter((p) => !use.includes(p));
  buildRig(s, use);
  return null;
}

export function setMode(s: State, id: number, mode: Mode): Result {
  const r = findRig(s, id);
  if (r) r.mode = mode;
  return null;
}
export function setAllModes(s: State, mode: Mode): Result {
  for (const r of s.rigs) r.mode = mode;
  log(s, `Every rig set to ${MODES[mode].label}.`);
  return null;
}
export function togglePower(s: State, id: number): Result {
  const r = findRig(s, id);
  if (r) r.on = !r.on;
  return null;
}
export const serviceCost = (s: State, parts: Part[]) => parts.filter(canRepair).reduce((a, p) => a + repairCost(s, p), 0);
export function service(s: State, parts: Part[]): Result {
  const list = parts.filter(canRepair);
  if (!list.length) return "Nothing here can be repaired further.";
  const err = short(s, serviceCost(s, list));
  if (err) return err;
  for (const p of list) repair(s, p);
  return null;
}

/* ---------- market ---------- */

export function buyListing(s: State, id: number): Result {
  const l = s.listings.find((x) => x.id === id && !x.mine);
  if (!l) return "Someone else bought it first.";
  for (const p of l.parts) { const e = walletLimit(s, p.model); if (e) return e; }
  const err = short(s, l.price);
  if (err) return err;
  s.cash -= l.price;
  s.feeBurned += l.price * 0.05;
  s.listings = s.listings.filter((x) => x !== l);
  s.parts.push(...l.parts);
  log(s, `Bought a used ${l.title} for ${money(l.price)}.`);
  return null;
}
export function listParts(s: State, parts: Part[], title: string, price: number): Result {
  if (!Number.isFinite(price) || price < 1) return "Enter a price of at least $1.";
  if (s.listings.filter((l) => l.mine).length >= 12) return "You can have 12 listings at once. Cancel one first.";
  s.listings.push({ id: s.nextId++, seller: "You", mine: true, parts, title, price: Math.round(price), until: Infinity });
  return null;
}
export function sellPart(s: State, partId: number, price: number): Result {
  const p = s.parts.find((x) => x.id === partId);
  if (!p) return "That part is no longer in storage.";
  const err = listParts(s, [p], MODEL[p.model].name, price);
  if (!err) s.parts = s.parts.filter((x) => x !== p);
  return err;
}
export function sellRig(s: State, rigId: number, price: number): Result {
  const r = findRig(s, rigId);
  if (!r) return "That rig is already gone.";
  const err = listParts(s, rigParts(r), r.name, price);
  if (!err) s.rigs = s.rigs.filter((x) => x !== r);
  return err;
}
export function cancelListing(s: State, id: number): Result {
  const l = s.listings.find((x) => x.id === id && x.mine);
  if (!l) return "That listing already sold.";
  s.listings = s.listings.filter((x) => x !== l);
  if (l.parts.length > 1 && freeSlot(s) >= 0) { const r = buildRig(s, l.parts); if (r) r.name = l.title; }
  else s.parts.push(...l.parts);
  return null;
}
export const suggestedPrice = (s: State, parts: Part[]) => partsValue(s, parts);

/* ---------- workshop ---------- */

export const scrapYield = (p: Part) => Math.max(1, Math.round(TIERS[MODEL[p.model].tier].scrap * (0.5 + p.cond / 200)));
export function scrapPart(s: State, partId: number): Result {
  const p = s.parts.find((x) => x.id === partId);
  if (!p) return "That part is no longer in storage.";
  s.parts = s.parts.filter((x) => x !== p);
  s.scrap += scrapYield(p);
  return null;
}
export const craftInputs = (s: State, tier: Tier) => s.parts.filter((p) => MODEL[p.model].tier === tier);
export function craft(s: State, model: string): Result {
  const tier = MODEL[model].tier as keyof typeof RECIPES, recipe = RECIPES[tier];
  if (!recipe) return `${MODEL[model].name} cannot be crafted.`;
  if (supplyLeft(s, model) <= 0) return `Every ${MODEL[model].name} is already claimed this season.`;
  const limit = walletLimit(s, model);
  if (limit) return limit;
  if (s.scrap < recipe.scrap) return `You need ${recipe.scrap - s.scrap} more scrap.`;
  if (recipe.need) {
    const have = craftInputs(s, recipe.need).sort((a, b) => a.cond - b.cond);
    if (have.length < recipe.count) return `Put ${recipe.count - have.length} more ${TIERS[recipe.need].label} part${recipe.count - have.length > 1 ? "s" : ""} in storage.`;
    const used = have.slice(0, recipe.count);
    s.parts = s.parts.filter((p) => !used.includes(p));
  }
  s.scrap -= recipe.scrap;
  s.parts.push(tier === "rusty" ? makePart(s, model, 70) : mint(s, model));
  log(s, `Crafted ${MODEL[model].name}. It is in storage.`, "good");
  return null;
}
export const craftable = MODELS.filter((m) => m.tier === "rusty" || m.tier === "rare" || m.tier === "legendary");

/* ---------- place ---------- */

export const leaseLeft = (s: State) => Math.max(0, s.movedAt + LOCATION[s.location].lease - s.t);
export const breakFee = (s: State) => (leaseLeft(s) > 0 ? Math.round(LOCATION[s.location].rent * 2) : 0);
export function moveCost(s: State, id: LocationId, region: RegionId): number {
  const from = LOCATION[s.location], to = LOCATION[id];
  if (id === s.location) return region === s.region ? 0 : Math.round(250 + to.setup * 0.12) + breakFee(s);
  const refund = from.owned ? from.setup * 0.85 : from.deposit;
  return Math.round(to.setup + to.deposit + breakFee(s) - refund);
}
export function move(s: State, id: LocationId, region: RegionId): Result {
  if (id === "bedroom") region = "hometown";
  if (id === s.location && region === s.region) return "You are already here.";
  if (s.arrears > 0) return `Pay the ${money(s.arrears)} you owe before moving.`;
  const cost = moveCost(s, id, region), err = short(s, cost);
  if (err) return err;
  s.cash -= cost;
  relocate(s, id, region);
  s.rentDue = s.t + RENT_PERIOD;
  log(s, `Moved to: ${LOCATION[id].name}${id === "bedroom" ? "" : `, ${REGION[region].name}`}. ${LOCATION[id].slots} rig slots.`, "good");
  return null;
}
export const nextLocation = (s: State) => LOCATIONS[LOCATIONS.findIndex((l) => l.id === s.location) + 1];
export function resetBreaker(s: State): Result {
  if (s.outage?.type !== "breaker") return "The breaker is not tripped.";
  s.outage = null;
  log(s, "Breaker reset. Lower the load or it will trip again.");
  return null;
}
export function toggleInsurance(s: State): Result { s.insured = !s.insured; return null; }
export function toggleAutoService(s: State): Result { s.autoService = !s.autoService; return null; }
export function toggleAutoSell(s: State): Result { s.autoSell = !s.autoSell; if (s.autoSell) sellBlots(s); return null; }
export function sellAllBlots(s: State): Result {
  if (s.blots <= 0) return "You hold no blots.";
  log(s, `Sold ${s.blots.toFixed(1)} blots for ${money(sellBlots(s))}.`, "good");
  return null;
}
export function handMeDown(s: State): Result {
  if (!isStranded(s)) return "You still have something to work with.";
  if (freeSlot(s) < 0) { s.parts.push(...s.rigs.flatMap(rigParts)); s.rigs = []; }
  const r = buildRig(s, [makePart(s, "rustbucket", 50), makePart(s, "boxfan", 50), makePart(s, "crackly", 55)]);
  if (r) r.name = "Hand-me-down rig";
  log(s, "Family found an old rig in the attic. It is yours.", "good");
  return null;
}
/** What the rig card should warn about first. */
export const heatLabel = (r: Rig) => (r.temp > FRY ? "Critical" : r.temp > HOT ? "Overheating" : r.temp > 78 ? "Warm" : "Cool");
