import { saleRate } from "../game/sim.ts";
import { clock, game } from "../game/store.ts";

/** Typical wait for a sale at this price, in the season's real time. */
export function sellTime(price: number, fair: number, listed: number): string {
  const rate = saleRate(price / Math.max(1, fair), listed), secs = 0.7 / Math.max(rate, 1e-9);
  return secs > 7200 ? "hours, if ever" : `about ${clock(game.state, secs)}`;
}
