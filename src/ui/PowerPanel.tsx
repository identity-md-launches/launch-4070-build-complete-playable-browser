import * as A from "../game/actions.ts";
import { ARRAYS, KWH, LOCATION, MODEL, MODELS, PROTECTION, REGION } from "../game/data.ts";
import { arrayPayback, arrayPrice, arrayValue, batteryGain, countArrays, covered, inverterCap, protectPrice, quarterName, roofKit, roomFor, skyFactor, skyLabel, type Payback } from "../game/power.ts";
import { canRepair, isNight, money, premium, repairCost, storePrice, supplyLeft, totals } from "../game/sim.ts";
import { clock, game } from "../game/store.ts";
import type { ArrayKind, Part } from "../game/types.ts";
import type { Nav } from "./App.tsx";
import { Deliveries, Meter, PartRow, Toggle, condition, statLine, watts } from "./bits.tsx";

/** Live power: where it comes from and where the surplus goes. The compact version floats on the scene. */
export function PowerMeter({ compact }: { compact?: boolean }) {
  const s = game.state, { flow: f } = totals(s), sells = REGION[s.region].sell > 0, top = Math.max(f.load, f.solar, 1), pct = f.capacity ? (f.stored / f.capacity) * 100 : 0;
  const items: [string, string, number, string][] = [
    ["Solar", watts(f.solar), (f.solar / top) * 100, "solar"],
    ["Battery", f.capacity ? `${Math.round(pct)}%` : "None", pct, "battery"],
    ["Grid", watts(f.grid), (f.grid / top) * 100, "grid"],
    sells ? ["Sold", watts(f.sold), (f.sold / top) * 100, "sold"] : ["Unused", watts(f.wasted), (f.wasted / top) * 100, "sold"],
  ];
  return (
    <dl className={compact ? "power-meter compact" : "power-meter"}>
      {items.map(([name, value, width, tone]) => (
        <div key={name}><dt>{name}</dt><dd>{value}<span className={`power-bar ${tone}`} aria-hidden="true"><span style={{ inlineSize: `${Math.max(0, Math.min(100, width))}%` }} /></span></dd></div>
      ))}
    </dl>
  );
}

export function Insurance() {
  const s = game.state;
  return <Toggle checked={s.insured} onChange={() => game.act(A.toggleInsurance)} label="Theft and weather insurance" hint={`Pays full value after a break-in and 80% of weather damage. Costs ${money(premium(s))} now and every time rent is due.`} />;
}

const payText = (p: Payback) => {
  const s = game.state;
  if (!(p.gain > 0) || !Number.isFinite(p.seconds)) return "No gain at your current load";
  return `Saves about ${money(p.gain)}/s and pays back in about ${clock(s, p.seconds)}, ${Math.round(p.season * 100)}% of a season${p.seconds > s.length - s.t ? ". That is longer than this season has left" : ""}`;
};

function Gear({ parts, slot }: { parts: Part[]; slot: "inverter" | "battery" }) {
  const s = game.state, stored = A.storedFor(s, slot), store = MODELS.filter((m) => m.slot === slot && (m.tier === "rusty" || m.tier === "stock" || s.drop?.model === m.id));
  const fix = (p: Part) => canRepair(p) && <button type="button" aria-label={`Repair ${money(repairCost(s, p))}, ${MODEL[p.model].name}`} onClick={() => game.act((q) => A.service(q, [p]), "buy")}>Repair {money(repairCost(s, p))}</button>;
  return (
    <section aria-labelledby={`${slot}-title`}>
      <h2 id={`${slot}-title`}>{slot === "inverter" ? "Inverters" : "Batteries"}</h2>
      <p className="note">{slot === "inverter" ? "Required: panels do nothing until an inverter connects them." : "Batteries store daytime surplus for the night. Every charge wears them a little."}</p>
      {parts.length > 0 && <><h3>Connected</h3><ul className="rows">{parts.map((p) => (
        <PartRow key={p.id} model={p.model} detail={p.cond > 0 ? condition(p) : <span className="bad">Worn out</span>} note={statLine(MODEL[p.model])}>
          {fix(p)}
          <button type="button" aria-label={`Disconnect ${MODEL[p.model].name}`} onClick={() => game.act((q) => A.disconnectSolar(q, p.id))}>Disconnect</button>
        </PartRow>))}</ul></>}
      {stored.length > 0 && <><h3>In storage</h3><ul className="rows">{stored.map((p) => (
        <PartRow key={p.id} model={p.model} detail={condition(p)} note={statLine(MODEL[p.model])}>
          {fix(p)}
          <button type="button" aria-label={`Connect ${MODEL[p.model].name}`} onClick={() => game.act((q) => A.connectSolar(q, p.id))}>Connect</button>
        </PartRow>))}</ul></>}
      <h3>Buy and connect</h3>
      <ul className="rows">{store.map((m) => {
        const out = supplyLeft(s, m.id) <= 0, gain = slot === "battery" ? batteryGain(s, m.id) : 0, price = storePrice(s, m.id);
        return (
          <PartRow key={m.id} model={m.id} note={slot === "battery" ? (gain > 0.0005 ? `Saves about ${money(gain)}/s, pays back in about ${clock(s, price / gain)}` : "No surplus to store yet") : undefined}>
            <button type="button" aria-label={out ? `Sold out, ${m.name}` : `Buy ${money(price)}, ${m.name}`} disabled={out} onClick={() => game.act((q) => A.buySolarPart(q, m.id), "buy")}>{out ? "Sold out" : `Buy ${money(price)}`}</button>
          </PartRow>
        );
      })}</ul>
    </section>
  );
}

function Panels() {
  const s = game.state, room = LOCATION[s.location].solar, kit = roofKit(s), list = s.solar.arrays, clean = A.cleanCost(s), fix = A.panelRepairCost(s);
  const kinds = (Object.keys(ARRAYS) as ArrayKind[]).filter((k) => room[k] > 0), cap = inverterCap(s.solar.inverters), peak = list.reduce((a, x) => a + (ARRAYS[x.kind].peak * x.cond) / 100, 0) * REGION[s.region].sun;
  return (
    <section aria-labelledby="panels-title">
      <h2 id="panels-title">Solar panels</h2>
      {list.length > 0 && !cap && <p className="alert-line">Your panels are not connected. Add an inverter below.</p>}
      {cap > 0 && peak > cap * 1.02 && <p className="alert-line">Your inverters handle {watts(cap)}, but the panels can make {watts(peak)}. Add another.</p>}
      {kit && (
        <div className="offer">
          <p className="row-title">Rooftop kit: {kit.panels} panel{kit.panels > 1 ? "s" : ""}{kit.inverter ? " and an inverter" : ""}</p>
          <p className="row-detail">Makes up to {watts(kit.panels * ARRAYS.roof.peak)}. {payText(arrayPayback(s, "roof", kit.panels, kit.price))}.</p>
          <button type="button" className="primary" onClick={() => game.act(A.buyRoofKit, "buy")}>Fit the kit for {money(kit.price)}</button>
        </div>
      )}
      <ul className="rows">{kinds.map((k) => {
        const mine = list.filter((a) => a.kind === k), n = mine.length, a = ARRAYS[k], avg = (f: (x: (typeof mine)[number]) => number) => mine.reduce((t, x) => t + f(x), 0) / Math.max(1, n);
        const cond = Math.round(avg((x) => x.cond)), cover = avg(covered), pay = arrayPayback(s, k, 1), worst = mine.slice().sort((x, y) => x.cond - y.cond)[0];
        return (
          <li key={k} className="row plain-row">
            <div className="row-main">
              <p className="row-title">{a.plural}: {n} of {room[k]}</p>
              <p className="row-detail">{a.blurb}. Up to {watts(a.peak)} each.</p>
              {n > 0 && <p className="row-detail cond"><Meter value={cond} label={`${cond}% condition`} /> {cond}% condition{cover > 0.03 ? <span className={cover > 0.3 ? "bad" : ""}>{Math.round(cover * 100)}% covered by {mine.some((x) => x.snow > x.dirt) ? "snow" : "dirt"}</span> : ", clean"}</p>}
              {roomFor(s, k) > 0 && <p className="row-detail">{payText(pay)}{pay.inverter ? `, with ${MODEL[pay.inverter].name} for ${money(storePrice(s, pay.inverter))}` : ""}.</p>}
            </div>
            <div className="row-actions">
              {roomFor(s, k) > 0 && <button type="button" aria-label={`Add one, ${money(arrayPrice(s, k))}, ${a.name.toLowerCase()}`} onClick={() => game.act((q) => A.buyArray(q, k), "buy")}>Add one, {money(arrayPrice(s, k))}</button>}
              {n > 0 && <button type="button" aria-label={`Sell one, ${money(Math.round(arrayValue(worst)))}, ${a.name.toLowerCase()}`} onClick={() => game.act((q) => A.sellArray(q, k))}>Sell one, {money(Math.round(arrayValue(worst)))}</button>}
            </div>
          </li>
        );
      })}</ul>
      {(clean > 0 || fix > 0) && <div className="button-row">
        {clean > 0 && <button type="button" onClick={() => game.act(A.cleanPanels)}>Clean the panels, {money(clean)}</button>}
        {fix > 0 && <button type="button" onClick={() => game.act(A.repairPanels, "buy")}>Repair the panels, {money(fix)}</button>}
      </div>}
      {(Object.keys(ARRAYS) as ArrayKind[]).some((k) => roomFor(s, k) > 0) && <p className="note">Estimates use average weather here for the rest of the season, clean panels and the rigs you run now.</p>}
      {!room.field && !countArrays(s, "field") && <p className="note">Panel rows and solar fields need land. They come with a business space or bigger.</p>}
    </section>
  );
}

export function PowerPanel({ nav }: { nav: Nav }) {
  const s = game.state, t = totals(s), f = t.flow, region = REGION[s.region], sun = Math.round(skyFactor(s) * 100), fitted = Object.keys(s.protect).length, solar = s.solar.arrays.length > 0 || f.capacity > 0;
  return (
    <>
      <section aria-labelledby="meter-title">
        <div className="split"><h2 id="meter-title">Power right now</h2><p className="note">{skyLabel(s)}, {quarterName(s).toLowerCase()}</p></div>
        <PowerMeter />
        <p>{solar
          ? <>{isNight(s) && f.discharge > 0 ? "Stored solar" : "Solar"} covers <strong>{Math.round(f.share * 100)}%</strong> of {watts(f.load)}. {isNight(s) ? (f.discharge > 0 ? `The battery is carrying ${watts(f.discharge)} until it runs out.` : "The sun is down.") : `${sun}% of the sunlight gets through.${f.charge > 0 ? ` The battery is charging at ${watts(f.charge)}.` : ""}`}</>
          : <>Your rigs draw {watts(f.load)}, all of it from the grid at <strong>{money(t.power)}/s</strong>. Solar can take a share of that.</>}</p>
        {(s.solar.saved > 0 || s.solar.sold > 0) && <p className="note">This season solar saved {money(s.solar.saved)}{s.solar.sold > 0 ? ` and earned ${money(s.solar.sold)} from the grid` : ""}.{f.capacity ? ` Battery: ${(f.stored / KWH).toFixed(1)} of ${(f.capacity / KWH).toFixed(1)} kWh.` : ""}</p>}
        <p className="note">Sun rating here: {Math.round(region.sun * 100)}%, {Math.round(region.sun * region.winter * 100)}% in winter. {region.sell ? `The grid buys surplus at ${Math.round(region.sell * 100)}% of the day rate.` : "The grid does not buy surplus here."}</p>
      </section>
      <Panels />
      <Gear parts={s.solar.inverters} slot="inverter" />
      <Gear parts={s.solar.batteries} slot="battery" />
      <Deliveries />
      <section aria-labelledby="protect-title">
        <div className="split"><h2 id="protect-title">Weather protection</h2><p className="note">{fitted} of {PROTECTION.length} fitted</p></div>
        <p className="note">Pay for protection, or gamble on the weather. It stays behind when you move.</p>
        <ul className="rows">{PROTECTION.map((p) => (
          <li key={p.id} className="row plain-row">
            <div className="row-main"><p className="row-title">{p.name}</p><p className="row-detail">{p.effect}.</p></div>
            <div className="row-actions">{s.protect[p.id] !== undefined ? <span className="good">Fitted</span> : <button type="button" aria-label={`Fit for ${money(protectPrice(s, p.id))}, ${p.name.toLowerCase()}`} onClick={() => game.act((q) => A.buyProtection(q, p.id), "buy")}>Fit for {money(protectPrice(s, p.id))}</button>}</div>
          </li>
        ))}</ul>
        <Insurance />
        {region.id === "hometown" && s.location !== "bedroom" && <div className="button-row"><button type="button" onClick={() => nav.tab("places")}>Compare sunnier regions</button></div>}
      </section>
    </>
  );
}
