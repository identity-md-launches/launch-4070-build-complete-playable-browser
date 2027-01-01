import { useState } from "react";
import * as A from "../game/actions.ts";
import { LOCATION, LOCATIONS, REGION, REGIONS, SEASONS } from "../game/data.ts";
import { breakLabel } from "./format.ts";
import { money, nextHalving, rentAmount, reward, seasonDay, standings, totals } from "../game/sim.ts";
import { siteValue } from "../game/power.ts";
import { familyMood } from "../game/events.ts";
import { clock, game } from "../game/store.ts";
import type { LocationId, RegionId } from "../game/types.ts";
import type { Nav } from "./App.tsx";
import { Meter } from "./bits.tsx";
import { Insurance } from "./PowerPanel.tsx";

export function PlacesPanel({ nav }: { nav: Nav }) {
  const s = game.state, loc = LOCATION[s.location], here = LOCATIONS.indexOf(loc);
  const [place, setPlace] = useState<LocationId>(() => (LOCATIONS[here + 1] ?? loc).id);
  const [region, setRegion] = useState<RegionId>(s.region);
  const target = LOCATION[place], reg: RegionId = place === "bedroom" ? "hometown" : region;
  const same = place === s.location && reg === s.region, cost = A.moveCost(s, place, reg), lost = Math.max(0, s.rigs.length - target.slots);
  const mood = familyMood(s);
  return (
    <>
      <section aria-labelledby="here-title">
        <h2 id="here-title">You are in: {loc.name.toLowerCase()}{s.region !== "hometown" ? `, ${REGION[s.region].name}` : ""}</h2>
        <dl className="facts">
          <div><dt>{loc.owned ? "Upkeep" : "Rent"}</dt><dd>{rentAmount(s) ? `${money(rentAmount(s))} in ${clock(s, s.rentDue - s.t)}` : "Free"}</dd></div>
          <div><dt>Breaker</dt><dd>{(loc.breaker / 1000).toFixed(1)} kW</dd></div>
          {A.leaseLeft(s) > 0 && <div><dt>Lease lock</dt><dd>{clock(s, A.leaseLeft(s))}</dd></div>}
          {s.location === "bedroom" && <div><dt>Family patience</dt><dd className="cond"><Meter value={100 - mood * 100} label={`${Math.round(100 - mood * 100)}% patience left`} /> {mood > 0.7 ? "Running out" : mood > 0.4 ? "Tested" : "Fine"}</dd></div>}
        </dl>
        {s.arrears > 0 && <p className="alert-line">You owe {money(s.arrears)}. Miss {3 - s.missed} more and you are evicted.</p>}
        {s.location !== "bedroom" && <Insurance />}
      </section>
      <section aria-labelledby="move-title">
        <h2 id="move-title">Move your operation</h2>
        <fieldset className="choices"><legend className="field-label">Place</legend>
          {LOCATIONS.map((l) => (
            <label key={l.id}>
              <input type="radio" name="place" value={l.id} checked={place === l.id} onChange={() => setPlace(l.id)} />
              <span className="choice-body">
                <span className="row-title">{l.name}{l.id === s.location && <span className="good"> You are here</span>}</span>
                <span className="row-detail">{l.slots} rigs, {l.rent ? `${money(l.rent)} every 5 days` : "no rent"}, power at {Math.round(l.power * 100)}%{l.deposit ? `, ${money(l.deposit)} deposit` : ""}</span>
                <span className="row-detail">{l.perk}. {l.risk}.</span>
                <span className="row-detail">Solar: {l.solar.roof ? `${l.solar.roof} rooftop panels` : `${l.solar.row} panel rows and ${l.solar.field} solar field${l.solar.field > 1 ? "s" : ""}`}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {place !== "bedroom" && (
          <fieldset className="choices"><legend className="field-label">Region</legend>
            {REGIONS.map((r) => (
              <label key={r.id}>
                <input type="radio" name="region" value={r.id} checked={region === r.id} onChange={() => setRegion(r.id)} />
                <span className="choice-body"><span className="row-title">{r.name}</span><span className="row-detail">{r.good}. {r.bad}.</span><span className="row-detail">Sun {Math.round(r.sun * 100)}%, {Math.round(r.sun * r.winter * 100)}% in winter. {r.sell ? `Grid buys surplus at ${Math.round(r.sell * 100)}% of the day rate` : "No sell-back"}.</span></span>
              </label>
            ))}
          </fieldset>
        )}
        {!same && breakLabel(s) && <p className="alert-line">{breakLabel(s)}</p>}
        {!same && siteValue(s) > 0 && <p className="note">Panels and weather protection stay behind and sell for {money(siteValue(s))}, already counted in the price. Inverters, batteries and controllers come along.</p>}
        {!same && lost > 0 && <p className="alert-line">{lost} rig{lost > 1 ? "s" : ""} will not fit and will be taken apart into storage.</p>}
        <div className="sticky-action"><button type="button" className="primary" onClick={() => { if (!game.act((q) => A.move(q, place, reg), "buy")) nav.scene(); }}>
          {same ? "You are already here" : cost < 0 ? `Move and get ${money(-cost)} back` : `Move here for ${money(cost)}`}
        </button></div>
      </section>
    </>
  );
}

function Spark({ data, label }: { data: number[]; label: string }) {
  if (data.length < 2) return <p className="note">The price chart fills in as the season runs.</p>;
  const lo = Math.min(...data), hi = Math.max(...data), span = hi - lo || 1;
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * 300).toFixed(1)},${(66 - ((v - lo) / span) * 60).toFixed(1)}`).join(" ");
  return <svg className="spark" viewBox="0 0 300 72" preserveAspectRatio="none" role="img" aria-label={label}><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

export function RankingPanel({ nav }: { nav: Nav }) {
  const s = game.state, board = standings(s), me = board.findIndex((r) => r.you), half = nextHalving(s);
  const rows = board.map((r, i) => ({ ...r, place: i + 1 })).filter((_, i) => i < 10 || Math.abs(i - me) <= 2);
  return (
    <>
      <section aria-labelledby="board-title">
        <h2 id="board-title">Season {s.season} leaderboard</h2>
        <p className="note">Highest net worth when the season ends wins. The other {s.players - 1} miners are simulated in this browser.</p>
        <table className="board">
          <thead><tr><th scope="col">Rank</th><th scope="col">Miner</th><th scope="col">Hashrate</th><th scope="col">Net worth</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name} className={r.you ? "you" : ""}><td>{r.place}</td><th scope="row">{r.name}</th><td>{Math.round(r.hash).toLocaleString("en-US")}</td><td>{money(r.worth)}</td></tr>)}</tbody>
        </table>
      </section>
      <section aria-labelledby="net-title">
        <h2 id="net-title">Network and blot price</h2>
        <Spark data={s.history} label={`Recent blot price, now ${money(s.price)}`} />
        <dl className="facts">
          <div><dt>Blot price</dt><dd>{money(s.price)}</dd></div>
          <div><dt>Block reward</dt><dd>{reward(s).toFixed(2)} blots/s</dd></div>
          <div><dt>Difficulty</dt><dd>{totals(s).difficulty.toFixed(1)} times the start</dd></div>
          <div><dt>Next halving</dt><dd>{half === null ? "None left" : clock(s, half)}</dd></div>
          <div><dt>Day</dt><dd>{seasonDay(s)}</dd></div>
          <div><dt>Season ends</dt><dd>{clock(s, s.length - s.t)}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="past-title">
        <h2 id="past-title">Past seasons</h2>
        {game.results.length ? <ul className="plain">{game.results.map((r) => <li key={r.at}>Season {r.season}, {SEASONS[r.kind].name.toLowerCase()}: number {r.rank} of {r.players} with {money(r.worth)}. Won by {r.winner} with {money(r.winnerWorth)}.</li>)}</ul> : <p className="note">Your finished seasons appear here.</p>}
        <div className="button-row"><button type="button" onClick={nav.newSeason}>Start a new season</button></div>
      </section>
    </>
  );
}
