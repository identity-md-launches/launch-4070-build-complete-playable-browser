/** Pixel painter for 2:1 isometric art. One unit in x or y is one pixel across; one unit in z is one pixel up. */
export type Ink = string;

export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1))));
  return `#${((ch(n >> 16) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255)).toString(16).padStart(6, "0")}`;
}

export class Pix {
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  ox: number;
  oy: number;
  constructor(w: number, h: number, ox: number, oy: number) {
    this.w = w;
    this.h = h;
    this.ox = ox;
    this.oy = oy;
    this.cv = document.createElement("canvas");
    this.cv.width = w;
    this.cv.height = h;
    this.g = this.cv.getContext("2d")!;
  }
  dot(x: number, y: number, c: Ink, w = 1, h = 1) {
    this.g.fillStyle = c;
    this.g.fillRect(x, y, w, h);
  }
  /** Horizontal rectangle at height z. */
  T(x: number, y: number, z: number, w: number, d: number, c: Ink) {
    this.g.fillStyle = c;
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++)
      this.g.fillRect(this.ox + x + i - y - j, this.oy + Math.floor((x + i + y + j) / 2) - z, 1, 1);
  }
  /** Wall in the plane y = const, seen from the lower left. */
  L(x: number, y: number, z: number, w: number, h: number, c: Ink) {
    this.g.fillStyle = c;
    for (let i = 0; i < w; i++) this.g.fillRect(this.ox + x + i - y + 1, this.oy + Math.floor((x + i + y - 1) / 2) - z - h + 1, 1, h);
  }
  /** Wall in the plane x = const, seen from the lower right. */
  R(x: number, y: number, z: number, d: number, h: number, c: Ink) {
    this.g.fillStyle = c;
    for (let j = 0; j < d; j++) this.g.fillRect(this.ox + x - 1 - y - j, this.oy + Math.floor((x - 1 + y + j) / 2) - z - h + 1, 1, h);
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, c: Ink, left = shade(c, 0.78), right = shade(c, 0.56)) {
    this.T(x, y, z + h, w, d, c);
    this.L(x, y + d, z, w, h, left);
    this.R(x + w, y, z, d, h, right);
  }
  /** Spinning fan on a wall plane. `f` is a quarter step of one blade. */
  fan(plane: "L" | "R" | "T", x: number, y: number, z: number, r: number, f: number, blade: Ink, back: Ink, rim: Ink, blades = 3) {
    for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) {
      const d = Math.hypot(u, v);
      if (d > r + 0.3) continue;
      const turn = ((Math.atan2(v, u) / (Math.PI * 2)) * blades + f / 4 + 8) % 1;
      const c = d > r - 0.7 ? rim : d < 1 ? rim : turn < 0.5 ? blade : back;
      if (plane === "L") this.L(x + u, y, z + v, 1, 1, c);
      else if (plane === "R") this.R(x, y + u, z + v, 1, 1, c);
      else this.T(x + u, y + v, z, 1, 1, c);
    }
  }
}

/** Paint a sprite written as rows of palette letters. */
export function stamp(p: Pix, rows: string[], pal: Record<string, Ink>, x: number, y: number) {
  rows.forEach((row, j) => [...row].forEach((c, i) => { if (pal[c]) p.dot(x + i, y + j, pal[c]); }));
}

export const INKY = [
  "......pppppp......",
  "....pplllppppp....",
  "...pllllppppppp...",
  "..pplllpppppppPp..",
  "..plppppppppppPP..",
  ".pppwwwppppwwwpPP.",
  ".ppwwwwwppwwwwwPP.",
  ".ppwwkkwppwwkkwPP.",
  ".ppwwkkwppwwkkwPP.",
  ".pppwwwppppwwwpPP.",
  ".ppcppppkkppppcPP.",
  "..ppppppppppppPP..",
  "..pppppppppppPPP..",
  ".pppPppPppPppPPPP.",
  "ppP.pP.pP.pP.PP.PP",
  "pP..pP.pP.pP..P..P",
  "P..pP..pP..pP..P..",
];
export const INKY_PAL: Record<string, Ink> = { p: "#7132f5", l: "#b9a2ff", P: "#4a1cb0", w: "#ffffff", k: "#0f0e12", c: "#e07bff" };

export const MINER = [
  "..hhhhh..",
  ".hhhhhhh.",
  ".hhsssh..",
  ".hsksks..",
  ".hsssss..",
  "..hsss...",
  ".jjjjjjj.",
  "jjjjJjjjj",
  "jjjjJjjjj",
  "sjjjjjjjs",
  ".jjjjjjj.",
  ".bbbbbbb.",
  ".bbb.bbb.",
  ".bbb.bbb.",
  ".bbb.bbb.",
  ".kkk.kkk.",
];
export const MINER_STEP = [...MINER.slice(0, 11), ".bbbbbbb.", "bbb..bbb.", "bbb...bbb", "kkk...bbb", "......kkk"];
export const MINER_PAL: Record<string, Ink> = { h: "#3a2a5e", s: "#e8b48f", k: "#17141f", j: "#7132f5", J: "#b9a2ff", b: "#4b4660" };

export const CAT = [
  "...........o..o.",
  "...........oooo.",
  "..oooooooooogog.",
  ".oooooooooooooo.",
  "oooooooooooooo..",
  "o.oooooooooooo..",
  "oo.ooooooooo....",
];
export const CAT_PAL: Record<string, Ink> = { o: "#2a2438", g: "#d8f06a" };
