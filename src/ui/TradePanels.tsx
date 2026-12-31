import { useState } from "react";
import { sellTime } from "./selltime.ts";
import * as A from "../game/actions.ts";
import { GOALS, KITS, MARKET_FEE, MODEL, MODELS, RECIPES, SLOT_LABEL, TIERS } from "../game/data.ts";
import { fairValue, kitPrice, money, ownedParts, partsValue, storePrice, supplyCap, supplyLeft } from "../game/sim.ts";
import { clock, game } from "../game/store.ts";
import type { Slot } from "../game/types.ts";
import type { Nav } from "./App.tsx";
import { PartIcon, PartRow, Segmented, TierTag, condition, statLine } from "./bits.tsx";

const SLOT_OPTIONS: { id: Slot; label: string }[] = [{ id: "gpu", label: "Miners" }, { id: "cooler", label: "Cooling" }, { id: "psu", label: "Power" }];
const supplyText = (id: string) => { const cap = supplyCap(game.state, id); return cap === null ? "Unlimited" : `${supplyLeft(game.state, id)} of ${cap} left this season`; };

export function StorePanel() {
  const s = game.state, [slot, setSlot] = useState<Slot>("gpu"), drop = s.drop;
  return (
    <>
      <section aria-labelledby="drop-title">
        <h2 id="drop-title">Timed drop</h2>
        {drop ? (
          <ul className="rows">
            <PartRow model={drop.model} note={`${drop.left} left, closes in ${clock(s, drop.until - s.t)}`}>
              <button type="button" className="primary" onClick={() => game.act((q) => A.buyPart(q, drop.model), "buy")}>Buy {money(storePrice(s, drop.model))}</button>
            </PartRow>
          </ul>
        ) : <p className="note">Next Overclocked drop in {clock(s, Math.max(1, s.nextDrop - s.t))}. Limit two of each model.</p>}
      </section>
      <section aria-labelledby="kits-title">
        <h2 id="kits-title">Ready-built rigs</h2>
        <ul className="rows">
          {KITS.map((k) => {
            const out = k.parts.find((p) => supplyLeft(s, p) <= 0), price = kitPrice(s, k);
            return (
              <li className="row" key={k.id}>
                <PartIcon model={k.parts[0]} />
                <div className="row-main"><p className="row-title">{k.name}</p><p className="row-detail">{k.parts.map((p) => MODEL[p].name).join(", ")}</p></div>
                <div className="row-actions"><button type="button" disabled={!!out} onClick={() => game.act((q) => A.buyKit(q, k.id), "buy")}>{out ? "Sold out" : `Buy ${money(price)}`}</button></div>
              </li>
            );
          })}
        </ul>
        {s.deliveries.length > 0 && <p className="note">{s.deliveries.length} on the way. Next arrives in {clock(s, Math.min(...s.deliveries.map((d) => d.eta)) - s.t)}.</p>}
      </section>
      <section aria-labelledby="parts-title">
        <h2 id="parts-title">Parts</h2>
        <Segmented label="Part type" value={slot} options={SLOT_OPTIONS} onChange={setSlot} />
        <ul className="rows">
          {MODELS.filter((m) => m.slot === slot && (m.tier === "rusty" || m.tier === "stock")).map((m) => {
            const out = supplyLeft(s, m.id) <= 0;
            return (
              <PartRow key={m.id} model={m.id} note={supplyText(m.id)}>
                <button type="button" disabled={out} onClick={() => game.act((q) => A.buyPart(q, m.id), "buy")}>{out ? "Sold out" : `Buy ${money(storePrice(s, m.id))}`}</button>
              </PartRow>
            );
          })}
        </ul>
        <p className="note">New parts go to storage in the Workshop. Use Swap on a rig to buy and fit in one step.</p>
      </section>
    </>
  );
}

export function MarketPanel({ nav }: { nav: Nav }) {
  const s = game.state, [slot, setSlot] = useState<Slot | "all">("all");
  const mine = s.listings.filter((l) => l.mine);
  const list = s.listings.filter((l) => !l.mine && (slot === "all" || MODEL[l.parts[0].model].slot === slot)).sort((a, b) => MODEL[b.parts[0].model].price - MODEL[a.parts[0].model].price);
  return (
    <>
      <section aria-labelledby="market-title">
        <h2 id="market-title">For sale by other miners</h2>
        <Segmented label="Part type" value={slot} options={[{ id: "all" as const, label: "All" }, ...SLOT_OPTIONS]} onChange={setSlot} />
        {list.length ? (
          <ul className="rows">
            {list.map((l) => {
              const p = l.parts[0], off = Math.round((l.price / Math.max(1, partsValue(s, l.parts)) - 1) * 100);
              return (
                <PartRow key={l.id} model={p.model} detail={`${condition(p)}, from ${l.seller}`} note={<span className={off <= -10 ? "good" : ""}>{off === 0 ? "At the going rate" : `${Math.abs(off)}% ${off < 0 ? "under" : "over"} the going rate`}</span>}>
                  <button type="button" onClick={() => game.act((q) => A.buyListing(q, l.id), "buy")}>Buy {money(l.price)}</button>
                </PartRow>
              );
            })}
          </ul>
        ) : <div className="empty"><p>No {slot === "all" ? "parts" : SLOT_LABEL[slot].toLowerCase()} listed right now</p><p className="note">New listings appear every minute or so.</p>{slot !== "all" && <button type="button" onClick={() => setSlot("all")}>Show all parts</button>}</div>}
      </section>
      <section aria-labelledby="mine-title">
        <h2 id="mine-title">Your listings</h2>
        {mine.length ? (
          <ul className="rows">
            {mine.map((l) => (
              <li key={l.id} className="row">
                <PartIcon model={l.parts[0].model} />
                <div className="row-main"><p className="row-title">{l.title}</p><p className="row-detail">Asking {money(l.price)}, usually sells in {sellTime(l.price, partsValue(s, l.parts), mine.length)}</p></div>
                <div className="row-actions"><button type="button" onClick={() => game.act((q) => A.cancelListing(q, l.id))}>Cancel listing</button></div>
              </li>
            ))}
          </ul>
        ) : <p className="note">Sell a part from storage, or a whole rig from its card.</p>}
        <div className="button-row"><button type="button" onClick={() => nav.tab("workshop")}>Open storage</button></div>
        <p className="note">Every sale burns a {MARKET_FEE * 100}% fee. Burned so far: {money(s.feeBurned)}. Buyers and sellers are simulated miners.</p>
      </section>
    </>
  );
}

export function WorkshopPanel({ nav }: { nav: Nav }) {
  const s = game.state, owned = ownedParts(s), [target, setTarget] = useState("kraken");
  const recipe = RECIPES[MODEL[target].tier as keyof typeof RECIPES];
  const parts = s.parts.slice().sort((a, b) => MODEL[b.model].price - MODEL[a.model].price || b.cond - a.cond);
  const junk = s.parts.filter((p) => p.cond <= 0);
  return (
    <>
      <section aria-labelledby="storage-title">
        <div className="split"><h2 id="storage-title">Storage</h2><p className="note">{s.scrap} scrap</p></div>
        {parts.length ? (
          <ul className="rows">
            {parts.slice(0, 40).map((p) => (
              <PartRow key={p.id} model={p.model} detail={condition(p)} note={`Worth about ${money(fairValue(s, p))}`}>
                <button type="button" aria-label={`Sell ${MODEL[p.model].name}`} onClick={() => nav.sellPart(p.id)}>Sell</button>
                <button type="button" aria-label={`Scrap ${MODEL[p.model].name} for ${A.scrapYield(p)} scrap`} onClick={() => (["rare", "legendary"].includes(MODEL[p.model].tier) ? nav.confirmScrap(p.id) : game.act((q) => A.scrapPart(q, p.id)))}>Scrap +{A.scrapYield(p)}</button>
              </PartRow>
            ))}
          </ul>
        ) : <p className="note">Nothing stored. Parts you buy or swap out land here.</p>}
        <div className="button-row">
          {s.parts.length > 1 && <button type="button" onClick={() => game.act(A.assemble)}>Build a rig from the best parts</button>}
          {junk.length > 1 && <button type="button" onClick={() => game.act((q) => { for (const p of junk) A.scrapPart(q, p.id); return null; })}>Scrap {junk.length} worn-out parts</button>}
        </div>
      </section>
      <section aria-labelledby="craft-title">
        <h2 id="craft-title">Craft</h2>
        <label className="field"><span>Part to craft</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {(["legendary", "rare", "rusty"] as const).map((t) => <optgroup key={t} label={TIERS[t].label}>{A.craftable.filter((m) => m.tier === t).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}
          </select>
        </label>
        <ul className="rows"><PartRow model={target} note={supplyText(target)} /></ul>
        <p>Needs {recipe.scrap} scrap{recipe.need ? ` and ${recipe.count} ${TIERS[recipe.need].label} parts from storage` : ""}. You have {s.scrap}{recipe.need ? ` and ${A.craftInputs(s, recipe.need).length}` : ""}.</p>
        <button type="button" className="primary" onClick={() => game.act((q) => A.craft(q, target), "gift")}>Craft {MODEL[target].name}</button>
      </section>
      <section aria-labelledby="legend-title">
        <h2 id="legend-title">Legendary parts</h2>
        <p className="note">Never sold in the store. One of each per miner.</p>
        <ul className="legends">
          {MODELS.filter((m) => m.tier === "legendary").map((m) => {
            const goal = GOALS.find((g) => g.reward === m.name);
            return (
              <li key={m.id}>
                <PartIcon model={m.id} />
                <div><p className="row-title">{m.name} {owned.some((p) => p.model === m.id) && <span className="good">Owned</span>}</p>
                  <p className="row-detail">{m.blurb} {statLine(m)}.</p>
                  <p className="row-detail">{supplyText(m.id)}. {goal ? `Goal: ${goal.text.charAt(0).toLowerCase()}${goal.text.slice(1)}.` : ""}</p></div>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="tiers-title">
        <h2 id="tiers-title">Part tiers</h2>
        <table><thead><tr><th scope="col">Tier</th><th scope="col">Supply per model</th><th scope="col">Where from</th></tr></thead>
          <tbody>{(["rusty", "stock", "overclocked", "rare", "legendary"] as const).map((t) => <tr key={t}><td><TierTag tier={t} /></td><td>{TIERS[t].per100 === null ? "Unlimited" : Math.max(1, Math.round((TIERS[t].per100! * s.players) / 100))}</td><td>{TIERS[t].source}</td></tr>)}</tbody></table>
      </section>
    </>
  );
}
