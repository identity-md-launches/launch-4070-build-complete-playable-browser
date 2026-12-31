import { breakFee, leaseLeft } from "../game/actions.ts";
import { money } from "../game/sim.ts";
import { clock } from "../game/store.ts";
import type { State } from "../game/types.ts";

export const breakLabel = (s: State): string =>
  breakFee(s) > 0 ? `Your lease runs another ${clock(s, leaseLeft(s))}. Leaving now adds a ${money(breakFee(s))} break fee.` : "";
