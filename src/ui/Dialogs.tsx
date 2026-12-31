import { useState } from "react";
import * as A from "../game/actions.ts";
import { FRY, HOT, MARKET_FEE, MODEL, MODELS, SEASONS, SLOT_LABEL, WATT_PRICE } from "../game/data.ts";
import { askRatio, money, netWorth, partsValue, powerRate, preview, rank, rigParts, standings, storePrice, supplyLeft, totals } from "../game/sim.ts";
import { duration, game } from "../game/store.ts";
import type { Part, SeasonKind, Slot } from "../game/types.ts";
import { Dialog, PartRow, Segmented, Toggle, condition, statLine } from "./bits.tsx";
import { sellTime } from "./selltime.ts";

export function SwapDialog({ rigId, slot: first, onClose }: { rigId: number; slot: Slot; onClose: () => void }) {
  const s = game.state, r = A.findRig(s, rigId), [err, setErr] = useState(""), [slot, setSlot] = useState(first);
  if (!r) return null;
  const done = (e: string | null) => { if (e) setErr(e); else onClose(); };
  const cur = r[slot];
  const stored = s.parts.filter((p) => MODEL[p.model].slot === slot && p.cond > 0).sort((a, b) => MODEL[b.model].price - MODEL[a.model].price).slice(0, 8);
  const store = MODELS.filter((m) => m.slot === slot && (m.tier === "rusty" || m.tier === "stock" || s.drop?.model === m.id));
  // Show what each option does to this rig, so the choice does not need a calculator
  const perHash = totals(s).perHash, rate = WATT_PRICE * powerRate(s);
  const outcome = (p: Part) => {
    const x = preview(s, r, p);
    if (!x.running) return x.issue;
    const heat = x.target > FRY ? "will fry" : x.target > HOT ? "will overheat" : "";
    return <span className={heat || x.overloaded ? "bad" : ""}>Earns {money(x.hash * perHash - x.watts * rate)}/s at {Math.round(x.target)}°C{heat ? `, ${heat}` : ""}{x.overloaded ? ", overloads the power supply" : ""}</span>;
  };
  const fresh = (model: string): Part => ({ id: -1, model, cond: 100, max: 100 });
  const market = s.listings.filter((l) => !l.mine && l.parts.length === 1 && MODEL[l.parts[0].model].slot === slot).sort((a, b) => askRatio(s, a) - askRatio(s, b)).slice(0, 5);
  return (
    <Dialog title={`${cur ? "Swap" : "Fit"} ${SLOT_LABEL[slot].toLowerCase()}`} onClose={onClose}>
      <Segmented label="Part to change" value={slot} options={(["gpu", "cooler", "psu"] as Slot[]).map((id) => ({ id, label: SLOT_LABEL[id] }))} onChange={(v) => { setSlot(v); setErr(""); }} />
      <p className="note">{r.name}{cur ? ` now has ${MODEL[cur.model].name}: ${statLine(MODEL[cur.model])}, ${condition(cur).toLowerCase()}. The old part goes to storage.` : ""}</p>
      <p className="alert-line" role="alert">{err}</p>
      {stored.length > 0 && <section><h3>In storage</h3><ul className="rows">{stored.map((p) => <PartRow key={p.id} model={p.model} detail={condition(p)} note={outcome(p)}><button type="button" onClick={() => done(game.act((q) => A.fitPart(q, rigId, p.id)))}>Fit</button></PartRow>)}</ul></section>}
      <section><h3>New from the store</h3><ul className="rows">{store.map((m) => {
        const out = supplyLeft(s, m.id) <= 0;
        return <PartRow key={m.id} model={m.id} note={outcome(fresh(m.id))}><button type="button" disabled={out} onClick={() => done(game.act((q) => A.buyPart(q, m.id, rigId), "buy"))}>{out ? "Sold out" : `Fit for ${money(storePrice(s, m.id))}`}</button></PartRow>;
      })}</ul></section>
      {market.length > 0 && <section><h3>Used from the market</h3><ul className="rows">{market.map((l) => <PartRow key={l.id} model={l.parts[0].model} detail={condition(l.parts[0])} note={outcome(l.parts[0])}><button type="button" onClick={() => done(game.act((q) => A.buyListing(q, l.id) ?? A.fitPart(q, rigId, l.parts[0].id), "buy"))}>Fit for {money(l.price)}</button></PartRow>)}</ul></section>}
      {cur && <div className="button-row"><button type="button" onClick={() => done(game.act((q) => A.removePart(q, rigId, slot)))}>Take it out and store it</button></div>}
    </Dialog>
  );
}

export function SellDialog({ rigId, partId, onClose }: { rigId?: number; partId?: number; onClose: () => void }) {
  const s = game.state, rig = rigId === undefined ? undefined : A.findRig(s, rigId), part = s.parts.find((p) => p.id === partId);
  const parts: Part[] = rig ? rigParts(rig) : part ? [part] : [];
  const fair = partsValue(s, parts), [text, setText] = useState(String(fair)), [err, setErr] = useState("");
  if (!parts.length) return null;
  const price = Number(text), valid = Number.isFinite(price) && price >= 1, name = rig ? rig.name : MODEL[parts[0].model].name;
  const submit = () => {
    if (!valid) { setErr("Enter a price of at least $1."); document.getElementById("ask")?.focus(); return; }
    const e = game.act((q) => (rig ? A.sellRig(q, rig.id, price) : A.sellPart(q, part!.id, price)));
    if (e) setErr(e); else onClose();
  };
  return (
    <Dialog title={`Sell ${name}`} onClose={onClose}>
      <p>{rig ? "The whole rig goes to the market and stops earning until it sells." : "The part leaves storage until it sells."} The going rate is {money(fair)}.</p>
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="field" htmlFor="ask"><span>Asking price in dollars</span></label>
        <input id="ask" name="price" type="number" inputMode="numeric" min={1} step={1} autoComplete="off" value={text} aria-invalid={!!err} aria-describedby="ask-help ask-error" onChange={(e) => { setText(e.target.value); setErr(""); }} />
        <p id="ask-error" className="alert-line" role="alert">{err}</p>
        <div className="button-row" role="group" aria-label="Quick prices">
          {([["10% under", 0.9], ["Going rate", 1], ["20% over", 1.2]] as const).map(([l, k]) => <button key={l} type="button" onClick={() => { setText(String(Math.max(1, Math.round(fair * k)))); setErr(""); }}>{l}</button>)}
        </div>
        <p id="ask-help" className="note">{valid ? `Usually sells in ${sellTime(price, fair, s.listings.filter((l) => l.mine).length + 1)}. You keep ${money(price * (1 - MARKET_FEE))} after the ${MARKET_FEE * 100}% burned fee.` : "Enter a price to see how fast it may sell."}</p>
        <div className="button-row end"><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="primary">List for sale</button></div>
      </form>
    </Dialog>
  );
}

export function ScrapDialog({ partId, onClose }: { partId: number; onClose: () => void }) {
  const p = game.state.parts.find((x) => x.id === partId);
  if (!p) return null;
  return (
    <Dialog title={`Scrap ${MODEL[p.model].name}?`} onClose={onClose}>
      <p>You get {A.scrapYield(p)} scrap. The part is destroyed and does not return to the season’s supply.</p>
      <div className="button-row end"><button type="button" onClick={onClose}>Cancel</button><button type="button" className="danger" onClick={() => { game.act((s) => A.scrapPart(s, partId)); onClose(); }}>Scrap this part</button></div>
    </Dialog>
  );
}

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose}>
      <dl className="help">
        <dt>Goal</dt><dd>Finish the season with the highest net worth: cash, blots, parts and property.</dd>
        <dt>Mining</dt><dd>All miners share one block reward. Your cut is your share of the network’s hashrate, so it shrinks as rivals grow.</dd>
        <dt>Heat</dt><dd>Above 88°C a rig glows red, slows down and wears fast. Above 98°C it can fry. Fit better cooling or switch to Eco.</dd>
        <dt>Power</dt><dd>Your power supply must carry the miner, and the building’s breaker must carry every rig.</dd>
        <dt>Halvings</dt><dd>Rewards halve three times a season. The price tends to recover later, so keep cash for the gap.</dd>
        <dt>Blots</dt><dd>The in-game coin. It sells itself by default, or you can hold it and pick your moment.</dd>
        <dt>Time</dt><dd>The season runs on the real clock and keeps going while this page is closed. Progress is saved in this browser only.</dd>
        <dt>Money</dt><dd>Game money only. Nothing here can be bought with, or turned into, real money.</dd>
        <dt>Scene</dt><dd>Drag to look around, use the plus and minus buttons to zoom, and select a rig to manage it.</dd>
      </dl>
    </Dialog>
  );
}

export function SettingsDialog({ onClose, onNew }: { onClose: () => void; onNew: () => void }) {
  return (
    <Dialog title="Settings" onClose={onClose}>
      <Toggle checked={game.prefs.sound} onChange={() => game.setPrefs({ sound: !game.prefs.sound })} label="Sound effects" />
      <Toggle checked={game.prefs.motion} onChange={() => game.setPrefs({ motion: !game.prefs.motion })} label="Scene animation" hint="Fans, lights and characters move" />
      <div className="button-row"><button type="button" onClick={onNew}>Start a new season</button></div>
    </Dialog>
  );
}

export function SeasonDialog({ onClose, first }: { onClose: () => void; first: boolean }) {
  const s = game.state, [kind, setKind] = useState<SeasonKind>(s.kind === "test" && s.ended ? "week" : "test"), [players, setPlayers] = useState(s.players);
  return (
    <Dialog title="Start a new season" onClose={onClose}>
      {!first && !s.ended && <p className="alert-line">This ends season {s.season} now. Your rigs, cash and rank in it are lost.</p>}
      <p className="note">Everyone resets to the Inky Starter Rig.</p>
      <fieldset className="choices"><legend className="field-label">Season length</legend>
        {(Object.keys(SEASONS) as SeasonKind[]).map((k) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><span className="choice-body"><span className="row-title">{SEASONS[k].name}</span><span className="row-detail">{SEASONS[k].length}. {SEASONS[k].note}.</span></span></label>)}
      </fieldset>
      <label className="field"><span>Miners in the season</span>
        <select value={players} onChange={(e) => setPlayers(Number(e.target.value))}>{[50, 100, 200].map((n) => <option key={n} value={n}>{n} miners, {Math.round((n * 3) / 100)} of each Legendary</option>)}</select>
      </label>
      <div className="button-row end"><button type="button" onClick={onClose}>Cancel</button><button type="button" className="primary" onClick={() => { game.newSeason(kind, players); onClose(); }}>Start season {s.season + 1}</button></div>
    </Dialog>
  );
}

export function EndDialog({ onNew, onClose }: { onNew: () => void; onClose: () => void }) {
  const s = game.state, place = rank(s), top = standings(s).slice(0, 5);
  return (
    <Dialog title={place === 1 ? `You won season ${s.season}` : `Season ${s.season} is over`} onClose={onClose}>
      <p>You finished number {place} of {s.players} with a net worth of {money(netWorth(s))}. {place === 1 ? "Every other miner is behind you." : `${top[0].name} won with ${money(top[0].worth)}.`}</p>
      <ol className="podium">{top.map((r) => <li key={r.name} className={r.you ? "you" : ""}><span>{r.name}</span><span>{money(r.worth)}</span></li>)}</ol>
      <div className="button-row end"><button type="button" onClick={onClose}>Look around</button><button type="button" className="primary" onClick={onNew}>Choose the next season</button></div>
    </Dialog>
  );
}

export function AwayDialog({ onClose }: { onClose: () => void }) {
  const a = game.away!;
  return (
    <Dialog title="While you were away" onClose={onClose}>
      <p>Your rigs ran for {duration(a.seconds)}. Cash {a.cash >= 0 ? "rose" : "fell"} by {money(Math.abs(a.cash))} and net worth {a.worth >= 0 ? "rose" : "fell"} by {money(Math.abs(a.worth))}.</p>
      {a.lines.length > 0 && <ul className="plain">{a.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      <div className="button-row end"><button type="button" className="primary" onClick={onClose}>Back to the rigs</button></div>
    </Dialog>
  );
}
