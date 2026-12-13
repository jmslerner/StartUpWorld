// The buy pilot (docs/map-career-rules.md, ruling 50): the baseline's turn with a bid for the rival with the most users
// that the rules let it make. Played on buyoutBoard() (the player to move: seat 0 with $397,757, Zipp seat 1, Oakline
// seat 2, the Incumbent seat 3) and on BUYOUTS_DESIGN's careers: never on MAP_CAREER, whose numbers the tuning moves.

import { describe, expect, it } from "vitest";
import { expandChoice, orderRunway, scoutChoice } from "../ai/map/mapLayer";
import { takeBaselineTurn } from "../ai/map/takeTurn";
import type { MapTurn } from "../ai/map/takeTurn";
import { isCpuKind } from "../engine/career";
import type { Company, CompanyId } from "../engine/types";
import { actionBlocker, applyAction } from "../map/actions";
import { buyoutPrice } from "../map/buyout";
import { replayMapCareer } from "../map/replay";
import { BUYOUTS, BUYOUTS_DESIGN, buyoutBoard, withMap, withMapCompany, withValuations } from "../map/testKit";
import type { MapAction, MapCareerState } from "../map/types";
import { buyPilot, MAP_PILOT_NAMES } from "./mapPilots";
import { playMapCareer } from "./runMap";

const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;
const RICH = 10_000_000;
const ORDER_KINDS: readonly MapAction["kind"][] = ["scout", "openOffice", "campaign", "poach", "buyout"];

const bid = (targetId: CompanyId): MapAction => ({ kind: "buyout", targetId });
const bidsOf = (actions: readonly MapAction[]): MapAction[] => actions.filter((action) => action.kind === "buyout");

/** The orders of a turn, with the state each was taken in. */
const replayed = (state: MapCareerState, turn: MapTurn, seed = 1): { action: MapAction; before: MapCareerState }[] => {
  let now = state;
  return turn.actions.map((action) => {
    const before = now;
    now = applyAction(now, PLAYER, action, seed, BUYOUTS).state;
    return { action, before };
  });
};

/**
 * The board with the player rich and every rival open to it: each rival's valuation is under half the player's. The
 * rivals' users and qualities are set by hand, `users` and `quality` by seat.
 */
const rivals = (users: readonly [number, number, number], quality: readonly [number, number, number] = [50, 50, 50]): MapCareerState => {
  let state = withValuations(withMapCompany(buyoutBoard(), PLAYER, { cash: RICH }), [1_092_056, 100_000, 0, 200_000]);
  for (const id of [ZIPP, OAKLINE, NIMBUS]) state = withMapCompany(state, id, { users: users[id - 1], quality: quality[id - 1] });
  return state;
};

const bought = (state: MapCareerState): MapAction | undefined => buyPilot(state, PLAYER, 1, BUYOUTS).actions.find((action) => action.kind === "buyout");

describe("buys out whenever it can", () => {
  it("has its name, and a place among the pilots", () => {
    expect(MAP_PILOT_NAMES.buyer).toBe("Buys out whenever it can");
    expect(Object.keys(MAP_PILOT_NAMES)).toContain("buyer");
  });

  it("buys out whenever it can: the rival with the most users the rules allow, then the baseline's orders", () => {
    // The Incumbent has the most users but is worth more than half the player: the rules do not let the player bid for it.
    const state = withValuations(rivals([5000, 100, 90_000]), [1_092_056, 100_000, 0, 4_054_293]);
    expect(actionBlocker(state, PLAYER, bid(NIMBUS), BUYOUTS)).not.toBeNull();
    expect(actionBlocker(state, PLAYER, bid(ZIPP), BUYOUTS)).toBeNull();
    expect(actionBlocker(state, PLAYER, bid(OAKLINE), BUYOUTS)).toBeNull();

    const turn = buyPilot(state, PLAYER, 1, BUYOUTS);
    const taken = replayed(state, turn).filter(({ action }) => ORDER_KINDS.includes(action.kind));
    expect(taken[0]?.action).toEqual(bid(ZIPP));
    // One bid a year: the rules allow no second, so the rest is the baseline's.
    expect(bidsOf(turn.actions)).toHaveLength(1);
    expect(taken.length).toBeGreaterThan(1);
    for (const { action, before } of taken.slice(1)) {
      expect(action).toEqual(expandChoice(before, PLAYER, 1, BUYOUTS) ?? scoutChoice(before, PLAYER, BUYOUTS));
    }
    // With the Incumbent open to it too, it is the one it bids for.
    const open = withValuations(state, [1_092_056, 100_000, 0, 200_000]);
    expect(actionBlocker(open, PLAYER, bid(NIMBUS), BUYOUTS)).toBeNull();
    expect(bought(open)).toEqual(bid(NIMBUS));
  });

  it("buys out whenever it can: no runway asked, a price that leaves it almost nothing", () => {
    // The price of Zipp: 1.3 x its valuation or a year's payroll, whichever is more. Cash of one dollar over it leaves
    // under a month of runway, less than the baseline's rule for an office asks, and the pilot bids all the same.
    const state = rivals([5000, 100, 100]);
    const price = buyoutPrice(state, ZIPP, BUYOUTS);
    expect(price).toBe(130_000);
    const tight = withMapCompany(state, PLAYER, { cash: price + 1 });
    expect(actionBlocker(tight, PLAYER, bid(ZIPP), BUYOUTS)).toBeNull();
    expect(orderRunway(tight, PLAYER, price, 0, BUYOUTS) ?? Infinity).toBeLessThan(BUYOUTS.map.baseline.minRunway);
    expect(bought(tight)).toEqual(bid(ZIPP));
  });

  it("buys out whenever it can: a tie in users goes to the higher quality, then to the lower seat", () => {
    expect(bought(rivals([800, 800, 0], [40, 60, 50]))).toEqual(bid(OAKLINE));
    expect(bought(rivals([800, 800, 0], [60, 60, 50]))).toEqual(bid(ZIPP));
    expect(bought(rivals([800, 0, 800], [50, 50, 70]))).toEqual(bid(NIMBUS));
    expect(bought(rivals([0, 0, 0], [50, 50, 50]))).toEqual(bid(ZIPP));
  });

  it("with nobody to bid for, it is the baseline", () => {
    // Nobody is worth under half the player, short of cash or rescued: the rules let no bid be made.
    const settled = withValuations(rivals([5000, 100, 9000]), [1_092_056, 645_381, 900_000, 4_054_293]);
    for (const id of [ZIPP, OAKLINE, NIMBUS]) expect(actionBlocker(settled, PLAYER, bid(id), BUYOUTS)).not.toBeNull();
    expect(buyPilot(settled, PLAYER, 1, BUYOUTS)).toEqual(takeBaselineTurn(settled, PLAYER, 1, BUYOUTS));
    // And with the switch off, on the design's own numbers, it plays the baseline's turn whatever the rivals are worth.
    const off = withMap({ buyout: { perYear: 0 } }, BUYOUTS);
    const state = rivals([5000, 100, 9000]);
    expect(buyPilot(state, PLAYER, 1, off)).toEqual(takeBaselineTurn(state, PLAYER, 1, off));
  });

  it("its career replays", () => {
    let bids = 0;
    for (const seed of [1, 2, 3]) {
      const played = playMapCareer(seed, BUYOUTS_DESIGN, buyPilot);
      const again = replayMapCareer(played.record, BUYOUTS_DESIGN);
      expect(again.state, `seed ${seed}`).toEqual(played.state);
      expect(again.logs, `seed ${seed}`).toEqual(played.logs);
      // The pilot's own bids, by seat 0: the career holds some, so that a replay that dropped them would not pass by chance.
      bids += played.logs.reduce((count, log) => count + bidsOf(log.map.actions[PLAYER] ?? []).length, 0);
    }
    expect(bids).toBeGreaterThan(0);
  }, 120_000);

  it("its bids were allowed, and none was for a seat a person plays", () => {
    let checked = 0;
    for (const seed of [1, 2, 3]) {
      const played = playMapCareer(seed, BUYOUTS_DESIGN, buyPilot);
      for (const year of played.years) {
        // The player moves first, so the state it began its turn from is the year's opening.
        let now = year.opening;
        for (const action of year.log.map.actions[PLAYER] ?? []) {
          if (action.kind === "buyout") {
            expect(actionBlocker(now, PLAYER, action, BUYOUTS_DESIGN), `seed ${seed}`).toBeNull();
            expect(isCpuKind((now.companies[action.targetId] as Company).controller), `seed ${seed}`).toBe(true);
            checked++;
          }
          now = applyAction(now, PLAYER, action, seed, BUYOUTS_DESIGN).state;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  }, 120_000);

  it("a pilot plays a player's seat only", () => {
    const state = buyoutBoard();
    expect(() => buyPilot(state, NIMBUS, 1, BUYOUTS)).toThrow("A pilot plays a player's seat.");
    expect(() => buyPilot(state, ZIPP, 1, BUYOUTS)).toThrow("A pilot plays a player's seat.");
    const turn = buyPilot(state, PLAYER, 1, BUYOUTS);
    expect(turn.actions[turn.actions.length - 1]).toEqual({ kind: "endTurn" });
    // Every action it returns was legal, in the state it was taken in.
    for (const { action, before } of replayed(state, turn)) expect(actionBlocker(before, PLAYER, action, BUYOUTS), JSON.stringify(action)).toBeNull();
  });
});
