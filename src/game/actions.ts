import { ARRAYS, FIREWALL_SHARE, FRY, HOT, KITS, LOCATION, LOCATIONS, MODEL, MODELS, MODES, RECIPES, REGION, RENT_PERIOD, SEASONS, SLOT_LABEL, TIERS } from "./data.ts";
import { arrayPrice, arrayValue, protectPrice, roofKit, roomFor, siteValue } from "./power.ts";
import {
  ANY_CONTROLLER, ambient, buildRig, canRepair, capacityOf, controllerOf, freeOn, freeSlot, hasEvent, installController, isProtected, isStranded, kitNeedsController, kitPrice, log,
  makePart, mint, money, openController, ownedParts, partsValue, premium, receive, relocate, repair, repairCost, rigParts, rigStats, rigsOn, sellBlots, storePrice, storedOutage, supplyLeft, uninstallController, SOLAR_LIMIT,
} from "./sim.ts";
import type { RigStats } from "./sim.ts";
import type { ArrayKind, Controller, LocationId, Mode, Part, ProtectId, RegionId, Rig, RigSlot, Slot, State, Tier } from "./types.ts";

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

const deliver = (s: State, parts: Part[], kit: boolean, solar = false) => {
  const wait = REGION[s.region].shipping + (hasEvent(s, "blizzard") ? 120 : 0);
  if (wait) s.deliveries.push({ id: s.nextId++, parts, kit, solar, eta: s.t + wait * SEASONS[s.kind].events });
  else receive(s, { id: -1, parts, kit, solar });
};

/** Buy a new part. When `rigId` is given and shipping is instant, it is fitted right away. */
export function buyPart(s: State, model: string, rigId?: number, solar = false): Result {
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
  deliver(s, [part], false, solar);
  if (rigId !== undefined && s.parts.includes(part)) return fitPart(s, rigId, part.id);
  return null;
}

export function buyKit(s: State, id: string): Result {
  const kit = KITS.find((k) => k.id === id)!;
  const pending = s.deliveries.filter((d) => d.kit).length;
  if (s.rigs.length + pending >= LOCATION[s.location].slots) return "No free slot here. Move to a bigger place or sell a rig.";
  const list = [...kit.parts, ...(kitNeedsController(s) ? [kit.controller] : [])];
  const out = list.find((p) => supplyLeft(s, p) <= 0);
  if (out) return `${MODEL[out].name} is sold out. Build this rig from market parts.`;
  const price = kitPrice(s, kit), err = short(s, price);
  if (err) return err;
  s.cash -= price;
  deliver(s, list.map((p) => mint(s, p)), true);
  return null;
}

export function fitPart(s: State, rigId: number, partId: number): Result {
  const r = findRig(s, rigId), p = s.parts.find((x) => x.id === partId);
  if (!r || !p) return "That part is no longer in storage.";
  const slot = MODEL[p.model].slot;
  if (slot === "inverter" || slot === "battery") return `${MODEL[p.model].name} belongs to your solar setup, not to a rig.`;
  s.parts = s.parts.filter((x) => x !== p);
  if (slot === "controller") {
    // The new controller takes over this rig. One that has nothing left to run goes back to storage.
    const before = controllerOf(s, r);
    r.ctrl = installController(s, p).id;
    if (before && !rigsOn(s, before).length) storeController(s, before.id);
    return null;
  }
  const old = r[slot];
  if (old) s.parts.push(old);
  r[slot] = p;
  return null;
}
export function removePart(s: State, rigId: number, slot: Slot): Result {
  const r = findRig(s, rigId);
  if (slot === "inverter" || slot === "battery") return "Nothing is fitted there.";
  if (slot === "controller") {
    if (!r || !controllerOf(s, r)) return "This rig has no controller.";
    r.ctrl = null;
    return null;
  }
  if (!r || !r[slot]) return "Nothing is fitted there.";
  s.parts.push(r[slot]!);
  r[slot] = null;
  if (!rigParts(r).length) s.rigs = s.rigs.filter((x) => x !== r);
  return null;
}
/* ---------- building from storage ---------- */

/** `ctrl` is `c:<id>` for an installed controller or `p:<id>` for one in storage. */
export interface BuildPick { gpu: number | null; cooler: number | null; psu: number | null; ctrl: string | null }
/** 2: works as it is. 1: a controller that is still down. 0: worn out. */
const usable = (s: State, p: Part) => (p.cond <= 0 ? 0 : storedOutage(s, p) ? 1 : 2);
const rank = (s: State) => (a: Part, b: Part) => usable(s, b) - usable(s, a) || MODEL[b.model].price - MODEL[a.model].price || b.cond - a.cond;
/** Every stored part of one kind, best working part first. */
export const storedFor = (s: State, slot: Slot) => s.parts.filter((p) => MODEL[p.model].slot === slot).sort(rank(s));
/** The best working stored part of each kind, and a controller with room that is online. Falls back to worn parts so they can be repaired. */
export function defaultPick(s: State): BuildPick {
  const cool = storedFor(s, "cooler")[0], open = openController(s), ctrl = storedFor(s, "controller")[0], swap = open?.down && ctrl && usable(s, ctrl) === 2;
  return {
    gpu: storedFor(s, "gpu")[0]?.id ?? null, psu: storedFor(s, "psu")[0]?.id ?? null, cooler: cool && cool.cond > 0 ? cool.id : null,
    ctrl: open && !swap ? `c:${open.id}` : ctrl ? `p:${ctrl.id}` : null,
  };
}
const stored = (s: State, id: number | null) => s.parts.find((p) => p.id === id) ?? null;
export function pickedController(s: State, key: string | null): { installed: Controller | null; part: Part | null } {
  const [kind, id] = (key ?? "").split(":"), n = Number(id);
  return { installed: kind === "c" ? s.controllers.find((c) => c.id === n) ?? null : null, part: kind === "p" ? stored(s, n) : null };
}
export type BuildProblem = { id: "slots" | RigSlot | "controller"; text: string };
/** Everything that stops this rig from being built, one sentence each. Empty when it can be built. */
export function buildProblems(s: State, pick: BuildPick): BuildProblem[] {
  const list: BuildProblem[] = [], slots = LOCATION[s.location].slots;
  if (freeSlot(s) < 0) list.push({ id: "slots", text: `Every rig slot is full: ${s.rigs.length} of ${slots} used. Sell a rig or move to a bigger place.` });
  const worn = (p: Part) => `${MODEL[p.model].name} is worn out. Repair it for ${money(repairCost(s, p))} or pick another.`;
  for (const slot of ["gpu", "psu"] as const) {
    const all = storedFor(s, slot), p = stored(s, pick[slot]), name = SLOT_LABEL[slot].toLowerCase();
    if (!all.length) list.push({ id: slot, text: `No ${name} in storage. Buy one in the Store or the Market.` });
    else if (all.every((x) => x.cond <= 0)) list.push({ id: slot, text: all.length === 1 ? `Your only stored ${name} is worn out. Repair it for ${money(repairCost(s, all[0]))}.` : `All ${all.length} stored ${name === "miner" ? "miners" : "power supplies"} are worn out. Repair one first.` });
    else if (!p) list.push({ id: slot, text: `No ${name} picked.` });
    else if (p.cond <= 0) list.push({ id: slot, text: worn(p) });
  }
  const cooler = stored(s, pick.cooler);
  if (cooler && cooler.cond <= 0) list.push({ id: "cooler", text: worn(cooler) });
  const { installed, part } = pickedController(s, pick.ctrl), spare = storedFor(s, "controller");
  if (installed && installed.part.cond > 0 && freeOn(s, installed) > 0) return list;
  if (part) { if (part.cond <= 0) list.push({ id: "controller", text: worn(part) }); return list; }
  if (!s.controllers.length && !spare.length) list.push({ id: "controller", text: "No controller. Every rig needs a computer to run it. Buy one in the Store or the Market." });
  else if (!spare.length && !openController(s)) {
    const ok = s.controllers.filter((c) => c.part.cond > 0), used = ok.reduce((a, c) => a + rigsOn(s, c).length, 0), room = ok.reduce((a, c) => a + capacityOf(c), 0);
    list.push({ id: "controller", text: ok.length ? `No free controller capacity: ${used} of ${room} rigs connected. Buy another controller.` : "Your only controller is worn out. Repair it or buy another." });
  } else list.push({ id: "controller", text: "No controller picked." });
  return list;
}
/** The picked controller's crash or hacker lock, or null when it would run the new rig at once. `left` is the time until it restarts or can be rebooted. */
export function pickedOutage(s: State, pick: BuildPick): { name: string; down: string; left: number; restarts: boolean } | null {
  const { installed, part } = pickedController(s, pick.ctrl), p = installed?.part ?? part;
  const down = installed ? installed.down : part ? storedOutage(s, part) : "";
  if (!p || !down) return null;
  return { name: installed?.name ?? MODEL[p.model].name, down, left: Math.max(0, (installed ? installed.until : part!.until ?? 0) - s.t), restarts: !!MODEL[p.model].restart };
}
/** What the picked parts would do together with the power on and the controller online (see `pickedOutage`), or null until there is a miner and a power supply. */
export function buildPreview(s: State, pick: BuildPick): RigStats | null {
  const gpu = stored(s, pick.gpu), psu = stored(s, pick.psu);
  if (!gpu || !psu) return null;
  const r: Rig = { id: -1, slot: 0, name: "", gpu, psu, cooler: stored(s, pick.cooler), ctrl: ANY_CONTROLLER, mode: "normal", on: true, temp: 0, downUntil: 0, downReason: "" };
  return rigStats({ ...s, outage: null }, r, ambient(s) + 7 / LOCATION[s.location].slots);
}
/** Build a rig from chosen stored parts. The new rig is the last one in `s.rigs`. */
export function buildFromStorage(s: State, pick: BuildPick = defaultPick(s)): Result {
  const problems = buildProblems(s, pick);
  if (problems.length) return problems.map((p) => p.text).join(" ");
  const { installed, part } = pickedController(s, pick.ctrl);
  const use = [stored(s, pick.gpu), stored(s, pick.cooler), stored(s, pick.psu), part].filter((p): p is Part => !!p);
  s.parts = s.parts.filter((p) => !use.includes(p));
  const r = buildRig(s, use, freeSlot(s), installed)!;
  log(s, `Built ${r.name}: ${rigParts(r).map((p) => MODEL[p.model].name).join(", ")}. ${controllerOf(s, r)!.name} runs it.`, "good");
  return null;
}

/* ---------- controllers ---------- */

const findController = (s: State, id: number) => s.controllers.find((c) => c.id === id);
export function installStored(s: State, partId: number): Result {
  const p = stored(s, partId);
  if (!p || MODEL[p.model].slot !== "controller") return "That controller is no longer in storage.";
  s.parts = s.parts.filter((x) => x !== p);
  log(s, `${installController(s, p).name} is installed and ready for rigs.`, "good");
  return null;
}
export function connectRig(s: State, rigId: number, ctrlId: number): Result {
  const r = findRig(s, rigId), c = findController(s, ctrlId);
  if (!r || !c) return "That controller is gone.";
  if (r.ctrl === c.id) return null;
  if (c.part.cond <= 0) return `${c.name} is worn out. Repair it first.`;
  if (freeOn(s, c) <= 0) return `${c.name} is full: it runs ${capacityOf(c)} rig${capacityOf(c) === 1 ? "" : "s"}. Move one off it first.`;
  r.ctrl = c.id;
  return null;
}
/** Fill a controller with rigs that have none or whose controller is worn out. */
export function connectLoose(s: State, ctrlId: number): Result {
  const c = findController(s, ctrlId);
  if (!c) return "That controller is gone.";
  for (const r of s.rigs) if (freeOn(s, c) > 0 && (controllerOf(s, r)?.part.cond ?? 0) <= 0) r.ctrl = c.id;
  return null;
}
export const looseRigs = (s: State) => s.rigs.filter((r) => (controllerOf(s, r)?.part.cond ?? 0) <= 0);
export function storeController(s: State, id: number): Result {
  const c = findController(s, id);
  if (!c) return "That controller is gone.";
  const n = rigsOn(s, c).length;
  if (n) return `${c.name} still runs ${n} rig${n === 1 ? "" : "s"}. Move them first.`;
  // Otherwise an attack could be dodged by putting the machine on a shelf
  if (s.choice?.controller === c.id) return `Hackers are inside ${c.name}. Answer the attack first.`;
  s.parts.push(uninstallController(s, c));
  return null;
}
export function reboot(s: State, id: number): Result {
  const c = findController(s, id);
  if (!c || !c.down) return "It is already running.";
  if (c.until > s.t) return c.down === "Hacked" ? "Hackers still hold it. Wait for the lock to end." : "It is already restarting by itself.";
  c.down = ""; c.until = 0;
  log(s, `${c.name} rebooted. Its rigs are back.`, "good");
  return null;
}
export const canReboot = (s: State, c: Controller) => !!c.down && c.until <= s.t && c.part.cond > 0;
export function rebootAll(s: State): Result {
  for (const c of s.controllers) if (canReboot(s, c)) reboot(s, c.id);
  return null;
}
export const firewallPrice = (c: Controller) => Math.max(20, Math.round(MODEL[c.part.model].price * FIREWALL_SHARE));
export function addFirewall(s: State, id: number): Result {
  const c = findController(s, id);
  if (!c) return "That controller is gone.";
  if (isProtected(c)) return `${c.name} is already protected.`;
  const err = short(s, firewallPrice(c));
  if (err) return err;
  s.cash -= firewallPrice(c);
  c.firewall = true;
  return null;
}

/* ---------- solar ---------- */

const addArrays = (s: State, kind: ArrayKind, count: number, each: number) => { for (let i = 0; i < count; i++) s.solar.arrays.push({ id: s.nextId++, kind, cond: 100, dirt: 0, snow: 0, paid: each }); };
export function buyRoofKit(s: State): Result {
  const kit = roofKit(s);
  if (!kit) return "The roof is full.";
  const err = short(s, kit.price);
  if (err) return err;
  s.cash -= kit.price;
  addArrays(s, "roof", kit.panels, kit.price / kit.panels);
  if (kit.inverter) s.solar.inverters.push(mint(s, "invscrap"));
  log(s, `Rooftop kit fitted: ${kit.panels} panel${kit.panels === 1 ? "" : "s"}${kit.inverter ? " and an inverter" : ""}.`, "good");
  return null;
}
export function buyArray(s: State, kind: ArrayKind): Result {
  if (roomFor(s, kind) <= 0) return LOCATION[s.location].solar[kind] ? `No room for another ${ARRAYS[kind].name.toLowerCase()} here.` : `${ARRAYS[kind].plural} do not fit at this place.`;
  const price = arrayPrice(s, kind), err = short(s, price);
  if (err) return err;
  s.cash -= price;
  addArrays(s, kind, 1, price);
  log(s, `${ARRAYS[kind].name} ready.${s.solar.inverters.some((p) => p.cond > 0) ? "" : " Connect an inverter to use its power."}`, "good");
  return null;
}
/** Connect a stored inverter or battery. */
export function connectSolar(s: State, partId: number): Result {
  const p = stored(s, partId), slot = p && MODEL[p.model].slot;
  if (!p || (slot !== "inverter" && slot !== "battery")) return "That part is no longer in storage.";
  const list = slot === "inverter" ? s.solar.inverters : s.solar.batteries;
  if (list.length >= SOLAR_LIMIT) return `Six ${slot === "inverter" ? "inverters" : "batteries"} is the limit. Disconnect one first.`;
  s.parts = s.parts.filter((x) => x !== p);
  list.push(p);
  return null;
}
/** Buy an inverter or battery and connect it on arrival. */
export const buySolarPart = (s: State, model: string): Result => buyPart(s, model, undefined, true);
export function disconnectSolar(s: State, partId: number): Result {
  const p = [...s.solar.inverters, ...s.solar.batteries].find((x) => x.id === partId);
  if (!p) return "That part is no longer connected.";
  s.solar.inverters = s.solar.inverters.filter((x) => x !== p);
  s.solar.batteries = s.solar.batteries.filter((x) => x !== p);
  s.parts.push(p);
  return null;
}
export const cleanCost = (s: State) => Math.ceil(s.solar.arrays.reduce((a, x) => a + (Math.max(x.dirt, x.snow) > 0.03 ? ARRAYS[x.kind].clean * Math.max(0.3, x.dirt, x.snow) : 0), 0));
export function cleanPanels(s: State): Result {
  const cost = cleanCost(s);
  if (!cost) return "The panels are already clean.";
  const err = short(s, cost);
  if (err) return err;
  s.cash -= cost;
  for (const a of s.solar.arrays) { a.dirt = 0; a.snow = 0; }
  return null;
}
export const panelRepairCost = (s: State) => Math.ceil(s.solar.arrays.reduce((a, x) => a + (x.cond < 99 ? x.paid * 0.45 * ((100 - x.cond) / 100) : 0), 0));
export function repairPanels(s: State): Result {
  const cost = panelRepairCost(s);
  if (!cost) return "The panels are in good shape.";
  const err = short(s, cost);
  if (err) return err;
  s.cash -= cost;
  for (const a of s.solar.arrays) a.cond = 100;
  return null;
}
/** Take one panel, row or field down and sell it. */
export function sellArray(s: State, kind: ArrayKind): Result {
  const a = s.solar.arrays.filter((x) => x.kind === kind).sort((x, y) => x.cond - y.cond)[0];
  if (!a) return "There is nothing to sell.";
  s.cash += Math.round(arrayValue(a));
  s.solar.arrays = s.solar.arrays.filter((x) => x !== a);
  return null;
}
export function buyProtection(s: State, id: ProtectId): Result {
  if (s.protect[id] !== undefined) return "You already have that.";
  const price = protectPrice(s, id), err = short(s, price);
  if (err) return err;
  s.cash -= price;
  s.protect[id] = price;
  return null;
}

/* ---------- running ---------- */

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
  if (l.parts.length > 1 && freeSlot(s) >= 0 && (openController(s) || l.parts.some((p) => MODEL[p.model].slot === "controller"))) { const r = buildRig(s, l.parts); if (r) r.name = l.title; }
  else {
    s.parts.push(...l.parts);
    if (l.parts.length > 1) log(s, `${l.title} is in storage as parts. It needs a free rig slot and a controller to run again.`);
  }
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
  if (id === s.location) return region === s.region ? 0 : Math.round(250 + to.setup * 0.12) + breakFee(s) - siteValue(s);
  const refund = from.owned ? from.setup * 0.85 : from.deposit;
  return Math.round(to.setup + to.deposit + breakFee(s) - refund) - siteValue(s);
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
/** The first premium is due at once, so cover cannot be switched on just for one storm. */
export function toggleInsurance(s: State): Result {
  if (s.insured) { s.insured = false; return null; }
  const err = short(s, premium(s));
  if (err) return err;
  s.cash -= premium(s);
  s.insured = true;
  return null;
}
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
  const r = buildRig(s, [makePart(s, "rustbucket", 50), makePart(s, "boxfan", 50), makePart(s, "crackly", 55), makePart(s, "laptop", 60)]);
  if (r) r.name = "Hand-me-down rig";
  log(s, "Family found an old rig in the attic. It is yours.", "good");
  return null;
}
/** What the rig card should warn about first. */
export const heatLabel = (r: Rig) => (r.temp > FRY ? "Critical" : r.temp > HOT ? "Overheating" : r.temp > 78 ? "Warm" : "Cool");
