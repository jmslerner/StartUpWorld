// The buyout order (docs/map-career-rules.md, B11 and rulings 46 and 47): its eight reasons in the rules' order, then its
// cost; the board's answer, rolled from the seed, the year, the buyer and the target alone; the price taken from the
// buyer's cash at once on a yes and nothing taken on a no; and that nobody can name a seat a computer does not play.
// Every test plays on `buyoutBoard`: 1991, the player to move, every company with a closed year. As such a board is
// played Zipp (seat 1) is worth six tenths of the player and nobody is short of cash, so a test that needs a weak
// company makes one (`weak`), and a test that needs the answer it wants finds the seed that gives it (`answered`).

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { rulesForTurn } from "../engine/career";
import { nextFloat01, STREAM, streamSeed } from "../engine/rng";
import type { Company, CompanyCareer, CompanyId } from "../engine/types";
import { actionBlocker, actionSeed, applyAction } from "./actions";
import { bidsMade, buyerOf, buyoutOdds, buyoutPrice, pendingBuyouts, weakenedBy } from "./buyout";
import { act, BUYOUTS, buyoutBoard, endTurns, TEAMS, withMap, withMapCompany, withValuations } from "./testKit";
import type { MapAction, MapCareerState, MapEvent } from "./types";

const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;

const bid = (targetId: CompanyId): MapAction => ({ kind: "buyout", targetId });

const dollars = (n: number): string => `$${n.toLocaleString("en-US")}`;

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

/**
 * The company with the cash that gives its runway, with no order, this many years: nothing was opened or hired in the
 * year just opened, so the burn is last year's costs less last year's revenue.
 */
const cashFor = (state: MapCareerState, id: CompanyId, years: number): MapCareerState => {
  const self = company(state, id);
  return withMapCompany(state, id, { cash: years * ((self.lastCosts as number) - (self.lastRevenue ?? 0)) });
};

/** Seat 1 short of cash (half a year's runway) and the player with $50M to buy it with. */
const weak = (state: MapCareerState): MapCareerState => withMapCompany(cashFor(state, ZIPP, 0.5), PLAYER, { cash: 50_000_000 });

/** The state with a company's orders left set by hand. */
const withOrders = (state: MapCareerState, id: CompanyId, orders: number): MapCareerState => ({
  ...state,
  map: { ...state.map, ordersLeft: state.map.ordersLeft.map((left, owner) => (owner === id ? orders : left)) },
});

/** The state with one company's year book events replaced. */
const withBookEvents = (state: MapCareerState, id: CompanyId, events: readonly MapEvent[]): MapCareerState => ({
  ...state,
  map: { ...state.map, books: state.map.books.map((book, who) => (who === id ? { ...book, events } : book)) },
});

const won = (companyId: CompanyId, targetId: CompanyId): MapEvent => ({ kind: "buyoutWon", companyId, targetId, price: 1, chance: 0.5 });
const lost = (companyId: CompanyId, targetId: CompanyId): MapEvent => ({ kind: "buyoutLost", companyId, targetId, price: 1, chance: 0.5 });

/** The action is blocked with exactly this reason, and applyAction throws it. */
const expectBlocked = (
  state: MapCareerState,
  id: CompanyId,
  action: MapAction,
  reason: string,
  config = BUYOUTS,
): void => {
  expect(actionBlocker(state, id, action, config)).toBe(reason);
  expect(() => applyAction(state, id, action, 1, config)).toThrow(reason);
};

/**
 * The first seed, from 1, on which the player's bid for the target is answered as wanted, with that bid's step: the
 * answer depends on the seed alone (the board, the year, the buyer and the target are the state's), so a test never
 * guesses a roll.
 */
const answered = (
  state: MapCareerState,
  want: "buyoutWon" | "buyoutLost",
  targetId: CompanyId = ZIPP,
  config = BUYOUTS,
): { readonly seed: number; readonly step: ReturnType<typeof applyAction> } => {
  for (let seed = 1; seed <= 5_000; seed++) {
    const step = applyAction(state, PLAYER, bid(targetId), seed, config);
    if (step.events[0]?.kind === want) return { seed, step };
  }
  throw new Error(`no seed in 1 to 5,000 answers ${want}`);
};

/** The state with every mover from the one to move up to this company done, so that it is the one to move. */
const toMove = (state: MapCareerState, id: CompanyId): MapCareerState =>
  endTurns(state, state.map.turnOrder.slice(state.map.mover, state.map.turnOrder.indexOf(id)));

/** The company with its one rescue spent. */
const rescued = (state: MapCareerState, id: CompanyId): MapCareerState =>
  withMapCompany(state, id, { career: { ...(company(state, id).career as CompanyCareer), rescue: { turn: 1, reason: "bankrupt" } } });

/** Zipp worth as much as the player and with cash for years, and the player with $50M: Zipp is weak in no way. */
const weakenedNowhere = (): MapCareerState =>
  withMapCompany(cashFor(withValuations(buyoutBoard(), [1000, 1000, 1000, 1000]), ZIPP, 3), PLAYER, { cash: 50_000_000 });

describe("a bid the board answers", () => {
  it("a bid accepted: one order, the price from the cash at once, nothing in the book's paid, the target still there", () => {
    const state = weak(buyoutBoard());
    const { step } = answered(state, "buyoutWon");
    const price = buyoutPrice(state, 1, BUYOUTS);
    expect(step.events).toEqual([{ kind: "buyoutWon", companyId: 0, targetId: 1, price, chance: buyoutOdds(state, 0, 1, BUYOUTS).chance }]);
    expect(step.state.companies[0]?.cash).toBe((state.companies[0]?.cash as number) - price);
    expect(step.state.map.ordersLeft[0]).toBe((state.map.ordersLeft[0] as number) - 1);
    expect(step.state.map.books[0]?.paid).toEqual({ offices: 0, campaigns: 0, poaching: 0 });
    expect(buyerOf(step.state.map, 1)).toBe(0);
    expect(step.state.companies[1]).toEqual(state.companies[1]);
    expect(step.state.map.offices).toEqual(state.map.offices);
  });

  it("a bid is written into its buyer's book as every action is, and nothing else moves", () => {
    const state = weak(buyoutBoard());
    const { step } = answered(state, "buyoutWon");
    const price = buyoutPrice(state, ZIPP, BUYOUTS);
    expect(step.state.map.books[PLAYER]?.actions).toEqual([bid(ZIPP)]);
    expect(step.state.map.books[PLAYER]?.events).toEqual(step.events);
    expect(step.state.map.actionsTaken[PLAYER]).toBe((state.map.actionsTaken[PLAYER] as number) + 1);
    expect(bidsMade(step.state.map, PLAYER)).toBe(1);
    expect(pendingBuyouts(step.state.map)).toEqual([{ buyerId: PLAYER, targetId: ZIPP, price }]);
    // The poach's list is the poach's: a bid is not a poach.
    expect(step.state.map.poached).toEqual(state.map.poached);
    // Nobody else's cash, orders or book moved, and the state it was given is left alone.
    expect(step.state.companies.slice(1)).toEqual(state.companies.slice(1));
    expect(step.state.map.ordersLeft.slice(1)).toEqual(state.map.ordersLeft.slice(1));
    expect(step.state.map.books.slice(1)).toEqual(state.map.books.slice(1));
    expect(bidsMade(state.map, PLAYER)).toBe(0);
    expect(buyerOf(state.map, ZIPP)).toBeNull();
  });

  it("a refused offer costs only the order", () => {
    const state = weak(buyoutBoard());
    const { step } = answered(state, "buyoutLost");
    expect(step.events).toEqual([
      { kind: "buyoutLost", companyId: 0, targetId: 1, price: buyoutPrice(state, 1, BUYOUTS), chance: buyoutOdds(state, 0, 1, BUYOUTS).chance },
    ]);
    expect(step.state.companies).toEqual(state.companies);
    expect(step.state.map.offices).toEqual(state.map.offices);
    expect(step.state.map.ordersLeft[0]).toBe((state.map.ordersLeft[0] as number) - 1);
    expect(step.state.map.books[0]?.paid).toEqual({ offices: 0, campaigns: 0, poaching: 0 });
    expect(buyerOf(step.state.map, 1)).toBeNull();
    expect(pendingBuyouts(step.state.map)).toEqual([]);
    // It is a bid all the same: the company's one bid a year is used.
    expect(bidsMade(step.state.map, PLAYER)).toBe(1);
    expect(step.state.map.poached).toEqual(state.map.poached);
  });

  it("the answer is the roll under the chance: the same roll, the same answer, the other seeds the other", () => {
    const state = weak(buyoutBoard());
    const { chance } = buyoutOdds(state, PLAYER, ZIPP, BUYOUTS);
    expect(chance).toBeGreaterThan(0);
    expect(chance).toBeLessThan(1);
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const step = applyAction(state, PLAYER, bid(ZIPP), seed, BUYOUTS);
      const roll = nextFloat01(actionSeed(seed, state.turn, PLAYER, ZIPP)).value;
      expect(step.events[0]?.kind, `seed ${seed}`).toBe(roll < chance ? "buyoutWon" : "buyoutLost");
      kinds.add(step.events[0]?.kind as string);
    }
    // Both answers come: a bid is neither sure nor hopeless at this chance.
    expect([...kinds].sort()).toEqual(["buyoutLost", "buyoutWon"]);
  });
});

describe("the bid's reasons", () => {
  it("the bid's reasons, in order", () => {
    // A bid that is allowed: Zipp short of cash, the player with just the price in hand.
    const rich = weak(buyoutBoard());
    const price = buyoutPrice(rich, ZIPP, BUYOUTS);
    const ready = withMapCompany(rich, PLAYER, { cash: price });
    expect(actionBlocker(ready, PLAYER, bid(ZIPP), BUYOUTS)).toBeNull();
    const zipp = company(ready, ZIPP);
    const last = rulesForTurn(BUYOUTS, ready.turn).game.maxTurns;
    expect(rulesForTurn(BUYOUTS, last).game.maxTurns).toBe(last);
    expect(ready.turn).toBeLessThan(last);

    // The state in which every reason applies at once: no order left, the switch off, a seat that is out and that no
    // computer plays, the last year, a bid already made, a deal already agreed, no year closed, nothing weak, no cash.
    interface Case {
      readonly state: MapCareerState;
      readonly config: MapCareerConfig;
    }
    const spoiled: Case = {
      config: TEAMS,
      state: withMapCompany(
        withBookEvents(
          withBookEvents(
            withValuations(withOrders({ ...withMapCompany(ready, PLAYER, { cash: price - 1 }), turn: last }, PLAYER, 0), [1000, 1000, 1000, 1000]),
            PLAYER,
            [lost(PLAYER, OAKLINE)],
          ),
          NIMBUS,
          [won(NIMBUS, ZIPP)],
        ),
        ZIPP,
        { out: { turn: 1, reason: "bankrupt", users: 0, headcount: 0 }, controller: "human", lastQuarter: null, cash: 1e9 },
      ),
    };
    // One reason lifted at a time, each putting back what the state had when it was allowed.
    const lifts: readonly { readonly reason: string; readonly lift: (now: Case) => Case }[] = [
      { reason: "No orders left this year.", lift: (now) => ({ ...now, state: withOrders(now.state, PLAYER, ready.map.ordersLeft[PLAYER] as number) }) },
      { reason: "Buyouts are not part of this game.", lift: (now) => ({ ...now, config: BUYOUTS }) },
      { reason: "That company cannot be bought.", lift: (now) => ({ ...now, state: withMapCompany(now.state, ZIPP, { out: null }) }) },
      {
        reason: "That company is not for sale.",
        lift: (now) => ({ ...now, state: withMapCompany(now.state, ZIPP, { controller: zipp.controller }) }),
      },
      { reason: "No bids in the last year.", lift: (now) => ({ ...now, state: { ...now.state, turn: ready.turn } }) },
      { reason: "One bid a year.", lift: (now) => ({ ...now, state: withBookEvents(now.state, PLAYER, []) }) },
      { reason: "Zipp has already agreed to be bought.", lift: (now) => ({ ...now, state: withBookEvents(now.state, NIMBUS, []) }) },
      {
        reason: "Zipp has not closed a year yet.",
        lift: (now) => ({ ...now, state: withMapCompany(now.state, ZIPP, { lastQuarter: zipp.lastQuarter }) }),
      },
      {
        reason:
          "Zipp is not for sale yet: a rival can be bought once it is short of cash, has been rescued, or, when your company is worth something, is worth 50% of it or less.",
        lift: (now) => ({ ...now, state: withValuations(withMapCompany(now.state, ZIPP, { cash: zipp.cash }), ready.map.lastValuation) }),
      },
      {
        reason: `Not enough cash: it costs ${dollars(price)}.`,
        lift: (now) => ({ ...now, state: withMapCompany(now.state, PLAYER, { cash: price }) }),
      },
    ];

    let now = spoiled;
    for (const { reason, lift } of lifts) {
      expectBlocked(now.state, PLAYER, bid(ZIPP), reason, now.config);
      now = lift(now);
    }
    expect(actionBlocker(now.state, PLAYER, bid(ZIPP), now.config)).toBeNull();
    expect(now.state).toEqual(ready);
    expect(now.config).toBe(BUYOUTS);
  });

  it("a bid for no company, for itself or for a company that is out: that company cannot be bought", () => {
    const state = weak(buyoutBoard());
    for (const targetId of [9, -1, 1.5, 4]) expectBlocked(state, PLAYER, bid(targetId), "That company cannot be bought.");
    // Itself: before the seat is looked at, so the player's own seat reads as itself and not as one no computer plays.
    expectBlocked(state, PLAYER, bid(PLAYER), "That company cannot be bought.");
    const nimbus = toMove(state, NIMBUS);
    expectBlocked(nimbus, NIMBUS, bid(NIMBUS), "That company cannot be bought.");
    // A company that is out.
    const out = { turn: 1, reason: "bankrupt" as const, users: 0, headcount: 0 };
    expectBlocked(withMapCompany(state, OAKLINE, { out }), PLAYER, bid(OAKLINE), "That company cannot be bought.");
    // A seat that is out and that no computer plays is out first.
    expectBlocked(withMapCompany(state, OAKLINE, { out, controller: "human" }), PLAYER, bid(OAKLINE), "That company cannot be bought.");
  });

  it("a seat a person or the baseline plays is not for sale, and every style a computer plays is", () => {
    const state = weak(buyoutBoard());
    expectBlocked(withMapCompany(state, ZIPP, { controller: "baseline" }), PLAYER, bid(ZIPP), "That company is not for sale.");
    expectBlocked(withMapCompany(state, ZIPP, { controller: "human" }), PLAYER, bid(ZIPP), "That company is not for sale.");
    // Each style a computer plays can be named.
    for (const controller of ["blitzscaler", "bootstrapper", "incumbent"] as const) {
      expect(actionBlocker(withMapCompany(state, ZIPP, { controller }), PLAYER, bid(ZIPP), BUYOUTS), controller).not.toBe(
        "That company is not for sale.",
      );
    }
  });

  it("no more bids: one a year, or the number the rules allow", () => {
    const state = weak(buyoutBoard());
    // A refused bid is a bid: the year's one is used.
    const { step } = answered(state, "buyoutLost");
    expectBlocked(step.state, PLAYER, bid(ZIPP), "One bid a year.");
    expectBlocked(step.state, PLAYER, bid(OAKLINE), "One bid a year.");
    expect(actionBlocker(state, PLAYER, bid(ZIPP), BUYOUTS)).toBeNull();

    const two = withMap({ buyout: { perYear: 2 } }, BUYOUTS);
    const one = withBookEvents(state, PLAYER, [lost(PLAYER, OAKLINE)]);
    expect(actionBlocker(one, PLAYER, bid(ZIPP), two)).toBeNull();
    const both = withBookEvents(state, PLAYER, [lost(PLAYER, OAKLINE), lost(PLAYER, NIMBUS)]);
    expectBlocked(both, PLAYER, bid(ZIPP), "No more bids this year: 2 at most.", two);
    // A won bid and a lost one count alike.
    const mixed = withBookEvents(state, PLAYER, [won(PLAYER, OAKLINE), lost(PLAYER, NIMBUS)]);
    expectBlocked(mixed, PLAYER, bid(ZIPP), "No more bids this year: 2 at most.", two);
    const three = withMap({ buyout: { perYear: 3 } }, BUYOUTS);
    expectBlocked(withBookEvents(state, PLAYER, [lost(PLAYER, 2), lost(PLAYER, 3), lost(PLAYER, 3)]), PLAYER, bid(ZIPP), "No more bids this year: 3 at most.", three);
  });

  it("no bid is made in the last year, and the year before it is open", () => {
    const state = weak(buyoutBoard());
    const last = rulesForTurn(BUYOUTS, state.turn).game.maxTurns;
    expectBlocked({ ...state, turn: last }, PLAYER, bid(ZIPP), "No bids in the last year.");
    expectBlocked({ ...state, turn: last + 1 }, PLAYER, bid(ZIPP), "No bids in the last year.");
    expect(actionBlocker({ ...state, turn: last - 1 }, PLAYER, bid(ZIPP), BUYOUTS)).toBeNull();
  });

  it("a target that is weak by any one of the three reasons may be bid for", () => {
    const state = weakenedNowhere();
    const bidFor = (next: MapCareerState): string | null => actionBlocker(next, PLAYER, bid(ZIPP), BUYOUTS);
    expect(weakenedBy(state, PLAYER, ZIPP, BUYOUTS)).toEqual([]);
    expect(bidFor(state)).toMatch(/^Zipp is not for sale yet/);
    expect(bidFor(withValuations(state, [1000, 500, 1000, 1000]))).toBeNull();
    expect(bidFor(withValuations(state, [1000, 501, 1000, 1000]))).toMatch(/^Zipp is not for sale yet/);
    expect(bidFor(cashFor(state, ZIPP, 0.99))).toBeNull();
    expect(bidFor(cashFor(state, ZIPP, 1))).toMatch(/^Zipp is not for sale yet/);
    expect(bidFor(rescued(state, ZIPP))).toBeNull();
  });

  it("the words give the share the rules set: a stricter bar reads as its own number", () => {
    const state = weakenedNowhere();
    const strict = withMap({ buyout: { weakRatio: 0.25 } }, BUYOUTS);
    expectBlocked(
      state,
      PLAYER,
      bid(ZIPP),
      "Zipp is not for sale yet: a rival can be bought once it is short of cash, has been rescued, or, when your company is worth something, is worth 25% of it or less.",
      strict,
    );
  });

  it("the reasons come before the cost, and the cost is the price from the cash in hand", () => {
    const state = weak(buyoutBoard());
    const price = buyoutPrice(state, ZIPP, BUYOUTS);
    expect(price).toBeGreaterThan(1);
    expect(actionBlocker(withMapCompany(state, PLAYER, { cash: price }), PLAYER, bid(ZIPP), BUYOUTS)).toBeNull();
    expectBlocked(withMapCompany(state, PLAYER, { cash: price - 1 }), PLAYER, bid(ZIPP), `Not enough cash: it costs ${dollars(price)}.`);
    // A company that is not for sale is not for sale however little cash the buyer has.
    expect(actionBlocker(withMapCompany(weakenedNowhere(), PLAYER, { cash: 0 }), PLAYER, bid(ZIPP), BUYOUTS)).toMatch(/^Zipp is not for sale yet/);
    // A price of nothing is no cost to refuse.
    const free = withMap({ buyout: { floorSalaryYears: 0 } }, BUYOUTS);
    const nothing = withMapCompany(withValuations(state, [1_000_000, 0, 0, 0]), PLAYER, { cash: 0 });
    expect(buyoutPrice(nothing, ZIPP, free)).toBe(0);
    expect(actionBlocker(nothing, PLAYER, bid(ZIPP), free)).toBeNull();
  });
});

describe("a seat a computer does not play can never be bought", () => {
  /** Seat 0 weakened in all three ways: worth almost nothing, half a year of cash, and rescued once. */
  const weakPlayer = (state: MapCareerState): MapCareerState => {
    // With no revenue the player burns its costs, so that cash for half a year is short of cash.
    const burning = withMapCompany(state, PLAYER, { lastRevenue: 0 });
    return withValuations(rescued(cashFor(burning, PLAYER, 0.5), PLAYER), [1, 1_000_000, 1_000_000, 1_000_000]);
  };

  it("no buyer may name a player's seat", () => {
    for (const controller of ["human", "baseline"] as const) {
      const board = withMapCompany(weakPlayer(buyoutBoard()), PLAYER, { controller });
      for (const rival of board.map.turnOrder.slice(1)) {
        // Each rival in turn to move, with cash for any price.
        const state = withMapCompany(toMove(board, rival), rival, { cash: 1e12 });
        expect(state.map.turnOrder[state.map.mover], `${controller}, seat ${rival}`).toBe(rival);
        // The seat is as weak as a seat can be, so only who plays it keeps it from being bought.
        expect(weakenedBy(state, rival, PLAYER, BUYOUTS), `${controller}, seat ${rival}`).toEqual(["valuation", "runway", "rescued"]);
        expect(actionBlocker(state, rival, bid(PLAYER), BUYOUTS), `${controller}, seat ${rival}`).toBe("That company is not for sale.");
        expect(() => applyAction(state, rival, bid(PLAYER), 1, BUYOUTS)).toThrow("That company is not for sale.");
        // The rival may bid for a weak computer seat: the refusal is about the seat.
        const other = [ZIPP, OAKLINE, NIMBUS].find((seat) => seat !== rival) as CompanyId;
        expect(actionBlocker(state, rival, bid(other), BUYOUTS), `${controller}, seat ${rival} for ${other}`).not.toBe("That company is not for sale.");
      }
    }
  });
});

describe("the seed, the year and the two companies key the roll", () => {
  it("the same bid rolls the same whatever came before it, and after a reload", () => {
    const state = weak(buyoutBoard());
    const settings: MapAction = {
      kind: "settings",
      allocation: { product: 2, growth: 1, recruiting: 0 },
      marketing: 25_000,
      price: "premium",
      layoffs: 0,
      hireLimit: 2,
    };
    const scout: MapAction = { kind: "scout", tile: 8 + 12 * 36 };
    for (const want of ["buyoutWon", "buyoutLost"] as const) {
      const { seed, step } = answered(state, want);
      const chance = buyoutOdds(state, PLAYER, ZIPP, BUYOUTS).chance;
      const roll = nextFloat01(actionSeed(seed, state.turn, PLAYER, ZIPP)).value;
      expect(step.events[0]?.kind).toBe(roll < chance ? "buyoutWon" : "buyoutLost");

      // A free action and an order first: the bid's roll is what it was.
      const earlier = act(act(state, PLAYER, settings, seed, BUYOUTS), PLAYER, scout, seed, BUYOUTS);
      expect(earlier.map.actionsTaken[PLAYER]).toBe(2);
      expect(earlier.map.ordersLeft[PLAYER]).toBe((state.map.ordersLeft[PLAYER] as number) - 1);
      expect(applyAction(earlier, PLAYER, bid(ZIPP), seed, BUYOUTS).events).toEqual(step.events);

      // The state as a save gives it back.
      const reloaded = structuredClone(state);
      expect(applyAction(reloaded, PLAYER, bid(ZIPP), seed, BUYOUTS).events).toEqual(step.events);
      expect(applyAction(structuredClone(earlier), PLAYER, bid(ZIPP), seed, BUYOUTS).events).toEqual(step.events);
    }
  });

  it("the roll belongs to the buyer and the target: another pair of seats rolls its own number", () => {
    const rolls = new Set<number>();
    for (const buyer of [PLAYER, ZIPP, OAKLINE, NIMBUS]) {
      for (const target of [PLAYER, ZIPP, OAKLINE, NIMBUS]) rolls.add(actionSeed(1, 2, buyer, target));
    }
    expect(rolls.size).toBe(16);
    // And the year's.
    expect(actionSeed(1, 2, PLAYER, ZIPP)).not.toBe(actionSeed(1, 3, PLAYER, ZIPP));
    expect(actionSeed(1, 2, PLAYER, ZIPP)).not.toBe(actionSeed(2, 2, PLAYER, ZIPP));
  });

  it("a bid does not roll the poach's number", () => {
    for (let seed = 1; seed <= 100; seed++) {
      expect(actionSeed(seed, 2, 0, 1), `seed ${seed}`).not.toBe(streamSeed(seed, 2, STREAM.mapAction, 0));
    }
  });
});

describe("once a deal is agreed", () => {
  it("once a company has agreed, nobody else may bid for it", () => {
    const state = weak(buyoutBoard());
    const { seed, step } = answered(state, "buyoutWon");
    const done = act(step.state, PLAYER, { kind: "endTurn" }, seed, BUYOUTS);
    expect(buyerOf(done.map, ZIPP)).toBe(PLAYER);
    const rivals = done.map.turnOrder.slice(1);
    expect(rivals).toHaveLength(3);
    for (const rival of rivals.filter((seat) => seat !== ZIPP)) {
      const next = withMapCompany(toMove(done, rival), rival, { cash: 1e12 });
      expect(next.map.turnOrder[next.map.mover]).toBe(rival);
      expectBlocked(next, rival, bid(ZIPP), "Zipp has already agreed to be bought.");
    }
  });

  it("a deal is not made twice: not even its own buyer may bid again for the company, however many bids a year are allowed", () => {
    const state = weak(buyoutBoard());
    const { step } = answered(state, "buyoutWon");
    expectBlocked(step.state, PLAYER, bid(OAKLINE), "One bid a year.");
    const two = withMap({ buyout: { perYear: 2 } }, BUYOUTS);
    expectBlocked(step.state, PLAYER, bid(ZIPP), "Zipp has already agreed to be bought.", two);
    expect(actionBlocker(step.state, PLAYER, bid(OAKLINE), two)).not.toBe("One bid a year.");
  });

  it("the price is the floor's for a company worth nothing", () => {
    // Seat 2 has no office and no user: it is worth $0 and, beside a player worth over $1M, weak by its valuation.
    const state = withMapCompany(buyoutBoard(), PLAYER, { cash: 50_000_000 });
    expect(state.map.lastValuation[OAKLINE]).toBe(0);
    expect(weakenedBy(state, PLAYER, OAKLINE, BUYOUTS)).toEqual(["valuation"]);
    const { salary } = rulesForTurn(BUYOUTS, state.turn);
    const floor = Math.round(company(state, OAKLINE).headcount * salary);
    expect(floor).toBeGreaterThan(0);
    const { step } = answered(state, "buyoutWon", OAKLINE);
    expect(step.events[0]?.price).toBe(floor);
    expect(step.state.companies[PLAYER]?.cash).toBe(50_000_000 - floor);
    expect(buyerOf(step.state.map, OAKLINE)).toBe(PLAYER);
  });
});
