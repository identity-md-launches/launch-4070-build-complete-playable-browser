import type { ArrayKind, LocationId, Model, Mode, ProtectId, RegionId, SeasonKind, Sky, Slot, Tier } from "./types.ts";

export const DAY = 120;
export const RENT_PERIOD = DAY * 5;
export const HOT = 88;
export const FRY = 98;
/** Game dollars per watt-second at the home rate. */
export const WATT_PRICE = 0.001;
/** Blots minted per second, per player in the season, before halvings. */
export const REWARD_PER_PLAYER = 0.12;
export const START_PRICE = 10;
export const START_CASH = 220;
export const MARKET_FEE = 0.05;

export const TIERS: Record<Tier, { label: string; per100: number | null; wallet: number | null; life: number; scrap: number; source: string }> = {
  rusty: { label: "Rusty", per100: null, wallet: null, life: 5 * 3600, scrap: 4, source: "Store or scrap" },
  stock: { label: "Stock", per100: 300, wallet: null, life: 11 * 3600, scrap: 14, source: "Store until sold out" },
  overclocked: { label: "Overclocked", per100: 50, wallet: 2, life: 9 * 3600, scrap: 40, source: "Timed store drops" },
  rare: { label: "Rare", per100: 10, wallet: null, life: 18 * 3600, scrap: 120, source: "Events and crafting" },
  legendary: { label: "Legendary", per100: 3, wallet: 1, life: 40 * 3600, scrap: 400, source: "Milestones, season drops and crafting" },
};
export const TIER_ORDER: Tier[] = ["rusty", "stock", "overclocked", "rare", "legendary"];
export const SLOT_LABEL: Record<Slot, string> = { gpu: "Miner", cooler: "Cooling", psu: "Power supply", controller: "Controller", inverter: "Inverter", battery: "Battery" };
export const SLOT_PLURAL: Record<Slot, string> = { gpu: "Miners", cooler: "Cooling", psu: "Power units", controller: "Controllers", inverter: "Inverters", battery: "Batteries" };

export const MODELS: Model[] = [
  { id: "rustbucket", slot: "gpu", tier: "rusty", name: "Rustbucket 580", blurb: "One card, two owners, zero warranty.", price: 70, hash: 10, watts: 110, heat: 10 },
  { id: "cracked", slot: "gpu", tier: "rusty", name: "Cracked 1070", blurb: "Runs hot, still pays.", price: 130, hash: 15, watts: 165, heat: 16 },
  { id: "lav60", slot: "gpu", tier: "stock", name: "Lavender 60", blurb: "The sensible first upgrade.", price: 340, hash: 28, watts: 170, heat: 15 },
  { id: "lav80", slot: "gpu", tier: "stock", name: "Lavender 80", blurb: "More hash for the same slot.", price: 720, hash: 48, watts: 290, heat: 24 },
  { id: "hashboard", slot: "gpu", tier: "stock", name: "Violet Hashboard", blurb: "Purpose-built. Loud.", price: 1500, hash: 85, watts: 420, heat: 34 },
  { id: "hyperink", slot: "gpu", tier: "overclocked", name: "Hyperink 90 OC", blurb: "Factory tuned past the limit.", price: 3400, hash: 150, watts: 560, heat: 50 },
  { id: "kraken", slot: "gpu", tier: "rare", name: "Kraken ASIC", blurb: "Eight arms, one job.", price: 9500, hash: 300, watts: 900, heat: 75 },
  { id: "molten", slot: "gpu", tier: "legendary", name: "Inky's Molten Core", blurb: "Mines like a volcano and heats like one.", price: 60000, hash: 900, watts: 1800, heat: 170 },
  { id: "eye", slot: "gpu", tier: "legendary", name: "The Halving Eye", blurb: "Sips power and never blinks.", price: 55000, hash: 700, watts: 500, heat: 44 },

  { id: "boxfan", slot: "cooler", tier: "rusty", name: "Zip-tied Box Fan", blurb: "Held on by hope.", price: 25, cool: 16.5, watts: 15 },
  { id: "tower", slot: "cooler", tier: "stock", name: "Twin Tower Fans", blurb: "Quiet, cheap and reliable.", price: 140, cool: 34, watts: 20 },
  { id: "loop", slot: "cooler", tier: "stock", name: "Liquid Loop", blurb: "Handles an overclocked card.", price: 480, cool: 62, watts: 35 },
  { id: "turbine", slot: "cooler", tier: "overclocked", name: "Turbine Stack", blurb: "Sounds like take-off.", price: 1700, cool: 110, watts: 70 },
  { id: "immersion", slot: "cooler", tier: "rare", name: "Immersion Tank", blurb: "A bath for hot silicon.", price: 5400, cool: 200, watts: 60 },
  { id: "frostbite", slot: "cooler", tier: "legendary", name: "Frostbite Tentacle", blurb: "Hugs a rig until it shivers.", price: 40000, cool: 450, watts: 20 },

  { id: "crackly", slot: "psu", tier: "rusty", name: "Crackly 300", blurb: "Smells faintly of toast.", price: 30, cap: 300, eff: 0.72, bonus: 0 },
  { id: "bronze", slot: "psu", tier: "stock", name: "Bronze 750", blurb: "Clean power, steadier hash.", price: 130, cap: 750, eff: 0.85, bonus: 0.08 },
  { id: "gold", slot: "psu", tier: "stock", name: "Gold 1100", blurb: "Feeds the big boards.", price: 310, cap: 1100, eff: 0.9, bonus: 0.11 },
  { id: "titan", slot: "psu", tier: "overclocked", name: "Titanium 1600", blurb: "Wastes almost nothing.", price: 1300, cap: 1600, eff: 0.94, bonus: 0.16 },
  { id: "gridtap", slot: "psu", tier: "rare", name: "Grid Tap 2800", blurb: "Straight from the substation.", price: 4600, cap: 2800, eff: 0.96, bonus: 0.24 },
  { id: "socket", slot: "psu", tier: "legendary", name: "The Eternal Socket", blurb: "Nobody knows where it plugs in.", price: 38000, cap: 6000, eff: 1, bonus: 0.4 },

  { id: "laptop", slot: "controller", tier: "rusty", name: "Old Laptop", blurb: "Missing three keys and most of its battery.", price: 35, rigs: 1, crash: 1 / 1500 },
  { id: "minipc", slot: "controller", tier: "stock", name: "Mini PC", blurb: "Small, silent and nearly always awake.", price: 150, rigs: 3, crash: 1 / 12000 },
  { id: "desktop", slot: "controller", tier: "stock", name: "Desktop Tower", blurb: "Five rigs, one power button.", price: 290, rigs: 5, crash: 1 / 16000 },
  { id: "rack", slot: "controller", tier: "stock", name: "Server Rack", blurb: "Picks itself up after a crash.", price: 1300, rigs: 10, crash: 1 / 14000, restart: 30 },
  { id: "rackoc", slot: "controller", tier: "overclocked", name: "Tuned Server Rack", blurb: "More rigs than the manual allows.", price: 2900, rigs: 18, crash: 1 / 12000, restart: 20 },
  { id: "blade", slot: "controller", tier: "rare", name: "Blade Server Rack", blurb: "Hackers bounce off it.", price: 7500, rigs: 25, crash: 1 / 40000, restart: 12, shield: true },
  { id: "hive", slot: "controller", tier: "legendary", name: "Mining OS Cluster", blurb: "Runs the whole building and sees failures coming.", price: 42000, rigs: 999, crash: 1 / 150000, restart: 5, shield: true, predicts: true },

  { id: "invscrap", slot: "inverter", tier: "rusty", name: "Salvaged Inverter", blurb: "Hums in the key of maybe.", price: 45, cap: 800, eff: 0.82 },
  { id: "inv5", slot: "inverter", tier: "stock", name: "String Inverter 5", blurb: "Handles a few panel rows.", price: 420, cap: 5000, eff: 0.93 },
  { id: "inv20", slot: "inverter", tier: "stock", name: "Plant Inverter 20", blurb: "Built for solar fields.", price: 1700, cap: 20000, eff: 0.95 },
  { id: "inv40", slot: "inverter", tier: "overclocked", name: "Violet Hybrid 40", blurb: "Runs past its label without complaint.", price: 3100, cap: 40000, eff: 0.97 },
  { id: "inv90", slot: "inverter", tier: "rare", name: "Grid Shaper 90", blurb: "The utility asks it for advice.", price: 7800, cap: 90000, eff: 0.985 },
  { id: "helios", slot: "inverter", tier: "legendary", name: "The Helios Bridge", blurb: "Finds sunlight that is not there.", price: 36000, cap: 250000, eff: 1.12 },

  { id: "batlead", slot: "battery", tier: "rusty", name: "Forklift Battery", blurb: "Heavy, tired, still holds a charge.", price: 120, kwh: 2 },
  { id: "batwall", slot: "battery", tier: "stock", name: "Wall Battery 6", blurb: "A quiet night shift for a garage.", price: 480, kwh: 6 },
  { id: "batbank", slot: "battery", tier: "stock", name: "Battery Bank 30", blurb: "Carries a room full of rigs to sunrise.", price: 2100, kwh: 30 },
  { id: "batoc", slot: "battery", tier: "overclocked", name: "Hot-swap Bank 60", blurb: "Charges fast, ages fast.", price: 3600, kwh: 60 },
  { id: "batrare", slot: "battery", tier: "rare", name: "Salt Tower 150", blurb: "Molten salt, cool head.", price: 8200, kwh: 150 },
  { id: "jar", slot: "battery", tier: "legendary", name: "The Bottomless Jar", blurb: "Nobody has seen it full.", price: 37000, kwh: 600 },
];
export const MODEL: Record<string, Model> = Object.fromEntries(MODELS.map((m) => [m.id, m]));

export const KITS: { id: string; name: string; parts: [string, string, string]; controller: string }[] = [
  { id: "kit-rusty", name: "Rusty rig", parts: ["rustbucket", "boxfan", "crackly"], controller: "laptop" },
  { id: "kit-stock", name: "Lavender rig", parts: ["lav60", "tower", "bronze"], controller: "minipc" },
  { id: "kit-pro", name: "Lavender Pro rig", parts: ["lav80", "loop", "bronze"], controller: "minipc" },
  { id: "kit-board", name: "Hashboard rig", parts: ["hashboard", "loop", "gold"], controller: "desktop" },
];
export const KIT_DISCOUNT = 0.95;

export const MODES: Record<Mode, { label: string; hash: number; watts: number; heat: number; wear: number; hint: string }> = {
  eco: { label: "Eco", hash: 0.75, watts: 0.55, heat: 0.6, wear: 0.5, hint: "Less income, cool and cheap to run" },
  normal: { label: "Normal", hash: 1, watts: 1, heat: 1, wear: 1, hint: "Balanced" },
  oc: { label: "Overclock", hash: 1.35, watts: 1.5, heat: 1.5, wear: 2.4, hint: "35% more hash, 2.4 times the wear" },
};

export interface LocationDef {
  id: LocationId;
  name: string;
  slots: number;
  setup: number;
  deposit: number;
  rent: number;
  power: number;
  ambient: number;
  breaker: number;
  lease: number;
  perk: string;
  risk: string;
  /** Room for solar at this place. */
  solar: Record<ArrayKind, number>;
  owned?: boolean;
}
export const LOCATIONS: LocationDef[] = [
  { id: "bedroom", name: "Bedroom", slots: 2, setup: 0, deposit: 0, rent: 0, power: 1, ambient: 27, breaker: 1300, lease: 0, perk: "Free rent", risk: "Family pulls the plug when it gets hot, loud or expensive", solar: { roof: 2, row: 0, field: 0 } },
  { id: "garage", name: "Garage", slots: 5, setup: 600, deposit: 0, rent: 60, power: 1, ambient: 24, breaker: 1900, lease: 0, perk: "Room for five rigs", risk: "The breaker trips above 1.9 kW", solar: { roof: 8, row: 0, field: 0 } },
  { id: "business", name: "Business space", slots: 15, setup: 4200, deposit: 1500, rent: 600, power: 0.8, ambient: 22, breaker: 8000, lease: DAY * 10, perk: "Commercial power rate", risk: "10-day lease lock-in and surprise inspections", solar: { roof: 0, row: 4, field: 1 } },
  { id: "warehouse", name: "Rented warehouse", slots: 60, setup: 22000, deposit: 12000, rent: 2700, power: 0.45, ambient: 23, breaker: 45000, lease: DAY * 10, perk: "Cheapest bulk power", risk: "Rent is due even in a crash, and thieves visit", solar: { roof: 0, row: 10, field: 3 } },
  { id: "datacenter", name: "Owned data center", slots: 120, setup: 360000, deposit: 0, rent: 1500, power: 0.35, ambient: 17, breaker: 160000, lease: 0, perk: "You own the building and its cooling", risk: "Upkeep never stops", solar: { roof: 0, row: 16, field: 6 }, owned: true },
];
export const LOCATION = Object.fromEntries(LOCATIONS.map((l) => [l.id, l])) as Record<LocationId, LocationDef>;

export interface RegionDef {
  id: RegionId;
  name: string;
  ambient: number;
  power: number;
  night: number;
  rent: number;
  wear: number;
  shipping: number;
  /** Sun rating: 1 is average. `winter` is what is left of it in the last quarter of the season. */
  sun: number;
  winter: number;
  /** Share of the day power rate paid for surplus solar. 0: the grid does not buy it here. */
  sell: number;
  /** How often each kind of sky comes round. */
  sky: Record<Sky, number>;
  good: string;
  bad: string;
}
export const REGIONS: RegionDef[] = [
  { id: "hometown", name: "Hometown", ambient: 0, power: 1, night: 1, rent: 1, wear: 1, shipping: 0, sun: 1, winter: 0.75, sell: 0.6, sky: { sunny: 60, cloudy: 28, storm: 12 }, good: "No surprises", bad: "No perks" },
  { id: "tundra", name: "Tundra", ambient: -14, power: 1, night: 1, rent: 1, wear: 1, shipping: 60, sun: 0.7, winter: 0.3, sell: 0.6, sky: { sunny: 46, cloudy: 38, storm: 16 }, good: "Free cooling", bad: "Slow shipping, blizzards, weak winter sun" },
  { id: "desert", name: "Desert Solar", ambient: 7, power: 0.35, night: 1.1, rent: 1, wear: 1.35, shipping: 0, sun: 1.45, winter: 0.9, sell: 0.8, sky: { sunny: 84, cloudy: 11, storm: 5 }, good: "Best sun, cheap power by day", bad: "Heat and sand wear parts and bury panels" },
  { id: "hydro", name: "Hydro Valley", ambient: 0, power: 0.75, night: 1, rent: 1.1, wear: 1, shipping: 0, sun: 0.85, winter: 0.7, sell: 0, sky: { sunny: 46, cloudy: 34, storm: 20 }, good: "Steady cheap power, no grid failures", bad: "Flood risk" },
  { id: "neon", name: "Neon City Basement", ambient: 2, power: 1.05, night: 1, rent: 1.8, wear: 1, shipping: 0, sun: 0.8, winter: 0.7, sell: 0.75, sky: { sunny: 52, cloudy: 34, storm: 14 }, good: "Overclocked drops stay open longer, 10% off parts", bad: "High rent, raids" },
  { id: "mill", name: "Abandoned Textile Mill", ambient: 0, power: 1, night: 1, rent: 0.35, wear: 1.05, shipping: 0, sun: 0.9, winter: 0.7, sell: 0, sky: { sunny: 54, cloudy: 32, storm: 14 }, good: "Cheap rent", bad: "Fire risk, worse with hot rigs" },
  { id: "volcano", name: "Volcano Geothermal", ambient: 8, power: 0.15, night: 1, rent: 1, wear: 1.1, shipping: 0, sun: 0.95, winter: 0.8, sell: 0, sky: { sunny: 54, cloudy: 34, storm: 12 }, good: "Near-free power", bad: "Eruptions damage every rig" },
];
export const REGION = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, RegionDef>;

/** `pace` is simulated seconds per real second; `events` stretches event timing so fast seasons stay readable. */
export const SEASONS: Record<SeasonKind, { name: string; real: number; pace: number; events: number; length: string; note: string }> = {
  test: { name: "Test season", real: 86400, pace: 1, events: 1, length: "1 day", note: "Sped-up wear and drops" },
  sprint: { name: "Sprint", real: 1800, pace: 8, events: 3, length: "30 minutes", note: "Practice at eight times the speed" },
  week: { name: "One-week season", real: 7 * 86400, pace: 0.35, events: 1, length: "7 days", note: "Slower wear and drops" },
  fortnight: { name: "Two-week season", real: 14 * 86400, pace: 0.22, events: 1, length: "14 days", note: "The long game" },
};

export const RECIPES = {
  rusty: { scrap: 8, need: null, count: 0 },
  rare: { scrap: 60, need: "overclocked" as Tier, count: 2 },
  legendary: { scrap: 250, need: "rare" as Tier, count: 3 },
};

/** Milestones pay cash or scrap, or a Legendary part. Overclocked and Rare parts only come from the sources in TIERS. */
export const GOALS: { id: string; text: string; reward: string }[] = [
  { id: "upgrade", text: "Fit your first new part", reward: "$60" },
  { id: "garage", text: "Move out of the bedroom", reward: "20 scrap" },
  { id: "solar", text: "Run a rig on solar power", reward: "40 scrap" },
  { id: "hash100", text: "Reach 100 MH/s", reward: "60 scrap" },
  { id: "business", text: "Rent a business space", reward: "$800" },
  { id: "hash500", text: "Reach 500 MH/s", reward: "$2,500" },
  { id: "warehouse", text: "Run 20 rigs in a warehouse", reward: "250 scrap" },
  { id: "cool", text: "Run 20 rigs through a heatwave with none overheating", reward: "Inky's Molten Core" },
  { id: "rigs50", text: "Run 50 rigs at once", reward: "Frostbite Tentacle" },
  { id: "online", text: "Run 40 rigs with every controller online and protected", reward: "Mining OS Cluster" },
  { id: "datacenter", text: "Own the data center", reward: "The Eternal Socket" },
  { id: "mined", text: "Mine 60,000 blots in one season", reward: "The Halving Eye" },
];

const A = ["hash", "volt", "nonce", "block", "rust", "byte", "ghost", "copper", "neon", "turbo", "fan", "grid", "solder", "lucky", "midnight", "pixel", "ohm", "static", "cable", "watt"];
const B = ["goblin", "daddy", "queen", "otter", "wizard", "farmer", "pirate", "nana", "monk", "badger", "baron", "moth", "ferret", "smith", "gremlin", "pilot", "hermit", "duchess", "toad", "captain"];
export const rivalName = (i: number): string => {
  const a = A[(i * 7 + 3) % A.length], b = B[(i * 11 + Math.floor(i / 20) * 3 + 5) % B.length];
  return `${a}${b}${i % 3 === 0 ? (i * 37) % 90 + 10 : ""}`;
};

/* ---------- solar and weather ---------- */

/** One game hour is five simulated seconds, so 1 kWh is 5,000 watt-seconds. */
export const KWH = (DAY / 24) * 1000;
/** The sun is up for this share of the day. */
export const SUNSET = 0.6;
export const QUARTERS = ["Spring", "Summer", "Autumn", "Winter"];
export const ARRAYS: Record<ArrayKind, { name: string; plural: string; peak: number; payback: number; clean: number; blurb: string }> = {
  roof: { name: "Rooftop panel", plural: "Rooftop panels", peak: 60, payback: 1 / 3, clean: 2, blurb: "Small and cheap" },
  row: { name: "Panel row", plural: "Panel rows", peak: 600, payback: 1 / 3, clean: 12, blurb: "Ten panels on the lot next door" },
  field: { name: "Solar field", plural: "Solar fields", peak: 5000, payback: 1 / 2, clean: 70, blurb: "A land plot covered in panels. The land keeps its value" },
};
export const PROTECTION: { id: ProtectId; name: string; effect: string; panels: boolean; share?: number; price?: Record<LocationId, number> }[] = [
  { id: "mesh", name: "Hail mesh", effect: "Hail bounces off your panels", panels: true, share: 0.1 },
  { id: "tilt", name: "Tilt mounts", effect: "Panels shed snow by themselves and catch 5% more sun", panels: true, share: 0.08 },
  { id: "robot", name: "Cleaning robot", effect: "Clears sand, dust and snow without you", panels: true, share: 0.12 },
  { id: "surge", name: "Surge protectors", effect: "Lightning cannot fry rigs, controllers or inverters", panels: false, price: { bedroom: 50, garage: 130, business: 800, warehouse: 3200, datacenter: 8000 } },
  { id: "racks", name: "Raised racks", effect: "Floods pass under your gear", panels: false, price: { bedroom: 40, garage: 120, business: 700, warehouse: 3000, datacenter: 7500 } },
  { id: "enclosure", name: "Weatherproof enclosures", effect: "Sandstorms and ash barely wear rigs. Inverters and batteries stay dry", panels: false, price: { bedroom: 90, garage: 280, business: 1700, warehouse: 7000, datacenter: 16000 } },
];
/** Worn parts can always be repaired to at least this condition. */
export const REPAIR_FLOOR = 40;
export const FIREWALL_SHARE = 0.25;
