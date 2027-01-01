import { useEffect, useId, useRef, type ReactNode } from "react";
import { MODEL, SLOT_LABEL, SLOT_PLURAL, TIERS } from "../game/data.ts";
import { clock, game } from "../game/store.ts";
import { storedOutage } from "../game/sim.ts";
import type { Model, Part, Slot, Tier } from "../game/types.ts";
import { partIcon } from "../render/sprites.ts";

const urls = new Map<string, string>();
export function PartIcon({ model }: { model: string }) {
  let url = urls.get(model);
  if (!url) { url = partIcon(model).toDataURL(); urls.set(model, url); }
  return <img className={`part-icon tier-${MODEL[model].tier}`} src={url} alt="" width={48} height={48} />;
}

export const TierTag = ({ tier }: { tier: Tier }) => <span className={`tier tier-${tier}`}>{TIERS[tier].label}</span>;

export function Meter({ value, label, tone }: { value: number; label: string; tone?: "bad" | "warn" | "good" }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <span className={`meter ${tone ?? (v < 25 ? "bad" : v < 50 ? "warn" : "good")}`} role="img" aria-label={label}>
      <span style={{ inlineSize: `${v}%` }} />
    </span>
  );
}

export const watts = (n: number): string => (Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(Math.abs(n) >= 10000 ? 1 : 2)} kW` : `${Math.round(n)} W`);

export const statLine = (m: Model): string =>
  m.slot === "gpu" ? `${m.hash} MH/s, ${m.watts} W, heat ${m.heat}`
    : m.slot === "cooler" ? `Cools ${m.cool}, uses ${m.watts} W`
    : m.slot === "controller" ? `Runs ${m.rigs! > 100 ? "a whole building" : `${m.rigs} rig${m.rigs === 1 ? "" : "s"}`}, ${m.restart ? "restarts itself" : "manual reboot"}${m.shield ? ", firewall" : ""}${m.predicts ? ", failure alerts" : ""}`
    : m.slot === "inverter" ? `Handles ${watts(m.cap!)}, ${Math.round(m.eff! * 100)}% efficient`
    : m.slot === "battery" ? `Stores ${m.kwh} kWh`
      : `${m.cap! >= 1000 ? `${m.cap! / 1000} kW` : `${m.cap} W`}, ${Math.round(m.eff! * 100)}% efficient${m.bonus ? `, +${Math.round(m.bonus * 100)}% hash` : ""}`;

export const condition = (p: Part) => (p.cond <= 0 ? "Worn out" : `${Math.max(1, Math.round(p.cond))}% condition`);

/** What a stored controller carries with it: its firewall, and a crash or hacker lock that is not over yet. */
export function ControllerNote({ part }: { part: Part }) {
  const s = game.state, down = storedOutage(s, part), left = (part.until ?? 0) - s.t;
  if (!down && !part.firewall) return null;
  return <>{down && <span className="bad">{down}{left > 0 ? `, locked for ${clock(s, left)}` : ", needs a reboot"}. </span>}{part.firewall && "Firewall fitted."}</>;
}

export function PartRow({ model, title, detail, note, children }: { model: string; title?: string; detail?: ReactNode; note?: ReactNode; children?: ReactNode }) {
  const m = MODEL[model];
  return (
    <li className="row">
      <PartIcon model={model} />
      <div className="row-main">
        <p className="row-title">{title ?? m.name} <TierTag tier={m.tier} /></p>
        <p className="row-detail">{detail ?? statLine(m)}</p>
        {note && <p className="row-detail">{note}</p>}
      </div>
      {children && <div className="row-actions">{children}</div>}
    </li>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className={options.length > 4 ? "segmented many" : "segmented"}>
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <label key={o.id}>
          <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: () => void; label: string; hint?: string }) {
  return (
    <label className="toggle">
      <span><span className="toggle-label">{label}</span>{hint && <span className="toggle-hint">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={onChange} />
    </label>
  );
}

/** Native modal dialog: the browser traps focus, closes on Escape and returns focus to the opener. */
export function Dialog({ title, onClose, children, locked, wide }: { title: string; onClose: () => void; children: ReactNode; locked?: boolean; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => {
    const d = ref.current!, opener = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    return () => { d.close(); opener?.isConnected && opener.focus(); };
  }, []);
  return (
    <dialog ref={ref} className={wide ? "wide" : undefined} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); if (!locked) onClose(); }} onClick={(e) => { if (e.target === ref.current && !locked) onClose(); }}>
      <div className="dialog-body">
        <header>
          <h2 id={id} tabIndex={-1}>{title}</h2>
          {!locked && <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><Icon name="close" /></button>}
        </header>
        {children}
      </div>
    </dialog>
  );
}

const PATHS: Record<string, string> = {
  rigs: "M4 5h16v14H4zM4 10h16M8 15h.01M12 15h4", store: "M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6", market: "M4 8h13l-3-3M20 16H7l3 3",
  workshop: "M14 6l4 4M4 20l9-9M15.5 3.5a4.5 4.5 0 00-3 6.5l2 2a4.5 4.5 0 006-3.500l-3 1-2.500-2.500z", power: "M13 3L5 14h6l-1 7 8-11h-6z", places: "M4 20V10l8-6 8 6v10zM10 20v-6h4v6", ranking: "M5 20v-7h4v7M10 20V5h4v15M15 20v-10h4v10M3 20h18",
  sound: "M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 010 6M19 6.500a8 8 0 010 11", mute: "M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4", help: "M9 9a3 3 0 114.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 17.500h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
  settings: "M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4", close: "M6 6l12 12M18 6L6 18", plus: "M12 5v14M5 12h14", minus: "M5 12h14", up: "M6 14l6-6 6 6", down: "M6 10l6 6 6-6",
};
export const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
export const slotName = (p: Part) => SLOT_LABEL[MODEL[p.model].slot];
export const SLOT_OPTIONS = (Object.keys(SLOT_PLURAL) as Slot[]).map((id) => ({ id, label: SLOT_PLURAL[id] }));

/** What is on the way and when it arrives. */
export function Deliveries() {
  const s = game.state;
  if (!s.deliveries.length) return null;
  return (
    <section>
      <h3>On the way</h3>
      <ul className="plain note">{s.deliveries.slice().sort((a, b) => a.eta - b.eta).map((d) => <li key={d.id}>{d.kit ? `Ready-built rig with ${MODEL[d.parts[0].model].name}` : d.parts.map((p) => MODEL[p.model].name).join(", ")}, arrives in {clock(s, d.eta - s.t)}</li>)}</ul>
    </section>
  );
}
