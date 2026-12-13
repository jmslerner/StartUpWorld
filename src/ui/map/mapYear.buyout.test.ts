import { describe, expect, it } from "vitest";
import type { Company, CompanyId } from "../../engine/types";
import { applyAction, buyoutPrice, endYear, startYear } from "../../map";
import type { BuyoutClosed, MapCareerState, MapYearLog } from "../../map";
import { BUYOUTS, boardTile, buyoutBoard, withMapCompany, withTeams } from "../../map/testKit";
import { count, money } from "../format";
import { mapYearView } from "./mapYear";

// Task 11's merger year, on buyoutBoard (src/map/testKit.ts): 1991, the player to move, every company with a closed
// year. Seat 1 is Zipp, 2 Oakline and 3 Nimbus, the Incumbent, whose HQ is in city 2 and whose branch is in city 3.

const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

/** A deal written as the buyout order leaves it: a `buyoutWon` in the buyer's book and the price off its cash. */
const agreed = (state: MapCareerState, buyerId: CompanyId, targetId: CompanyId): MapCareerState => {
  const price = buyoutPrice(state, targetId, BUYOUTS);
  const event = { kind: "buyoutWon", companyId: buyerId, targetId, price, chance: 0.5 };
  const paid = withMapCompany(state, buyerId, { cash: company(state, buyerId).cash - price });
  return { ...paid, map: { ...paid.map, books: paid.map.books.map((book, id) => (id === buyerId ? { ...book, events: [...book.events, event] } : book)) } };
};

/** Every mover's turn ended, and the year resolved: the board the year left and the year's log. */
const closing = (state: MapCareerState): { state: MapCareerState; log: MapYearLog } => {
  let now = state.map.open ? state : startYear(state, 1, BUYOUTS).state;
  for (const id of now.map.turnOrder.slice(now.map.mover)) now = applyAction(now, id, { kind: "endTurn" }, 1, BUYOUTS).state;
  return endYear(now, 1, BUYOUTS);
};

/** A company whose one rescue is spent and whose cash is far below $0, so that it goes bankrupt in the year. */
const doomed = (state: MapCareerState, id: CompanyId): MapCareerState => {
  const patch = { cash: -1_000_000_000, career: { ...(company(state, id).career as NonNullable<Company["career"]>), rescue: { turn: 0, reason: "bankrupt" as const } } };
  const next = withMapCompany(state, id, patch);
  return { ...next, map: { ...next.map, books: next.map.books.map((book, owner) => (owner === id ? { ...book, opened: { ...book.opened, ...patch } } : book)) } };
};

/** A player with the cash to buy, and an Incumbent whose cash stays above $0. */
const rich = (): MapCareerState => withMapCompany(withMapCompany(buyoutBoard(), NIMBUS, { cash: 2_000_000 }), PLAYER, { cash: 50_000_000 });

/** The log with its deals replaced: the view reads nothing else of a deal. */
const logWith = (log: MapYearLog, deals: readonly BuyoutClosed[]): MapYearLog => ({ ...log, map: { ...log.map, buyouts: deals } });

const deal = (patch: Partial<BuyoutClosed>): BuyoutClosed => ({
  buyerId: PLAYER,
  targetId: NIMBUS,
  price: 5_000_000,
  taken: true,
  users: 12_345,
  people: 4,
  freed: 0,
  cash: 0,
  offices: [],
  teams: 0,
  ...patch,
});

describe("the year's report, a buyout", () => {
  it("the year's buyout, the player's: what it took, line by line", () => {
    // The player buys the Incumbent, which has two offices and two dev teams, as the year closes.
    const board = withTeams(rich(), [{ companyId: NIMBUS, number: 1, tile: boardTile(30) }, { companyId: NIMBUS, number: 2, tile: boardTile(29) }], BUYOUTS);
    const { state, log } = closing(agreed(board, PLAYER, NIMBUS));
    const closed = log.map.buyouts?.[0] as BuyoutClosed;
    expect(closed).toMatchObject({ buyerId: PLAYER, targetId: NIMBUS, taken: true, offices: [2, 3], teams: 2 });
    expect(closed.users).toBeGreaterThan(0);
    expect(closed.people).toBeGreaterThan(0);
    expect(closed.cash).toBeGreaterThan(0);

    const city = (id: number): string => state.map.cities[id]?.name as string;
    const lines = mapYearView(state, log).buyouts;
    expect(lines).toEqual([
      `You bought Nimbus for ${money(closed.price)}.`,
      `Its ${count(closed.users)} users are yours, tile by tile.`,
      closed.freed > 0 ? `${closed.people} of its people joined you; ${closed.freed} found no room.` : `${closed.people} of its people joined you.`,
      `You gained 2 branches: ${city(2)}, ${city(3)}.`,
      "2 of its dev teams joined you.",
      `Its cash, ${money(closed.cash)}, is yours.`,
    ]);
    expect(lines?.[0]).toBe(`You bought Nimbus for ${money(buyoutPrice(rich(), NIMBUS, BUYOUTS))}.`);
  });

  it("a line is told only when there is something to say", () => {
    const { state, log } = closing(rich());
    // No office, no team and no cash to take: three lines.
    expect(mapYearView(state, logWith(log, [deal({})])).buyouts).toEqual([
      `You bought ${company(state, NIMBUS).name} for ${money(5_000_000)}.`,
      `Its ${count(12_345)} users are yours, tile by tile.`,
      "4 of its people joined you.",
    ]);
    // People who found no room, one branch, one team, and cash.
    const full = mapYearView(state, logWith(log, [deal({ people: 3, freed: 9, offices: [3], teams: 1, cash: 250_000 })])).buyouts;
    expect(full).toEqual([
      `You bought ${company(state, NIMBUS).name} for ${money(5_000_000)}.`,
      `Its ${count(12_345)} users are yours, tile by tile.`,
      "3 of its people joined you; 9 found no room.",
      `You gained 1 branch: ${state.map.cities[3]?.name}.`,
      "1 of its dev teams joined you.",
      `Its cash, ${money(250_000)}, is yours.`,
    ]);
  });

  it("a rival's buyout is one line", () => {
    // Zipp buys Oakline. Neither is the player's company, and what moved is no business of the player's.
    const { state, log } = closing(agreed(rich(), ZIPP, OAKLINE));
    expect(log.map.buyouts).toHaveLength(1);
    expect(mapYearView(state, log).buyouts).toEqual(["Zipp bought Oakline."]);
    // The player's own year, the same view's other lines, is not touched by a deal it is not a party to.
    const plain = closing(rich());
    expect(mapYearView(state, log).offices).toEqual(mapYearView(plain.state, plain.log).offices);
    // The player's deal and a rival's in the same year: each as it reads, in the order accepted (the player moves first).
    const both = closing(agreed(agreed(rich(), ZIPP, OAKLINE), PLAYER, NIMBUS));
    const lines = mapYearView(both.state, both.log).buyouts as readonly string[];
    expect(lines[0]).toMatch(/^You bought Nimbus for /);
    expect(lines.slice(1).filter((line) => line.includes("bought"))).toEqual(["Zipp bought Oakline."]);
    expect(lines[lines.length - 1]).toBe("Zipp bought Oakline.");
  });

  it("a buyer that went out says so", () => {
    // Zipp agreed to buy the Incumbent and then went bankrupt in the year: the deal took nothing.
    const { state, log } = closing(agreed(doomed(rich(), ZIPP), ZIPP, NIMBUS));
    expect(log.map.buyouts).toMatchObject([{ buyerId: ZIPP, targetId: NIMBUS, taken: false }]);
    expect(mapYearView(state, log).buyouts).toEqual(["Zipp agreed to buy Nimbus, then went out of the game itself. Nimbus is gone too."]);
    // A buyer that was itself bought that year: Zipp agreed to buy Oakline, and was bought by the Incumbent first.
    const chain = closing(agreed(agreed(rich(), ZIPP, OAKLINE), NIMBUS, ZIPP));
    expect(chain.log.map.buyouts).toMatchObject([
      { buyerId: ZIPP, targetId: OAKLINE, taken: false },
      { buyerId: NIMBUS, targetId: ZIPP, taken: true },
    ]);
    expect(mapYearView(chain.state, chain.log).buyouts).toEqual([
      "Zipp agreed to buy Oakline, then went out of the game itself. Oakline is gone too.",
      "Nimbus bought Zipp.",
    ]);
    // The player says "You".
    expect(mapYearView(state, logWith(log, [deal({ taken: false, users: 0, people: 0, freed: 7 })])).buyouts).toEqual([
      `You agreed to buy ${company(state, NIMBUS).name}, then went out of the game itself. ${company(state, NIMBUS).name} is gone too.`,
    ]);
  });

  it("a seat a newcomer has taken is a rival", () => {
    const { state, log } = closing(agreed(rich(), ZIPP, OAKLINE));
    const career = company(state, ZIPP).career as NonNullable<Company["career"]>;
    // Zipp's seat taken by a company founded after the year: the name on the board is not the buyer's.
    const taken = withMapCompany(state, ZIPP, { name: "Newco", career: { ...career, founded: log.career.turn + 1 } });
    expect(mapYearView(taken, log).buyouts).toEqual(["A rival bought Oakline."]);
    // And a target's seat the same.
    const target = withMapCompany(state, OAKLINE, { name: "Newco", career: { ...(company(state, OAKLINE).career as NonNullable<Company["career"]>), founded: log.career.turn + 1 } });
    expect(mapYearView(target, log).buyouts).toEqual(["Zipp bought a rival."]);
    // A company of the same year, still in its seat, is named.
    expect(mapYearView(state, log).buyouts).toEqual(["Zipp bought Oakline."]);
  });

  it("a year with none has no such key", () => {
    const plain = closing(rich());
    expect(plain.log.map.buyouts).toBeUndefined();
    expect("buyouts" in mapYearView(plain.state, plain.log)).toBe(false);
    // An empty list of deals is none, too.
    expect("buyouts" in mapYearView(plain.state, logWith(plain.log, []))).toBe(false);
  });
});
