// The Incumbent's bids (docs/map-career-rules.md, ruling 50): which rivals a style that buys lists a bid for, at what
// score, and where the bids stand among its other orders. Played on buyoutBoard() with the Incumbent (seat 3, "Nimbus")
// to move: seat 1 ("Zipp") is open to it at the chance of 0.5 and a price of $838,995, seat 2 ("Oakline", a Bootstrapper
// with no user) at 0.2, and seat 0, the player, is never for sale.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { rulesForTurn } from "../../engine/career";
import { nextFloat01, STREAM, streamSeed } from "../../engine/rng";
import type { Company, CompanyCareer, CompanyId } from "../../engine/types";
import { actionBlocker } from "../../map/actions";
import { buyoutOdds, buyoutPrice, weakenedBy } from "../../map/buyout";
import { BUYOUTS, buyoutBoard, endTurns, withMap, withMapCompany, withValuations } from "../../map/testKit";
import type { MapAction, MapCareerState } from "../../map/types";
import { mapViewFor } from "../../map/view";
import { orderRunway, rivalOrders } from "./mapLayer";
import type { ScoredOrder } from "./mapLayer";

const SEED = 1;
const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;

const bid = (targetId: CompanyId): MapAction => ({ kind: "buyout", targetId });

/** The state with every mover from the one to move up to this company done, so that it is the one to move. */
const toMove = (state: MapCareerState, id: CompanyId): MapCareerState =>
  endTurns(state, state.map.turnOrder.slice(state.map.mover, state.map.turnOrder.indexOf(id)));

const bids = (orders: readonly ScoredOrder[]): ScoredOrder[] => orders.filter((order) => order.action.kind === "buyout");
const targets = (orders: readonly ScoredOrder[]): number[] =>
  bids(orders).map((order) => (order.action as Extract<MapAction, { kind: "buyout" }>).targetId);
const kinds = (orders: readonly ScoredOrder[]): string[] => orders.map((order) => order.action.kind);

/** The same numbers with the planner's noise at 0, so that a score is the arithmetic and nothing else. */
const quiet = (config: MapCareerConfig): MapCareerConfig => ({ ...config, cpu: { ...config.cpu, noise: 0 } });

/** The board with the Incumbent to move. */
const board = (config: MapCareerConfig = BUYOUTS): MapCareerState => toMove(buyoutBoard(config), NIMBUS);

/** The Incumbent's burn a year as the runway rule reads it: its cash over its runway with no order. */
const burnOf = (state: MapCareerState, config: MapCareerConfig): number => {
  const runway = orderRunway(state, NIMBUS, 0, 0, config);
  expect(runway).not.toBeNull();
  return (state.companies[NIMBUS] as Company).cash / (runway as number);
};

describe("the Incumbent's bids", () => {
  it("only a style that buys bids", () => {
    const state = board();
    expect(state.map.turnOrder[state.map.mover]).toBe(NIMBUS);
    expect(actionBlocker(state, NIMBUS, bid(ZIPP), BUYOUTS)).toBeNull();
    expect(targets(rivalOrders(state, NIMBUS, SEED, BUYOUTS))).toEqual([ZIPP]);

    // The Blitzscaler with the same board, Oakline open to it (the rules allow the bid), lists none: it does not buy.
    const blitz = toMove(buyoutBoard(), ZIPP);
    expect(blitz.map.turnOrder[blitz.map.mover]).toBe(ZIPP);
    expect(actionBlocker(blitz, ZIPP, bid(OAKLINE), BUYOUTS)).toBeNull();
    expect(weakenedBy(blitz, ZIPP, OAKLINE, BUYOUTS)).toEqual(["valuation"]);
    const orders = rivalOrders(blitz, ZIPP, SEED, BUYOUTS);
    expect(orders.length).toBeGreaterThan(0);
    expect(bids(orders)).toEqual([]);

    // The Bootstrapper with Zipp short of cash and open to it, the same.
    const zipp = blitz.companies[ZIPP] as Company;
    const short = withMapCompany(withValuations(toMove(buyoutBoard(), OAKLINE), [1_092_056, 0, 900_000, 4_054_293]), ZIPP, {
      cash: 0.5 * ((zipp.lastCosts as number) - (zipp.lastRevenue ?? 0)),
    });
    expect(actionBlocker(short, OAKLINE, bid(ZIPP), BUYOUTS)).toBeNull();
    expect(bids(rivalOrders(short, OAKLINE, SEED, BUYOUTS))).toEqual([]);
  });

  it("it bids only at the chance asked, and only with its runway left", () => {
    const state = board();
    // On the board's own numbers: Zipp's chance is 0.5 and Oakline's 0.2 (a Bootstrapper's founder holds out).
    expect(buyoutOdds(state, NIMBUS, ZIPP, BUYOUTS).chance).toBe(0.5);
    expect(buyoutOdds(state, NIMBUS, OAKLINE, BUYOUTS).chance).toBe(0.2);
    expect(actionBlocker(state, NIMBUS, bid(OAKLINE), BUYOUTS)).toBeNull();
    expect(BUYOUTS.map.buyout.botBidAt).toBe(0.5);

    // At the chance asked, in: "at least" holds Zipp's 0.5; Oakline's 0.2 is not listed.
    expect(targets(rivalOrders(state, NIMBUS, SEED, BUYOUTS))).toEqual([ZIPP]);
    // A hair above Zipp's chance: neither.
    expect(targets(rivalOrders(state, NIMBUS, SEED, withMap({ buyout: { botBidAt: 0.500001 } }, BUYOUTS)))).toEqual([]);
    // At 0.1, a config of the test's own: both, in id order.
    expect(targets(rivalOrders(state, NIMBUS, SEED, withMap({ buyout: { botBidAt: 0.1 } }, BUYOUTS)))).toEqual([ZIPP, OAKLINE]);
    // 0.2 is Oakline's own chance: in.
    expect(targets(rivalOrders(state, NIMBUS, SEED, withMap({ buyout: { botBidAt: 0.2 } }, BUYOUTS)))).toEqual([ZIPP, OAKLINE]);

    // The runway: the Incumbent's style keeps 1.5 years. Cash that pays Zipp's price and leaves 1.4 years of burn is
    // allowed by the rules and not listed; with 1.6 years left it is.
    const price = buyoutPrice(state, ZIPP, BUYOUTS);
    const burn = burnOf(state, BUYOUTS);
    expect(burn).toBeGreaterThan(0);
    const minimum = BUYOUTS.map.cpu.personalities.incumbent.minRunway;
    expect(minimum).toBe(1.5);
    const tight = withMapCompany(state, NIMBUS, { cash: price + 1.4 * burn });
    expect(actionBlocker(tight, NIMBUS, bid(ZIPP), BUYOUTS)).toBeNull();
    expect(orderRunway(tight, NIMBUS, price, 0, BUYOUTS)).toBeCloseTo(1.4, 9);
    expect(targets(rivalOrders(tight, NIMBUS, SEED, BUYOUTS))).toEqual([]);
    const roomy = withMapCompany(state, NIMBUS, { cash: price + 1.6 * burn });
    expect(orderRunway(roomy, NIMBUS, price, 0, BUYOUTS)).toBeCloseTo(1.6, 9);
    expect(targets(rivalOrders(roomy, NIMBUS, SEED, BUYOUTS))).toEqual([ZIPP]);
    // Oakline's price is a year's payroll, far lower: the same tight cash leaves it its runway, and at 0.1 it is listed.
    expect(targets(rivalOrders(tight, NIMBUS, SEED, withMap({ buyout: { botBidAt: 0.1 } }, BUYOUTS)))).toEqual([OAKLINE]);
    // Cash that cannot pay the price at all is the rules' refusal: not listed either.
    const poor = withMapCompany(state, NIMBUS, { cash: price - 1 });
    expect(actionBlocker(poor, NIMBUS, bid(ZIPP), BUYOUTS)).not.toBeNull();
    expect(targets(rivalOrders(poor, NIMBUS, SEED, BUYOUTS))).toEqual([]);
  });

  it("the score: the target's users at its price for three years, less the price", () => {
    const config = quiet(BUYOUTS);
    const state = board(config);
    expect(rulesForTurn(config, state.turn).cpu.noise).toBe(0);
    const rules = rulesForTurn(config, state.turn);
    const zipp = mapViewFor(state, NIMBUS).career.rivals.find((rival) => rival.id === ZIPP);
    expect(zipp).toBeDefined();
    const users = (zipp as NonNullable<typeof zipp>).users;
    const tier = (zipp as NonNullable<typeof zipp>).price;
    expect(users).toBeGreaterThan(0);
    expect(config.map.buyout.botYears).toBe(3);

    const price = buyoutPrice(state, ZIPP, config);
    const order = bids(rivalOrders(state, NIMBUS, SEED, config))[0] as ScoredOrder;
    expect(order.action).toEqual(bid(ZIPP));
    expect(order.score).toBe(users * rules.priceTiers[tier].price * 3 - price);
    // To the dollar, with the numbers written out: 3,498 users at the standard tier's $3 for three years, less $838,995.
    expect(users).toBe(3498);
    expect(rules.priceTiers[tier].price).toBe(3);
    expect(price).toBe(838_995);
    expect(order.score).toBe(3498 * 3 * 3 - 838_995);

    // Another target's: Oakline has no user, so its score is the price below zero, at 0.1.
    const open = quiet(withMap({ buyout: { botBidAt: 0.1 } }, BUYOUTS));
    const both = bids(rivalOrders(state, NIMBUS, SEED, open));
    expect(both.map((each) => each.action)).toEqual([bid(ZIPP), bid(OAKLINE)]);
    expect(both[0]?.score).toBe(order.score);
    expect(both[1]?.score).toBe(0 - buyoutPrice(state, OAKLINE, open));
  });

  it("a bid's noise is one draw from a stream of its own, keyed by the target", () => {
    const state = board();
    const rules = rulesForTurn(BUYOUTS, state.turn);
    expect(rules.cpu.noise).toBeGreaterThan(0);
    const open = withMap({ buyout: { botBidAt: 0.1 } }, BUYOUTS);
    const orders = bids(rivalOrders(state, NIMBUS, SEED, open));
    expect(orders).toHaveLength(2);
    const decision = streamSeed(streamSeed(SEED, state.turn, STREAM.mapCpu, NIMBUS), state.map.actionsTaken[NIMBUS] as number, STREAM.mapCpu);
    const view = mapViewFor(state, NIMBUS).career;
    for (const order of orders) {
      const { targetId } = order.action as Extract<MapAction, { kind: "buyout" }>;
      const rival = view.rivals.find((each) => each.id === targetId) as NonNullable<(typeof view.rivals)[number]>;
      const draw = nextFloat01(streamSeed(decision, 1 + targetId, STREAM.mapCpu)).value;
      const worth = rival.users * rules.priceTiers[rival.price].price * 3 - buyoutPrice(state, targetId, open);
      expect(order.score, `seat ${targetId}`).toBeCloseTo(worth * (1 + rules.cpu.noise * (draw - 0.5)), 6);
    }
    // Zipp's score is the same whether or not Oakline is listed: each target draws from its own stream.
    const alone = bids(rivalOrders(state, NIMBUS, SEED, BUYOUTS));
    expect(alone).toHaveLength(1);
    expect(alone[0]?.score).toBe(orders[0]?.score);
  });

  it("a bid's noise moves no other order's score", () => {
    const state = board();
    const off = withMap({ buyout: { perYear: 0 } }, BUYOUTS);
    for (const config of [BUYOUTS, withMap({ buyout: { botBidAt: 0.1 } }, BUYOUTS)]) {
      const on = rivalOrders(state, NIMBUS, SEED, config);
      expect(bids(on).length).toBeGreaterThan(0);
      const others = on.filter((order) => order.action.kind !== "buyout");
      expect(others.length).toBeGreaterThan(0);
      // Every expansion's and campaign's score is the one the switch off gives, in the same order, to the last digit.
      expect(others).toEqual(rivalOrders(state, NIMBUS, SEED, off));
    }
    // With the switch off, no bid is listed at all.
    expect(bids(rivalOrders(state, NIMBUS, SEED, off))).toEqual([]);
    expect(actionBlocker(state, NIMBUS, bid(ZIPP), off)).toBe("Buyouts are not part of this game.");
  });

  it("an expansion beats a campaign beats a bid beats a scout", () => {
    // The Incumbent sees few cities open to it, so that it scouts too: `scoutBelowCities` is raised on a config of the test's own.
    const config = withMap({ buyout: { botBidAt: 0.1 }, cpu: { scoutBelowCities: 6 } }, BUYOUTS);
    const state = board(config);
    const orders = rivalOrders(state, NIMBUS, SEED, config);
    const listed = kinds(orders);
    for (const kind of ["openOffice", "campaign", "buyout", "scout"]) expect(listed, kind).toContain(kind);
    const rank: Record<string, number> = { openOffice: 0, campaign: 1, buyout: 2, scout: 3 };
    expect(listed.map((kind) => rank[kind])).toEqual([...listed.map((kind) => rank[kind] as number)].sort((a, b) => a - b));
    // The scout is the last of the list, the bids are right before it, and each kind keeps its own order (by city, by id).
    expect(listed[listed.length - 1]).toBe("scout");
    const bidIds = targets(orders);
    expect(bidIds).toEqual([...bidIds].sort((a, b) => a - b));
    const cities = orders.filter((order) => order.action.kind === "campaign").map((order) => (order.action as Extract<MapAction, { kind: "campaign" }>).cityId);
    expect(cities).toEqual([...cities].sort((a, b) => a - b));
  });

  it("it never offers a bid for the player's seat", () => {
    // The player weakened in all three ways: worth nothing beside the Incumbent, short of cash, and rescued once.
    const base = board();
    const player = base.companies[PLAYER] as Company;
    const rescued: CompanyCareer = { ...(player.career as CompanyCareer), rescue: { turn: 1, reason: "bankrupt" } };
    const state = withMapCompany(withValuations(base, [0, 645_381, 0, 4_054_293]), PLAYER, { cash: 0, career: rescued });
    expect(weakenedBy(state, NIMBUS, PLAYER, BUYOUTS)).toEqual(["valuation", "runway", "rescued"]);
    // A board that would say yes, and a bid the Incumbent could pay and its runway allow: the rules are what refuse.
    expect(buyoutOdds(state, NIMBUS, PLAYER, BUYOUTS).chance).toBeGreaterThanOrEqual(BUYOUTS.map.buyout.botBidAt);
    expect(actionBlocker(state, NIMBUS, bid(PLAYER), BUYOUTS)).toBe("That company is not for sale.");
    const open = withMap({ buyout: { botBidAt: 0 } }, BUYOUTS);
    const rich = withMapCompany(state, NIMBUS, { cash: 500_000_000 });
    for (const config of [BUYOUTS, open]) {
      for (const each of [state, rich]) expect(targets(rivalOrders(each, NIMBUS, SEED, config))).not.toContain(PLAYER);
    }
    // The others are listed all the same: it is the seat, not the weakness, that is left out.
    expect(targets(rivalOrders(rich, NIMBUS, SEED, open))).toEqual([ZIPP, OAKLINE]);
  });
});
