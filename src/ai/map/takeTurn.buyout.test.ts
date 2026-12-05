// A bot's turn when buyouts are in the game (docs/map-career-rules.md, ruling 47): a company that has agreed to be bought
// gives no more orders that year, so its turn is endTurn alone; a company nobody bought plays as it did before.

import { describe, expect, it } from "vitest";
import type { CompanyId } from "../../engine/types";
import { applyAction } from "../../map/actions";
import { buyerOf } from "../../map/buyout";
import { BUYOUTS, buyoutBoard, endTurns, TEAMS, withMap, withMapCompany } from "../../map/testKit";
import type { MapAction, MapCareerState } from "../../map/types";
import { takeRivalTurn } from "./takeTurn";

const PLAYER = 0;
const ZIPP = 1;
const NIMBUS = 3;

const bid = (targetId: CompanyId): MapAction => ({ kind: "buyout", targetId });

/** The state with every mover from the one to move up to this company done, so that it is the one to move. */
const toMove = (state: MapCareerState, id: CompanyId): MapCareerState =>
  endTurns(state, state.map.turnOrder.slice(state.map.mover, state.map.turnOrder.indexOf(id)));

/** The board with Zipp short of cash, and the player with $50M. */
const weakZipp = (state: MapCareerState): MapCareerState => {
  const zipp = state.companies[ZIPP]!;
  return withMapCompany(withMapCompany(state, ZIPP, { cash: 0.5 * ((zipp.lastCosts as number) - (zipp.lastRevenue ?? 0)) }), PLAYER, {
    cash: 50_000_000,
  });
};

/** The player's accepted bid for Zipp and its endTurn, the first seed that gives a yes: the state, and the seed. */
const agreed = (): { readonly state: MapCareerState; readonly seed: number } => {
  const board = weakZipp(buyoutBoard());
  for (let seed = 1; seed <= 5_000; seed++) {
    const step = applyAction(board, PLAYER, bid(ZIPP), seed, BUYOUTS);
    if (step.events[0]?.kind !== "buyoutWon") continue;
    return { state: applyAction(step.state, PLAYER, { kind: "endTurn" }, seed, BUYOUTS).state, seed };
  }
  throw new Error("no seed in 1 to 5,000 answers buyoutWon");
};

describe("a company that has agreed to be bought", () => {
  it("a company that has agreed to be bought ends its turn and gives no order", () => {
    const { state: done, seed } = agreed();
    expect(buyerOf(done.map, ZIPP)).toBe(PLAYER);
    const state = toMove(done, ZIPP);
    expect(state.map.turnOrder[state.map.mover]).toBe(ZIPP);

    const turn = takeRivalTurn(state, ZIPP, seed, BUYOUTS);
    expect(turn.actions).toEqual([{ kind: "endTurn" }]);
    expect(turn.events).toEqual([{ kind: "turnEnded", companyId: ZIPP }]);
    // No settings: it keeps last year's, and no order was spent or paid for.
    const book = turn.state.map.books[ZIPP]!;
    expect(book.settings).toBeNull();
    expect(book.actions).toEqual([{ kind: "endTurn" }]);
    expect(book.paid).toEqual({ offices: 0, campaigns: 0, poaching: 0 });
    expect(turn.state.map.ordersLeft[ZIPP]).toBe(state.map.ordersLeft[ZIPP]);
    expect(turn.state.companies[ZIPP]).toEqual(state.companies[ZIPP]);
    expect(turn.state.map.offices).toEqual(state.map.offices);
    expect(turn.state.map.units).toEqual(state.map.units);
    // The turn is over: the next mover is up.
    expect(turn.state.map.mover).toBe(state.map.mover + 1);
    expect(buyerOf(turn.state.map, ZIPP)).toBe(PLAYER);
  });

  it("the same company, not bought, plays a whole turn: it sets its year, at least", () => {
    const { seed } = agreed();
    const state = toMove(weakZipp(buyoutBoard()), ZIPP);
    const turn = takeRivalTurn(state, ZIPP, seed, BUYOUTS);
    expect(turn.actions.length).toBeGreaterThan(1);
    expect(turn.actions.some((action) => action.kind === "settings")).toBe(true);
    expect(turn.actions[turn.actions.length - 1]).toEqual({ kind: "endTurn" });
  });

  it("only the company that agreed is stopped: the others still to move play as before", () => {
    const { state: done, seed } = agreed();
    for (const rival of done.map.turnOrder.slice(1).filter((seat) => seat !== ZIPP)) {
      const state = toMove(done, rival);
      const turn = takeRivalTurn(state, rival, seed, BUYOUTS);
      expect(turn.actions.length, `seat ${rival}`).toBeGreaterThan(1);
      expect(turn.actions.some((action) => action.kind === "settings"), `seat ${rival}`).toBe(true);
    }
  });
});

describe("a company nobody bought", () => {
  it("a company nobody bought plays as before", () => {
    // `botBidAt` 2 is above every chance, so that this stays true when the bots may bid: on buyoutBoard() itself the
    // Incumbent may buy Zipp for a year's payroll.
    const quiet = withMap({ buyout: { botBidAt: 2 } }, BUYOUTS);
    const withBuyouts = takeRivalTurn(toMove(buyoutBoard(quiet), NIMBUS), NIMBUS, 1, quiet);
    const without = takeRivalTurn(toMove(buyoutBoard(TEAMS), NIMBUS), NIMBUS, 1, TEAMS);
    expect(withBuyouts.actions).toEqual(without.actions);
    expect(withBuyouts.events).toEqual(without.events);
    expect(withBuyouts).toEqual(without);
    expect(withBuyouts.actions.length).toBeGreaterThan(1);
  });
});
