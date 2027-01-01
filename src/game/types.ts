export type RigSlot = "gpu" | "cooler" | "psu";
/** Every kind of part. Controllers are shared between rigs; inverters and batteries belong to the site's solar setup. */
export type Slot = RigSlot | "controller" | "inverter" | "battery";
export type ArrayKind = "roof" | "row" | "field";
export type ProtectId = "mesh" | "tilt" | "robot" | "surge" | "racks" | "enclosure";
export type Sky = "sunny" | "cloudy" | "storm";
export type Tier = "rusty" | "stock" | "overclocked" | "rare" | "legendary";
export type Mode = "eco" | "normal" | "oc";
export type LocationId = "bedroom" | "garage" | "business" | "warehouse" | "datacenter";
export type RegionId = "hometown" | "tundra" | "desert" | "hydro" | "neon" | "mill" | "volcano";
export type SeasonKind = "test" | "sprint" | "week" | "fortnight";

export interface Model {
  id: string;
  slot: Slot;
  tier: Tier;
  name: string;
  blurb: string;
  price: number;
  hash?: number;
  watts?: number;
  heat?: number;
  cool?: number;
  cap?: number;
  eff?: number;
  bonus?: number;
  /** Controllers: rigs it can run, chance of a crash each second, seconds to restart by itself, and whether hackers are kept out. */
  rigs?: number;
  crash?: number;
  restart?: number;
  shield?: boolean;
  /** Controllers: warns before a part fails. */
  predicts?: boolean;
  /** Batteries: storage in kWh. */
  kwh?: number;
}

export interface Part {
  id: number;
  model: string;
  cond: number;
  max: number;
  /** Original "Inky Starter Rig" hardware: collectors pay extra for it. */
  original?: boolean;
  /** Set once the mining OS has warned about this part. */
  warned?: boolean;
  /** Controllers out of use keep their firewall and any crash or hacker lock here. Installing one moves these to its `Controller`. */
  firewall?: boolean;
  down?: string;
  until?: number;
}

/** An installed controller. `down` holds the reason it is offline, and `until` the time it comes back by itself (0: needs a reboot). */
export interface Controller {
  id: number;
  name: string;
  part: Part;
  down: string;
  until: number;
  firewall: boolean;
}

/** One rooftop panel, one panel row or one solar field. */
export interface SolarArray {
  id: number;
  kind: ArrayKind;
  cond: number;
  dirt: number;
  snow: number;
  paid: number;
}

export interface Rig {
  id: number;
  slot: number;
  name: string;
  gpu: Part | null;
  cooler: Part | null;
  psu: Part | null;
  /** Id of the installed controller this rig is connected to. */
  ctrl: number | null;
  mode: Mode;
  on: boolean;
  temp: number;
  downUntil: number;
  downReason: string;
}

export interface Listing {
  id: number;
  seller: string;
  mine: boolean;
  parts: Part[];
  title: string;
  price: number;
  until: number;
}

export interface Rival {
  name: string;
  skill: number;
  thrift: number;
  hash: number;
  cash: number;
}

export interface Delivery {
  id: number;
  parts: Part[];
  kit: boolean;
  /** Connect it to the solar setup when it arrives. */
  solar?: boolean;
  eta: number;
}

export interface ActiveEvent {
  type: EventType;
  until: number;
  model?: string;
}

export type EventType =
  | "heatwave" | "gridfail" | "bull" | "crash" | "tariff" | "shortage" | "recall"
  | "hack" | "powerdeal" | "inky" | "family" | "breaker" | "inspection" | "theft"
  | "flood" | "sandstorm" | "raid" | "fire" | "eruption" | "blizzard" | "halving"
  | "hail" | "lightning" | "snow" | "intrusion";

export interface Choice {
  type: EventType;
  title: string;
  body: string;
  until: number;
  options: { id: string; label: string }[];
  model?: string;
  cost?: number;
  controller?: number;
}

export interface LogEntry {
  id: number;
  t: number;
  text: string;
  tone: "good" | "bad" | "info";
}

export interface State {
  v: number;
  seed: number;
  nextId: number;
  season: number;
  kind: SeasonKind;
  players: number;
  startedAt: number;
  savedAt: number;
  t: number;
  length: number;
  ended: boolean;
  openingDone: boolean;

  cash: number;
  blots: number;
  autoSell: boolean;
  autoService: boolean;
  insured: boolean;
  scrap: number;
  minedTotal: number;
  feeBurned: number;

  location: LocationId;
  region: RegionId;
  movedAt: number;
  rentDue: number;
  arrears: number;
  missed: number;

  rigs: Rig[];
  parts: Part[];
  deliveries: Delivery[];
  controllers: Controller[];
  /** `stored` is battery charge in watt-seconds. */
  solar: { arrays: SolarArray[]; inverters: Part[]; batteries: Part[]; stored: number; saved: number; sold: number };
  /** Protection fitted to this site, with what was paid for it. */
  protect: Partial<Record<ProtectId, number>>;
  /** `cover` follows the sky: 0 clear, 0.5 cloudy, 1 storm. */
  sky: { type: Sky; until: number; cover: number };

  price: number;
  drift: number;
  shock: number;
  halvings: number;
  history: number[];

  minted: Record<string, number>;
  rivalOwned: Record<string, number>;
  rivals: Rival[];
  listings: Listing[];
  drop: { model: string; left: number; until: number } | null;
  nextDrop: number;

  active: ActiveEvent[];
  choice: Choice | null;
  nextEvent: number;
  outage: { reason: string; until: number; type: EventType } | null;
  inky: { until: number; x: number; legendary: boolean } | null;
  legendaryDrops: number;
  powerDealUntil: number;

  goals: string[];
  log: LogEntry[];
  acc: { rivals: number; market: number; sample: number };
}

export interface SeasonResult {
  season: number;
  kind: SeasonKind;
  rank: number;
  players: number;
  worth: number;
  winner: string;
  winnerWorth: number;
  at: number;
}
