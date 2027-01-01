import { FRY, HOT, LOCATION } from "../game/data.ts";
import { cloudPhase } from "../game/power.ts";
import { ambient, controllerIssue, dayPhase, hasEvent, rigStats } from "../game/sim.ts";
import type { LocationId, RegionId, Rig, State } from "../game/types.ts";
import { CAT, CAT_PAL, MINER, MINER_PAL, MINER_STEP, Pix, shade, stamp } from "./pix.ts";
import { YARD, cloudSprite, roofPix, yardPix } from "./solar.ts";
import { CTRL_OX, CTRL_OY, RIG_OX, RIG_OY, controllerSprite, inkySprite, rigSprite } from "./sprites.ts";

interface Room { w: number; d: number; wall: number; cols: number; sx: number; sy: number; x0: number; y0: number }
const ROOMS: Record<LocationId, Room> = {
  bedroom: { w: 100, d: 88, wall: 46, cols: 2, sx: 36, sy: 0, x0: 22, y0: 44 },
  garage: { w: 138, d: 104, wall: 46, cols: 3, sx: 37, sy: 34, x0: 24, y0: 32 },
  business: { w: 212, d: 134, wall: 48, cols: 5, sx: 36, sy: 33, x0: 26, y0: 32 },
  warehouse: { w: 366, d: 226, wall: 64, cols: 10, sx: 33, sy: 31, x0: 26, y0: 34 },
  datacenter: { w: 436, d: 326, wall: 58, cols: 12, sx: 33, sy: 29, x0: 30, y0: 32 },
};
const slotPos = (loc: LocationId, i: number) => {
  const r = ROOMS[loc];
  return { x: r.x0 + (i % r.cols) * r.sx, y: r.y0 + Math.floor(i / r.cols) * r.sy };
};

const GROUND: Record<RegionId, [string, string]> = {
  hometown: ["#2c2540", "#352c4d"], tundra: ["#c9d3ea", "#dfe6f5"], desert: ["#b98a5c", "#c99a6a"], hydro: ["#2f5a50", "#386a5c"],
  neon: ["#1c1530", "#241a40"], mill: ["#4a3036", "#573a40"], volcano: ["#2a1a22", "#38212a"],
};
const M = 34;

function paintRoom(loc: LocationId, region: RegionId, night: boolean): Pix {
  const r = ROOMS[loc], { w, d, wall } = r;
  const p = new Pix(w + d + M * 4, Math.ceil((w + d) / 2) + wall + M * 2 + 40, d + M * 2, wall + M + 20);
  const [ga, gb] = GROUND[region];
  // Ground plate
  p.box(-M, -M, -6, w + M * 2, d + M * 2, 6, ga);
  for (let i = 0; i < 90; i++) { const x = ((i * 53) % (w + M * 2)) - M, y = ((i * 97) % (d + M * 2)) - M; p.T(x, y, 0, 3 + (i % 5), 2 + (i % 3), gb); }
  if (region === "hydro") { p.T(w + 10, -M, 0, 18, d + M * 2, "#2f7fc4"); for (let i = 0; i < 9; i++) p.T(w + 13 + (i % 3) * 4, -M + 8 + i * Math.floor((d + M) / 9), 0, 5, 1, "#a9dcff"); }
  if (region === "volcano") for (let i = 0; i < 9; i++) p.T(w + 8 + (i % 3) * 7, -20 + i * Math.floor(d / 8), 0, 8, 2, "#ff7a1a");
  const deco = (x: number, y: number) => {
    if (region === "tundra") { p.box(x + 2, y + 2, 0, 3, 3, 5, "#6b4c30"); for (let k = 0; k < 4; k++) p.box(x - 3 + k, y - 3 + k, 5 + k * 5, 13 - k * 3, 13 - k * 3, 5, k === 3 ? "#ffffff" : "#5d8a86"); }
    else if (region === "desert") { p.box(x, y, 0, 4, 4, 18, "#4f8a55"); p.box(x + 4, y + 1, 8, 4, 2, 2, "#4f8a55"); p.box(x + 7, y + 1, 8, 2, 2, 7, "#4f8a55"); }
    else if (region === "hydro") { p.box(x + 2, y + 2, 0, 2, 2, 6, "#6b4c30"); p.box(x - 2, y - 2, 6, 10, 10, 9, "#4a9a6c"); }
    else if (region === "neon") { p.box(x, y, 0, 3, 3, 24, "#3c3650"); p.box(x - 2, y, 16, 9, 3, 10, "#ff5bd7", "#c86bff", "#7132f5"); }
    else if (region === "mill") { p.box(x, y, 0, 9, 9, 34, "#8a4a42"); p.box(x - 1, y - 1, 34, 11, 11, 3, "#b06a5c"); }
    else if (region === "volcano") { p.box(x - 4, y - 4, 0, 16, 16, 7, "#4a3038"); p.box(x - 1, y - 1, 7, 10, 10, 6, "#5a3a40"); p.T(x + 1, y + 1, 13, 6, 6, "#ffb340"); }
    else { p.box(x + 1, y + 1, 0, 2, 2, 7, "#6b4c30"); p.box(x - 2, y - 2, 7, 8, 8, 8, "#6a4fd0"); }
  };
  deco(-22, -10); deco(-20, 28); deco(24, -24); deco(w - 30, -24);

  // Floor
  const T: Record<LocationId, { a: string; b: string; wl: string; wr: string; tile: number }> = {
    bedroom: { a: "#8a6a56", b: "#7d5f4d", wl: "#5b3fa6", wr: "#4a3390", tile: 8 },
    garage: { a: "#6f6a80", b: "#676276", wl: "#8b8399", wr: "#746c84", tile: 16 },
    business: { a: "#4b4270", b: "#443b67", wl: "#cfc6e6", wr: "#b3a8d2", tile: 12 },
    warehouse: { a: "#77738a", b: "#6f6b82", wl: "#6a5a94", wr: "#574a7c", tile: 24 },
    datacenter: { a: "#26222f", b: "#2e293a", wl: "#e7e1f7", wr: "#c7bde4", tile: 12 },
  };
  const t = T[loc];
  p.box(-2, -2, -2, w + 4, d + 4, 2, shade(t.a, 0.7));
  p.T(0, 0, 0, w, d, t.a);
  if (loc === "bedroom") for (let y = 0; y < d; y += 8) { p.T(0, y, 0, w, 1, t.b); for (let x = (y * 5) % 24; x < w; x += 24) p.T(x, y, 0, 1, 8, t.b); }
  else for (let x = 0; x < w; x += t.tile) for (let y = 0; y < d; y += t.tile) if ((x / t.tile + y / t.tile) % 2) p.T(x, y, 0, Math.min(t.tile, w - x), Math.min(t.tile, d - y), t.b);

  // Walls
  p.L(-1, 0, 0, w + 1, wall, t.wl); p.R(0, 0, 0, d, wall, t.wr);
  p.L(-1, 0, 0, w + 1, 3, shade(t.wl, 0.7)); p.R(0, 0, 0, d, 3, shade(t.wr, 0.7));
  if (loc === "bedroom") { for (let x = 4; x < w; x += 8) p.L(x, 0, 3, 2, wall - 3, "#6749b8"); for (let y = 4; y < d; y += 8) p.R(0, y, 3, 2, wall - 3, "#533a9c"); }
  if (loc === "warehouse") { for (let x = 0; x < w; x += 6) p.L(x, 0, 3, 1, wall - 3, "#5a4b82"); for (let y = 0; y < d; y += 6) p.R(0, y, 3, 1, wall - 3, "#4a3e6c"); }
  if (loc === "garage") for (let z = 8; z < wall; z += 8) { p.L(0, 0, z, w, 1, "#7d7590"); p.R(0, 0, z, d, 1, "#675f78"); }
  if (loc === "datacenter") { for (let x = 0; x < w; x += 36) p.L(x, 0, 3, 1, wall - 3, "#b9a2ff"); p.L(0, 0, wall - 9, w, 3, "#7132f5"); p.R(0, 0, wall - 9, d, 3, "#5a22d0"); for (let y = 0; y < d; y += 36) p.R(0, y, 3, 1, wall - 3, "#9d86e0"); }
  p.T(0, -3, wall, w, 3, shade(t.wl, 1.25)); p.T(-3, -3, wall, 3, d + 3, shade(t.wr, 1.25));

  // Furniture along the walls
  if (loc === "bedroom") {
    p.R(0, 14, 20, 16, 20, "#ffffff"); p.R(0, 15, 21, 14, 18, "#1d1430"); p.g.save(); stamp(p, ["..pp..", ".pwwp.", ".pppp.", "p.pp.p"], { p: "#7132f5", w: "#ffffff" }, p.ox - 25, p.oy - 22); p.g.restore();
    p.box(60, 3, 0, 38, 24, 8, "#4b3a7a"); p.box(60, 3, 8, 38, 24, 5, "#d9ccff"); p.box(60, 3, 0, 3, 24, 19, "#3a2a5e"); p.box(64, 6, 13, 9, 17, 3, "#ffffff"); p.box(78, 3, 13, 20, 24, 2, "#7132f5");
    stamp(p, CAT, CAT_PAL, p.ox + 71, p.oy + 24);
    p.box(2, 44, 0, 13, 34, 15, "#a07a5c"); p.box(4, 52, 15, 3, 16, 12, "#1d1a28"); p.R(7, 53, 17, 14, 9, "#b9a2ff"); p.R(7, 55, 19, 6, 1, "#7132f5"); p.R(7, 55, 21, 9, 1, "#7132f5"); p.box(9, 56, 15, 4, 10, 1, "#ded8ea");
    p.T(14, 38, 0, 72, 34, "#5a22d0"); p.T(17, 41, 0, 66, 28, "#6a37dc"); p.T(20, 44, 0, 60, 22, "#5a22d0");
    p.T(66, 76, 0, 7, 5, "#b9a2ff"); p.box(84, 74, 0, 6, 6, 4, "#c58a4e"); p.T(46, 78, 0, 6, 4, "#e6dfcf");
  }
  if (loc === "garage") {
    p.L(62, 0, 3, 62, 36, "#cfc6e6"); for (let z = 9; z < 38; z += 6) p.L(62, 0, z, 62, 1, "#a398c4");
    p.box(2, 20, 0, 12, 46, 13, "#a07a5c"); p.box(4, 26, 13, 6, 10, 6, "#d9534f"); p.box(4, 44, 13, 5, 5, 8, "#5d8a86"); p.R(0, 24, 24, 34, 13, "#4b4462"); for (let i = 0; i < 6; i++) p.R(0, 27 + i * 5, 27, 2, 7, STEEL2);
    p.box(3, 76, 0, 13, 13, 5, "#2b2836"); p.box(3, 76, 5, 13, 13, 5, "#3a3548");
    p.T(70, 82, 0, 14, 7, "#4c475c"); p.T(74, 84, 0, 7, 3, "#3a3548");
    p.R(0, 6, 18, 9, 13, "#8e8aa0"); p.R(0, 8, 21, 2, 7, "#ffd84a");
  }
  if (loc === "business") {
    p.box(196, 4, 0, 11, 11, 16, "#e7e1f7"); p.box(198, 6, 16, 7, 7, 9, "#7fc4f5");
    for (const y of [6, 116]) { p.box(4, y, 0, 8, 8, 8, "#8d5a45"); p.box(1, y - 3, 8, 14, 14, 8, "#4a9a6c"); p.box(4, y, 16, 8, 8, 6, "#5fb27f"); }
    p.box(3, 44, 0, 12, 40, 12, "#7d6bb0"); p.box(5, 52, 12, 3, 12, 9, "#1d1a28"); p.R(8, 53, 14, 10, 6, "#b9a2ff");
    p.L(150, 0, 18, 34, 20, "#1d1430"); for (let i = 0; i < 6; i++) p.L(154 + i * 5, 0, 20, 3, 4 + ((i * 7) % 12), "#7dffb0");
  }
  if (loc === "warehouse") {
    for (const x of [40, 130, 220]) { p.L(x, 0, 0, 52, 46, "#2b2340"); p.L(x + 2, 0, 0, 48, 44, "#8f7fc0"); for (let z = 6; z < 44; z += 6) p.L(x + 2, 0, z, 48, 1, "#7565a8"); p.L(x, 0, 46, 52, 3, "#ffd84a"); }
    for (const [x, y, h] of [[290, 5, 2], [308, 5, 3], [326, 6, 1], [4, 60, 3], [5, 80, 2], [4, 150, 1], [5, 170, 3]]) for (let k = 0; k < h; k++) { p.box(x, y, k * 11, 14, 14, 11, "#b98a5c"); p.L(x + 6, y + 14, k * 11, 2, 11, "#e6cfa0"); }
    p.T(20, 30, 0, 340, 1, "#ffd84a"); p.T(20, 216, 0, 340, 1, "#ffd84a"); p.T(20, 30, 0, 1, 187, "#ffd84a"); p.T(359, 30, 0, 1, 187, "#ffd84a");
  }
  if (loc === "datacenter") {
    for (let i = 0; i < 10; i++) p.T(22, 28 + i * 29, 0, 402, 1, "#7132f5");
    for (let x = 14; x < 420; x += 66) { p.box(x, 3, 0, 40, 10, 34, "#d6cdee"); for (let k = 0; k < 5; k++) p.L(x + 4 + k * 7, 13, 6, 4, 22, "#8f74e8"); }
    for (let y = 20; y < 300; y += 60) { p.box(3, y, 0, 9, 9, 48, "#7fc4f5", "#5aa3d8", "#3f82b8"); p.box(3, y, 40, 9, 60, 5, "#7fc4f5", "#5aa3d8", "#3f82b8"); }
  }
  if (night) { p.g.globalCompositeOperation = "source-atop"; p.g.fillStyle = "rgba(13,8,40,0.5)"; p.g.fillRect(0, 0, p.w, p.h); p.g.globalCompositeOperation = "source-over"; }
  // Windows are painted last so they glow by day and show stars by night
  const sky = night ? "#1a1140" : region === "desert" ? "#ffd59a" : region === "volcano" ? "#e08a6a" : "#a8d4ff";
  const win = (x: number, z: number, ww: number, hh: number) => {
    p.L(x - 2, 0, z - 2, ww + 4, hh + 4, night ? "#4d4468" : "#f3efff"); p.L(x, 0, z, ww, hh, sky);
    if (night) for (let i = 0; i < ww / 5; i++) p.L(x + ((i * i * 7 + i * 3 + 2) % (ww - 1)), 0, z + ((i * i * 5 + 4 + i * 11) % (hh - 1)), 1, 1, "#ffffff"); else p.L(x + 3, 0, z + Math.floor(hh * 0.6), Math.min(9, ww - 5), 2, "#ffffff");
    p.L(x + Math.floor(ww / 2), 0, z, 1, hh, night ? "#4d4468" : "#f3efff");
  };
  if (loc === "bedroom") win(18, 17, 26, 20);
  if (loc === "garage") win(18, 20, 24, 14);
  if (loc === "business") for (const x of [14, 60, 104]) win(x, 14, 34, 24);
  return p;
}
const STEEL2 = "#b7b2c9";

interface Puff { x: number; y: number; vy: number; life: number; max: number; c: string; s: number }

export interface SceneApi { getState: () => State; onRig: (id: number) => void; onSlot: () => void; onInky: () => void }

export class Scene {
  selected: number | null = null;
  animate = true;
  /** Height in CSS pixels at the top that the power meter covers. The room is centred below it. */
  inset = 0;
  private g: CanvasRenderingContext2D;
  private rooms = new Map<string, Pix>();
  private zoom = 0;
  private pan = { x: 0, y: 0 };
  private key = "";
  private raf = 0;
  private last = 0;
  private lastDraw = 0;
  private time = 0;
  private puffs: Puff[] = [];
  private walker = { x: 0.3, to: 0.7, wait: 0 };
  private view = { s: 1, x: 0, y: 0 };
  private hits: { kind: "rig" | "slot" | "inky"; id: number; x: number; y: number; w: number; h: number }[] = [];
  private ro: ResizeObserver;

  constructor(private cv: HTMLCanvasElement, private api: SceneApi) {
    this.g = cv.getContext("2d")!;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(cv);
    this.resize();
    this.bind();
    this.raf = requestAnimationFrame(this.loop);
  }
  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect(); }

  private resize() {
    const dpr = window.devicePixelRatio || 1, w = Math.round(this.cv.clientWidth * dpr), h = Math.round(this.cv.clientHeight * dpr);
    if (w && h && (this.cv.width !== w || this.cv.height !== h)) { this.cv.width = w; this.cv.height = h; this.lastDraw = 0; }
  }
  /** The room, plus the solar lot beside it once something stands there. */
  private extent(loc: LocationId) {
    const r = ROOMS[loc], s = this.api.getState(), yard = s.solar.arrays.some((a) => a.kind !== "roof") ? YARD[loc] : null, roof = s.solar.arrays.some((a) => a.kind === "roof");
    return { w: r.w + (yard ? yard.w + 6 : 0), d: r.d, wall: r.wall + (roof ? 12 : 0) };
  }
  private fit(loc: LocationId): number {
    const r = this.extent(loc);
    return Math.max(1, Math.min(Math.floor(this.cv.width / (r.w + r.d)), Math.floor((this.cv.height - this.top()) / ((r.w + r.d) / 2 + r.wall * 0.72))));
  }
  private top() { return Math.round(this.inset * (window.devicePixelRatio || 1)); }
  zoomBy(dir: number) {
    const loc = this.api.getState().location, base = this.fit(loc), dpr = window.devicePixelRatio || 1, old = base + this.zoom;
    const step = Math.max(1, Math.round(dpr));
    this.zoom = Math.max(1 - base, Math.min(Math.round(6 * dpr) - base, this.zoom + dir * step));
    const k = (base + this.zoom) / old;
    this.pan.x *= k; this.pan.y *= k; this.lastDraw = 0;
  }
  panBy(x: number, y: number) { this.pan.x += x; this.pan.y += y; this.lastDraw = 0; }

  private bind() {
    let start: { x: number; y: number; px: number; py: number } | null = null, moved = false;
    const at = (e: PointerEvent) => { const b = this.cv.getBoundingClientRect(), k = this.cv.width / b.width; return { x: (e.clientX - b.left) * k, y: (e.clientY - b.top) * k }; };
    this.cv.addEventListener("pointerdown", (e) => { const q = at(e); start = { x: q.x, y: q.y, px: this.pan.x, py: this.pan.y }; moved = false; this.cv.setPointerCapture(e.pointerId); });
    this.cv.addEventListener("pointermove", (e) => {
      const q = at(e);
      if (!start) { this.cv.style.cursor = this.pickAt(q.x, q.y) ? "pointer" : "grab"; return; }
      if (Math.hypot(q.x - start.x, q.y - start.y) > 8) moved = true;
      if (moved) { this.pan = { x: start.px + q.x - start.x, y: start.py + q.y - start.y }; this.cv.style.cursor = "grabbing"; this.lastDraw = 0; }
    });
    this.cv.addEventListener("pointerup", (e) => {
      const q = at(e);
      if (start && !moved) { const h = this.pickAt(q.x, q.y); if (h?.kind === "rig") this.api.onRig(h.id); else if (h?.kind === "inky") this.api.onInky(); else if (h?.kind === "slot") this.api.onSlot(); }
      start = null;
    });
    this.cv.addEventListener("pointercancel", () => { start = null; });
    this.cv.addEventListener("wheel", (e) => { e.preventDefault(); if (Math.abs(e.deltaY) > 4) this.zoomBy(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  }
  private pickAt(x: number, y: number) {
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; }
    return null;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0);
    this.last = now;
    if (now - this.lastDraw < (this.animate ? 40 : 500)) { if (this.animate) this.time += dt; return; }
    if (this.animate) this.time += dt;
    this.lastDraw = now;
    this.draw(this.animate ? 0.045 : 0);
  };

  private draw(dt: number) {
    const s = this.api.getState(), g = this.g, loc = s.location, room = ROOMS[loc];
    const key = `${loc}|${s.region}`;
    if (key !== this.key) { this.key = key; this.zoom = 0; this.pan = { x: 0, y: 0 }; this.puffs = []; this.rooms.clear(); }
    const layer = (night: boolean) => {
      const k = `${key}|${night}`;
      let p = this.rooms.get(k);
      if (!p) { p = paintRoom(loc, s.region, night); this.rooms.set(k, p); }
      return p;
    };
    const ext = this.extent(loc);
    const S = Math.max(1, this.fit(loc) + this.zoom), W = this.cv.width, H = this.cv.height;
    const roomW = (ext.w + ext.d) * S, roomH = ((ext.w + ext.d) / 2 + ext.wall) * S;
    const lx = Math.max(roomW * 0.5, 40), ly = Math.max(roomH * 0.5, 40);
    this.pan.x = Math.max(-lx, Math.min(lx, this.pan.x)); this.pan.y = Math.max(-ly, Math.min(ly, this.pan.y));
    // (cx, cy) is where the room's back corner lands on screen
    const cx = Math.round((W - roomW) / 2 + room.d * S + this.pan.x), cy = Math.round((H + this.top() - roomH) / 2 + ext.wall * S + this.pan.y + 5 * S);
    this.view = { s: S, x: cx, y: cy };
    g.imageSmoothingEnabled = false;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    const img = (cv: CanvasImageSource & { width: number; height: number }, ax: number, ay: number, alpha = 1) => {
      g.globalAlpha = alpha; g.drawImage(cv, cx + ax * S, cy + ay * S, cv.width * S, cv.height * S); g.globalAlpha = 1;
    };
    const phase = dayPhase(s), nightness = phase < 0.55 ? 0 : phase < 0.65 ? (phase - 0.55) * 10 : phase < 0.93 ? 1 : Math.max(0, (1 - phase) / 0.07);
    const day = layer(false);
    img(day.cv, -day.ox, -day.oy);
    if (nightness > 0) img(layer(true).cv, -day.ox, -day.oy, nightness);
    const dark = nightness > 0.5, yard = yardPix(s, GROUND[s.region], dark), roof = roofPix(s, room.w, dark);
    if (yard) img(yard.cv, room.w - yard.ox, Math.floor(room.w / 2) - yard.oy);
    if (roof) img(roof.cv, -roof.ox, -room.wall - roof.oy);
    if (loc === "datacenter") { g.globalAlpha = 0.5; for (let i = 0; i < 10; i++) { const x = 22 + ((this.time * 60 + i * 137) % 400), y = 28 + i * 29; this.unitDot(x, y, 0, 6, "#e4d9ff"); } g.globalAlpha = 1; }

    this.hits = [];
    const amb = ambient(s), n = LOCATION[loc].slots, used = new Map(s.rigs.map((r) => [r.slot, r]));
    const order = Array.from({ length: n }, (_, i) => ({ i, ...slotPos(loc, i) })).sort((a, b) => a.x + a.y - b.x - b.y);
    const items: { depth: number; draw: () => void }[] = [];
    for (const q of order) {
      const r = used.get(q.i), ax = q.x - q.y, ay = Math.floor((q.x + q.y) / 2);
      if (r) items.push({ depth: q.x + q.y + 19, draw: () => this.drawRig(s, r, q.x, q.y, ax, ay, amb, img, dt) });
      else {
        this.diamond(q.x, q.y, 24, 14, "rgba(185,162,255,0.55)", true);
        this.unitDot(q.x + 9, q.y + 7, 0, 6, "#b9a2ff"); this.unitDotY(q.x + 12, q.y + 4, 0, 6, "#b9a2ff");
        this.hits.push({ kind: "slot", id: q.i, x: cx + (ax - 13) * S, y: cy + ay * S, w: 37 * S, h: 19 * S });
      }
    }
    // Controllers stand along the front edge. The selected rig shows the cable to its own
    const cy0 = room.d - 15, fitted = s.controllers.slice(0, Math.max(1, Math.floor((room.w - 22) / 18))), mine = s.rigs.find((r) => r.id === this.selected);
    fitted.forEach((c, i) => {
      const x = room.w - 20 - i * 18, up = !controllerIssue(c);
      if (mine?.ctrl === c.id) {
        const r = slotPos(loc, mine.slot), y0 = r.y + 17, c0 = up ? "#b9a2ff" : "#ff5a68";
        for (let y = y0; y < cy0 + 4; y++) if ((y + Math.floor(this.time * 8)) % 4 < 2 || !up) this.unitDotY(x + 7, y, 0, 1, c0);
        for (let q = Math.min(r.x + 12, x + 7); q <= Math.max(r.x + 12, x + 7); q++) if ((q + Math.floor(this.time * 8)) % 4 < 2 || !up) this.unitDot(q, y0, 0, 1, c0);
      }
      items.push({ depth: x + cy0 + 14, draw: () => {
        const ax = x - cy0, ay = Math.floor((x + cy0) / 2);
        img(controllerSprite(c.part.model, up, up ? Math.floor(this.time * 5 + c.id) % 8 : 0), ax - CTRL_OX, ay - CTRL_OY);
        if (!up) this.marker(ax, ay - 38, "#ff5a68", dt);
      } });
    });
    // The miner strolls along the front aisle
    const wk = this.walker;
    if (dt) { if (wk.wait > 0) wk.wait -= dt; else { const d = wk.to - wk.x, v = (22 / room.w) * dt; if (Math.abs(d) < v) { wk.wait = 1 + Math.random() * 4; wk.to = 0.08 + Math.random() * 0.8; } else wk.x += Math.sign(d) * v; } }
    const mx = wk.x * room.w, my = room.d - 11, step = wk.wait <= 0 && dt > 0 && Math.floor(this.time * 6) % 2 === 1;
    items.push({ depth: mx + my, draw: () => img(minerSprite(step), Math.round(mx - my) - 4, Math.floor((mx + my) / 2) - 15) });
    if (s.inky) {
      const ix = 14 + s.inky.x * (room.w - 34), iy = room.d - 22, bob = Math.round(Math.sin(this.time * 4) * 2), legendary = s.inky.legendary;
      items.push({ depth: ix + iy + 4, draw: () => {
        const ax = Math.round(ix - iy) - 14, ay = Math.floor((ix + iy) / 2) - 24 + bob;
        this.glow(ax + 15, ay + 26, 20, legendary ? "255,198,83" : "160,110,255", 0.5);
        img(inkySprite(legendary), ax, ay);
        this.hits.push({ kind: "inky", id: 0, x: cx + (ax - 4) * S, y: cy + (ay - 4) * S, w: 40 * S, h: 38 * S });
      } });
    }
    items.sort((a, b) => a.depth - b.depth).forEach((i) => i.draw());

    for (const f of this.puffs) { f.life -= dt; f.y -= f.vy * dt; g.globalAlpha = Math.max(0, Math.min(1, (f.life / f.max) * 1.4)); g.fillStyle = f.c; g.fillRect(cx + Math.round(f.x) * S, cy + Math.round(f.y) * S, f.s * S, f.s * S); }
    g.globalAlpha = 1;
    this.puffs = this.puffs.filter((f) => f.life > 0).slice(-160);

    this.drawSky(s, room, ext, !!yard, !!roof, dark, img);

    // Weather and blackouts tint the room only; the page colour goes in behind afterwards
    g.globalCompositeOperation = "source-atop";
    if (s.outage && s.outage.type !== "breaker") { g.fillStyle = "rgba(8,6,20,0.5)"; g.fillRect(0, 0, W, H); }
    if (hasEvent(s, "heatwave")) { g.fillStyle = "rgba(255,120,40,0.16)"; g.fillRect(0, 0, W, H); }
    g.globalCompositeOperation = "destination-over"; g.fillStyle = "#0f0e12"; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
    if (hasEvent(s, "sandstorm") || hasEvent(s, "eruption") || hasEvent(s, "blizzard") || hasEvent(s, "snow")) {
      g.fillStyle = hasEvent(s, "blizzard") || hasEvent(s, "snow") ? "rgba(255,255,255,0.75)" : hasEvent(s, "eruption") ? "rgba(90,80,90,0.8)" : "rgba(230,180,110,0.6)";
      for (let i = 0; i < 70; i++) g.fillRect((i * 131 + this.time * 240) % W, (i * 79 + this.time * 60) % H, 2 * S, S);
    }
  }

  private drawRig(s: State, r: Rig, ux: number, uy: number, ax: number, ay: number, amb: number, img: (cv: HTMLCanvasElement, x: number, y: number, a?: number) => void, dt: number) {
    const x = rigStats(s, r, amb), S = this.view.s, hot = x.running && r.temp > HOT;
    const speed = r.mode === "oc" ? 15 : r.mode === "eco" ? 6 : 10;
    const f = x.running ? Math.floor(this.time * speed + r.id * 3) % 8 : 0;
    const parts = [r.gpu?.model ?? null, r.cooler?.model ?? null, r.psu?.model ?? null] as const;
    if (this.selected === r.id) this.diamond(ux - 3, uy - 3, 31, 21, "#ffffff", false);
    if (hot) this.glow(ax + 5, ay + 10, r.temp > FRY ? 40 : 32, "255,40,56", 0.75 + 0.25 * Math.sin(this.time * 5));
    else if (x.running) this.glow(ax + 5, ay + 11, 24, "140,90,255", 0.22);
    img(rigSprite(...parts, x.running, f), ax - RIG_OX, ay - RIG_OY);
    if (hot) img(rigSprite(...parts, x.running, f, true), ax - RIG_OX, ay - RIG_OY, 0.78 + 0.2 * Math.sin(this.time * 5));
    this.hits.push({ kind: "rig", id: r.id, x: this.view.x + (ax - 14) * S, y: this.view.y + (ay - 30) * S, w: 38 * S, h: 49 * S });
    const small = s.rigs.length <= 20;
    if (dt) {
      const puff = (p: number, c: string, vy: number, life: number, size = 1) => { if (Math.random() < p) this.puffs.push({ x: ax - 4 + Math.random() * 18, y: ay - 28, vy, life, max: life, c, s: size }); };
      if (hot) puff(0.35, Math.random() < 0.5 ? "#ff5a3c" : "#ffb340", 16, 1.1);
      if (r.gpu && (r.gpu.cond <= 0 || r.downReason.startsWith("Fried"))) puff(0.2, "#8e8aa0", 9, 2, 2);
      if (x.running && small) puff(0.012, "#b9a2ff", 12, 1.6, 2);
    }
    // A marker above any rig that needs attention
    const need = !x.running && !s.outage ? "#ffc653" : hot ? "#ff5a68" : x.overloaded ? "#ffc653" : "";
    if (need) this.marker(ax + 3, ay - 44, need, dt);
  }
  private marker(ax: number, ay: number, c: string, dt: number) {
    const S = this.view.s, g = this.g, px = this.view.x + ax * S, py = this.view.y + (ay + (dt ? Math.round(Math.sin(this.time * 4)) : 0)) * S;
    g.fillStyle = "#0f0e12"; g.fillRect(px - S, py - S, 5 * S, 11 * S); g.fillStyle = c; g.fillRect(px, py, 3 * S, 5 * S); g.fillRect(px, py + 7 * S, 3 * S, 2 * S);
  }
  /** Clouds cross the site on the same clock as the solar output, so the meter dips as the leading cloud passes over the panels. */
  private drawSky(s: State, room: Room, ext: { w: number; d: number; wall: number }, yard: boolean, roof: boolean, night: boolean, img: (cv: HTMLCanvasElement, x: number, y: number, a?: number) => void) {
    const cover = s.sky.cover, g = this.g, { s: S, x: cx, y: cy } = this.view;
    if (cover < 0.04) return;
    const y = YARD[s.location], phase = this.animate ? cloudPhase(s) : 0.5, storm = cover > 0.75, alpha = Math.min(0.94, cover * 2);
    // Where the panels are: the lot, the roof, or the middle of the room
    const tx = yard && y ? room.w + y.w / 2 - y.d / 2 : roof ? room.w / 2 : (ext.w - ext.d) / 2;
    const ty = yard && y ? (room.w + y.w / 2 + y.d / 2) / 2 : roof ? room.w / 4 - room.wall - 4 : (ext.w + ext.d) / 4 - room.wall * 0.5;
    const span = Math.max(190, (ext.w + ext.d) * 0.95), lift = yard ? 48 : 22;
    const pack = [[0, 0, 0], [0.36, -16, 1], [0.7, 9, 2], ...(storm || ext.w > 250 ? [[0.18, 22, 1], [0.54, -28, 0], [0.86, -6, 2]] : [])];
    const at = pack.map(([shift, dy, shape]) => { const q = (phase + shift) % 1; return { x: tx + (q - 0.5) * span, y: ty + dy + (q - 0.5) * span * (yard ? 0.3 : 0.18), shape, a: alpha * Math.min(1, q * 7, (1 - q) * 7) * Math.max(0.3, Math.min(1, 1.5 - Math.abs(q - 0.5) * 3)) }; });
    // Shadows first, on whatever lies below. Only over things already drawn
    g.globalCompositeOperation = "source-atop";
    for (const c of at) this.glow(Math.round(c.x), Math.round(c.y + (yard ? 14 : 10)), 34, "8,6,24", c.a * 0.55);
    g.globalCompositeOperation = "source-over";
    for (const c of at) if (c.a > 0.03) img(cloudSprite(c.shape, storm, night), Math.round(c.x) - 38, Math.round(c.y) - lift - 17, c.a);
    if (!storm || !this.animate) return;
    g.fillStyle = "rgba(170,190,255,0.5)";
    for (let i = 0; i < 90; i++) { const rx = tx + (((i * 47) % 100) / 100 - 0.5) * span, fall = (i * 31 + this.time * 170) % 90; g.fillRect(cx + Math.round(rx - fall * 0.2) * S, cy + Math.round(ty - lift + 8 + fall) * S, S, 4 * S); }
    if (hasEvent(s, "lightning") && this.time % 3.2 < 0.35) {
      let bx = tx + 10, by = ty - lift + 8;
      g.fillStyle = "#ffe28a";
      for (let i = 0; i < 9; i++) { g.fillRect(cx + Math.round(bx) * S, cy + Math.round(by) * S, 2 * S, 6 * S); bx += i % 2 ? 4 : -5; by += 6; }
    }
    if (hasEvent(s, "hail")) { g.fillStyle = "#ffffff"; for (let i = 0; i < 40; i++) { const rx = tx + (((i * 61) % 100) / 100 - 0.5) * span, fall = (i * 23 + this.time * 210) % 80; g.fillRect(cx + Math.round(rx) * S, cy + Math.round(ty - lift + 10 + fall) * S, 2 * S, 2 * S); } }
  }

  private unitDot(x: number, y: number, z: number, w: number, c: string) {
    const { s: S, x: cx, y: cy } = this.view; this.g.fillStyle = c;
    for (let i = 0; i < w; i++) this.g.fillRect(cx + Math.floor(x + i - y) * S, cy + (Math.floor((x + i + y) / 2) - z) * S, S, S);
  }
  private unitDotY(x: number, y: number, z: number, d: number, c: string) {
    const { s: S, x: cx, y: cy } = this.view; this.g.fillStyle = c;
    for (let j = 0; j < d; j++) this.g.fillRect(cx + Math.floor(x - y - j) * S, cy + (Math.floor((x + y + j) / 2) - z) * S, S, S);
  }
  private diamond(x: number, y: number, w: number, d: number, c: string, dashed: boolean) {
    for (let i = 0; i < w; i++) if (!dashed || i % 6 < 4) { this.unitDot(x + i, y, 0, 1, c); this.unitDot(x + i, y + d, 0, 1, c); }
    for (let j = 0; j < d; j++) if (!dashed || j % 6 < 4) { this.unitDotY(x, y + j, 0, 1, c); this.unitDotY(x + w, y + j, 0, 1, c); }
  }
  private glow(ax: number, ay: number, r: number, rgb: string, a: number) {
    const { s: S, x: cx, y: cy } = this.view, g = this.g;
    // Stepped ellipses keep the light in the same pixel grid as the art
    for (const k of [1, 0.72, 0.45]) { g.fillStyle = `rgba(${rgb},${(a * 0.34).toFixed(3)})`; const h = Math.round(r * 0.5 * k); for (let v = -h; v <= h; v++) { const u = Math.round(r * k * Math.sqrt(1 - (v * v) / (h * h + 0.01))); g.fillRect(cx + (ax - u) * S, cy + (ay + v) * S, u * 2 * S, S); } }
  }
}

const miners: HTMLCanvasElement[] = [];
function minerSprite(step: boolean) {
  const i = step ? 1 : 0;
  if (!miners[i]) { const p = new Pix(9, 16, 0, 0); stamp(p, step ? MINER_STEP : MINER, MINER_PAL, 0, 0); miners[i] = p.cv; }
  return miners[i];
}
