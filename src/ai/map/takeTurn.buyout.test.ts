// A bot's turn when buyouts are in the game (docs/map-career-rules.md, ruling 47): a company that has agreed to be bought
// gives no more orders that year, so its turn is endTurn alone; a company nobody bought plays as it did before.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { isCpuKind } from "../../engine/career";
import type { Company, CompanyId, GameSetup } from "../../engine/types";
import { actionBlocker, applyAction } from "../../map/actions";
import { buyerOf, buyoutOdds, buyoutPrice } from "../../map/buyout";
import { replayMapCareer } from "../../map/replay";
import { createMapCareer } from "../../map/setup";
import { BUYOUTS, BUYOUTS_DESIGN, buyoutBoard, endTurns, TEAMS, withMap, withMapCompany } from "../../map/testKit";
import type { MapAction, MapCareerState, MapEvent, MapYearLog } from "../../map/types";
import { endYear, startYear } from "../../map/year";
import { newGameSetup } from "../names";
import { leavesRunway, orderRunway, rivalOrders } from "./mapLayer";
import { takeBaselineTurn, takeRivalTurn } from "./takeTurn";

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

// ── Careers of 15 years ──────────────────────────────────────────────────────────────────────────────────────────────

/** A bot's turn in a played career: the state it began from, and what it did. */
interface PlayedTurn {
  readonly id: CompanyId;
  readonly controller: Company["controller"];
  readonly start: MapCareerState;
  readonly actions: readonly MapAction[];
  readonly events: readonly MapEvent[];
}

interface PlayedCareer {
  readonly seed: number;
  readonly setup: GameSetup;
  /** The record's years: each company's actions, null for one that does not move. */
  readonly years: readonly (readonly (readonly MapAction[] | null)[])[];
  readonly turns: readonly PlayedTurn[];
  readonly logs: readonly MapYearLog[];
  readonly state: MapCareerState;
}

const SEEDS = 20;
const YEARS = 15;

/** The baseline bot in the player's seat against the three styles, for at most `years` years: as `playMapCareer` plays, cut short. */
const play = (seed: number, config: MapCareerConfig, years = YEARS): PlayedCareer => {
  const setup = newGameSetup(seed, "Baseline", "baseline");
  let state = createMapCareer(setup, seed, config);
  const record: (readonly (readonly MapAction[] | null)[])[] = [];
  const turns: PlayedTurn[] = [];
  const logs: MapYearLog[] = [];
  for (let year = 0; year < years && state.outcome === null; year++) {
    let now = startYear(state, seed, config).state;
    const actions: (readonly MapAction[] | null)[] = now.companies.map(() => null);
    for (const id of now.map.turnOrder) {
      const { controller } = now.companies[id] as Company;
      const turn = (isCpuKind(controller) ? takeRivalTurn : takeBaselineTurn)(now, id, seed, config);
      turns.push({ id, controller, start: now, actions: turn.actions, events: turn.events });
      actions[id] = turn.actions;
      now = turn.state;
    }
    const closed = endYear(now, seed, config);
    record.push(actions);
    logs.push(closed.log);
    state = closed.state;
  }
  return { seed, setup, years: record, turns, logs, state };
};

/** The seeds 1 to 20's careers on a config, played once for all the tests that read them. */
const sweeps = new Map<MapCareerConfig, readonly PlayedCareer[]>();
const sweepOf = (config: MapCareerConfig, seeds = SEEDS): readonly PlayedCareer[] => {
  const kept = sweeps.get(config) ?? Array.from({ length: seeds }, (_, index) => play(index + 1, config));
  sweeps.set(config, kept);
  return kept;
};

const bidsOf = (turn: PlayedTurn): Extract<MapAction, { kind: "buyout" }>[] =>
  turn.actions.filter((action): action is Extract<MapAction, { kind: "buyout" }> => action.kind === "buyout");

/** Each bid of a turn with the state it was made in. */
const bidsWithStates = (turn: PlayedTurn, seed: number, config: MapCareerConfig): { bid: MapAction; before: MapCareerState }[] => {
  const found: { bid: MapAction; before: MapCareerState }[] = [];
  let now = turn.start;
  for (const action of turn.actions) {
    if (action.kind === "buyout") found.push({ bid: action, before: now });
    now = applyAction(now, turn.id, action, seed, config).state;
  }
  return found;
};

describe("the bots' bids over careers of 15 years", () => {
  // BUYOUTS_DESIGN gives bids in these seeds (19 of them, 10 of them accepted, when this test was written), so no config of
  // the test's own is needed: the sweep below counts them, and a sweep with none would pass by chance.
  it("every bid in the sweep was allowed, left its style its runway and had the chance asked", () => {
    const config = BUYOUTS_DESIGN;
    let bids = 0;
    for (const career of sweepOf(config)) {
      for (const turn of career.turns) {
        const made = bidsOf(turn);
        expect(made.length, `seed ${career.seed}, seat ${turn.id}`).toBeLessThanOrEqual(config.map.buyout.perYear);
        if (made.length === 0) continue;
        // Only a style that buys.
        expect(turn.controller).toBe("incumbent");
        for (const { bid, before } of bidsWithStates(turn, career.seed, config)) {
          bids++;
          const { targetId } = bid as Extract<MapAction, { kind: "buyout" }>;
          const where = `seed ${career.seed}, seat ${turn.id} bids for ${targetId}`;
          // The rules allow it, and the target is a seat a computer plays.
          expect(actionBlocker(before, turn.id, bid, config), where).toBeNull();
          expect(isCpuKind((before.companies[targetId] as Company).controller), where).toBe(true);
          // The chance asked.
          expect(buyoutOdds(before, turn.id, targetId, config).chance, where).toBeGreaterThanOrEqual(config.map.buyout.botBidAt);
          // The style's runway after the price.
          const { minRunway } = config.map.cpu.personalities.incumbent;
          expect(leavesRunway(orderRunway(before, turn.id, buyoutPrice(before, targetId, config), 0, config), minRunway), where).toBe(true);
          // And it was the best order above 0 the layer listed.
          const listed = rivalOrders(before, turn.id, career.seed, config).find((order) => JSON.stringify(order.action) === JSON.stringify(bid));
          expect(listed?.score, where).toBeGreaterThan(0);
        }
      }
    }
    expect(bids).toBeGreaterThan(0);
  }, 120_000);

  it("the baseline bot never bids", () => {
    // On the design's numbers, and on numbers a buyer would love: any chance wins a bid, and a company's users are worth a
    // thousand years. The Blitzscaler and the Bootstrapper do not buy either; the Incumbent, the one style that does, bids.
    const hungry = withMap({ buyout: { botBidAt: 0, botYears: 1000 } }, BUYOUTS_DESIGN);
    let incumbent = 0;
    for (const config of [BUYOUTS_DESIGN, hungry]) {
      for (const career of sweepOf(config, config === hungry ? 6 : SEEDS)) {
        for (const turn of career.turns) {
          if (turn.controller === "incumbent") incumbent += bidsOf(turn).length;
          else expect(bidsOf(turn), `seed ${career.seed}, seat ${turn.id} (${turn.controller})`).toEqual([]);
        }
        // The baseline's seat plays the baseline bot, so it is among the turns checked.
        expect(career.turns.some((turn) => turn.id === 0 && turn.controller === "baseline")).toBe(true);
      }
    }
    expect(incumbent).toBeGreaterThan(0);
    // On the board where a bid is open to it (Oakline is worth nothing) and it could pay, its turn holds none: it asks for no bid.
    const state = withMapCompany(buyoutBoard(hungry), 0, { cash: 500_000_000 });
    expect(actionBlocker(state, 0, { kind: "buyout", targetId: 2 }, hungry)).toBeNull();
    expect(takeBaselineTurn(state, 0, 1, hungry).actions.filter((action) => action.kind === "buyout")).toEqual([]);
  }, 120_000);

  it("a turn is the same twice", () => {
    const config = BUYOUTS_DESIGN;
    let turns = 0;
    for (const career of sweepOf(config)) {
      for (const turn of career.turns.filter((each) => bidsOf(each).length > 0)) {
        turns++;
        const before = structuredClone(turn.start);
        const again = takeRivalTurn(turn.start, turn.id, career.seed, config);
        const third = takeRivalTurn(turn.start, turn.id, career.seed, config);
        expect(again.actions, `seed ${career.seed}`).toEqual(turn.actions);
        expect(again.events, `seed ${career.seed}`).toEqual(turn.events);
        expect(third, `seed ${career.seed}`).toEqual(again);
        // The state it began from is not touched.
        expect(turn.start, `seed ${career.seed}`).toEqual(before);
      }
    }
    expect(turns).toBeGreaterThan(0);
  }, 120_000);

  it("careers with buyouts replay from their records", () => {
    const config = BUYOUTS_DESIGN;
    let deals = 0;
    for (const career of sweepOf(config)) {
      const replayed = replayMapCareer({ setup: career.setup, seed: career.seed, years: career.years }, config);
      expect(replayed.logs, `seed ${career.seed}`).toEqual(career.logs);
      expect(replayed.state, `seed ${career.seed}`).toEqual(career.state);
      deals += career.logs.reduce((count, log) => count + (log.map.buyouts?.length ?? 0), 0);
    }
    // The careers hold deals, so that a replay that dropped them would not pass by chance.
    expect(deals).toBeGreaterThan(0);
  }, 120_000);

  it("with the switch off, nobody bids", () => {
    // TEAMS_DESIGN's own config again: comparing its careers with TEAMS_DESIGN's would compare the same code with itself.
    // That the game plays as the last build did with the switch off is proved by the simulator comparisons of the plan's
    // checks, against saved text.
    const off = withMap({ buyout: { ...BUYOUTS_DESIGN.map.buyout, perYear: 0 } }, BUYOUTS_DESIGN);
    expect(off.map.buyout.perYear).toBe(0);
    const careers = sweepOf(off, 10);
    expect(careers).toHaveLength(10);
    let turns = 0;
    for (const career of careers) {
      for (const turn of career.turns) {
        turns++;
        expect(turn.actions.filter((action) => action.kind === "buyout"), `seed ${career.seed}, seat ${turn.id}`).toEqual([]);
        expect(turn.events.filter((event) => event.kind === "buyoutWon" || event.kind === "buyoutLost")).toEqual([]);
      }
      for (const log of career.logs) {
        expect(log.map.actions.flat().filter((action) => action.kind === "buyout")).toEqual([]);
        expect(log.map.events.flat().filter((event) => event.kind === "buyoutWon" || event.kind === "buyoutLost")).toEqual([]);
        expect("buyouts" in log.map).toBe(false);
      }
    }
    expect(turns).toBeGreaterThan(10 * YEARS);
  }, 120_000);
});
