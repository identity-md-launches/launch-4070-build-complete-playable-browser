export type Slot = "gpu" | "cooler" | "psu";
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
}

export interface Part {
  id: number;
  model: string;
  cond: number;
  max: number;
  /** Original "Inky Starter Rig" hardware: collectors pay extra for it. */
  original?: boolean;
}

export interface Rig {
  id: number;
  slot: number;
  name: string;
  gpu: Part | null;
  cooler: Part | null;
  psu: Part | null;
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
  | "flood" | "sandstorm" | "raid" | "fire" | "eruption" | "blizzard" | "halving";

export interface Choice {
  type: EventType;
  title: string;
  body: string;
  until: number;
  options: { id: string; label: string }[];
  model?: string;
  cost?: number;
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
