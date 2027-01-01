import * as A from "../game/actions.ts";
import { GOALS, HOT, LOCATION, MODEL, MODES, SLOT_LABEL } from "../game/data.ts";
import { ambient, canRepair, capacityOf, controllerIssue, controllerOf, isProtected, isStranded, money, predictions, repairCost, rigParts, rigStats, rigsOn, totals } from "../game/sim.ts";
import { clock, game } from "../game/store.ts";
import type { Controller, Mode, Rig, RigSlot } from "../game/types.ts";
import type { Nav } from "./App.tsx";
import { Meter, PartIcon, Segmented, TierTag, Toggle, condition, watts } from "./bits.tsx";

const MODE_OPTIONS = (["eco", "normal", "oc"] as Mode[]).map((id) => ({ id, label: MODES[id].label }));
const SLOTS: RigSlot[] = ["gpu", "cooler", "psu"];

function Opening({ rig, nav }: { rig: Rig; nav: Nav }) {
  const moves: { title: string; detail: string; go: () => void }[] = [
    { title: "Overclock it", detail: "35% more income, faster wear", go: () => game.act((s) => A.setMode(s, rig.id, "oc")) },
    { title: "Grind safe", detail: "Steady income, slow wear", go: () => game.act((s) => A.setMode(s, rig.id, "normal")) },
    { title: "Upgrade a part", detail: "Cooling $140 or power $130", go: () => nav.swap(rig.id, "cooler") },
    { title: "Save for a garage", detail: "Five slots for $600", go: () => { game.act(() => null); nav.tab("places"); } },
    { title: "Flip the starter rig", detail: "Collectors pay extra", go: () => nav.sellRig(rig.id) },
  ];
  return (
    <section aria-labelledby="opening-title" className="opening">
      <h2 id="opening-title">Pick your first move</h2>
      <ul>
        {moves.map((m, i) => (
          <li key={m.title}>
            <button type="button" className={i === 0 ? "move primary" : "move"} onClick={m.go}>
              <span className="move-title">{m.title}</span><span className="move-detail">{m.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RigDetail({ rig, nav }: { rig: Rig; nav: Nav }) {
  const s = game.state, amb = ambient(s), x = rigStats(s, rig, amb), t = totals(s);
  const income = x.hash * t.perHash, power = t.watts ? (t.power * x.watts) / t.watts : 0, net = income - power;
  const ctrl = controllerOf(s, rig), heat = A.heatLabel(rig), parts = rigParts(rig), cost = A.serviceCost(s, parts);
  return (
    <section aria-labelledby="rig-title">
      <div className="split">
        <h2 id="rig-title">{rig.name}</h2>
        <button type="button" role="switch" aria-checked={rig.on} aria-label={`Power for ${rig.name}`} className="power" onClick={() => game.act((q) => A.togglePower(q, rig.id))}>{rig.on ? "On" : "Off"}</button>
      </div>
      {x.issue && <p className={x.hot || x.overloaded || !x.running ? "alert-line" : "note"}>{x.issue}{x.issue === "Power supply overloaded" ? `: ${Math.round(x.load * 100)}% load. Fit a bigger one.` : ""}</p>}
      {ctrl && A.canReboot(s, ctrl) && <div className="button-row"><button type="button" className="primary" onClick={() => game.act((q) => A.reboot(q, ctrl.id))}>Reboot {ctrl.name}</button></div>}
      <dl className="facts">
        <div><dt>Earns</dt><dd className={net < 0 ? "bad" : "good"}>{money(net)}/s</dd></div>
        <div><dt>Hashrate</dt><dd>{x.hash.toFixed(x.hash < 100 ? 1 : 0)} MH/s</dd></div>
        <div><dt>Draw</dt><dd>{watts(x.watts)}</dd></div>
        <div><dt>Heat</dt><dd className={rig.temp > HOT ? "bad" : ""}>{Math.round(rig.temp)}°C, {heat.toLowerCase()}</dd></div>
      </dl>
      <Segmented label="Running mode" value={rig.mode} options={MODE_OPTIONS} onChange={(m) => game.act((q) => A.setMode(q, rig.id, m))} />
      <p className="note">{MODES[rig.mode].hint}. {x.running && x.target > HOT && !x.hot ? `Heading for ${Math.round(x.target)}°C.` : ""}</p>
      <ul className="rows">
        {SLOTS.map((slot) => {
          const p = rig[slot];
          return (
            <li key={slot} className="row">
              {p ? <PartIcon model={p.model} /> : <span className="part-icon empty" aria-hidden="true" />}
              <div className="row-main">
                <p className="row-title">{p ? MODEL[p.model].name : `No ${SLOT_LABEL[slot].toLowerCase()}`} {p && <TierTag tier={MODEL[p.model].tier} />}</p>
                {p && <p className="row-detail cond"><Meter value={p.cond} label={condition(p)} /> {condition(p)}</p>}
              </div>
              <div className="row-actions">
                {p && canRepair(p) && <button type="button" onClick={() => game.act((q) => A.service(q, [p]), "buy")}>Repair {money(repairCost(s, p))}</button>}
                <button type="button" aria-label={`${p ? "Swap" : "Fit"} ${SLOT_LABEL[slot].toLowerCase()}`} onClick={() => nav.swap(rig.id, slot)}>{p ? "Swap" : "Fit"}</button>
              </div>
            </li>
          );
        })}
        <li className="row">
          {ctrl ? <PartIcon model={ctrl.part.model} /> : <span className="part-icon empty" aria-hidden="true" />}
          <div className="row-main">
            <p className="row-title">{ctrl ? ctrl.name : "No controller"} {ctrl && <TierTag tier={MODEL[ctrl.part.model].tier} />}</p>
            {ctrl ? <p className="row-detail cond"><Meter value={ctrl.part.cond} label={condition(ctrl.part)} /> {condition(ctrl.part)}</p> : <p className="row-detail">Every rig needs a computer to mine</p>}
          </div>
          <div className="row-actions">
            {ctrl && canRepair(ctrl.part) && <button type="button" onClick={() => game.act((q) => A.service(q, [ctrl.part]), "buy")}>Repair {money(repairCost(s, ctrl.part))}</button>}
            <button type="button" aria-label={`${ctrl ? "Swap" : "Fit"} controller`} onClick={() => nav.swap(rig.id, "controller")}>{ctrl ? "Swap" : "Fit"}</button>
          </div>
        </li>
      </ul>
      <div className="button-row">
        {cost > 0 && <button type="button" onClick={() => game.act((q) => A.service(q, parts), "buy")}>Repair all parts, {money(cost)}</button>}
        <button type="button" onClick={() => nav.sellRig(rig.id)}>Sell this rig</button>
      </div>
    </section>
  );
}

function ControllerRow({ c }: { c: Controller }) {
  const s = game.state, rigs = rigsOn(s, c), cap = capacityOf(c), issue = controllerIssue(c), whole = cap > 100;
  const names = rigs.slice(0, 6).map((r) => r.name).join(", ") + (rigs.length > 6 ? ` and ${rigs.length - 6} more` : "");
  return (
    <li className="row">
      <PartIcon model={c.part.model} />
      <div className="row-main">
        <p className="row-title">{c.name} <TierTag tier={MODEL[c.part.model].tier} /></p>
        <p className="row-detail cond"><Meter value={c.part.cond} label={condition(c.part)} /> {condition(c.part)}</p>
        <p className="row-detail">Runs {rigs.length}{whole ? "" : ` of ${cap}`} rig{(whole ? rigs.length : cap) === 1 ? "" : "s"}{names ? `: ${names}` : ""}</p>
        <p className={`row-detail ${issue ? "bad" : ""}`}>{issue ? `${issue}${c.until > s.t ? `, ${clock(s, c.until - s.t)} left` : ""}` : isProtected(c) ? "Online, behind a firewall" : "Online, open to hackers"}</p>
      </div>
      <div className="row-actions">
        {A.canReboot(s, c) && <button type="button" className="primary" aria-label={`Reboot ${c.name}`} onClick={() => game.act((q) => A.reboot(q, c.id))}>Reboot</button>}
        {canRepair(c.part) && <button type="button" aria-label={`Repair ${money(repairCost(s, c.part))}, ${c.name}`} onClick={() => game.act((q) => A.service(q, [c.part]), "buy")}>Repair {money(repairCost(s, c.part))}</button>}
        {!isProtected(c) && <button type="button" aria-label={`Firewall ${money(A.firewallPrice(c))}, ${c.name}`} onClick={() => game.act((q) => A.addFirewall(q, c.id), "buy")}>Firewall {money(A.firewallPrice(c))}</button>}
        {!rigs.length && <button type="button" aria-label={`Store it, ${c.name}`} onClick={() => game.act((q) => A.storeController(q, c.id))}>Store it</button>}
      </div>
    </li>
  );
}

function Controllers({ nav }: { nav: Nav }) {
  const s = game.state, loose = A.looseRigs(s).length, soon = predictions(s).slice(0, 5), predicts = s.controllers.some((c) => MODEL[c.part.model].predicts);
  return (
    <section aria-labelledby="controllers-title">
      <h2 id="controllers-title">Controllers</h2>
      {loose > 0 && <p className="alert-line">{loose} rig{loose > 1 ? "s have" : " has"} no working controller and cannot mine.</p>}
      {s.controllers.length ? <ul className="rows controllers">{s.controllers.map((c) => <ControllerRow key={c.id} c={c} />)}</ul> : <p className="note">None installed. Every rig needs one.</p>}
      {predicts && <div><h3>Failures ahead</h3>{soon.length ? <ul className="plain note">{soon.map((x) => <li key={x.part.id}>{MODEL[x.part.model].name} in {x.rig.name}, in about {clock(s, x.seconds)}</li>)}</ul> : <p className="note">Nothing the cluster runs will fail soon.</p>}</div>}
      <div className="button-row">
        {s.rigs.length > 0 && s.controllers.length > 1 && <button type="button" onClick={nav.controllers}>Move rigs between controllers</button>}
        <button type="button" onClick={() => nav.store("controller")}>Get a controller</button>
      </div>
    </section>
  );
}

export function RigsPanel({ nav, selected }: { nav: Nav; selected: number | null }) {
  const s = game.state, amb = ambient(s), t = totals(s), loc = LOCATION[s.location];
  const rig = s.rigs.find((r) => r.id === selected) ?? s.rigs[0];
  const goal = GOALS.find((g) => !s.goals.includes(g.id));
  const all = [...s.rigs.flatMap(rigParts), ...s.controllers.map((c) => c.part)], cost = A.serviceCost(s, all);
  return (
    <>
      {!s.openingDone && rig && <Opening rig={rig} nav={nav} />}
      {s.openingDone && goal && <section aria-labelledby="goal-title"><h2 id="goal-title">Next goal</h2><div><p>{goal.text}</p><p className="note">Reward: {goal.reward}</p></div></section>}
      {isStranded(s) && <section><h2>Out of rigs</h2><p>You have no working rig and not enough cash for one. Family will lend you an old one.</p><button type="button" className="primary" onClick={() => game.act(A.handMeDown, "gift")}>Take the hand-me-down rig</button></section>}
      {rig ? <RigDetail rig={rig} nav={nav} /> : !isStranded(s) && (
        <section><h2>No rigs running</h2><p>Buy a ready-built rig, or build one from parts in storage.</p>
          <div className="button-row"><button type="button" className="primary" onClick={() => nav.tab("store")}>Go to the store</button><button type="button" onClick={nav.build}>Build a rig from storage</button></div>
        </section>
      )}
      <section aria-labelledby="fleet-title">
        <div className="split"><h2 id="fleet-title">All rigs</h2><p className="note">{s.rigs.length} of {loc.slots} slots, {(t.watts / 1000).toFixed(2)} of {(loc.breaker / 1000).toFixed(1)} kW</p></div>
        {s.rigs.length > 1 && (
          <>
            <p className="field-label" id="all-mode">Set every rig to</p>
            <div className="button-row" role="group" aria-labelledby="all-mode">
              {MODE_OPTIONS.map((m) => <button key={m.id} type="button" onClick={() => game.act((q) => A.setAllModes(q, m.id))}>{m.label}</button>)}
              {cost > 0 && <button type="button" onClick={() => game.act((q) => A.service(q, all), "buy")}>Repair all, {money(cost)}</button>}
            </div>
          </>
        )}
        <Toggle checked={s.autoService} onChange={() => game.act(A.toggleAutoService)} label="Auto-repair worn parts" hint="Repairs fitted parts below 38% for a 25% surcharge, even while you are away. Includes controllers, inverters and batteries" />
        <ul className="fleet">
          {s.rigs.map((r) => {
            const x = rigStats(s, r, amb);
            return (
              <li key={r.id}>
                <button type="button" aria-pressed={rig?.id === r.id} onClick={() => nav.rig(r.id)}>
                  <span className="fleet-name">{r.name}</span>
                  <span>{x.running ? `${x.hash.toFixed(0)} MH/s` : "Off"}</span>
                  <span className={x.hot ? "bad" : ""}>{Math.round(r.temp)}°C</span>
                  <span className={x.issue ? "warn" : ""}>{x.issue || MODES[r.mode].label}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {s.rigs.length < loc.slots
          ? <div className="button-row"><button type="button" onClick={() => nav.tab("store")}>Buy a rig</button><button type="button" onClick={nav.build}>Build a rig from storage</button></div>
          : <div className="button-row">{A.nextLocation(s) && <button type="button" onClick={() => nav.tab("places")}>Find a bigger place</button>}<button type="button" onClick={nav.build}>Build a rig from storage</button></div>}
      </section>
      <Controllers nav={nav} />
    </>
  );
}
