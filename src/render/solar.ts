import { covered } from "../game/power.ts";
import type { LocationId, SolarArray, State } from "../game/types.ts";
import { Pix, shade } from "./pix.ts";

/** Land beside the building, in art units: `w` along x and `d` along y, starting at the building's open right side. */
export const YARD: Record<LocationId, { w: number; d: number } | null> = {
  bedroom: null, garage: null, business: { w: 104, d: 134 }, warehouse: { w: 112, d: 226 }, datacenter: { w: 176, d: 326 },
};
const ROW_W = 15, ROW_D = 40, FIELD_W = 54, FIELD_D = 68;

function mix(a: string, b: string, k: number): string {
  const n = parseInt(a.slice(1), 16), m = parseInt(b.slice(1), 16), ch = (s: number) => Math.round(((n >> s) & 255) * (1 - k) + ((m >> s) & 255) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

/** One tilted panel table. `along` is the axis its long side follows. */
function table(p: Pix, x: number, y: number, z: number, len: number, depth: number, along: "x" | "y", a: SolarArray) {
  const dead = a.cond <= 0, snow = a.snow, dirt = a.dirt, rise = Math.ceil(depth * 0.7);
  const tint = (c: string) => mix(mix(dead ? "#1a1826" : c, "#b98a5c", Math.min(0.85, dirt)), "#f2f6ff", Math.min(0.92, snow));
  const cell = tint("#2c2f8f"), line = tint("#7f86e8"), edge = tint("#d6cdee"), glint = tint("#5a63d8");
  // Legs, then the surface from the high back edge to the low front edge
  for (let i = 3; i < len; i += 12) along === "y" ? p.box(x + 1, y + i, z, 1, 1, rise, "#6d6484") : p.box(x + i, y + 1, z, 1, 1, rise, "#6d6484");
  for (let k = 0; k < depth; k++) {
    const h = z + 2 + Math.round(rise * (1 - k / depth));
    for (let i = 0; i < len; i++) {
      const c = k === 0 || k === depth - 1 || i === 0 || i === len - 1 ? edge : i % 6 === 0 || k === Math.floor(depth / 2) ? line : (i + k * 2) % 17 < 2 ? glint : cell;
      const px = along === "y" ? x + k : x + i, py = along === "y" ? y + i : y + k;
      p.T(px, py, h - 1, 1, 1, c); p.T(px, py, h, 1, 1, c);
    }
  }
  // Cracks spread as the panel loses condition
  const cracks = Math.round((100 - a.cond) / 9);
  for (let n = 0; n < cracks; n++) {
    const i = 2 + ((n * 13 + a.id * 5) % (len - 4)), k = 1 + ((n * 7 + a.id) % (depth - 2));
    for (let q = 0; q < 3; q++) { const kk = Math.min(depth - 1, k + (q % 2)), h = z + 2 + Math.round(rise * (1 - kk / depth)); p.T(along === "y" ? x + kk : x + i + q, along === "y" ? y + i + q : y + kk, h, 1, 1, "#ffffff"); }
  }
}

const look = (list: SolarArray[]) => list.map((a) => `${a.kind[1]}${Math.round(a.cond / 10)}${Math.round(a.dirt * 8)}${Math.round(a.snow * 8)}`).join("");
const cache = new Map<string, Pix>();
function cached(key: string, paint: () => Pix): Pix {
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 24) cache.clear();
  const p = paint();
  cache.set(key, p);
  return p;
}
const dusk = (p: Pix) => { p.g.globalCompositeOperation = "source-atop"; p.g.fillStyle = "rgba(13,8,40,0.5)"; p.g.fillRect(0, 0, p.w, p.h); p.g.globalCompositeOperation = "source-over"; };

/** A strip of roof behind the left wall that carries the panels. Its origin sits on top of the back corner. */
export function roofPix(s: State, width: number, night: boolean): Pix | null {
  const list = s.solar.arrays.filter((a) => a.kind === "roof");
  if (!list.length) return null;
  return cached(`roof|${width}|${night}|${look(list)}`, () => {
    const p = new Pix(width + 44, Math.ceil(width / 2) + 50, 24, 34);
    p.box(-2, -18, 0, width + 2, 16, 3, "#4a3a78");
    for (let x = 0; x < width; x += 6) p.T(x, -18, 3, 1, 16, "#3b2d63");
    const pitch = Math.min(30, Math.floor((width - 4) / list.length)), len = Math.min(26, pitch - 2);
    list.forEach((a, i) => table(p, 3 + i * pitch, -16, 3, len, 11, "x", a));
    if (night) dusk(p);
    return p;
  });
}

/** Panel rows and fenced solar fields on the lot beside the building. Its origin is the building's right corner at floor level. */
export function yardPix(s: State, ground: [string, string], night: boolean): Pix | null {
  const y = YARD[s.location], rows = s.solar.arrays.filter((a) => a.kind === "row"), fields = s.solar.arrays.filter((a) => a.kind === "field");
  if (!y || !(rows.length + fields.length)) return null;
  return cached(`yard|${s.location}|${s.region}|${night}|${look(rows)}|${look(fields)}`, () => {
    const p = new Pix(y.w + y.d + 40, Math.ceil((y.w + y.d) / 2) + 60, y.d + 14, 34);
    p.box(4, -6, -4, y.w, y.d + 12, 4, shade(ground[0], 1.12));
    for (let i = 0; i < 70; i++) p.T(6 + ((i * 37) % (y.w - 8)), -4 + ((i * 61) % (y.d + 4)), 0, 2 + (i % 4), 1, ground[1]);
    const per = Math.floor(y.d / (ROW_D + 3)), cols = Math.ceil(Math.max(rows.length, 1) / per);
    const fx = rows.length ? 12 + cols * (ROW_W + 3) : 12, stack = Math.floor(y.d / (FIELD_D + 4));
    const jobs: { depth: number; draw: () => void }[] = rows.map((a, i) => {
      const x = 12 + Math.floor(i / per) * (ROW_W + 3), yy = (i % per) * (ROW_D + 3);
      return { depth: x + yy, draw: () => table(p, x, yy, 0, ROW_D, 11, "y", a) };
    });
    fields.forEach((a, i) => {
      const x = fx + Math.floor(i / stack) * (FIELD_W + 4), yy = (i % stack) * (FIELD_D + 4);
      jobs.push({ depth: x + yy, draw: () => {
        p.T(x, yy, 0, FIELD_W - 4, FIELD_D, mix(ground[0], "#4a9a6c", 0.35));
        for (let k = 0; k < 3; k++) table(p, x + 2 + k * 16, yy + 4, 0, FIELD_D - 9, 11, "y", a);
        for (let k = 0; k <= FIELD_D; k += 8) p.box(x + FIELD_W - 5, yy + Math.min(k, FIELD_D - 1), 0, 1, 1, 6, "#b9a2ff");
        for (let k = 0; k < FIELD_W - 4; k += 8) p.box(x + k, yy + FIELD_D - 1, 0, 1, 1, 6, "#b9a2ff");
        p.R(x + FIELD_W - 4, yy, 4, FIELD_D, 1, "#8f74e8"); p.L(x, yy + FIELD_D, 4, FIELD_W - 4, 1, "#8f74e8");
      } });
    });
    jobs.sort((a, b) => a.depth - b.depth).forEach((j) => j.draw());
    if (night) dusk(p);
    return p;
  });
}

/** Share of the panels hidden under dirt or snow, for the scene label. */
export const coveredShare = (s: State) => (s.solar.arrays.length ? s.solar.arrays.reduce((a, x) => a + covered(x), 0) / s.solar.arrays.length : 0);

const clouds = new Map<string, HTMLCanvasElement>();
/** A flat-bottomed pixel cloud. Shape 0 to 2, pale for cloudy and dark violet for a storm. */
export function cloudSprite(shape: number, dark: boolean, night: boolean): HTMLCanvasElement {
  const key = `${shape}|${dark}|${night}`, hit = clouds.get(key);
  if (hit) return hit;
  const p = new Pix(76, 34, 0, 0), bumps = [[[16, 20, 12], [32, 14, 14], [50, 17, 13], [62, 22, 9]], [[14, 22, 9], [28, 17, 13], [44, 13, 13], [60, 20, 11]], [[18, 18, 13], [36, 18, 11], [52, 15, 12], [64, 23, 8]]][shape % 3];
  const body = dark ? (night ? "#2c2344" : "#4b3f6e") : night ? "#6f659a" : "#e9e2fb", under = shade(body, 0.78), top = shade(body, 1.35);
  for (const [cx, cy, r] of bumps) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y > r * r || cy + y > 28) continue;
    p.dot(cx + x, cy + y, body);
  }
  const d = p.g.getImageData(0, 0, p.w, p.h).data, solid = (x: number, y: number) => x >= 0 && y >= 0 && x < p.w && y < p.h && d[(y * p.w + x) * 4 + 3] > 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (solid(x, y)) { if (!solid(x, y - 1) || !solid(x, y - 2)) p.dot(x, y, top); else if (y > 23 || !solid(x, y + 4)) p.dot(x, y, under); }
  clouds.set(key, p.cv);
  return p.cv;
}
