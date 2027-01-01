import { useSyncExternalStore } from "react";
import { play } from "../audio.ts";
import type { Result } from "./actions.ts";
import { SEASONS } from "./data.ts";
import { migrate } from "./migrate.ts";
import { createSeason, netWorth, rank, standings, step } from "./sim.ts";
import type { SeasonKind, SeasonResult, State } from "./types.ts";

const SAVE = "miner-tycoon:season", BACKUP = "miner-tycoon:season-v1", PAST = "miner-tycoon:results", PREFS = "miner-tycoon:prefs";

export interface Away { seconds: number; cash: number; worth: number; lines: string[] }
export interface Prefs { sound: boolean; motion: boolean }

const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? "null") as T | null; } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

// Infinity does not survive JSON, so player listings come back with `until: null`.
function load(): State {
  const saved = read<State>(SAVE);
  // Keep the untouched original next to the upgraded save
  if (saved?.v === 1) write(BACKUP, saved);
  const s = migrate(saved);
  if (!s) return createSeason("test", 1);
  for (const l of s.listings) if (l.until === null) l.until = Infinity;
  return s;
}

class Game {
  state: State = load();
  prefs: Prefs = read<Prefs>(PREFS) ?? { sound: true, motion: !matchMedia("(prefers-reduced-motion: reduce)").matches };
  results: SeasonResult[] = read<SeasonResult[]>(PAST) ?? [];
  away: Away | null = null;
  notice: { id: number; text: string } | null = null;
  canSave = true;
  private version = 0;
  private subs = new Set<() => void>();
  private lastSave = 0;
  private lastLog = 0;

  subscribe = (fn: () => void) => { this.subs.add(fn); return () => this.subs.delete(fn); };
  snapshot = () => this.version;
  notify() { this.version++; this.subs.forEach((f) => f()); }

  start() {
    this.lastLog = this.state.log[0]?.id ?? 0;
    this.advance();
    const timer = setInterval(() => this.advance(), 250);
    const save = () => this.save();
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", save);
    return () => { clearInterval(timer); window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", save); };
  }
  /** Bring the season up to the wall clock. Long gaps run in coarse steps and end with a summary. */
  advance(now = Date.now()) {
    const s = this.state, real = Math.max(0, (now - s.savedAt) / 1000);
    if (!s.ended && real > 0) {
      const away = real > 120, before = { cash: s.cash, worth: netWorth(s), id: s.nextId };
      let left = real * SEASONS[s.kind].pace;
      const size = away ? 10 : real > 5 ? 2 : left;
      while (left > 1e-6 && !s.ended) { const dt = Math.min(size, left); step(s, dt, !away); left -= dt; }
      if (away) {
        const lines = s.log.filter((l) => l.id >= before.id && l.tone !== "info").slice(0, 5).map((l) => l.text);
        this.away = { seconds: real, cash: s.cash - before.cash, worth: netWorth(s) - before.worth, lines };
      }
      if (s.ended) this.finish();
    }
    s.savedAt = now;
    if (this.notice && now - this.notice.id > 7000) this.notice = null;
    const top = s.log[0];
    if (top && top.id !== this.lastLog) { this.lastLog = top.id; if (!this.away) play(top.tone === "bad" ? "alert" : top.tone === "good" ? "coin" : "tap"); }
    if (now - this.lastSave > 5000) this.save(now);
    this.notify();
  }
  private finish() {
    const s = this.state, w = standings(s)[0];
    this.results = [{ season: s.season, kind: s.kind, rank: rank(s), players: s.players, worth: netWorth(s), winner: w.name, winnerWorth: w.worth, at: Date.now() }, ...this.results].slice(0, 12);
    write(PAST, this.results);
    this.save();
  }
  save(now = Date.now()) { this.lastSave = now; this.canSave = write(SAVE, this.state); }

  /** Run a player action. Problems show as a notice and are returned to the caller. */
  act(fn: (s: State) => Result, sound: "tap" | "buy" | "gift" = "tap"): Result {
    const err = this.state.ended ? "This season is over. Start a new one from Settings." : fn(this.state);
    if (err) { this.notice = { id: Date.now(), text: err }; play("error"); }
    else { this.notice = null; this.state.openingDone = true; play(sound); this.save(); }
    this.notify();
    return err;
  }
  dismiss() { this.notice = null; this.notify(); }
  closeAway() { this.away = null; this.notify(); }
  setPrefs(p: Partial<Prefs>) { this.prefs = { ...this.prefs, ...p }; write(PREFS, this.prefs); this.notify(); }
  newSeason(kind: SeasonKind, players: number) {
    this.state = createSeason(kind, this.state.season + 1, players);
    this.away = null; this.notice = null; this.lastLog = this.state.log[0].id;
    this.save(); this.notify();
  }
}

export const game = new Game();
export function useGame(): Game {
  useSyncExternalStore(game.subscribe, game.snapshot);
  return game;
}
/** Simulated seconds as real time for this season's pace. */
export function clock(s: State, sim: number): string {
  const t = Math.max(0, Math.ceil(sim / SEASONS[s.kind].pace));
  return duration(t);
}
export function duration(t: number): string {
  t = Math.round(t);
  if (t >= 86400) return `${Math.floor(t / 86400)}d ${Math.floor((t % 86400) / 3600)}h`;
  if (t >= 3600) return `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m`;
  if (t >= 60) return `${Math.floor(t / 60)}m ${String(t % 60).padStart(2, "0")}s`;
  return `${t}s`;
}
