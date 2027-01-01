import { MODEL } from "../game/data.ts";
import type { Tier } from "../game/types.ts";
import { INKY, INKY_PAL, Pix, shade, stamp } from "./pix.ts";

export const TIER_INK: Record<Tier, string> = {
  rusty: "#c08a5e", stock: "#b4a8d6", overclocked: "#a77bff", rare: "#62d5e6", legendary: "#ffc653",
};
export const RIG_W = 52, RIG_H = 66, RIG_OX = 19, RIG_OY = 42;

const INK = "#0f0e12", STEEL = "#8e8aa0", LED_ON = "#7dffb0", LED_VIO = "#c9b3ff";

function drawPsu(p: Pix, id: string, f: number, on: boolean) {
  const led = on ? (f % 4 < 3 ? LED_ON : "#2c6b48") : "#3a3548";
  if (id === "crackly") {
    p.box(1, 3, 3, 9, 9, 7, "#8d8069"); p.L(2, 12, 6, 3, 2, "#6b4c30"); p.L(7, 12, 5, 1, 1, led);
    if (on && f === 5) { p.dot(p.ox - 6, p.oy - 3, "#ffe28a"); p.dot(p.ox - 7, p.oy - 5, "#ffe28a"); }
  } else if (id === "bronze") { p.box(1, 3, 3, 9, 9, 7, "#6d6484"); p.L(1, 12, 8, 9, 1, "#c58a4e"); p.L(7, 12, 5, 1, 1, led); }
  else if (id === "gold") { p.box(1, 3, 3, 9, 9, 8, "#4d4568"); p.L(1, 12, 9, 9, 1, "#f0c14b"); p.L(1, 12, 4, 9, 1, "#f0c14b"); p.L(7, 12, 6, 1, 1, led); }
  else if (id === "titan") { p.box(1, 3, 3, 9, 9, 9, "#cfcbe0"); p.L(2, 12, 5, 7, 1, on ? "#a77bff" : "#6d6484"); p.L(2, 12, 8, 7, 1, on ? "#a77bff" : "#6d6484"); }
  else if (id === "gridtap") {
    p.box(1, 3, 3, 9, 9, 11, "#26566a"); p.L(3, 12, 6, 1, 6, "#62d5e6"); p.L(5, 12, 6, 1, 6, "#62d5e6"); p.L(7, 12, 6, 1, 6, "#62d5e6");
    p.box(4, 6, 14, 2, 2, 5, "#62d5e6"); if (on && f % 4 === 0) p.dot(p.ox - 3, p.oy - 15, "#ffffff", 2, 1);
  } else if (id === "socket") {
    p.box(0, 2, 3, 11, 11, 11, "#ffc653"); p.L(2, 13, 5, 7, 7, "#7a4a10"); p.L(4, 13, 8, 1, 3, INK); p.L(7, 13, 8, 1, 3, INK);
    p.T(4, 6, 15, 3, 3, on ? "#fff6d0" : "#a87a24");
    if (on) { p.dot(p.ox - 3 + (f % 4), p.oy - 14 - (f % 3), "#ffffff"); p.dot(p.ox + 1 - (f % 3), p.oy - 17, "#ffc653"); }
  }
}

function drawCooler(p: Pix, id: string, f: number, on: boolean) {
  const s = on ? f : 0;
  if (id === "boxfan") {
    p.box(23, 1, 4, 3, 14, 15, "#e6dfcf", "#b5ad9a", "#cfc7b4");
    p.fan("R", 26, 8, 12, 5, s, "#9fb6c9", "#3b3f4e", "#7f7a6c", 3);
    p.R(26, 1, 17, 1, 3, "#ffd84a"); p.R(26, 13, 5, 1, 3, "#ffd84a"); p.T(24, 1, 19, 2, 3, "#ffd84a");
  } else if (id === "tower") {
    p.box(23, 1, 4, 2, 13, 20, "#4b4462");
    p.fan("R", 25, 7, 9, 4, s, LED_VIO, "#1d1a28", "#6d6484"); p.fan("R", 25, 7, 18, 4, s + 2, LED_VIO, "#1d1a28", "#6d6484");
  } else if (id === "loop") {
    p.box(1, 1, 31, 22, 12, 4, "#3c3650"); p.L(2, 13, 32, 20, 2, on ? "#7132f5" : "#4b4462");
    for (let i = 0; i < 18; i++) p.R(24, 3, 13 + i, 2, 1, (i + s) % 5 === 0 && on ? "#ffffff" : "#8f5bff");
    p.fan("T", 7, 7, 36, 4, s, LED_VIO, "#1d1a28", "#6d6484"); p.fan("T", 17, 7, 36, 4, s + 1, LED_VIO, "#1d1a28", "#6d6484");
  } else if (id === "turbine") {
    p.box(3, 1, 31, 18, 13, 2, "#cfcbe0"); p.box(5, 2, 33, 14, 11, 7, "#6d6484");
    p.fan("T", 12, 7, 40, 5, s, "#e4d9ff", "#241c3a", "#a77bff", 5); p.L(6, 13, 35, 12, 1, on ? "#c86bff" : "#4b4462");
  } else if (id === "immersion") {
    const glass = on ? "rgba(98,213,230,0.34)" : "rgba(98,150,170,0.25)";
    p.L(0, 15, 3, 25, 25, glass); p.R(25, 0, 3, 15, 25, "rgba(60,160,185,0.4)");
    p.L(0, 15, 28, 25, 1, "#c6f6ff"); p.R(25, 0, 28, 15, 1, "#8fdcea"); p.L(0, 15, 2, 25, 2, "#26566a"); p.R(25, 0, 2, 15, 2, "#1d4252");
    if (on) for (let i = 0; i < 6; i++) p.L(3 + i * 4, 15, 5 + ((i * 7 + f * 3) % 21), 1, 1, "#ffffff");
  } else if (id === "frostbite") {
    for (let i = 0; i < 74; i++) {
      const a = i / 7.2, z = 4 + i * 0.44, x = 12 + Math.cos(a) * 14, y = 7 + Math.sin(a) * 9;
      if (Math.cos(a) + Math.sin(a) < -0.25) continue;
      const sx = Math.round(p.ox + x - y), sy = Math.round(p.oy + (x + y) / 2 - z);
      p.dot(sx, sy, "#7fd8f5", 3, 4); p.dot(sx, sy, "#e2fbff", 2, 1);
      if (i % 4 === 0) p.dot(sx + 1, sy + 2, "#3f8fc0");
    }
    if (on) for (let i = 0; i < 5; i++) p.dot(p.ox - 12 + ((i * 11) % 36), p.oy - 34 + ((i * 9 + f * 2) % 34), "#ffffff");
  }
}

/** Controllers, drawn with their front to the lower left. */
function drawController(p: Pix, id: string, f: number, on: boolean) {
  const led = (i: number) => (on ? ((f + i * 2) % 8 < 5 ? LED_ON : "#2c6b48") : "#ff5a68"), screen = on ? "#b9a2ff" : "#2a2438";
  if (id === "laptop") {
    p.box(1, 5, 0, 13, 8, 1, "#8d8069"); p.T(3, 7, 2, 9, 4, "#4a4657");
    p.L(1, 5, 2, 13, 9, "#6b6354"); p.L(2, 5, 3, 11, 7, screen); if (on) { p.L(3, 5, 7, 5, 1, "#7132f5"); p.L(3, 5, 5, 3 + (f % 4), 1, "#7132f5"); } else p.L(5, 5, 6, 4, 1, "#ff5a68");
    p.L(9, 5, 3, 1, 3, "#ffffff");
  } else if (id === "minipc") { p.box(2, 3, 0, 11, 11, 5, "#a59cc4"); p.L(3, 14, 2, 1, 1, led(0)); p.L(8, 14, 2, 3, 1, "#4b4462"); p.T(5, 6, 6, 5, 5, "#8f86ad"); }
  else if (id === "desktop") { p.box(3, 2, 0, 8, 12, 17, "#6d6484"); p.L(4, 14, 12, 6, 2, "#2a2438"); p.L(4, 14, 9, 6, 1, "#2a2438"); p.L(5, 14, 3, 1, 1, led(0)); p.L(8, 14, 3, 1, 1, led(2)); p.R(11, 4, 5, 8, 8, on ? "#7132f5" : "#4b4462"); }
  else if (id === "hive") {
    p.box(0, 1, 0, 16, 13, 30, "#4a2fa8"); p.L(1, 14, 2, 14, 26, "#1d1430");
    for (let i = 0; i < 12; i++) p.L(2 + (i % 4) * 3 + (Math.floor(i / 4) % 2), 14, 5 + Math.floor(i / 4) * 8, 2, 4, on ? ((f + i) % 8 < 4 ? "#ffc653" : "#8f5bff") : "#3a3548");
    p.T(3, 4, 31, 10, 7, "#ffc653"); p.L(0, 14, 29, 16, 1, "#ffc653"); p.R(16, 1, 29, 13, 1, "#c08a24");
  } else {
    const body = id === "blade" ? "#26566a" : id === "rackoc" ? "#2b2638" : "#4b4462", trim = id === "blade" ? "#62d5e6" : id === "rackoc" ? "#e07bff" : "#b9a2ff";
    p.box(1, 2, 0, 14, 12, 28, body); p.L(2, 14, 2, 12, 24, INK);
    for (let i = 0; i < 6; i++) { p.L(3, 14, 3 + i * 4, 10, 2, shade(body, 1.25)); p.L(4, 14, 4 + i * 4, 1, 1, led(i)); p.L(10, 14, 4 + i * 4, 2, 1, on ? trim : "#3a3548"); }
    p.T(3, 4, 29, 10, 8, shade(body, 1.2));
  }
}
function drawSolarPart(p: Pix, id: string) {
  const inv: Record<string, [string, string, number]> = { invscrap: ["#8d8069", "#c08a5e", 14], inv5: ["#cfcbe0", "#7132f5", 17], inv20: ["#a59cc4", "#7132f5", 22], inv40: ["#2b2638", "#e07bff", 24], inv90: ["#26566a", "#62d5e6", 26], helios: ["#ffc653", "#fff6d0", 27] };
  const bat: Record<string, [string, string, number, number]> = { batlead: ["#6b4c30", "#c08a5e", 1, 11], batwall: ["#e7e1f7", "#74e5a8", 1, 20], batbank: ["#8e8aa0", "#74e5a8", 2, 18], batoc: ["#2b2638", "#e07bff", 2, 22], batrare: ["#26566a", "#62d5e6", 2, 26], jar: ["#ffc653", "#7132f5", 1, 26] };
  if (inv[id]) {
    const [c, trim, h] = inv[id];
    p.box(4, 5, 0, 15, 7, h, c); p.L(6, 12, h - 8, 11, 5, INK); p.L(7, 12, h - 6, 3, 1, LED_ON); p.L(11, 12, h - 5, 4, 1, trim); p.L(6, 12, 2, 11, 1, trim);
    for (let i = 0; i < 3; i++) p.L(7 + i * 3, 12, 4, 1, 2, shade(c, 0.5));
    if (id === "helios") for (const [x, y] of [[-10, -32], [-3, -36], [5, -37], [13, -34]]) p.dot(p.ox + x, p.oy + y, "#ffc653", 2, 4);
  } else {
    const [c, trim, n, h] = bat[id];
    for (let i = 0; i < n; i++) { const x = 3 + i * 9; p.box(x, 4, 0, n === 1 ? 15 : 8, 9, h, c); const w = n === 1 ? 11 : 4; for (let k = 0; k < 3; k++) p.L(x + 2, 13, 3 + k * Math.floor((h - 5) / 3), w, 2, k < 2 ? trim : shade(c, 0.5)); p.box(x + 2, 7, h, 2, 2, 2, trim); }
  }
}

function openFrame(p: Pix, metal: string, bent = false) {
  p.box(0, 0, 0, 24, 14, 3, shade(metal, 0.8));
  p.box(0, 0, 3, 2, 2, 27, metal); p.box(22, 0, 3, 2, 2, 27, metal);
  p.box(0, 0, 30, 24, 2, 1, metal); p.box(0, 2, 30, 2, 10, 1, metal);
  if (bent) { p.L(4, 2, 9, 9, 1, "#5e3a22"); p.T(9, 6, 3, 5, 3, "#7a4a2a"); }
}
function closeFrame(p: Pix, metal: string) {
  p.box(0, 12, 3, 2, 2, 27, metal); p.box(22, 12, 3, 2, 2, 27, metal);
  p.box(0, 12, 30, 24, 2, 1, metal); p.box(22, 2, 30, 2, 10, 1, metal);
}
function card(p: Pix, z: number, body: string, blade: string, f: number, on: boolean, trim: string) {
  p.box(3, 8, z, 19, 3, 8, body);
  p.fan("L", 8, 11, z + 4, 3, on ? f : 0, blade, INK, shade(body, 0.6));
  p.fan("L", 16, 11, z + 4, 3, on ? f + 2 : 0, blade, INK, shade(body, 0.6));
  p.L(3, 11, z + 7, 19, 1, on ? trim : shade(trim, 0.4));
}
const board = (p: Pix) => { p.box(11, 3, 3, 11, 9, 1, "#3a2a6b"); p.T(14, 5, 5, 4, 4, STEEL); p.L(12, 12, 3, 8, 1, "#c58a4e"); };

function drawMiner(p: Pix, id: string, f: number, on: boolean): string | null {
  const led = (i: number) => (on ? ((f + i * 3) % 8 < 5 ? LED_ON : "#2c6b48") : "#3a3548");
  if (id === "rustbucket" || id === "cracked") {
    openFrame(p, "#9a6a45", true); board(p);
    if (id === "rustbucket") { card(p, 19, "#7c7466", "#b9b09c", f, on, "#8a5a3c"); p.L(5, 11, 18, 4, 1, "#5e3a22"); }
    else { card(p, 19, "#4a4657", "#a49fb5", f, on, "#c08a5e"); for (let i = 0; i < 5; i++) p.L(10 + (i % 2), 11, 20 + i, 1, 1, "#ffffff"); }
    p.L(20, 11, 13, 1, 1, led(0));
    return "#9a6a45";
  }
  if (id === "lav60" || id === "lav80") {
    openFrame(p, "#a59cc4"); board(p);
    card(p, id === "lav60" ? 18 : 13, "#b9a2ff", "#ffffff", f, on, "#7dffb0");
    if (id === "lav80") card(p, 21, "#8f74e8", "#ffffff", f + 1, on, "#7dffb0");
    p.L(20, 11, 11, 1, 1, led(0)); p.L(18, 11, 11, 1, 1, led(1));
    return "#a59cc4";
  }
  if (id === "hashboard") {
    openFrame(p, "#6d6484"); board(p);
    for (let i = 0; i < 4; i++) { p.box(3 + i * 5, 3, 13, 3, 9, 16, "#7132f5"); p.L(4 + i * 5, 12, 26, 1, 2, led(i)); p.L(4 + i * 5, 12, 22, 1, 2, led(i + 2)); }
    return "#6d6484";
  }
  if (id === "hyperink") {
    openFrame(p, "#3c3650"); board(p);
    const hue = on ? ["#ff5bd7", "#c86bff", "#7132f5", "#c86bff"][(f >> 1) % 4] : "#4b4462";
    card(p, 12, "#1d1a28", "#e07bff", f, on, hue); card(p, 21, "#1d1a28", "#e07bff", f + 1, on, hue);
    p.L(1, 14, 0, 22, 1, hue); p.R(24, 1, 0, 12, 1, hue);
    return "#3c3650";
  }
  if (id === "kraken") {
    p.box(0, 0, 0, 24, 14, 30, "#2f6f84", "#235668", "#183e4c");
    p.fan("L", 7, 14, 21, 5, on ? f : 0, "#c6f6ff", "#0c1d24", "#62d5e6", 4); p.fan("L", 17, 14, 21, 5, on ? f + 2 : 0, "#c6f6ff", "#0c1d24", "#62d5e6", 4);
    for (let i = 0; i < 8; i++) { p.L(2 + i * 3, 14, 3 + (i % 2), 1, 8, "#62d5e6"); p.L(2 + i * 3, 14, 12, 1, 1, led(i)); }
    p.T(6, 4, 30, 12, 6, "#62d5e6"); p.T(8, 5, 30, 8, 4, "#183e4c");
    return null;
  }
  if (id === "molten") {
    p.box(0, 0, 0, 24, 14, 4, "#3a2030"); p.box(3, 2, 4, 18, 10, 3, "#251520");
    const cx = p.ox + 5, cy = p.oy - 16, hot = on ? ["#ff7a1a", "#ffb340", "#ffe28a", "#ffb340"][(f >> 1) % 4] : "#6b3a2a";
    for (let u = -13; u <= 13; u++) for (let v = -13; v <= 13; v++) {
      const d = Math.hypot(u, v);
      if (d > 13) continue;
      const crack = Math.abs(Math.sin(u * 0.55 + Math.sin(v * 0.6) * 1.7)) < 0.2 || Math.abs(Math.sin(v * 0.42 + Math.cos(u * 0.5) * 1.5)) < 0.14;
      p.dot(cx + u, cy + v, crack ? hot : d > 11.8 ? "#1a0c14" : u + v < -8 ? "#6a3f58" : u + v > 9 ? "#28121d" : "#43223a");
    }
    p.dot(cx - 7, cy - 4, "#ffe28a", 4, 5); p.dot(cx + 3, cy - 4, "#ffe28a", 4, 5); p.dot(cx - 5, cy - 2, INK, 2, 3); p.dot(cx + 5, cy - 2, INK, 2, 3);
    for (const t of [-13, -6, 5, 12]) { p.dot(cx + t, cy + 10, "#7132f5", 3, 9); p.dot(cx + t + (t < 0 ? -2 : 2), cy + 17, "#7132f5", 4, 2); p.dot(cx + t, cy + 10, "#b9a2ff", 1, 7); }
    if (on) for (let i = 0; i < 4; i++) p.dot(cx - 9 + i * 6, cy - 15 - ((f + i * 3) % 8), "#ffb340");
    return null;
  }
  if (id === "eye") {
    p.box(0, 0, 0, 24, 14, 4, "#4b4462"); p.box(4, 3, 4, 16, 8, 32, "#8f74e8", "#6a4fd0", "#4a2fa8");
    p.L(4, 11, 34, 16, 1, "#ffc653"); p.R(20, 3, 34, 8, 1, "#c08a24");
    const lid = on && f === 7 ? 4 : 0;
    for (let u = -7; u <= 7; u++) for (let v = -5; v <= 5; v++) {
      if ((u * u) / 49 + (v * v) / 25 > 1) continue;
      const shut = Math.abs(v) > 5 - lid - 0.5, d = Math.hypot(u, v);
      p.L(12 + u, 11, 21 + v, 1, 1, shut ? "#b9a2ff" : d < 1.6 ? INK : d < 3.4 ? (on ? "#ffc653" : "#8a7a50") : "#ffffff");
    }
    for (let i = 0; i < 4; i++) p.L(7 + i * 3, 11, 9, 1, 3, on && f >> 1 === i ? "#ffc653" : "#4a2fa8");
    return null;
  }
  openFrame(p, "#6d6484"); board(p);
  return "#6d6484";
}

const cache = new Map<string, HTMLCanvasElement>();

/** One rig, drawn from the parts fitted to it. `f` is 0 to 7. */
export function rigSprite(gpu: string | null, cooler: string | null, psu: string | null, on: boolean, f: number, hot = false): HTMLCanvasElement {
  const key = `${gpu}|${cooler}|${psu}|${on ? f : "off"}|${hot}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = new Pix(RIG_W, RIG_H, RIG_OX, RIG_OY);
  const solid = gpu === "kraken" || gpu === "molten" || gpu === "eye";
  // Closed cabinets and Legendary bodies stand in front of their cooler so their own art stays visible
  const behind = solid && cooler && cooler !== "immersion" && cooler !== "frostbite";
  if (behind) drawCooler(p, cooler, on ? f : 0, on);
  const metal = drawMiner(p, gpu ?? "", on ? f : 0, on);
  if (psu && !solid) drawPsu(p, psu, f, on);
  if (metal) closeFrame(p, metal);
  if (psu === "socket" && solid) { p.ox -= 3; p.oy += 6; drawPsu(p, psu, f, on); p.ox += 3; p.oy -= 6; }
  if (cooler && !behind) drawCooler(p, cooler, on ? f : 0, on);
  if (!on) { p.g.globalCompositeOperation = "source-atop"; p.g.fillStyle = "rgba(15,14,18,0.45)"; p.g.fillRect(0, 0, RIG_W, RIG_H); }
  if (hot) { p.g.globalCompositeOperation = "source-atop"; p.g.fillStyle = "rgba(255,24,44,0.72)"; p.g.fillRect(0, 0, RIG_W, RIG_H); }
  cache.set(key, p.cv);
  return p.cv;
}

export const CTRL_OX = 15, CTRL_OY = 34;
/** An installed controller standing on the floor. A dead one loses its lights. */
export function controllerSprite(model: string, on: boolean, f: number): HTMLCanvasElement {
  const key = `ctrl:${model}|${on ? f : "off"}`, hit = cache.get(key);
  if (hit) return hit;
  const p = new Pix(34, 52, CTRL_OX, CTRL_OY);
  drawController(p, model, f, on);
  cache.set(key, p.cv);
  return p.cv;
}

/** Store and storage icon for a single part. */
export function partIcon(model: string): HTMLCanvasElement {
  const key = `icon:${model}`, hit = cache.get(key);
  if (hit) return hit;
  const m = MODEL[model], full = new Pix(RIG_W, RIG_H, RIG_OX, RIG_OY);
  if (m.slot === "gpu") {
    if (["kraken", "molten", "eye"].includes(model)) drawMiner(full, model, 1, true);
    else if (model === "hashboard") for (let i = 0; i < 4; i++) { full.box(3 + i * 5, 3, 8, 3, 9, 16, "#7132f5"); full.L(4 + i * 5, 12, 21, 1, 2, LED_ON); }
    else {
      const look: Record<string, [string, string, string]> = {
        rustbucket: ["#7c7466", "#b9b09c", "#c08a5e"], cracked: ["#4a4657", "#a49fb5", "#c08a5e"], lav60: ["#b9a2ff", "#ffffff", "#7dffb0"], lav80: ["#8f74e8", "#ffffff", "#7dffb0"], hyperink: ["#2b2638", "#e07bff", "#ff5bd7"],
      };
      const [a, b, c] = look[model];
      if (model === "lav80" || model === "hyperink") card(full, 17, a, b, 1, true, c);
      card(full, 8, a, b, 0, true, c);
      if (model === "cracked") for (let i = 0; i < 5; i++) full.L(10 + (i % 2), 11, 9 + i, 1, 1, "#ffffff");
      if (model === "rustbucket") full.L(5, 11, 8, 5, 2, "#8a5a3c");
    }
  } else if (m.slot === "cooler") {
    if (model === "frostbite") { full.box(5, 3, 0, 14, 8, 26, "#2b3a52"); }
    if (model === "immersion") full.box(4, 3, 3, 16, 8, 16, "#7132f5");
    drawCooler(full, model, 1, true);
  } else if (m.slot === "controller") drawController(full, model, 1, true);
  else if (m.slot === "inverter" || m.slot === "battery") drawSolarPart(full, model);
  else drawPsu(full, model, 1, true);
  // Trim to content and centre it on a 40 by 40 tile.
  const d = full.g.getImageData(0, 0, RIG_W, RIG_H).data;
  let x0 = 99, y0 = 99, x1 = 0, y1 = 0;
  for (let y = 0; y < RIG_H; y++) for (let x = 0; x < RIG_W; x++) if (d[(y * RIG_W + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = document.createElement("canvas"), size = 44, k = w <= 21 && h <= 21 ? 2 : 1;
  out.width = out.height = size;
  const g = out.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(full.cv, x0, y0, w, h, Math.floor((size - w * k) / 2), Math.floor((size - h * k) / 2), w * k, h * k);
  cache.set(key, out);
  return out;
}

export function inkySprite(crate: boolean): HTMLCanvasElement {
  const key = `inky:${crate}`, hit = cache.get(key);
  if (hit) return hit;
  const p = new Pix(32, 30, 10, 18);
  stamp(p, INKY, INKY_PAL, 4, 2);
  const c = crate ? "#ffc653" : "#b9a2ff";
  p.dot(18, 17, shade(c, 0.5), 13, 11); p.dot(19, 18, c, 11, 9); p.dot(24, 18, shade(c, 0.6), 1, 9); p.dot(19, 21, shade(c, 0.6), 11, 1); p.dot(23, 20, "#ffffff", 3, 3);
  cache.set(key, p.cv);
  return p.cv;
}
