import { useId, useState, type ReactNode } from "react";
import * as A from "../game/actions.ts";
import { FRY, HOT, LOCATION, MARKET_FEE, MODEL, MODELS, SEASONS, SLOT_LABEL } from "../game/data.ts";
import { askRatio, canRepair, capacityOf, controllerIssue, controllerOf, freeOn, money, netWorth, partsValue, preview, rank, repairCost, rigParts, rigProfit, rigsOn, standings, storePrice, supplyLeft, totals } from "../game/sim.ts";
import { clock, duration, game } from "../game/store.ts";
import type { Controller, Part, Rig, RigSlot, SeasonKind, Slot } from "../game/types.ts";
import { ControllerNote, Deliveries, Dialog, PartIcon, PartRow, Segmented, TierTag, Toggle, condition, statLine, watts } from "./bits.tsx";
import { sellTime } from "./selltime.ts";

/** What fitting a part would do to a rig, so the choice does not need a calculator. */
function Outcome({ rig, part }: { rig: Rig; part: Part }) {
  const s = game.state, m = MODEL[part.model];
  if (m.slot === "controller") return <>{statLine(m)}. <ControllerNote part={part} /></>;
  const x = preview(s, rig, part);
  if (!x.running) return <>{x.issue}</>;
  const heat = x.target > FRY ? "will fry" : x.target > HOT ? "will overheat" : "";
  return <span className={heat || x.overloaded ? "bad" : ""}>Earns {money(rigProfit(s, x, false))}/s at {Math.round(x.target)}°C{heat ? `, ${heat}` : ""}{x.overloaded ? ", overloads the power supply" : ""}</span>;
}
const controllerLoad = (c: Controller) => { const n = rigsOn(game.state, c).length, cap = capacityOf(c); return cap > 100 ? `Runs ${n} rig${n === 1 ? "" : "s"}` : `Runs ${n} of ${cap} rig${cap === 1 ? "" : "s"}`; };

const RIG_SLOTS: Slot[] = ["gpu", "cooler", "psu", "controller"];
export function SwapDialog({ rigId, slot: first, onClose }: { rigId: number; slot: Slot; onClose: () => void }) {
  const s = game.state, r = A.findRig(s, rigId), [err, setErr] = useState(""), [slot, setSlot] = useState(first);
  if (!r) return null;
  const done = (e: string | null) => { if (e) setErr(e); else onClose(); };
  const ctrl = controllerOf(s, r), isCtrl = slot === "controller", cur = isCtrl ? ctrl?.part ?? null : r[slot as RigSlot];
  const stored = A.storedFor(s, slot), others = isCtrl ? s.controllers.filter((c) => c !== ctrl) : [];
  const store = MODELS.filter((m) => m.slot === slot && (m.tier === "rusty" || m.tier === "stock" || s.drop?.model === m.id));
  const fresh = (model: string): Part => ({ id: -1, model, cond: 100, max: 100 });
  const market = s.listings.filter((l) => !l.mine && l.parts.length === 1 && MODEL[l.parts[0].model].slot === slot).sort((a, b) => askRatio(s, a) - askRatio(s, b)).slice(0, 5);
  const now = cur ? ` now ${isCtrl ? `runs on ${ctrl!.name}` : `has ${MODEL[cur.model].name}`}: ${statLine(MODEL[cur.model]).replace(/^Runs/, "runs")}, ${condition(cur).toLowerCase()}. ${isCtrl ? "It stays in place while it still runs other rigs." : "The old part goes to storage."}` : isCtrl ? " has no controller, so it cannot mine." : "";
  return (
    <Dialog title={`${cur ? "Swap" : "Fit"} ${SLOT_LABEL[slot].toLowerCase()}`} onClose={onClose}>
      <Segmented label="Part to change" value={slot} options={RIG_SLOTS.map((id) => ({ id, label: id === "psu" ? "Power" : SLOT_LABEL[id] }))} onChange={(v) => { setSlot(v); setErr(""); }} />
      <p className="note">{r.name}{now}</p>
      <p className="alert-line" role="alert">{err}</p>
      {others.length > 0 && <section><h3>Installed here</h3><ul className="rows">{others.map((c) => <PartRow key={c.id} model={c.part.model} title={c.name} detail={`${controllerLoad(c)}, ${condition(c.part).toLowerCase()}`} note={controllerIssue(c)}><button type="button" disabled={freeOn(s, c) <= 0} onClick={() => done(game.act((q) => A.connectRig(q, rigId, c.id)))}>{freeOn(s, c) <= 0 ? "Full" : "Connect"}</button></PartRow>)}</ul></section>}
      {stored.length > 0 && <section><h3>In storage</h3><ul className="rows">{stored.map((p) => <PartRow key={p.id} model={p.model} detail={condition(p)} note={p.cond > 0 ? <Outcome rig={r} part={p} /> : undefined}>
        {canRepair(p) && <button type="button" onClick={() => setErr(game.act((q) => A.service(q, [p]), "buy") ?? "")}>Repair {money(repairCost(s, p))}</button>}
        {p.cond > 0 && <button type="button" onClick={() => done(game.act((q) => A.fitPart(q, rigId, p.id)))}>Fit</button>}
      </PartRow>)}</ul></section>}
      <Deliveries />
      <section><h3>New from the store</h3><ul className="rows">{store.map((m) => {
        const out = supplyLeft(s, m.id) <= 0;
        return <PartRow key={m.id} model={m.id} note={isCtrl ? undefined : <Outcome rig={r} part={fresh(m.id)} />}><button type="button" disabled={out} onClick={() => done(game.act((q) => A.buyPart(q, m.id, rigId), "buy"))}>{out ? "Sold out" : `Fit for ${money(storePrice(s, m.id))}`}</button></PartRow>;
      })}</ul></section>
      {market.length > 0 && <section><h3>Used from the market</h3><ul className="rows">{market.map((l) => <PartRow key={l.id} model={l.parts[0].model} detail={condition(l.parts[0])} note={<Outcome rig={r} part={l.parts[0]} />}><button type="button" onClick={() => done(game.act((q) => A.buyListing(q, l.id) ?? A.fitPart(q, rigId, l.parts[0].id), "buy"))}>Fit for {money(l.price)}</button></PartRow>)}</ul></section>}
      {cur && !isCtrl && <div className="button-row"><button type="button" onClick={() => done(game.act((q) => A.removePart(q, rigId, slot)))}>Take it out and store it</button></div>}
    </Dialog>
  );
}

/** Choose which rig gets a stored part. */
export function FitDialog({ partId, onClose, onBuild }: { partId: number; onClose: () => void; onBuild: () => void }) {
  const s = game.state, p = s.parts.find((x) => x.id === partId), [err, setErr] = useState("");
  if (!p) return null;
  const m = MODEL[p.model], isCtrl = m.slot === "controller", done = (e: string | null) => { if (e) setErr(e); else onClose(); };
  return (
    <Dialog title={`Fit ${m.name}`} onClose={onClose}>
      <p className="note">{SLOT_LABEL[m.slot]}: {statLine(m)}, {condition(p).toLowerCase()}. <ControllerNote part={p} /></p>
      <p className="alert-line" role="alert">{err}</p>
      {isCtrl && <div className="button-row"><button type="button" className="primary" onClick={() => done(game.act((q) => A.installStored(q, p.id)))}>Install it for new rigs</button></div>}
      {s.rigs.length ? (
        <section><h3>{isCtrl ? "Or install it and move a rig to it" : "Choose a rig"}</h3>
          <ul className="rows">{s.rigs.map((r) => {
            const old = isCtrl ? controllerOf(s, r)?.part ?? null : r[m.slot as RigSlot];
            return (
              <li key={r.id} className="row plain-row">
                <div className="row-main"><p className="row-title">{r.name}</p>
                  <p className="row-detail">{old ? `Now ${isCtrl ? controllerOf(s, r)!.name : MODEL[old.model].name}, ${condition(old).toLowerCase()}` : `No ${SLOT_LABEL[m.slot].toLowerCase()}`}</p>
                  {!isCtrl && <p className="row-detail"><Outcome rig={r} part={p} /></p>}</div>
                <div className="row-actions"><button type="button" aria-label={`Fit to ${r.name}`} onClick={() => done(game.act((q) => A.fitPart(q, r.id, p.id)))}>Fit</button></div>
              </li>
            );
          })}</ul></section>
      ) : !isCtrl && <><p>There is no rig to fit it to yet.</p><div className="button-row"><button type="button" className="primary" onClick={onBuild}>Build a rig from storage</button></div></>}
    </Dialog>
  );
}

const BUILD_SLOTS: { slot: RigSlot; required: boolean }[] = [{ slot: "gpu", required: true }, { slot: "psu", required: true }, { slot: "cooler", required: false }];
function PickCard({ name, checked, onPick, model, title, detail, disabled, children }: { name: string; checked: boolean; onPick: () => void; model?: string; title: ReactNode; detail: ReactNode; disabled?: boolean; children?: ReactNode }) {
  return (
    <li className="pick">
      <label>
        <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onPick} />
        {model ? <PartIcon model={model} /> : <span className="part-icon empty" aria-hidden="true" />}
        <span className="choice-body"><span className="row-title">{title}</span><span className="row-detail">{detail}</span></span>
      </label>
      {children}
    </li>
  );
}

export function BuildDialog({ onClose, onBuilt }: { onClose: () => void; onBuilt: (id: number) => void }) {
  const s = game.state, [mine, setMine] = useState<Partial<A.BuildPick>>({}), [err, setErr] = useState(""), group = useId();
  // A choice stands while its part exists. Anything else follows the best available part
  const auto = A.defaultPick(s), has = (id: number | null | undefined) => id === null || s.parts.some((p) => p.id === id), chosen = A.pickedController(s, mine.ctrl ?? null);
  const pick: A.BuildPick = {
    gpu: mine.gpu != null && has(mine.gpu) ? mine.gpu : auto.gpu,
    psu: mine.psu != null && has(mine.psu) ? mine.psu : auto.psu,
    cooler: mine.cooler !== undefined && has(mine.cooler) ? mine.cooler : auto.cooler,
    ctrl: (chosen.installed && freeOn(s, chosen.installed) > 0) || chosen.part ? mine.ctrl! : auto.ctrl,
  };
  const set = (p: Partial<A.BuildPick>) => { setErr(""); setMine((m) => ({ ...m, ...p })); };
  const problems = A.buildProblems(s, pick), x = A.buildPreview(s, pick), live = x?.running ? x : null, outage = A.pickedOutage(s, pick), load = totals(s).watts, loc = LOCATION[s.location];
  const wait = outage && (outage.left > 0 ? `${outage.restarts ? "It is back in" : "You can reboot it in"} ${clock(s, outage.left)}.` : "Reboot it to start mining.");
  const warnings = live ? [
    outage ? `${outage.name} is offline: ${outage.down.toLowerCase()}. This rig earns nothing until it is back. ${wait}` : "",
    live.target > FRY ? `It will fry itself at ${Math.round(live.target)}°C. Pick stronger cooling.` : live.target > HOT ? `It will overheat at ${Math.round(live.target)}°C. Pick stronger cooling.` : "",
    live.overloaded ? `The power supply is overloaded at ${Math.round(live.load * 100)}%. Pick a bigger one.` : "",
    load + live.watts > loc.breaker ? `Total load would be ${watts(load + live.watts)}, over the ${watts(loc.breaker)} breaker here.` : "",
  ].filter(Boolean) : [];
  const fix = (p: Part, then: Partial<A.BuildPick>) => canRepair(p) && (
    <button type="button" aria-label={`Repair ${money(repairCost(s, p))}, ${MODEL[p.model].name}`} onClick={() => { const e = game.act((q) => A.service(q, [p]), "buy"); setErr(e ?? ""); if (!e) setMine((m) => ({ ...m, ...then })); }}>Repair {money(repairCost(s, p))}</button>
  );
  const build = () => { const e = game.act((q) => A.buildFromStorage(q, pick), "buy"); if (e) setErr(e); else onBuilt(game.state.rigs.at(-1)!.id); };
  const spare = [...A.storedFor(s, "inverter"), ...A.storedFor(s, "battery")], ctrls = A.storedFor(s, "controller");
  const words = (p: Part) => <>{p.cond <= 0 ? <span className="bad">Worn out</span> : condition(p)}. {statLine(MODEL[p.model])}{MODEL[p.model].slot === "controller" && <>. <ControllerNote part={p} /></>}</>;
  const title = (p: Part) => <>{MODEL[p.model].name} <TierTag tier={MODEL[p.model].tier} /></>;
  const profit = live ? rigProfit(s, live) : 0;
  return (
    <Dialog title="Build a rig from storage" onClose={onClose} wide>
      <div className="slots">
        {BUILD_SLOTS.map(({ slot, required }) => {
          const list = A.storedFor(s, slot), value = pick[slot];
          return (
            <fieldset key={slot} className="slot"><legend><span className="field-label">{SLOT_LABEL[slot]}</span> <span className="note">{required ? "Required" : "Optional"}</span></legend>
              <ul className="rows">
                {list.map((p) => <PickCard key={p.id} name={`${group}-${slot}`} checked={value === p.id} onPick={() => set({ [slot]: p.id })} model={p.model} title={title(p)} detail={words(p)}>{fix(p, { [slot]: p.id })}</PickCard>)}
                {!required && <PickCard name={`${group}-${slot}`} checked={value === null} onPick={() => set({ [slot]: null })} title="No cooling" detail="Only tiny rigs in cold places get away with it" />}
              </ul>
              {required && !list.length && <p className="note">None in storage.</p>}
            </fieldset>
          );
        })}
        <fieldset className="slot"><legend><span className="field-label">{SLOT_LABEL.controller}</span> <span className="note">Required</span></legend>
          <ul className="rows">
            {s.controllers.map((c) => {
              const full = freeOn(s, c) <= 0;
              return <PickCard key={c.id} name={`${group}-ctrl`} checked={pick.ctrl === `c:${c.id}`} disabled={full || c.part.cond <= 0} onPick={() => set({ ctrl: `c:${c.id}` })} model={c.part.model} title={<>{c.name} <span className="note">Installed</span></>} detail={<>{controllerLoad(c)}{full ? ", full" : ""}. {controllerIssue(c)}</>}>{c.part.cond <= 0 && fix(c.part, full ? {} : { ctrl: `c:${c.id}` })}{A.canReboot(s, c) && <button type="button" aria-label={`Reboot ${c.name}`} onClick={() => setErr(game.act((q) => A.reboot(q, c.id)) ?? "")}>Reboot</button>}</PickCard>;
            })}
            {ctrls.map((p) => <PickCard key={p.id} name={`${group}-ctrl`} checked={pick.ctrl === `p:${p.id}`} onPick={() => set({ ctrl: `p:${p.id}` })} model={p.model} title={title(p)} detail={words(p)}>{fix(p, { ctrl: `p:${p.id}` })}</PickCard>)}
          </ul>
          {!s.controllers.length && !ctrls.length && <p className="note">None installed or in storage.</p>}
        </fieldset>
      </div>
      {spare.length > 0 && <section><h3>Inverters and batteries</h3><p className="note">These are not part of a rig. Connect them under Power.</p><ul className="rows">{spare.map((p) => <PartRow key={p.id} model={p.model} detail={`${SLOT_LABEL[MODEL[p.model].slot]}, ${condition(p).toLowerCase()}`}>{fix(p, {})}</PartRow>)}</ul></section>}
      <Deliveries />
      <div className="sticky-action build-foot">
        {live && outage && <p className="warn">Once the controller is online:</p>}
        <dl className="facts four" aria-label="What this rig would do">
          <div><dt>Hashrate</dt><dd>{live ? `${live.hash.toFixed(live.hash < 100 ? 1 : 0)} MH/s` : "–"}</dd></div>
          <div><dt>Profit</dt><dd className={!live ? "" : profit < 0 ? "bad" : "good"}>{live ? `${money(profit)}/s` : "–"}</dd></div>
          <div><dt>Draw</dt><dd className={live?.overloaded ? "bad" : ""}>{live ? watts(live.watts) : "–"}</dd></div>
          <div><dt>Heat</dt><dd className={live && live.target > HOT ? "bad" : ""}>{live ? `${Math.round(live.target)}°C` : "–"}</dd></div>
        </dl>
        <div role="status" className="build-status">
          {problems.length > 0 ? <><p className="bad">{problems.length === 1 ? "One thing to fix first:" : `${problems.length} things to fix first:`}</p><ul className="problems">{problems.map((p) => <li key={p.id}>{p.text}</li>)}</ul></>
            : warnings.length ? <ul className="problems warn">{warnings.map((w) => <li key={w}>{w}</li>)}</ul> : <p className="good">Ready to build. It stays cool and within its power supply.</p>}
        </div>
        <p className="alert-line" role="alert">{err}</p>
        <button type="button" className="primary" disabled={problems.length > 0} onClick={build}>Build this rig</button>
      </div>
    </Dialog>
  );
}

/** Every rig with the controller that runs it. */
export function ControllersDialog({ onClose }: { onClose: () => void }) {
  const s = game.state, [err, setErr] = useState("");
  return (
    <Dialog title="Move rigs between controllers" onClose={onClose}>
      <ul className="plain note">{s.controllers.map((c) => <li key={c.id}>{c.name}: {controllerLoad(c).toLowerCase()}{controllerIssue(c) && <span className="bad">. {controllerIssue(c)}</span>}</li>)}</ul>
      <p className="alert-line" role="alert">{err}</p>
      <ul className="rows">{s.rigs.map((r) => {
        const on = controllerOf(s, r);
        return (
          <li key={r.id}><label className="field inline"><span>{r.name}</span>
            <select value={on?.id ?? ""} onChange={(e) => setErr(game.act((q) => A.connectRig(q, r.id, Number(e.target.value))) ?? "")}>
              {!on && <option value="">No controller</option>}
              {s.controllers.map((c) => <option key={c.id} value={c.id} disabled={on !== c && (freeOn(s, c) <= 0 || c.part.cond <= 0)}>{c.name}{on !== c && freeOn(s, c) <= 0 ? ", full" : c.part.cond <= 0 ? ", worn out" : ""}</option>)}
            </select></label></li>
        );
      })}</ul>
      <div className="button-row end"><button type="button" className="primary" onClick={onClose}>Done</button></div>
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
        <dt>Controllers</dt><dd>Every rig needs a computer. An Old Laptop runs one rig and waits for a reboot when it crashes. Bigger ones run more rigs and restart themselves.</dd>
        <dt>Power</dt><dd>Your power supply must carry the miner, and the building’s breaker must carry every rig.</dd>
        <dt>Solar</dt><dd>Panels need an inverter. They cover part of your bill by day, batteries carry the surplus into the night, and some regions buy what is left.</dd>
        <dt>Weather</dt><dd>Clouds halve solar power and storms stop it. Hail, sand, snow, lightning and floods do damage unless you buy protection.</dd>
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
  const a = game.away!, s = game.state, down = s.controllers.filter((c) => A.canReboot(s, c));
  return (
    <Dialog title="While you were away" onClose={onClose}>
      <p>Your rigs ran for {duration(a.seconds)}. Cash {a.cash >= 0 ? "rose" : "fell"} by {money(Math.abs(a.cash))} and net worth {a.worth >= 0 ? "rose" : "fell"} by {money(Math.abs(a.worth))}.</p>
      {a.lines.length > 0 && <ul className="plain">{a.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      {down.length > 0 && <p className="alert-line">{down.map((c) => c.name).join(", ")} {down.length > 1 ? "are" : "is"} still down. A controller that restarts itself keeps rigs running while you are away.</p>}
      <div className="button-row end">
        <button type="button" className={down.length ? "" : "primary"} onClick={onClose}>Back to the rigs</button>
        {down.length > 0 && <button type="button" className="primary" onClick={() => { game.act(A.rebootAll); onClose(); }}>Reboot and go back</button>}
      </div>
    </Dialog>
  );
}
