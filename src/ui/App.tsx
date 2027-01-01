import { useEffect, useRef, useState } from "react";
import * as A from "../game/actions.ts";
import { EVENT_INFO, claimInky, resolveChoice } from "../game/events.ts";
import { LOCATION, MODEL, REGION, SEASONS } from "../game/data.ts";
import { skyFactor, skyLabel } from "../game/power.ts";
import { controllerIssue, isNight, money, netWorth, nextHalving, rank, seasonDay, totals } from "../game/sim.ts";
import { clock, game, useGame } from "../game/store.ts";
import type { Slot } from "../game/types.ts";
import { play, setSound } from "../audio.ts";
import { INKY, INKY_PAL } from "../render/pix.ts";
import { Scene } from "../render/scene.ts";
import { AwayDialog, BuildDialog, ControllersDialog, EndDialog, FitDialog, HelpDialog, ScrapDialog, SeasonDialog, SellDialog, SettingsDialog, SwapDialog } from "./Dialogs.tsx";
import { Icon } from "./bits.tsx";
import { PowerMeter, PowerPanel } from "./PowerPanel.tsx";
import { RigsPanel } from "./RigsPanel.tsx";
import { MarketPanel, StorePanel, WorkshopPanel } from "./TradePanels.tsx";
import { PlacesPanel, RankingPanel } from "./WorldPanels.tsx";

const TABS = [["rigs", "Rigs"], ["store", "Store"], ["market", "Market"], ["workshop", "Workshop"], ["power", "Power"], ["places", "Places"], ["ranking", "Ranking"]] as const;
export type Tab = (typeof TABS)[number][0];
type Modal = { kind: "help" | "settings" | "season" | "build" | "controllers" } | { kind: "fit"; part: number } | { kind: "swap"; rig: number; slot: Slot } | { kind: "sell"; rig?: number; part?: number } | { kind: "scrap"; part: number } | null;
export interface Nav {
  tab: (t: Tab) => void; rig: (id: number) => void; swap: (rig: number, slot: Slot) => void; sellRig: (id: number) => void; sellPart: (id: number) => void;
  confirmScrap: (id: number) => void; newSeason: () => void; scene: () => void;
  build: () => void; fit: (part: number) => void; controllers: () => void; store: (slot: Slot) => void;
}

const Logo = () => (
  <svg className="logo" viewBox="0 0 18 17" width="36" height="34" shapeRendering="crispEdges" aria-hidden="true">
    {INKY.flatMap((row, y) => [...row].map((c, x) => (INKY_PAL[c] ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={INKY_PAL[c]} /> : null)))}
  </svg>
);

export function App() {
  const g = useGame(), s = g.state;
  const [tab, setTab] = useState<Tab>("rigs"), [selected, setSelected] = useState<number | null>(s.rigs[0]?.id ?? null), [modal, setModal] = useState<Modal>(null), [endSeen, setEndSeen] = useState(false), [storeSlot, setStoreSlot] = useState<Slot>("gpu");
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Scene | null>(null), panel = useRef<HTMLDivElement>(null);

  const nav: Nav = {
    tab: (t) => { setTab(t); panel.current?.scrollTo({ top: 0 }); },
    rig: (id) => { setSelected(id); setTab("rigs"); panel.current?.scrollTo({ top: 0 }); },
    swap: (rig, slot) => setModal({ kind: "swap", rig, slot }), sellRig: (rig) => setModal({ kind: "sell", rig }), sellPart: (part) => setModal({ kind: "sell", part }),
    confirmScrap: (part) => setModal({ kind: "scrap", part }), newSeason: () => setModal({ kind: "season" }), scene: () => panel.current?.scrollTo({ top: 0 }),
    build: () => setModal({ kind: "build" }), fit: (part) => setModal({ kind: "fit", part }), controllers: () => setModal({ kind: "controllers" }),
    store: (slot) => { setStoreSlot(slot); nav.tab("store"); },
  };
  const navRef = useRef(nav);
  navRef.current = nav;
  const inky = () => { game.act((q) => { claimInky(q); return null; }, "gift"); };

  useEffect(() => game.start(), []);
  useEffect(() => {
    const sc = new Scene(canvas.current!, { getState: () => game.state, onRig: (id) => { play("tap"); navRef.current.rig(id); }, onSlot: () => navRef.current.tab("store"), onInky: inky });
    scene.current = sc;
    return () => sc.dispose();
  }, []);
  const shown = s.rigs.find((r) => r.id === selected) ?? s.rigs[0];
  useEffect(() => { if (scene.current) { scene.current.selected = tab === "rigs" ? shown?.id ?? null : null; scene.current.animate = g.prefs.motion; scene.current.inset = solar && window.innerWidth < 896 ? 64 : 0; } setSound(g.prefs.sound); });
  useEffect(() => { if (!s.ended) setEndSeen(false); }, [s.ended]);

  const down = s.controllers.filter((c) => c.down && s.rigs.some((r) => r.ctrl === c.id)), ready = down.filter((c) => A.canReboot(s, c)), solar = s.solar.arrays.length > 0 || s.solar.batteries.length > 0;
  const t = totals(s), half = nextHalving(s), last = s.log[0], worth = netWorth(s);
  // Messages leave the scene after a while; News keeps them
  const fresh = !!last && (s.t - last.t) / SEASONS[s.kind].pace < 10;
  const events = s.active.filter((e) => !(s.outage && e.type === s.outage.type));
  const chip = (e: { type: keyof typeof EVENT_INFO; until: number }) => `${EVENT_INFO[e.type].name}, ${clock(s, e.until - s.t)}`;

  return (
    <div className="app">
      <a className="skip" href="#panel">Skip to controls</a>
      <header className="top">
        <Logo />
        <h1>Miner Tycoon</h1>
        <div className="utilities">
          <button type="button" className="icon-button" aria-label={g.prefs.sound ? "Mute sound" : "Turn sound on"} onClick={() => game.setPrefs({ sound: !g.prefs.sound })}><Icon name={g.prefs.sound ? "sound" : "mute"} /></button>
          <button type="button" className="icon-button" aria-label="How to play" onClick={() => setModal({ kind: "help" })}><Icon name="help" /></button>
          <button type="button" className="icon-button" aria-label="Settings" onClick={() => setModal({ kind: "settings" })}><Icon name="settings" /></button>
        </div>
      </header>
      <section className="hud" aria-label="Status">
        <dl>
          <div className="cash"><dt>Cash</dt><dd>{money(s.cash)}</dd></div>
          <div><dt>Profit</dt><dd className={t.profit < 0 ? "bad" : "good"}>{t.profit >= 0 ? "+" : ""}{money(t.profit)}/s</dd></div>
          <div><dt>Net worth</dt><dd>{money(worth)}</dd></div>
          <div><dt>Rank</dt><dd>{rank(s)} of {s.players}</dd></div>
        </dl>
        <dl className="minor">
          <div className="day"><dt>Day</dt><dd>{seasonDay(s)}</dd></div>
          <div><dt>Season ends</dt><dd>{clock(s, s.length - s.t)}</dd></div>
          <div><dt>Halving</dt><dd>{half === null ? "None left" : clock(s, half)}</dd></div>
          <div className="difficulty"><dt>Difficulty</dt><dd>{t.difficulty.toFixed(1)}</dd></div>
        </dl>
      </section>
      <main>
        <div className="stage">
          <canvas ref={canvas} role="img" aria-label={`Isometric view of your ${LOCATION[s.location].name.toLowerCase()}${s.region === "hometown" ? "" : ` in ${REGION[s.region].name}`} with ${s.rigs.length} rigs. Every rig is also listed under Rigs.`} />
          <div className="stage-head">
          {solar && <button type="button" className="meter-button" title="Open Power" onClick={() => nav.tab("power")}><PowerMeter compact /></button>}
          <ul className="chips" aria-label="Weather and active events">
            <li>{skyLabel(s)}{solar && !isNight(s) ? `, ${Math.round(skyFactor(s) * 100)}% sun` : ""}</li>
            {down.length > 0 && <li className="bad-chip">{down.length === 1 ? controllerIssue(down[0]).replace("Controller", down[0].name) : `${down.length} controllers down`}{ready.length > 0 ? <button type="button" onClick={() => game.act(A.rebootAll)}>{ready.length === 1 ? "Reboot" : "Reboot all"}</button> : down[0].until > s.t ? `, ${clock(s, down[0].until - s.t)}` : ""}</li>}
            {s.outage && <li className="bad-chip">{s.outage.reason}, {clock(s, s.outage.until - s.t)}{s.outage.type === "breaker" && <button type="button" onClick={() => game.act(A.resetBreaker)}>Reset breaker</button>}</li>}
            {events.map((e) => <li key={e.type} className={EVENT_INFO[e.type].good ? "good-chip" : "bad-chip"} title={EVENT_INFO[e.type].effect}>{chip(e)}{e.model ? `: ${MODEL[e.model].name}` : ""}</li>)}
            {s.drop && <li className="good-chip">{MODEL[s.drop.model].name} drop, {clock(s, s.drop.until - s.t)}{tab !== "store" && <button type="button" onClick={() => nav.tab("store")}>See the drop</button>}</li>}
            {s.inky && <li className="good-chip">Inky is here<button type="button" onClick={inky}>{s.inky.legendary ? "Claim the crate" : "Take the gift"}</button></li>}
          </ul>
          </div>
          <div className="zoom" role="group" aria-label="Zoom">
            <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => scene.current?.zoomBy(1)}><Icon name="plus" /></button>
            <button type="button" className="icon-button" aria-label="Zoom out" onClick={() => scene.current?.zoomBy(-1)}><Icon name="minus" /></button>
          </div>
          <div className="stage-foot">
            {s.choice ? (
              <div className="choice" role="group" aria-labelledby="choice-title">
                <h2 id="choice-title">{s.choice.title}</h2>
                <p>{s.choice.body} <span className="note">{clock(s, s.choice.until - s.t)} to decide.</span></p>
                <div className="button-row">{s.choice.options.map((o, i) => <button key={o.id} type="button" className={i === 0 ? "primary" : ""} onClick={() => game.act((q) => resolveChoice(q, o.id))}>{o.label}</button>)}</div>
              </div>
            ) : null}
            <p className={`toast ${g.notice ? "bad" : fresh ? last.tone : ""}`} role="status">{g.notice?.text ?? (fresh ? last.text : "")}</p>
          </div>
        </div>
        <div className="side">
          <nav aria-label="Game sections">
            {TABS.map(([id, label]) => <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => nav.tab(id)}><Icon name={id} /><span>{label}</span></button>)}
          </nav>
          <div className="panel" id="panel" ref={panel} tabIndex={-1}>
            {(s.openingDone || tab !== "rigs") && <div className="wallet">
              <p>{s.autoSell ? <>Selling every blot at <strong>{money(s.price)}</strong></> : <>Holding <strong>{s.blots.toFixed(1)}</strong> blots at <strong>{money(s.price)}</strong></>}</p>
              <div className="button-row">
                {!s.autoSell && <button type="button" onClick={() => game.act(A.sellAllBlots, "buy")}>Sell {money(s.blots * s.price)}</button>}
                <button type="button" onClick={() => game.act(A.toggleAutoSell)}>{s.autoSell ? "Hold blots" : "Sell automatically"}</button>
              </div>
            </div>}
            {tab === "rigs" && <RigsPanel nav={nav} selected={selected} />}
            {tab === "store" && <StorePanel key={storeSlot} first={storeSlot} />}
            {tab === "market" && <MarketPanel nav={nav} />}
            {tab === "workshop" && <WorkshopPanel nav={nav} />}
            {tab === "power" && <PowerPanel nav={nav} />}
            {tab === "places" && <PlacesPanel key={`${s.season}-${s.location}`} nav={nav} />}
            {tab === "ranking" && <RankingPanel nav={nav} />}
            <section aria-labelledby="news-title">
              <h2 id="news-title">News</h2>
              <ul className="news">{s.log.slice(0, 8).map((l) => <li key={l.id} className={l.tone}>{l.text}</li>)}</ul>
              {!g.canSave && <p className="alert-line">This browser is blocking storage, so progress will be lost when you close the page.</p>}
            </section>
          </div>
        </div>
      </main>
      {modal?.kind === "help" && <HelpDialog onClose={() => setModal(null)} />}
      {modal?.kind === "settings" && <SettingsDialog onClose={() => setModal(null)} onNew={() => setModal({ kind: "season" })} />}
      {modal?.kind === "season" && <SeasonDialog first={false} onClose={() => setModal(null)} />}
      {modal?.kind === "swap" && <SwapDialog rigId={modal.rig} slot={modal.slot} onClose={() => setModal(null)} />}
      {modal?.kind === "build" && <BuildDialog onClose={() => setModal(null)} onBuilt={(id) => { setModal(null); nav.rig(id); }} />}
      {modal?.kind === "fit" && <FitDialog partId={modal.part} onClose={() => setModal(null)} onBuild={nav.build} />}
      {modal?.kind === "controllers" && <ControllersDialog onClose={() => setModal(null)} />}
      {modal?.kind === "sell" && <SellDialog rigId={modal.rig} partId={modal.part} onClose={() => setModal(null)} />}
      {modal?.kind === "scrap" && <ScrapDialog partId={modal.part} onClose={() => setModal(null)} />}
      {!modal && g.away && <AwayDialog onClose={() => game.closeAway()} />}
      {!modal && !g.away && s.ended && !endSeen && <EndDialog onClose={() => setEndSeen(true)} onNew={() => { setEndSeen(true); setModal({ kind: "season" }); }} />}
    </div>
  );
}
