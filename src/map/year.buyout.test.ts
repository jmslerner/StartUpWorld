// The merger (docs/map-career-rules.md, B11 and rulings 47 to 49): a deal agreed in the year closes with it. The
// target is out as "acquired" with no failure test; what it held moves to the buyer in a fixed order (users, people,
// cash, offices, teams, view), or, when the buyer is out as the year closes, to nobody: its users wait on their tiles
// and its people join the shared pool. Every test plays on `buyoutBoard`: 1991, the player to move, every company
// with a closed year. The deals are written into the books as Task 10's order leaves them (`agreed`), so no test here
// depends on a roll.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { peopleCap, rulesForTurn } from "../engine/career";
import type { Company, CompanyId, Plan } from "../engine/types";
import { applyAction } from "./actions";
import { buyoutPrice } from "./buyout";
import { BUYOUTS, boardTile, buyoutBoard, withMapCompany, withTeams } from "./testKit";
import type { BuyoutClosed, MapCareerState, MapUnit, MapYearLog, Office } from "./types";
import { unitsOf } from "./units";
import { endYear, startYear } from "./year";

const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

const sum = (values: ArrayLike<number>): number => {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i] as number;
  return total;
};

/**
 * The state with a deal written as Task 10's order leaves it: a `buyoutWon` event for the target in the buyer's book,
 * and the price taken off the buyer's cash.
 */
const agreed = (state: MapCareerState, buyerId: CompanyId, targetId: CompanyId): MapCareerState => {
  const price = buyoutPrice(state, targetId, BUYOUTS);
  const event = { kind: "buyoutWon", companyId: buyerId, targetId, price, chance: 0.5 };
  const paid = withMapCompany(state, buyerId, { cash: company(state, buyerId).cash - price });
  return { ...paid, map: { ...paid.map, books: paid.map.books.map((book, id) => (id === buyerId ? { ...book, events: [...book.events, event] } : book)) } };
};

/** Every mover's turn ended, and the year resolved. A year not opened is opened first. */
const closing = (state: MapCareerState, config: MapCareerConfig = BUYOUTS): { state: MapCareerState; log: MapYearLog } => {
  let now = state.map.open ? state : startYear(state, 1, config).state;
  for (const id of now.map.turnOrder.slice(now.map.mover)) now = applyAction(now, id, { kind: "endTurn" }, 1, config).state;
  return endYear(now, 1, config);
};

/**
 * The company with some fields replaced, in the state and in its year book: the year reads the company as it opened from
 * the book, and its cash and the settled orders from the state.
 */
const patched = (state: MapCareerState, id: CompanyId, patch: Partial<Company>): MapCareerState => {
  const next = withMapCompany(state, id, patch);
  return { ...next, map: { ...next.map, books: next.map.books.map((book, owner) => (owner === id ? { ...book, opened: { ...book.opened, ...patch } } : book)) } };
};

/** `year.parity.test.ts`'s patch: the company's one rescue spent and its cash far below $0, so it goes bankrupt in the year. */
const doomed = (state: MapCareerState, id: CompanyId): MapCareerState =>
  patched(state, id, { cash: -1_000_000_000, career: { ...(company(state, id).career as NonNullable<Company["career"]>), rescue: { turn: 0, reason: "bankrupt" } } });

/** The state with the offices replaced. */
const withOffices = (state: MapCareerState, offices: readonly Office[]): MapCareerState => ({ ...state, map: { ...state.map, offices } });

/** The state with the companies' fog rows replaced by one company's row. */
const withFogOf = (state: MapCareerState, id: CompanyId, fog: Uint8Array): MapCareerState => ({
  ...state,
  map: { ...state.map, fog: state.map.fog.map((own, owner) => (owner === id ? fog : own)) },
});

/** The company's settings for the year are last year's with no hire: the head count it opens the year at is the one it ends at. */
const hiringNobody = (state: MapCareerState, id: CompanyId): MapCareerState => {
  const plan = company(state, id).lastPlan as Plan;
  const settings = { allocation: plan.allocation, marketing: plan.marketing, price: plan.price, layoffs: 0, hireLimit: 0 };
  return { ...state, map: { ...state.map, books: state.map.books.map((book, owner) => (owner === id ? { ...book, settings } : book)) } };
};

const byPlace = (offices: readonly Office[]): Office[] => [...offices].sort((a, b) => a.companyId - b.companyId || a.cityId - b.cityId);

/** After a year: users are the tiles' sum for every company, and the carry is the tiles' carry (ruling 9). */
const expectCounted = (result: { state: MapCareerState }, where: string): void => {
  const { state } = result;
  for (const each of state.companies) expect(sum(state.map.tileUsers[each.id] as Uint32Array), `${where}: company ${each.id}`).toBe(each.users);
  expect(state.carryOverUsers, where).toBe(sum(state.map.tileCarry));
};

const closedOf = (log: MapYearLog, index = 0): BuyoutClosed => log.map.buyouts?.[index] as BuyoutClosed;

/** A player with the cash to buy and keep its year clean, and a rival the Incumbent's cash stays above $0 for. */
const rich = (): MapCareerState => withMapCompany(withMapCompany(buyoutBoard(), NIMBUS, { cash: 2_000_000 }), PLAYER, { cash: 50_000_000 });

describe("the merger", () => {
  it("a merger moves users, offices, people and cash as B11 says", () => {
    // The Incumbent (seat 3: users on its tiles, its HQ in city 2, a branch in city 3) bought by the player.
    const before = rich();
    const plain = closing(before);
    const merged = closing(agreed(before, PLAYER, NIMBUS));
    const tiles = before.map.tileCarry.length;
    for (let tile = 0; tile < tiles; tile++) {
      expect(merged.state.map.tileUsers[0]?.[tile], `tile ${tile}`).toBe((plain.state.map.tileUsers[0]?.[tile] as number) + (plain.state.map.tileUsers[3]?.[tile] as number));
      expect(merged.state.map.tileUsers[3]?.[tile]).toBe(0);
    }
    expect(merged.state.map.tileCarry).toEqual(plain.state.map.tileCarry);
    const target = merged.state.companies[3] as Company;
    expect(target.out).toEqual({ turn: 2, reason: "acquired", users: plain.state.companies[3]?.users, headcount: plain.state.companies[3]?.headcount });
    expect(target.users).toBe(0);
    expect(target.headcount).toBe(0);
    expect(merged.log.career.companies[3]?.out).toBe("acquired");
    expect(byPlace(merged.state.map.offices)).toEqual([
      { companyId: 0, cityId: 0, hq: true, openedTurn: 1 },
      { companyId: 0, cityId: 2, hq: false, openedTurn: 3 }, // its HQ, now a branch
      { companyId: 0, cityId: 3, hq: false, openedTurn: 3 },
      { companyId: 1, cityId: 1, hq: true, openedTurn: 1 },
    ]);
    const closed = closedOf(merged.log);
    expect(merged.log.map.buyouts).toHaveLength(1);
    expect(closed).toMatchObject({ buyerId: 0, targetId: 3, taken: true, users: target.out?.users, cash: plain.state.companies[3]?.cash, offices: [2, 3], teams: 0 });
    expect(closed.price).toBe(buyoutPrice(before, NIMBUS, BUYOUTS));
    expect(closed.users).toBeGreaterThan(0);
    expect(closed.people + closed.freed).toBe(target.out?.headcount);
    expect(closed.people).toBeGreaterThan(0);
    expect(merged.state.companies[0]?.headcount).toBe((plain.state.companies[0]?.headcount as number) + closed.people);
    expect(merged.state.companies[0]?.headcountAtLastClose).toBe((plain.state.companies[0]?.headcountAtLastClose as number) + closed.people);
    expect(merged.state.companies[0]?.users).toBe((plain.state.companies[0]?.users as number) + closed.users);
    expect(merged.state.companies[0]?.usersAtLastClose).toBe((plain.state.companies[0]?.usersAtLastClose as number) + closed.users);
    expect(merged.state.companies[0]?.cash).toBe((plain.state.companies[0]?.cash as number) - closed.price + closed.cash);
    // Last year's valuations: the buyer's is its own closing valuation, and a company that went out has none.
    expect(merged.state.map.lastValuation).toEqual(plain.state.map.lastValuation.map((value, id) => (id === NIMBUS ? 0 : value)));
    expectCounted(merged, "merged");
  });

  it("a buyout's price is not one of the year's costs", () => {
    const before = rich();
    const plain = closing(before);
    const merged = closing(agreed(before, PLAYER, NIMBUS));
    const price = buyoutPrice(before, NIMBUS, BUYOUTS);
    const own = merged.log.career.companies[0];
    const without = plain.log.career.companies[0];
    expect(own?.costs).toEqual(without?.costs);
    expect(merged.state.companies[0]?.lastCosts).toBe(plain.state.companies[0]?.lastCosts);
    expect(own?.cash.start).toBe(without?.cash.start);
    expect(own?.cash.end).toBe((without?.cash.end as number) - price);
    // The merger's own cash comes after the report: the report is the year as the buyer played it.
    expect(own?.revenue).toBe(without?.revenue);
  });

  it("an office where the buyer has one already closes", () => {
    // Zipp (seat 1: its HQ in city 1) given a branch in city 3, where the Incumbent has one, and bought by the Incumbent.
    const board = rich();
    const before = withOffices(board, [...board.map.offices, { companyId: ZIPP, cityId: 3, hq: false, openedTurn: 1 }]);
    const merged = closing(agreed(before, NIMBUS, ZIPP));
    expect(closedOf(merged.log)).toMatchObject({ buyerId: NIMBUS, targetId: ZIPP, taken: true, offices: [1] });
    const own = merged.state.map.offices.filter((office) => office.companyId === NIMBUS);
    expect(byPlace(own)).toEqual([
      { companyId: 3, cityId: 1, hq: false, openedTurn: 3 },
      { companyId: 3, cityId: 2, hq: true, openedTurn: 1 },
      { companyId: 3, cityId: 3, hq: false, openedTurn: 1 },
    ]);
    expect(merged.state.map.offices.filter((office) => office.companyId === ZIPP)).toEqual([]);
    expectCounted(merged, "an office closes");
  });

  it("people join up to the last office's size, and the rest join the shared pool", () => {
    const cap = peopleCap(rulesForTurn(BUYOUTS, 2).career);
    // The buyer 10 under the cap and the target at 30, neither hiring: the year closes with those head counts.
    const board = hiringNobody(hiringNobody(patched(patched(rich(), PLAYER, { headcount: cap - 10, headcountAtLastClose: cap - 10 }), NIMBUS, { headcount: 30, headcountAtLastClose: 30 }), PLAYER), NIMBUS);
    const plain = closing(board);
    const merged = closing(agreed(board, PLAYER, NIMBUS));
    const closed = closedOf(merged.log);
    expect(plain.state.companies[0]?.headcount).toBe(cap - 10);
    expect(merged.state.companies[3]?.out?.headcount).toBe(30);
    expect(closed).toMatchObject({ taken: true, people: 10, freed: 20 });
    expect(merged.state.companies[0]?.headcount).toBe(cap);
    expect(merged.state.freedPeople).toBe(plain.state.freedPeople + 20);
    expect(merged.state.companies[0]?.headcountAtLastClose).toBe(cap);
    expectCounted(merged, "people to the cap");

    // A buyer already at the cap takes nobody, and the target's people are all freed.
    const full = hiringNobody(hiringNobody(patched(patched(rich(), PLAYER, { headcount: cap, headcountAtLastClose: cap }), NIMBUS, { headcount: 30, headcountAtLastClose: 30 }), PLAYER), NIMBUS);
    const none = closing(agreed(full, PLAYER, NIMBUS));
    expect(closedOf(none.log)).toMatchObject({ taken: true, people: 0, freed: 30 });
    expect(none.state.companies[0]?.headcount).toBe(cap);
    expect(none.state.freedPeople).toBe(30);
  });

  it("a target in the red brings no cash, and is bought: not bankrupt, not rescued", () => {
    const before = patched(rich(), NIMBUS, { cash: -1_000_000_000 });
    expect(company(before, NIMBUS).career?.rescue).toBeNull();
    const plain = closing(before);
    // Without the deal it would have been rescued, that being its first failure.
    expect(plain.state.companies[NIMBUS]?.career?.rescue).not.toBeNull();
    const merged = closing(agreed(before, PLAYER, NIMBUS));
    const target = merged.state.companies[NIMBUS] as Company;
    expect(target.out?.reason).toBe("acquired");
    expect(target.career?.rescue).toBeNull();
    expect(merged.log.career.companies[NIMBUS]).toMatchObject({ out: "acquired", board: null, career: { rescue: null } });
    expect(closedOf(merged.log)).toMatchObject({ taken: true, cash: 0 });
    // The buyer's cash is as it would be without the deal, less the price.
    const price = buyoutPrice(before, NIMBUS, BUYOUTS);
    expect(merged.state.companies[PLAYER]?.cash).toBe((plain.state.companies[PLAYER]?.cash as number) - price);
    expectCounted(merged, "a target in the red");
  });

  it("the target's teams join up to the buyer's cap, counted with its new branches; the rest disband", () => {
    // Zipp (one office, in city 1) with Dev teams 1, 2 and 3; the player with Dev team 1 and no branch. The player gains one
    // office: the cap is 1 + 1 for the branch = 2, so there is room for one.
    const hq = boardTile(6);
    const valley = boardTile(13);
    const before = withTeams(
      rich(),
      [
        { companyId: PLAYER, number: 1, tile: hq },
        { companyId: ZIPP, number: 1, tile: valley },
        { companyId: ZIPP, number: 2, tile: boardTile(14) },
        { companyId: ZIPP, number: 3, tile: boardTile(15) },
      ],
      BUYOUTS,
    );
    const merged = closing(agreed(before, PLAYER, ZIPP));
    expect(closedOf(merged.log)).toMatchObject({ buyerId: PLAYER, targetId: ZIPP, taken: true, offices: [1], teams: 1 });
    const own = unitsOf(merged.state.map, PLAYER);
    expect(own.map((unit) => unit.number)).toEqual([1, 2]);
    expect(own[1]).toMatchObject({ companyId: PLAYER, number: 2, tile: valley, hiredTurn: 3 });
    expect(own[0]).toMatchObject({ companyId: PLAYER, number: 1, tile: hq });
    expect(unitsOf(merged.state.map, ZIPP)).toEqual([]);
    expect(merged.state.map.units).toHaveLength(2);
    const sorted = [...merged.state.map.units].sort((a: MapUnit, b: MapUnit) => a.companyId - b.companyId || a.number - b.number);
    expect(merged.state.map.units).toEqual(sorted);
    expectCounted(merged, "teams");
  });

  it("a buyer with no room for a team takes none, and a buyer's numbers are its own lowest free ones", () => {
    // The player holds Dev teams 1 and 3; Nimbus (two offices: two branches for the player) has Dev teams 1 and 2.
    const hq = boardTile(6);
    const before = withTeams(
      rich(),
      [
        { companyId: PLAYER, number: 1, tile: hq },
        { companyId: PLAYER, number: 3, tile: boardTile(5) },
        { companyId: NIMBUS, number: 1, tile: boardTile(30) },
        { companyId: NIMBUS, number: 2, tile: boardTile(29) },
      ],
      BUYOUTS,
    );
    const merged = closing(agreed(before, PLAYER, NIMBUS));
    // Two branches gained: the cap is 1 + 2 = 3, the player holds 2, so one more joins, under the lowest free number: 2.
    expect(closedOf(merged.log)).toMatchObject({ offices: [2, 3], teams: 1 });
    const own = unitsOf(merged.state.map, PLAYER);
    expect(own.map((unit) => unit.number)).toEqual([1, 2, 3]);
    expect(own[1]).toMatchObject({ tile: boardTile(30), hiredTurn: 3 });
    expect(unitsOf(merged.state.map, NIMBUS)).toEqual([]);
  });

  it("an overfilled office moves, and pays, as next year closes", () => {
    // The player's three people sit in the garage (4); the Incumbent's come to it.
    const before = rich();
    expect(company(before, PLAYER).career?.office).toBe(0);
    const merged = closing(agreed(before, PLAYER, NIMBUS));
    const joined = closedOf(merged.log).people;
    expect(joined).toBeGreaterThan(4);
    // The merger changes no office of the career's: the buyer is where it was.
    expect(merged.state.companies[PLAYER]?.career?.office).toBe(0);
    expect(merged.log.career.companies[PLAYER]?.career?.office).toBeNull();
    // The year after, it is in too small an office and moves, and pays for it.
    const next = closing(merged.state);
    const move = next.log.career.companies[PLAYER]?.career?.office;
    expect(move).not.toBeNull();
    expect(move?.from).toBe(0);
    expect(move?.bill).toBeGreaterThan(0);
    expect(next.log.career.companies[PLAYER]?.costs.moving).toBe(move?.bill);
    expect(next.state.companies[PLAYER]?.career?.office).toBe(move?.to);
    expectCounted(next, "the year after");
  });

  it("the buyer sees its new branches' reach, and nothing else the target had seen", () => {
    const before0 = rich();
    // The Incumbent has scouted a tile far from every office the player will hold: the far corner of the map.
    const far = boardTile(22, 3);
    const fog = (before0.map.fog[NIMBUS] as Uint8Array).slice();
    fog[far] = 1;
    const before = withFogOf(before0, NIMBUS, fog);
    const player = before.map.fog[PLAYER] as Uint8Array;
    const cityTile = (id: number): number => before.map.cities[id]?.tile as number;
    // Before the merger the player has seen nothing of city 2 (column 30) or of the far tile.
    expect(player[cityTile(2)]).toBe(0);
    expect(player[far]).toBe(0);
    const merged = closing(agreed(before, PLAYER, NIMBUS));
    const after = merged.state.map.fog[PLAYER] as Uint8Array;
    // Its new branches' tiles are in view; the Incumbent's far tile is unexplored to it still.
    expect(after[cityTile(2)]).toBe(2);
    expect(after[cityTile(3)]).toBe(2);
    expect(after[far]).toBe(0);
    // The target's own fog is left where it was.
    expect(merged.state.map.fog[NIMBUS]?.[far]).toBe(1);
  });
});

describe("the bought company's seat", () => {
  it("the seat is refilled two years on, by a newcomer with nothing of the bought company", () => {
    const merged = closing(agreed(rich(), PLAYER, NIMBUS));
    const held = byPlace(merged.state.map.offices.filter((office) => office.companyId === PLAYER));
    expect(held).toHaveLength(3);
    expect(merged.log.career.entrants).toEqual([]);
    // Out in year 2, the seat is taken for year 4: the log of the year after names it.
    const next = closing(merged.state);
    expect(next.log.career.entrants).toEqual([NIMBUS]);
    const newcomer = next.state.companies[NIMBUS] as Company;
    expect(newcomer.out).toBeNull();
    expect(newcomer.users).toBe(0);
    expect(newcomer.career?.rescue).toBeNull();
    expect(sum(next.state.map.tileUsers[NIMBUS] as Uint32Array)).toBe(0);
    expect(unitsOf(next.state.map, NIMBUS)).toEqual([]);
    const offices = next.state.map.offices.filter((office) => office.companyId === NIMBUS);
    expect(offices).toHaveLength(1);
    expect(offices[0]).toMatchObject({ companyId: NIMBUS, hq: true, openedTurn: 4 });
    // What the player took of it is the player's still.
    expect(byPlace(next.state.map.offices.filter((office) => office.companyId === PLAYER))).toEqual(held);
    expectCounted(next, "the seat refilled");
  });
});

describe("a deal that is not taken", () => {
  it("a buyer that goes out the same year takes nothing: the target's users wait on their tiles", () => {
    // (Review Focus 3) Zipp, bankrupt in the year, has a deal for the Incumbent.
    const board = rich();
    const doomedBoard = doomed(board, ZIPP);
    const plain = closing(doomedBoard);
    const merged = closing(agreed(doomedBoard, ZIPP, NIMBUS));
    expect(merged.state.companies[ZIPP]?.out?.reason).toBe("bankrupt");
    expect(merged.state.companies[NIMBUS]?.out?.reason).toBe("acquired");
    // The Incumbent's users wait on their tiles, tile by tile, beside the bankrupt company's.
    const tiles = board.map.tileCarry.length;
    for (let tile = 0; tile < tiles; tile++) {
      expect(merged.state.map.tileCarry[tile], `tile ${tile}`).toBe((plain.state.map.tileCarry[tile] as number) + (plain.state.map.tileUsers[NIMBUS]?.[tile] as number));
      expect(merged.state.map.tileUsers[NIMBUS]?.[tile]).toBe(0);
      expect(merged.state.map.tileUsers[ZIPP]?.[tile]).toBe(0);
    }
    expect(merged.state.map.tileCarry.some((count) => count > 0)).toBe(true);
    expect(merged.state.carryOverUsers).toBe(sum(merged.state.map.tileCarry));
    // Neither holds an office or a team.
    expect(merged.state.map.offices.filter((office) => office.companyId === ZIPP || office.companyId === NIMBUS)).toEqual([]);
    expect(merged.state.map.units.filter((unit) => unit.companyId === ZIPP || unit.companyId === NIMBUS)).toEqual([]);
    // Both head counts join the shared pool, and the bought company's only through its deal.
    const target = merged.state.companies[NIMBUS]?.out;
    const buyer = merged.state.companies[ZIPP]?.out;
    expect(merged.state.freedPeople).toBe((buyer?.headcount as number) + (target?.headcount as number));
    expect(merged.state.freedPeople).toBe(plain.state.freedPeople + (target?.headcount as number));
    expect(merged.log.map.buyouts).toEqual([
      { buyerId: ZIPP, targetId: NIMBUS, price: buyoutPrice(doomedBoard, NIMBUS, BUYOUTS), taken: false, users: 0, people: 0, freed: target?.headcount, cash: 0, offices: [], teams: 0 },
    ]);
    // Nothing moved to anyone else.
    expect(merged.state.companies[PLAYER]?.users).toBe(plain.state.companies[PLAYER]?.users);
    expect(merged.state.companies[PLAYER]?.headcount).toBe(plain.state.companies[PLAYER]?.headcount);
    expectCounted(merged, "a buyer that goes out");
  });

  it("both seats are refilled two years on, by newcomers with nothing of the old companies", () => {
    const doomedBoard = doomed(rich(), ZIPP);
    const merged = closing(agreed(doomedBoard, ZIPP, NIMBUS));
    expect(merged.log.career.entrants).toEqual([]);
    const next = closing(merged.state);
    // Out in turn 2, the seats are taken for turn 4: the second year's log names them.
    expect(next.log.career.entrants).toEqual([ZIPP, NIMBUS]);
    for (const seat of [ZIPP, NIMBUS]) {
      expect(next.state.companies[seat]?.out, `seat ${seat}`).toBeNull();
      expect(next.state.companies[seat]?.users, `seat ${seat}`).toBe(0);
      const offices = next.state.map.offices.filter((office) => office.companyId === seat);
      expect(offices, `seat ${seat}`).toHaveLength(1);
      expect(offices[0]?.hq, `seat ${seat}`).toBe(true);
      expect(unitsOf(next.state.map, seat), `seat ${seat}`).toEqual([]);
      expect(sum(next.state.map.tileUsers[seat] as Uint32Array), `seat ${seat}`).toBe(0);
    }
    expectCounted(next, "newcomers");
  });

  it("a chain: a buyer that is itself bought that year takes nothing", () => {
    // Zipp agreed to buy the Incumbent; then Oakline agreed to buy Zipp. The movers are 0, 1, 2, 3, so the deals are
    // listed in that order, and Zipp, out as bought, takes nothing of the Incumbent's.
    const board = withMapCompany(rich(), OAKLINE, { cash: 20_000_000 });
    expect(board.map.turnOrder).toEqual([0, 1, 2, 3]);
    const before = agreed(agreed(board, ZIPP, NIMBUS), OAKLINE, ZIPP);
    const plain = closing(board);
    const merged = closing(before);
    expect(merged.state.companies[ZIPP]?.out?.reason).toBe("acquired");
    expect(merged.state.companies[NIMBUS]?.out?.reason).toBe("acquired");
    // The log's two entries, in the order accepted: Zipp's, which took nothing, and then Oakline's.
    const [first, second] = merged.log.map.buyouts as [BuyoutClosed, BuyoutClosed];
    expect(merged.log.map.buyouts).toHaveLength(2);
    expect(first).toMatchObject({ buyerId: ZIPP, targetId: NIMBUS, taken: false, users: 0, people: 0, cash: 0, offices: [], teams: 0 });
    expect(first.freed).toBe(merged.state.companies[NIMBUS]?.out?.headcount);
    expect(second).toMatchObject({ buyerId: OAKLINE, targetId: ZIPP, taken: true, offices: [1] });
    // Oakline holds what Zipp held.
    expect(merged.state.companies[OAKLINE]?.users).toBe((plain.state.companies[OAKLINE]?.users as number) + (plain.state.companies[ZIPP]?.users as number));
    expect(merged.state.map.offices.filter((office) => office.companyId === OAKLINE)).toEqual([{ companyId: OAKLINE, cityId: 1, hq: false, openedTurn: 3 }]);
    // Nothing of the Incumbent moved: its users wait on their tiles and its offices closed.
    const tiles = board.map.tileCarry.length;
    for (let tile = 0; tile < tiles; tile++) {
      expect(merged.state.map.tileCarry[tile], `tile ${tile}`).toBe((plain.state.map.tileCarry[tile] as number) + (plain.state.map.tileUsers[NIMBUS]?.[tile] as number));
      expect(merged.state.map.tileUsers[OAKLINE]?.[tile], `tile ${tile}`).toBe((plain.state.map.tileUsers[OAKLINE]?.[tile] as number) + (plain.state.map.tileUsers[ZIPP]?.[tile] as number));
    }
    expect(merged.state.map.offices.filter((office) => office.companyId === NIMBUS)).toEqual([]);
    expect(merged.state.freedPeople).toBe((merged.state.companies[NIMBUS]?.out?.headcount as number) + (second.freed as number));
    expectCounted(merged, "a chain");
  });

  it("a chain in the order the fuzz can make it: the player buys Zipp, which had agreed to buy Oakline", () => {
    // A bought company's bot gives no more orders, but the rules do not stop one that has bid: the first entry is the
    // player's, which takes what Zipp held, and the second is Zipp's, out as bought, which takes nothing.
    const board = withMapCompany(rich(), OAKLINE, { cash: 20_000_000 });
    const merged = closing(agreed(agreed(board, PLAYER, ZIPP), ZIPP, OAKLINE));
    const plain = closing(board);
    const [first, second] = merged.log.map.buyouts as [BuyoutClosed, BuyoutClosed];
    expect(first).toMatchObject({ buyerId: PLAYER, targetId: ZIPP, taken: true });
    expect(second).toMatchObject({ buyerId: ZIPP, targetId: OAKLINE, taken: false, users: 0, people: 0, cash: 0, offices: [], teams: 0 });
    expect(second.freed).toBe(merged.state.companies[OAKLINE]?.out?.headcount);
    expect(merged.state.companies[PLAYER]?.users).toBe((plain.state.companies[PLAYER]?.users as number) + (plain.state.companies[ZIPP]?.users as number));
    expect(merged.state.map.offices.filter((office) => office.companyId === PLAYER).map((office) => office.cityId).sort()).toEqual([0, 1]);
    expect(merged.state.companies[OAKLINE]?.out?.reason).toBe("acquired");
    expectCounted(merged, "a chain, the player last");
  });
});

describe("the year's deals", () => {
  it("two deals in one year, each closed in the order accepted", () => {
    // The player buys Zipp and the Incumbent buys Oakline, which has a branch in the Incumbent's city 3 and one in city 1.
    const board = rich();
    const withBranches = withOffices(board, [
      ...board.map.offices,
      { companyId: OAKLINE, cityId: 3, hq: false, openedTurn: 1 },
      { companyId: OAKLINE, cityId: 1, hq: true, openedTurn: 1 },
    ]);
    const merged = closing(agreed(agreed(withBranches, NIMBUS, OAKLINE), PLAYER, ZIPP));
    // The movers are the player first: its deal is the first entry, whatever the order the books were written in.
    expect(merged.log.map.buyouts?.map((deal) => [deal.buyerId, deal.targetId, deal.taken])).toEqual([
      [PLAYER, ZIPP, true],
      [NIMBUS, OAKLINE, true],
    ]);
    expect(closedOf(merged.log, 0).offices).toEqual([1]);
    expect(closedOf(merged.log, 1).offices).toEqual([1]);
    expect(merged.state.companies[ZIPP]?.out?.reason).toBe("acquired");
    expect(merged.state.companies[OAKLINE]?.out?.reason).toBe("acquired");
    expect(merged.state.map.offices.filter((office) => office.companyId === PLAYER).map((office) => office.cityId).sort()).toEqual([0, 1]);
    expect(merged.state.map.offices.filter((office) => office.companyId === NIMBUS).map((office) => office.cityId).sort()).toEqual([1, 2, 3]);
    expectCounted(merged, "two deals");
  });

  it("one buyer's second deal counts the offices its first one gained", () => {
    // The player buys Zipp (city 1) and then Oakline, which has offices in city 1 and city 3: only city 3 is new.
    const board = rich();
    const withBranches = withOffices(board, [
      ...board.map.offices,
      { companyId: OAKLINE, cityId: 1, hq: false, openedTurn: 1 },
      { companyId: OAKLINE, cityId: 0, hq: true, openedTurn: 1 },
    ]);
    const merged = closing(agreed(agreed(withBranches, PLAYER, ZIPP), PLAYER, OAKLINE));
    expect(merged.log.map.buyouts?.map((deal) => [deal.targetId, deal.offices])).toEqual([
      [ZIPP, [1]],
      [OAKLINE, []],
    ]);
    expect(merged.state.map.offices.filter((office) => office.companyId === PLAYER).map((office) => office.cityId).sort()).toEqual([0, 1]);
  });

  it("a year with no deal has no buyouts key", () => {
    const board = rich();
    expect("buyouts" in closing(board).log.map).toBe(false);
    // A bid the board refused is no deal either.
    const refused = { ...board, map: { ...board.map, books: board.map.books.map((book, id) => (id === PLAYER ? { ...book, events: [{ kind: "buyoutLost", companyId: PLAYER, targetId: ZIPP, price: 1, chance: 0.5 }] } : book)) } };
    expect("buyouts" in closing(refused).log.map).toBe(false);
  });

  it("after every one of these years, users are the tiles' sum for every company and the carry is the tiles' carry", () => {
    const board = rich();
    const doomedBoard = doomed(board, ZIPP);
    const scenarios: [string, MapCareerState][] = [
      ["no deal", board],
      ["the player buys the Incumbent", agreed(board, PLAYER, NIMBUS)],
      ["the player buys Zipp", agreed(board, PLAYER, ZIPP)],
      ["a buyer that goes out", agreed(doomedBoard, ZIPP, NIMBUS)],
      ["a target that goes out beside its buyer", agreed(doomed(board, NIMBUS), PLAYER, NIMBUS)],
    ];
    for (const [name, state] of scenarios) {
      let now = closing(state);
      expectCounted(now, `${name}, year 1`);
      for (let year = 2; year <= 4; year++) {
        now = closing(now.state);
        expectCounted(now, `${name}, year ${year}`);
      }
    }
  });
});
