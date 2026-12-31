import { HOT, LOCATION, MODEL, MODELS, REGION, SEASONS } from "./data.ts";
import { ambient, award, completeGoal, isNight, log, mint, money, pick, range, rigParts, rigStats, rnd, supplyLeft, totals } from "./sim.ts";
import type { EventType, State } from "./types.ts";

export const EVENT_INFO: Record<EventType, { name: string; effect: string; good?: boolean }> = {
  heatwave: { name: "Heatwave", effect: "Every rig runs 14°C hotter" },
  gridfail: { name: "Grid failure", effect: "No power until the grid is back" },
  halving: { name: "Halving day", effect: "Block rewards were cut in half" },
  bull: { name: "Bull run", effect: "Blot price is surging", good: true },
  crash: { name: "Price crash", effect: "Blot price is falling, bills are not" },
  tariff: { name: "Tariff shock", effect: "Store prices are up 35%" },
  shortage: { name: "Chip shortage", effect: "Store miners cost 50% more" },
  recall: { name: "Rig recall", effect: "Recalled miners run at 70%" },
  hack: { name: "Wallet hack", effect: "Held blots are at risk" },
  powerdeal: { name: "Power deal", effect: "Power costs 40% less", good: true },
  inky: { name: "Inky visit", effect: "Select Inky for a gift", good: true },
  family: { name: "Family shutdown", effect: "The plug has been pulled" },
  breaker: { name: "Breaker tripped", effect: "Reset it to bring rigs back" },
  inspection: { name: "Inspection", effect: "Unsafe rigs mean a fine" },
  theft: { name: "Theft", effect: "Parts were stolen" },
  flood: { name: "Flood", effect: "Water reached the rigs" },
  sandstorm: { name: "Sandstorm", effect: "Parts wear three times faster" },
  raid: { name: "Raid", effect: "The basement is being searched" },
  fire: { name: "Mill fire", effect: "A rig caught fire" },
  eruption: { name: "Eruption", effect: "Ash is damaging every rig" },
  blizzard: { name: "Blizzard", effect: "Deliveries are delayed" },
};

export function triggerEvent(s: State, live: boolean, force?: EventType) {
  const bag: [EventType, number][] = [
    ["heatwave", 13], ["bull", 9], ["crash", 9], ["tariff", 6], ["shortage", 6], ["recall", 5], ["powerdeal", 7], ["inky", 6],
    ["hack", s.blots * s.price > 60 ? 9 : 0],
    ["gridfail", s.region === "hydro" || s.region === "volcano" ? 0 : 7],
    ["family", s.location === "bedroom" && familyMood(s) > 0.3 ? 16 * familyMood(s) : 0],
    ["inspection", s.location === "business" ? 12 : 0],
    ["theft", s.location === "warehouse" ? 10 : 0],
    ["flood", s.region === "hydro" ? 9 : 0],
    ["sandstorm", s.region === "desert" ? 10 : 0],
    ["raid", s.region === "neon" ? 9 : 0],
    ["fire", s.region === "mill" ? 5 + 2 * s.rigs.filter((r) => r.temp > HOT).length : 0],
    ["eruption", s.region === "volcano" ? 8 : 0],
    ["blizzard", s.region === "tundra" ? 8 : 0],
  ];
  let type = force;
  if (!type) {
    const open = bag.filter(([t]) => !s.active.some((e) => e.type === t));
    let roll = rnd(s) * open.reduce((a, [, w]) => a + w, 0);
    type = open[open.length - 1][0];
    for (const [t, w] of open) { roll -= w; if (roll <= 0 && w > 0) { type = t; break; } }
  }
  const k = SEASONS[s.kind].events;
  const start = (secs: number, model?: string) => s.active.push({ type: type!, until: s.t + secs * k, model });
  const ask = (title: string, body: string, options: { id: string; label: string }[], extra: { model?: string; cost?: number } = {}) => {
    s.choice = { type: type!, title, body, options, until: s.t + 40 * k, ...extra };
    if (!live) expireChoice(s);
  };
  switch (type) {
    case "heatwave":
      start(85); log(s, "Heatwave: every rig runs 14°C hotter. Overclocked rigs can fry.", "bad"); break;
    case "bull":
      s.shock += range(s, 0.4, 0.75); start(100); log(s, "Bull run: the blot price is climbing fast.", "good"); break;
    case "crash":
      s.shock -= range(s, 0.45, 0.8); start(100); log(s, "Price crash: blots are worth less, but bills stay the same.", "bad"); break;
    case "tariff":
      start(150); log(s, "Tariff shock: store prices are up 35%. Used parts are not affected.", "bad"); break;
    case "shortage":
      start(150); log(s, "Chip shortage: new miners cost 50% more.", "bad"); break;
    case "gridfail":
      s.outage = { type: "gridfail", reason: "Grid failure", until: s.t + 25 * k };
      start(25); log(s, "Grid failure: the whole block is dark.", "bad"); break;
    case "recall": {
      const mine = [...new Set(s.rigs.flatMap((r) => (r.gpu ? [r.gpu.model] : [])))].filter((m) => MODEL[m].tier === "stock");
      const model = mine.length ? pick(s, mine) : pick(s, MODELS.filter((m) => m.slot === "gpu" && m.tier === "stock")).id;
      const count = s.rigs.filter((r) => r.gpu?.model === model).length;
      if (!count) { log(s, `Recall notice for ${MODEL[model].name}. You own none.`); break; }
      const cost = Math.round(MODEL[model].price * 0.12 * count);
      ask(`${MODEL[model].name} recalled`, `${count} of your rigs use it. Patch them now, or run at 70% for a while.`,
        [{ id: "patch", label: `Patch for ${money(cost)}` }, { id: "ignore", label: "Run at 70%" }], { model, cost });
      break;
    }
    case "powerdeal": {
      const cost = Math.max(15, Math.round(totals(s).power * 90));
      ask("Lock in a power deal?", "Pay up front and power costs 40% less for the next two days.",
        [{ id: "sign", label: `Sign for ${money(cost)}` }, { id: "pass", label: "Turn it down" }], { cost });
      break;
    }
    case "hack": {
      const cost = Math.round(s.blots * s.price * 0.1);
      ask("Your wallet is under attack", "Pay a security crew, or risk losing 35% of your held blots.",
        [{ id: "pay", label: `Pay ${money(cost)}` }, { id: "risk", label: "Take the risk" }], { cost });
      break;
    }
    case "family": {
      const cost = Math.max(20, Math.round(totals(s).power * 160));
      ask("“What is that noise?”", "Your family wants the rigs off. Cover the power bill, or lose power for a while.",
        [{ id: "pay", label: `Pay the bill, ${money(cost)}` }, { id: "off", label: "Let them pull the plug" }], { cost });
      break;
    }
    case "inspection": {
      const bad = unsafeRigs(s);
      if (!bad) { s.cash += 150; log(s, "Inspection passed. The landlord knocked $150 off your costs.", "good"); }
      else {
        const fine = 180 * bad;
        s.cash = Math.max(0, s.cash - fine);
        log(s, `Inspection failed: ${bad} unsafe rig${bad > 1 ? "s" : ""}, ${money(fine)} fine.`, "bad");
      }
      break;
    }
    case "theft": {
      const r = pick(s, s.rigs);
      if (!r) break;
      const value = rigParts(r).reduce((a, p) => a + MODEL[p.model].price, 0);
      if (s.insured) { s.cash += value; }
      s.rigs = s.rigs.filter((x) => x !== r);
      log(s, s.insured ? `Thieves took ${r.name}. Insurance paid ${money(value)}.` : `Thieves took ${r.name}. You had no insurance.`, "bad");
      break;
    }
    case "flood": {
      const hit = s.rigs.filter(() => rnd(s) < 0.4);
      for (const r of hit) { for (const p of rigParts(r)) p.cond = Math.max(1, p.cond - 18); r.downUntil = s.t + 60 * k; r.downReason = "Drying out"; }
      start(60); log(s, `Flood: ${hit.length} rigs are drying out and lost condition.`, "bad"); break;
    }
    case "sandstorm":
      start(80); log(s, "Sandstorm: parts wear three times faster until it passes.", "bad"); break;
    case "raid": {
      const cost = Math.max(100, Math.round(s.cash * 0.12));
      ask("The basement is being raided", "Pay the fine, or shut down and hide until they leave.",
        [{ id: "pay", label: `Pay ${money(cost)}` }, { id: "hide", label: "Shut down and hide" }], { cost });
      break;
    }
    case "fire": {
      const r = s.rigs.slice().sort((a, b) => b.temp - a.temp)[0];
      if (!r) break;
      for (const p of rigParts(r)) p.cond = Math.max(0, p.cond - 55);
      r.downUntil = s.t + 60 * k; r.downReason = "Fire damage";
      start(40); log(s, `Mill fire: ${r.name}, your hottest rig, is badly burned.`, "bad"); break;
    }
    case "eruption":
      for (const r of s.rigs) for (const p of rigParts(r)) p.cond = Math.max(1, p.cond - 14);
      s.outage = { type: "eruption", reason: "Eruption", until: s.t + 35 * k };
      start(35); log(s, "Eruption: every rig lost condition and power is out.", "bad"); break;
    case "blizzard":
      for (const d of s.deliveries) d.eta += 120 * k;
      start(120); log(s, "Blizzard: deliveries take two minutes longer.", "bad"); break;
    case "inky":
      s.inky = { until: s.t + 45 * k, x: rnd(s), legendary: false };
      log(s, "Inky dropped by. Select Inky in the scene for a gift.", "good"); break;
    default: break;
  }
}

/** 0 to 1: how close the household is to pulling the plug. */
export function familyMood(s: State): number {
  if (s.location !== "bedroom") return 0;
  let noise = 0;
  const amb = ambient(s);
  for (const r of s.rigs) { const x = rigStats(s, r, amb); if (x.running) noise += 0.14 + x.watts / 1500 + (r.mode === "oc" ? 0.18 : 0) + (x.hot ? 0.15 : 0); }
  return Math.min(1, noise + (isNight(s) ? 0.12 : 0));
}
export function unsafeRigs(s: State) {
  const amb = ambient(s);
  return s.rigs.filter((r) => { const x = rigStats(s, r, amb); return x.hot || x.overloaded; }).length;
}
export function finishHeatwave(s: State) {
  const amb = ambient(s), run = s.rigs.filter((r) => rigStats(s, r, amb).running);
  log(s, "The heatwave has passed.");
  if (run.length >= 20 && run.every((r) => r.temp <= HOT)) completeGoal(s, "cool");
}

export function expireChoice(s: State) {
  const c = s.choice;
  if (c) resolveChoice(s, c.options[c.options.length - 1].id);
}
export function resolveChoice(s: State, id: string): string | null {
  const c = s.choice;
  if (!c) return "That choice has expired.";
  const k = SEASONS[s.kind].events, cost = c.cost ?? 0, pays = id !== c.options[c.options.length - 1].id;
  if (pays && s.cash < cost) return `You need ${money(cost - s.cash)} more for that.`;
  if (pays) s.cash -= cost;
  s.choice = null;
  switch (c.type) {
    case "recall":
      if (pays) log(s, `${MODEL[c.model!].name} patched. Full speed again.`, "good");
      else s.active.push({ type: "recall", until: s.t + 150 * k, model: c.model });
      break;
    case "powerdeal":
      if (pays) { s.powerDealUntil = s.t + 240 * k; s.active.push({ type: "powerdeal", until: s.powerDealUntil }); log(s, "Power deal signed: 40% off for two days.", "good"); }
      break;
    case "hack":
      if (pays) log(s, "The attack was blocked. Your blots are safe.", "good");
      else if (rnd(s) < 0.6) { const lost = s.blots * 0.35; s.blots -= lost; log(s, `Hackers took ${lost.toFixed(1)} blots.`, "bad"); }
      else log(s, "The attackers gave up. Nothing was taken.", "good");
      break;
    case "family":
      if (pays) log(s, "Bill paid. The house is quiet again, mostly.", "good");
      else { s.outage = { type: "family", reason: "Family pulled the plug", until: s.t + 45 * k }; log(s, "Your family pulled the plug on every rig.", "bad"); }
      break;
    case "raid":
      if (pays) log(s, "Fine paid. The rigs keep running.");
      else { s.outage = { type: "raid", reason: "Hiding from a raid", until: s.t + 70 * k }; log(s, "Lights off, rigs off, nobody home.", "bad"); }
      break;
    default: break;
  }
  return null;
}

/** The player reached Inky in time. */
export function claimInky(s: State): string {
  if (!s.inky) return "Inky already left.";
  const legendary = s.inky.legendary;
  s.inky = null;
  const line = "Inky's gift";
  if (legendary) {
    const open = MODELS.filter((m) => m.tier === "legendary" && supplyLeft(s, m.id) > 0);
    award(s, (open.length ? pick(s, open) : MODEL.molten).id, "Inky's Legendary crate");
    return s.log[0].text;
  }
  const roll = rnd(s), late = s.t / s.length;
  if (roll < 0.08 + late * 0.2 && MODELS.some((m) => m.tier === "rare" && supplyLeft(s, m.id) > 0)) {
    award(s, pick(s, MODELS.filter((m) => m.tier === "rare" && supplyLeft(s, m.id) > 0)).id, line);
  } else if (roll < 0.45) {
    const scrap = Math.round(range(s, 12, 40)); s.scrap += scrap; log(s, `${line}: ${scrap} scrap.`, "good");
  } else if (roll < 0.7) {
    const open = ["tower", "bronze", "loop"].filter((m) => supplyLeft(s, m) > 0);
    if (open.length) { const p = mint(s, pick(s, open)); s.parts.push(p); log(s, `${line}: a free ${MODEL[p.model].name}.`, "good"); }
    else { s.cash += 200; log(s, `${line}: $200.`, "good"); }
  } else {
    const cash = Math.max(80, Math.round(totals(s).gross * 150)); s.cash += cash; log(s, `${line}: ${money(cash)}.`, "good");
  }
  return s.log[0].text;
}
export const regionName = (s: State) => REGION[s.region].name;
export const placeName = (s: State) => LOCATION[s.location].name;
