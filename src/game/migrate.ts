import { MODEL, TIERS } from "./data.ts";
import { installController, log, makePart, mint, supplyLeft } from "./sim.ts";
import type { State } from "./types.ts";

/** Which controllers an older operation of `rigs` rigs receives: the laptop for a single rig, sturdier ones for more. */
export function grantFor(rigs: number): string[] {
  if (rigs <= 1) return rigs ? ["laptop"] : [];
  const list: string[] = [];
  let left = rigs;
  while (left > 5) { list.push("rack"); left -= 10; }
  if (left > 3) list.push("desktop");
  else if (left > 0) list.push("minipc");
  return list;
}

/** Bring any saved season up to version 2, or return null when there is nothing usable. Version 1 had no controllers, solar or weather. */
export function migrate(saved: State | null): State | null {
  if (!saved || !Array.isArray(saved.rigs) || !Array.isArray(saved.rivals)) return null;
  if (saved.v === 2) return saved;
  if (saved.v !== 1) return null;
  const s = saved;
  s.v = 2;
  s.controllers = [];
  s.solar = { arrays: [], inverters: [], batteries: [], stored: 0, saved: 0, sold: 0 };
  s.protect = {};
  s.sky = { type: "sunny", until: s.t + 90, cover: 0 };
  s.rigs.sort((a, b) => a.slot - b.slot);
  // Count the gift against the season's supply when there is some left, so the caps still hold
  const give = (model: string) => (TIERS[MODEL[model].tier].per100 !== null && supplyLeft(s, model) > 0 ? mint(s, model) : makePart(s, model));
  const queue = s.rigs.slice();
  for (const model of grantFor(s.rigs.length)) {
    const starter = model === "laptop" && s.rigs[0]?.name === "Inky Starter Rig";
    const c = installController(s, starter ? makePart(s, model, 75, true) : give(model));
    for (const r of queue.splice(0, MODEL[model].rigs)) r.ctrl = c.id;
  }
  // Rigs that are for sale or in transit need one too when they come back
  for (const l of s.listings) if (l.mine && l.parts.length > 1) l.parts.push(makePart(s, "laptop"));
  for (const d of s.deliveries) if (d.kit) d.parts.push(makePart(s, "laptop"));
  if (!s.rigs.length && s.parts.length) s.parts.push(makePart(s, "laptop"));
  if (!s.ended) log(s, `Every rig now needs a controller. ${s.controllers.length ? `Yours are connected to: ${s.controllers.map((c) => c.name).join(", ")}.` : "There is an Old Laptop in storage for your next rig."}`, "good");
  return s;
}
