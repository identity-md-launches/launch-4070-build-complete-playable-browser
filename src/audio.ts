export type Sound = "tap" | "buy" | "coin" | "error" | "alert" | "gift";
let ctx: AudioContext | null = null;
let enabled = true;
export const setSound = (on: boolean) => { enabled = on; };

const NOTES: Record<Sound, [number, number, number][]> = {
  tap: [[420, 0, 0.03]],
  buy: [[330, 0, 0.06], [495, 0.06, 0.08]],
  coin: [[660, 0, 0.05], [990, 0.05, 0.12]],
  error: [[170, 0, 0.1], [130, 0.09, 0.12]],
  alert: [[300, 0, 0.1], [240, 0.13, 0.14]],
  gift: [[523, 0, 0.07], [659, 0.07, 0.07], [784, 0.14, 0.07], [1046, 0.21, 0.16]],
};
/** Short square-wave blips. Browsers only allow audio after the first input, so nothing plays before that. */
export function play(sound: Sound) {
  if (!enabled || !navigator.userActivation?.hasBeenActive) return;
  try {
    ctx ??= new AudioContext();
    for (const [hz, at, len] of NOTES[sound]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = "square"; o.frequency.value = hz;
      g.gain.setValueAtTime(0.035, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
    }
  } catch { /* audio is optional */ }
}
