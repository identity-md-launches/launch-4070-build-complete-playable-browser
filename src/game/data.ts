import type { LocationId, Model, Mode, RegionId, SeasonKind, Slot, Tier } from "./types.ts";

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
export const SLOT_LABEL: Record<Slot, string> = { gpu: "Miner", cooler: "Cooling", psu: "Power supply" };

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
];
export const MODEL: Record<string, Model> = Object.fromEntries(MODELS.map((m) => [m.id, m]));

export const KITS: { id: string; name: string; parts: [string, string, string] }[] = [
  { id: "kit-rusty", name: "Rusty rig", parts: ["rustbucket", "boxfan", "crackly"] },
  { id: "kit-stock", name: "Lavender rig", parts: ["lav60", "tower", "bronze"] },
  { id: "kit-pro", name: "Lavender Pro rig", parts: ["lav80", "loop", "bronze"] },
  { id: "kit-board", name: "Hashboard rig", parts: ["hashboard", "loop", "gold"] },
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
  owned?: boolean;
}
export const LOCATIONS: LocationDef[] = [
  { id: "bedroom", name: "Bedroom", slots: 2, setup: 0, deposit: 0, rent: 0, power: 1, ambient: 27, breaker: 1300, lease: 0, perk: "Free rent", risk: "Family pulls the plug when it gets hot, loud or expensive" },
  { id: "garage", name: "Garage", slots: 5, setup: 600, deposit: 0, rent: 60, power: 1, ambient: 24, breaker: 1900, lease: 0, perk: "Room for five rigs", risk: "The breaker trips above 1.9 kW" },
  { id: "business", name: "Business space", slots: 15, setup: 4200, deposit: 1500, rent: 600, power: 0.8, ambient: 22, breaker: 8000, lease: DAY * 10, perk: "Commercial power rate", risk: "10-day lease lock-in and surprise inspections" },
  { id: "warehouse", name: "Rented warehouse", slots: 60, setup: 22000, deposit: 12000, rent: 2700, power: 0.45, ambient: 23, breaker: 45000, lease: DAY * 10, perk: "Cheapest bulk power", risk: "Rent is due even in a crash, and thieves visit" },
  { id: "datacenter", name: "Owned data center", slots: 120, setup: 360000, deposit: 0, rent: 1500, power: 0.35, ambient: 17, breaker: 160000, lease: 0, perk: "You own the building and its cooling", risk: "Upkeep never stops", owned: true },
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
  good: string;
  bad: string;
}
export const REGIONS: RegionDef[] = [
  { id: "hometown", name: "Hometown", ambient: 0, power: 1, night: 1, rent: 1, wear: 1, shipping: 0, good: "No surprises", bad: "No perks" },
  { id: "tundra", name: "Tundra", ambient: -14, power: 1, night: 1, rent: 1, wear: 1, shipping: 60, good: "Free cooling", bad: "Slow shipping, blizzards" },
  { id: "desert", name: "Desert Solar", ambient: 7, power: 0.35, night: 1.1, rent: 1, wear: 1.35, shipping: 0, good: "Cheap power by day", bad: "Heat and sand wear parts" },
  { id: "hydro", name: "Hydro Valley", ambient: 0, power: 0.75, night: 1, rent: 1.1, wear: 1, shipping: 0, good: "Steady cheap power, no grid failures", bad: "Flood risk" },
  { id: "neon", name: "Neon City Basement", ambient: 2, power: 1.05, night: 1, rent: 1.8, wear: 1, shipping: 0, good: "Overclocked drops stay open longer, 10% off parts", bad: "High rent, raids" },
  { id: "mill", name: "Abandoned Textile Mill", ambient: 0, power: 1, night: 1, rent: 0.35, wear: 1.05, shipping: 0, good: "Cheap rent", bad: "Fire risk, worse with hot rigs" },
  { id: "volcano", name: "Volcano Geothermal", ambient: 8, power: 0.15, night: 1, rent: 1, wear: 1.1, shipping: 0, good: "Near-free power", bad: "Eruptions damage every rig" },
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
  { id: "hash100", text: "Reach 100 MH/s", reward: "60 scrap" },
  { id: "business", text: "Rent a business space", reward: "$800" },
  { id: "hash500", text: "Reach 500 MH/s", reward: "$2,500" },
  { id: "warehouse", text: "Run 20 rigs in a warehouse", reward: "250 scrap" },
  { id: "cool", text: "Run 20 rigs through a heatwave with none overheating", reward: "Inky's Molten Core" },
  { id: "rigs50", text: "Run 50 rigs at once", reward: "Frostbite Tentacle" },
  { id: "datacenter", text: "Own the data center", reward: "The Eternal Socket" },
  { id: "mined", text: "Mine 60,000 blots in one season", reward: "The Halving Eye" },
];

const A = ["hash", "volt", "nonce", "block", "rust", "byte", "ghost", "copper", "neon", "turbo", "fan", "grid", "solder", "lucky", "midnight", "pixel", "ohm", "static", "cable", "watt"];
const B = ["goblin", "daddy", "queen", "otter", "wizard", "farmer", "pirate", "nana", "monk", "badger", "baron", "moth", "ferret", "smith", "gremlin", "pilot", "hermit", "duchess", "toad", "captain"];
export const rivalName = (i: number): string => {
  const a = A[(i * 7 + 3) % A.length], b = B[(i * 11 + Math.floor(i / 20) * 3 + 5) % B.length];
  return `${a}${b}${i % 3 === 0 ? (i * 37) % 90 + 10 : ""}`;
};
