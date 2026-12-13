import { describe, expect, it } from "vitest";
import { rulesForTurn } from "../engine/career";
import type { CompanyCareer, CompanyId } from "../engine/types";
import { bidsMade, buyerOf, buyoutOdds, buyoutPrice, pendingBuyouts, weakenedBy } from "./buyout";
import { runwayAfter } from "./money";
import { BUYOUTS, buyoutBoard, playYear, teamMap, withMap, withMapCompany, withValuations } from "./testKit";
import type { MapCareerState, MapEvent } from "./types";

const PLAYER = 0;
const BLITZ = 1;
const BOOT = 2;
const INCUMBENT = 3;

/** A company's career with some fields replaced. */
const withCareer = (state: MapCareerState, id: CompanyId, patch: Partial<CompanyCareer>): MapCareerState =>
  withMapCompany(state, id, { career: { ...(state.companies[id]?.career as CompanyCareer), ...patch } });

const rescued = (state: MapCareerState, id: CompanyId): MapCareerState =>
  withCareer(state, id, { rescue: { turn: 1, reason: "bankrupt" } });

const listed = (state: MapCareerState, id: CompanyId): MapCareerState =>
  withCareer(state, id, { listed: { turn: 1, valuation: 1_000_000, amount: 100_000 } });

/**
 * The company with the cash that gives `runwayAfter(state, id, 0, 0, BUYOUTS)` this many years. Nothing was opened or
 * hired in the year just opened, so the burn is last year's costs less last year's revenue.
 */
const cashFor = (state: MapCareerState, id: CompanyId, years: number): MapCareerState => {
  const self = state.companies[id]!;
  return withMapCompany(state, id, { cash: years * ((self.lastCosts as number) - (self.lastRevenue ?? 0)) });
};

/** Every company worth the same: nobody is weakened by its valuation. */
const level = (state: MapCareerState): MapCareerState => withValuations(state, [1000, 1000, 1000, 1000]);

/** Events written by hand at the end of one company's book. */
const withEvents = (state: MapCareerState, id: CompanyId, events: readonly MapEvent[]): MapCareerState => ({
  ...state,
  map: { ...state.map, books: state.map.books.map((book, who) => (who === id ? { ...book, events: [...book.events, ...events] } : book)) },
});

describe("the board the buyout tests play on", () => {
  it("is 1991 with the player to move, every company with a closed year, and nobody short of cash", () => {
    const state = buyoutBoard();
    expect(state.turn).toBe(2);
    expect(state.map.open).toBe(true);
    expect(state.map.turnOrder[0]).toBe(PLAYER);
    expect(state.map.turnOrder[state.map.mover]).toBe(PLAYER);
    for (const company of state.companies) {
      expect(company.lastQuarter, company.name).not.toBeNull();
      const runway = runwayAfter(state, company.id, 0, 0, BUYOUTS);
      expect(runway === null || runway >= 3, company.name).toBe(true);
    }
    expect(state.companies.map((company) => company.name)).toEqual(["Acme", "Zipp", "Oakline", "Nimbus"]);
    expect(state.companies.map((company) => company.controller)).toEqual(["human", "blitzscaler", "bootstrapper", "incumbent"]);
    expect(state.map.lastValuation).toHaveLength(4);
  });

  it("has seat 1's HQ in the tech valley, and seat 2 with no office and no user", () => {
    const state = buyoutBoard();
    expect(state.map.offices.filter((office) => office.companyId === BLITZ).map((office) => [office.cityId, office.hq])).toEqual([[1, true]]);
    expect(state.map.cities[1]?.type).toBe("techValley");
    expect(state.map.offices.some((office) => office.companyId === BOOT)).toBe(false);
    expect(state.companies[BOOT]?.users).toBe(0);
  });

  it("plays 1990 with no order: the player and the Incumbent are worth something, seat 2 nothing", () => {
    const { lastValuation } = buyoutBoard().map;
    expect(lastValuation[PLAYER]).toBeGreaterThan(1_000_000);
    expect(lastValuation[PLAYER]).toBeLessThan(1_500_000);
    expect(lastValuation[INCUMBENT]).toBeGreaterThan(3 * (lastValuation[PLAYER] as number));
    expect(lastValuation[INCUMBENT]).toBeLessThan(5 * (lastValuation[PLAYER] as number));
    expect(lastValuation[BOOT]).toBe(0);
    // Seat 1 has its HQ from the first year, so it wins users in the valley: unlike on teamMap, where it has no office.
    expect(lastValuation[BLITZ]).toBeGreaterThan(0);
    expect(lastValuation[BLITZ]).toBeGreaterThan(0.5 * (lastValuation[PLAYER] as number));
    expect(lastValuation[BLITZ]).toBeLessThan(lastValuation[PLAYER] as number);
  });

  it("is weakened by its valuation for seat 2 alone: seat 1 is worth more than half the player, the Incumbent more", () => {
    const state = buyoutBoard();
    expect(weakenedBy(state, PLAYER, BOOT, BUYOUTS)).toEqual(["valuation"]);
    expect(weakenedBy(state, PLAYER, BLITZ, BUYOUTS)).toEqual([]);
    expect(weakenedBy(state, PLAYER, INCUMBENT, BUYOUTS)).toEqual([]);
    // The Incumbent, worth four times as much, finds every rival weakened by its valuation.
    for (const target of [PLAYER, BLITZ, BOOT]) expect(weakenedBy(state, INCUMBENT, target, BUYOUTS), `seat ${target}`).toEqual(["valuation"]);
  });

  it("cashFor gives the runway it is asked for", () => {
    const state = buyoutBoard();
    for (const years of [0.5, 0.99, 1, 3]) expect(runwayAfter(cashFor(state, BLITZ, years), BLITZ, 0, 0, BUYOUTS)).toBeCloseTo(years, 12);
    expect(runwayAfter(cashFor(state, BLITZ, 0.5), BLITZ, 0, 0, BUYOUTS)).toBe(0.5);
    expect(runwayAfter(cashFor(state, BLITZ, 1), BLITZ, 0, 0, BUYOUTS)).toBe(1);
  });
});

describe("what makes a company weak", () => {
  it("weakened by its valuation: worth half the buyer or less; a buyer worth nothing weakens nobody", () => {
    const state = withValuations(buyoutBoard(), [1000, 500, 501, 0]);
    expect(weakenedBy(state, PLAYER, BLITZ, BUYOUTS)).toEqual(["valuation"]);
    expect(weakenedBy(state, PLAYER, BOOT, BUYOUTS)).not.toContain("valuation");
    const nothing = withValuations(buyoutBoard(), [0, 0, 0, 0]);
    for (const target of [BLITZ, BOOT, INCUMBENT]) expect(weakenedBy(nothing, PLAYER, target, BUYOUTS), `seat ${target}`).toEqual([]);
    // A buyer worth nothing against a target worth something, too.
    expect(weakenedBy(withValuations(buyoutBoard(), [0, 5, 0, 0]), PLAYER, BLITZ, BUYOUTS)).toEqual([]);
  });

  it("weakened by its runway: under a year, not at a year, never when it burns nothing", () => {
    const state = level(buyoutBoard());
    expect(weakenedBy(cashFor(state, BLITZ, 0.99), PLAYER, BLITZ, BUYOUTS)).toEqual(["runway"]);
    expect(weakenedBy(cashFor(state, BLITZ, 1), PLAYER, BLITZ, BUYOUTS)).toEqual([]);
    expect(weakenedBy(cashFor(state, BLITZ, 3), PLAYER, BLITZ, BUYOUTS)).toEqual([]);
    // Revenue that covers the costs: no burn, so no runway to run out of, however little cash is left.
    const covered = withMapCompany(state, BLITZ, { cash: 1, lastRevenue: state.companies[BLITZ]?.lastCosts as number });
    expect(runwayAfter(covered, BLITZ, 0, 0, BUYOUTS)).toBeNull();
    expect(weakenedBy(covered, PLAYER, BLITZ, BUYOUTS)).toEqual([]);
  });

  it("weakened once rescued", () => {
    const state = level(buyoutBoard());
    expect(weakenedBy(rescued(state, BLITZ), PLAYER, BLITZ, BUYOUTS)).toEqual(["rescued"]);
    expect(weakenedBy(state, PLAYER, BLITZ, BUYOUTS)).toEqual([]);
  });

  it("the three in one order", () => {
    const state = rescued(cashFor(withValuations(buyoutBoard(), [1000, 400, 1000, 1000]), BLITZ, 0.5), BLITZ);
    expect(weakenedBy(state, PLAYER, BLITZ, BUYOUTS)).toEqual(["valuation", "runway", "rescued"]);
  });

  it("reads the rules it is given, never the shipped ones", () => {
    const state = cashFor(level(buyoutBoard()), BLITZ, 1.5);
    expect(weakenedBy(state, PLAYER, BLITZ, BUYOUTS)).toEqual([]);
    const strict = withMap({ buyout: { ...BUYOUTS.map.buyout, weakRunway: 2, weakRatio: 1 } }, BUYOUTS);
    expect(weakenedBy(state, PLAYER, BLITZ, strict)).toEqual(["valuation", "runway"]);
  });
});

describe("the price", () => {
  it("the price: last year's closing valuation × 1.3, never under a year of its payroll", () => {
    const state = buyoutBoard();
    expect(buyoutPrice(withValuations(state, [0, 1_000_000, 0, 0]), BLITZ, BUYOUTS)).toBe(1_300_000);
    const small = withMapCompany(withValuations(state, [0, 0, 0, 0]), BLITZ, { headcount: 3 });
    const { salary } = rulesForTurn(BUYOUTS, small.turn);
    expect(buyoutPrice(small, BLITZ, BUYOUTS)).toBe(Math.round(3 * salary));
    expect(Number.isInteger(buyoutPrice(withValuations(state, [0, 123_457, 0, 0]), BLITZ, BUYOUTS))).toBe(true);
    // The valuation's price when it is the larger of the two.
    const rich = withMapCompany(withValuations(state, [0, 5_000_000, 0, 0]), BLITZ, { headcount: 3 });
    expect(buyoutPrice(rich, BLITZ, BUYOUTS)).toBe(6_500_000);
    // The floor counts the people it would join: more people, a larger floor.
    const crowd = withMapCompany(small, BLITZ, { headcount: 10 });
    expect(buyoutPrice(crowd, BLITZ, BUYOUTS)).toBe(Math.round(10 * salary));
    // B11 as written: with the floor at 0 a company worth nothing costs nothing.
    const written = withMap({ buyout: { ...BUYOUTS.map.buyout, floorSalaryYears: 0 } }, BUYOUTS);
    expect(buyoutPrice(small, BLITZ, written)).toBe(0);
  });
});

describe("the odds", () => {
  it("the chance and its reasons, one by one, as B11 has them", () => {
    const even = withMapCompany(withMapCompany(buyoutBoard(), 0, { hype: 10 }), 1, { hype: 10 });
    const odds = (state: MapCareerState, target = 1) => buyoutOdds(state, 0, target, BUYOUTS);
    expect(odds(even)).toEqual({ chance: 0.5, reasons: [] });
    expect(odds(cashFor(even, 1, 0.5))).toEqual({ chance: 0.8, reasons: [{ reason: "runway", change: 0.3 }] });
    expect(odds(rescued(even, 1))).toEqual({ chance: 0.7, reasons: [{ reason: "rescued", change: 0.2 }] });
    expect(odds(withMapCompany(even, 0, { hype: 11 }))).toEqual({ chance: 0.6, reasons: [{ reason: "hype", change: 0.1 }] });
    expect(odds(listed(even, 1))).toEqual({ chance: 0.3, reasons: [{ reason: "public", change: -0.2 }] });
    // Seat 2 is the Bootstrapper: it holds out, unless it is short of cash.
    const same = withMapCompany(even, 2, { hype: 10 });
    expect(odds(same, 2)).toEqual({ chance: 0.2, reasons: [{ reason: "bootstrapper", change: -0.3 }] });
    expect(odds(cashFor(same, 2, 0.5), 2)).toEqual({ chance: 0.8, reasons: [{ reason: "runway", change: 0.3 }] });
    // Both ends are held: 1.1 reads 0.9, and 0 reads 0.1.
    expect(odds(rescued(cashFor(withMapCompany(even, 0, { hype: 11 }), 1, 0.5), 1)).chance).toBe(0.9);
    expect(odds(listed(same, 2), 2).chance).toBe(0.1);
    // The reasons come in one order, and the sum is clean: 0.5 + 0.2 + 0.1 is 0.8, not 0.8000000000000002.
    const two = odds(rescued(withMapCompany(even, 0, { hype: 11 }), 1));
    expect(two.reasons.map((each) => each.reason)).toEqual(["rescued", "hype"]);
    expect(two.chance).toBe(0.8);
  });

  it("every reason at once, in the order of the rules", () => {
    const even = withMapCompany(withMapCompany(buyoutBoard(), 0, { hype: 20 }), 2, { hype: 10 });
    // A Bootstrapper short of cash is short of cash, not a Bootstrapper; listed and rescued and behind the buyer in hype.
    const all = listed(rescued(cashFor(even, 2, 0.5), 2), 2);
    expect(buyoutOdds(all, 0, 2, BUYOUTS).reasons).toEqual([
      { reason: "runway", change: 0.3 },
      { reason: "rescued", change: 0.2 },
      { reason: "hype", change: 0.1 },
      { reason: "public", change: -0.2 },
    ]);
    // With cash to spare the same company holds out: the Bootstrapper's reason takes the runway's place.
    const rich = listed(rescued(even, 2), 2);
    expect(buyoutOdds(rich, 0, 2, BUYOUTS).reasons.map((each) => each.reason)).toEqual(["rescued", "hype", "bootstrapper", "public"]);
  });

  it("a hype level with the buyer's is no reason, and a buyer behind its target gets none", () => {
    const behind = withMapCompany(withMapCompany(buyoutBoard(), 0, { hype: 9 }), 1, { hype: 10 });
    expect(buyoutOdds(behind, 0, 1, BUYOUTS)).toEqual({ chance: 0.5, reasons: [] });
  });

  it("reads the numbers it is given", () => {
    const even = withMapCompany(withMapCompany(buyoutBoard(), 0, { hype: 10 }), 1, { hype: 10 });
    const generous = withMap({ buyout: { ...BUYOUTS.map.buyout, base: 0.4, min: 0.05, max: 0.95, reasons: { ...BUYOUTS.map.buyout.reasons, runway: 0.7 } } }, BUYOUTS);
    expect(buyoutOdds(even, 0, 1, generous)).toEqual({ chance: 0.4, reasons: [] });
    expect(buyoutOdds(cashFor(even, 1, 0.5), 0, 1, generous)).toEqual({ chance: 0.95, reasons: [{ reason: "runway", change: 0.7 }] });
  });
});

describe("the books", () => {
  const won = (companyId: CompanyId, targetId: CompanyId, price: number): MapEvent => ({ kind: "buyoutWon", companyId, targetId, price, chance: 0.5 });
  const lost = (companyId: CompanyId, targetId: CompanyId): MapEvent => ({ kind: "buyoutLost", companyId, targetId, price: 1, chance: 0.5 });

  it("the year's deals are read from the books, in the order accepted", () => {
    const written = withEvents(withEvents(buyoutBoard(), INCUMBENT, [lost(INCUMBENT, BLITZ), won(INCUMBENT, BOOT, 700)]), PLAYER, [won(PLAYER, BLITZ, 500)]);
    const { map } = written;
    // The player moves first, so its deal comes first though seat 3's events were written first.
    expect(map.turnOrder[0]).toBe(PLAYER);
    expect(pendingBuyouts(map)).toEqual([
      { buyerId: PLAYER, targetId: BLITZ, price: 500 },
      { buyerId: INCUMBENT, targetId: BOOT, price: 700 },
    ]);
    // A lost bid is no deal.
    expect(pendingBuyouts(withEvents(buyoutBoard(), PLAYER, [lost(PLAYER, BLITZ)]).map)).toEqual([]);
    // Events of other kinds are no deal either.
    expect(pendingBuyouts(withEvents(buyoutBoard(), PLAYER, [{ kind: "raised", companyId: PLAYER, price: 9 }]).map)).toEqual([]);
    // One book's deals come in the order they were written.
    const two = withEvents(buyoutBoard(), PLAYER, [won(PLAYER, BOOT, 20), won(PLAYER, BLITZ, 10)]);
    expect(pendingBuyouts(two.map).map((deal) => deal.targetId)).toEqual([BOOT, BLITZ]);
  });

  it("each target's buyer is the buyer of the first deal that names it", () => {
    const written = withEvents(withEvents(buyoutBoard(), INCUMBENT, [won(INCUMBENT, BOOT, 700)]), PLAYER, [won(PLAYER, BOOT, 500), won(PLAYER, BLITZ, 100)]);
    expect(buyerOf(written.map, BOOT)).toBe(PLAYER);
    expect(buyerOf(written.map, BLITZ)).toBe(PLAYER);
    // A company nobody bought, and one only a lost bid named.
    expect(buyerOf(written.map, INCUMBENT)).toBeNull();
    expect(buyerOf(withEvents(buyoutBoard(), PLAYER, [lost(PLAYER, BLITZ)]).map, BLITZ)).toBeNull();
  });

  it("the bids made count both kinds, a company by a company", () => {
    const written = withEvents(withEvents(buyoutBoard(), INCUMBENT, [lost(INCUMBENT, BLITZ), won(INCUMBENT, BOOT, 700)]), PLAYER, [won(PLAYER, BLITZ, 500)]);
    expect(bidsMade(written.map, INCUMBENT)).toBe(2);
    expect(bidsMade(written.map, PLAYER)).toBe(1);
    expect(bidsMade(written.map, BLITZ)).toBe(0);
    expect(bidsMade(withEvents(buyoutBoard(), BLITZ, [lost(BLITZ, PLAYER)]).map, BLITZ)).toBe(1);
  });

  it("a board with no event gives no deal, no buyer and no bid", () => {
    const { map } = buyoutBoard();
    expect(pendingBuyouts(map)).toEqual([]);
    expect(buyerOf(map, BLITZ)).toBeNull();
    for (const id of [PLAYER, BLITZ, BOOT, INCUMBENT]) expect(bidsMade(map, id)).toBe(0);
  });

  it("with no year open there is no deal", () => {
    const closed = playYear(teamMap(BUYOUTS), {}, 1, BUYOUTS).state;
    expect(closed.map.open).toBe(false);
    expect(closed.map.turnOrder).toEqual([]);
    expect(pendingBuyouts(closed.map)).toEqual([]);
  });
});

describe("the state's valuations", () => {
  it("last year's valuations: each company's close, 0 before a first year and for a seat left empty", () => {
    expect(teamMap(BUYOUTS).map.lastValuation).toEqual([0, 0, 0, 0]);

    const { state, log } = playYear(teamMap(BUYOUTS), {}, 1, BUYOUTS);
    const reports = log.career.companies;
    expect(state.map.lastValuation[INCUMBENT]).toBe(reports[INCUMBENT]?.valuation);
    expect(state.map.lastValuation[INCUMBENT]).toBeGreaterThan(0);
    expect(state.map.lastValuation[PLAYER]).toBe(reports[PLAYER]?.valuation);
    expect(state.map.lastValuation).toHaveLength(4);

    // A seat with no company in the game as the year opens has no desk: 0.
    const empty = withMapCompany(teamMap(BUYOUTS), BOOT, { out: { turn: 0, reason: "bankrupt", users: 0, headcount: 0 }, users: 0, headcount: 0 });
    const afterEmpty = playYear(empty, {}, 1, BUYOUTS).state;
    expect(afterEmpty.map.lastValuation[BOOT]).toBe(0);
    expect(afterEmpty.map.lastValuation[INCUMBENT]).toBeGreaterThan(0);
  });

  it("a company that goes out in the year is worth 0 in it, though its report had a valuation", () => {
    // Seat 1: rescue spent, cash far below $0.
    const broke = withMapCompany(rescued(teamMap(BUYOUTS), BLITZ), BLITZ, { cash: -1_000_000_000 });
    const { state, log } = playYear(broke, {}, 1, BUYOUTS);
    expect(log.career.companies[BLITZ]?.out).toBe("bankrupt");
    expect(state.map.lastValuation[BLITZ]).toBe(0);
    expect(state.map.lastValuation[INCUMBENT]).toBe(log.career.companies[INCUMBENT]?.valuation);
  });

  it("a rescue's new valuation counts, not the one it was rescued from", () => {
    const fine = playYear(teamMap(BUYOUTS), {}, 1, BUYOUTS);
    const broke = playYear(withMapCompany(teamMap(BUYOUTS), PLAYER, { cash: -1_000_000_000 }), {}, 1, BUYOUTS);
    const report = broke.log.career.companies[PLAYER];
    expect(report?.career?.rescue).not.toBeNull();
    expect(report?.out).toBeNull();
    expect(broke.state.companies[PLAYER]?.out).toBeNull();
    // The rescue moves the company's hype, so what it closed at is not what the same year gives it without one.
    expect(broke.state.map.lastValuation[PLAYER]).toBe(report?.valuation);
    expect(broke.state.map.lastValuation[PLAYER]).toBeGreaterThan(0);
    expect(broke.state.map.lastValuation[PLAYER]).not.toBe(fine.state.map.lastValuation[PLAYER]);
  });

  it("a year resolved after the game's end leaves them as they are", () => {
    const ended = { ...buyoutBoard(), outcome: { kind: "turnLimit" as const, turn: 2, winnerId: PLAYER } };
    const closed = { ...ended, map: { ...ended.map, open: false, turnOrder: [], lastValuation: [4, 3, 2, 1] } };
    const after = playYear(closed, {}, 1, BUYOUTS).state;
    expect(after.map.lastValuation).toEqual([4, 3, 2, 1]);
  });

  it("are written in a year without a buyout switch too: the number is the rules', not the switch's", () => {
    const off = withMap({ buyout: { ...BUYOUTS.map.buyout, perYear: 0 } }, BUYOUTS);
    const { state, log } = playYear(teamMap(off), {}, 1, off);
    expect(state.map.lastValuation[INCUMBENT]).toBe(log.career.companies[INCUMBENT]?.valuation);
  });
});
