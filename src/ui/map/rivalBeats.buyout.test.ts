import { describe, expect, it } from "vitest";
import type { CompanyId } from "../../engine/types";
import type { MapCareerState, MapEvent } from "../../map";
import type { RivalBeat } from "../../state/mapStore";
import { money } from "../format";
import { beatLines } from "./rivalBeats";
import { board, cityName, tileAt } from "./testBoard";

// On the board the player has seen city 0 (its home, column 6) and city 3 (column 9), never cities 1 and 2. Seat 1 is
// Zipp, seat 2 Oakline and seat 3 Nimbus, the Incumbent, whose branch is in city 3. Zipp and Oakline have no office.

/** A rival's move as the store keeps it: the lines read only its events and the board after the move. */
const beatOf = (state: MapCareerState, id: number, events: readonly MapEvent[]): RivalBeat => ({
  companyId: id as CompanyId,
  actions: [],
  events,
  state,
});

/** A bid, as the buyout order writes it into the year's events. */
const won = (companyId: number, targetId: number, price: number): MapEvent => ({ kind: "buyoutWon", companyId: companyId as CompanyId, targetId, price, chance: 0.5 });
const lost = (companyId: number, targetId: number, price: number): MapEvent => ({ kind: "buyoutLost", companyId: companyId as CompanyId, targetId, price, chance: 0.5 });
const ended = (companyId: number): MapEvent => ({ kind: "turnEnded", companyId: companyId as CompanyId });

/** The board with a deal written into the buyer's book: the target has agreed to be bought. */
const withDeal = (state: MapCareerState, buyerId: number, targetId: number): MapCareerState => ({
  ...state,
  map: {
    ...state.map,
    books: state.map.books.map((book, id) => (id === buyerId ? { ...book, events: [...book.events, won(buyerId, targetId, 120_000)] } : book)),
  },
});

/** The board with nothing in the player's view and nothing seen: no city is known, no tile is in sight. */
const darkBoard = (): MapCareerState => {
  const state = board();
  const fog = new Uint8Array((state.map.fog[0] as Uint8Array).length);
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

describe("what the player hears of a rival's bid", () => {
  it("a rival's bid is told wherever it happens", () => {
    // Neither Zipp nor Oakline has an office the player has seen; the bid is told, with its price on a yes.
    expect(beatLines(beatOf(board(), 1, [won(1, 2, 120_000)]))).toEqual([`Zipp bid ${money(120_000)} for Oakline, and its board said yes.`]);
    expect(beatLines(beatOf(board(), 1, [lost(1, 2, 120_000)]))).toEqual(["Zipp bid for Oakline, and its board said no."]);
    // Told of a company whose home the player has never seen (the Incumbent's HQ is in city 2), and with nothing in view.
    expect(beatLines(beatOf(board(), 1, [won(1, 3, 5_270_581)]))).toEqual([`Zipp bid ${money(5_270_581)} for Nimbus, and its board said yes.`]);
    expect(beatLines(beatOf(darkBoard(), 3, [won(3, 1, 838_995)]))).toEqual([`Nimbus bid ${money(838_995)} for Zipp, and its board said yes.`]);
    expect(beatLines(beatOf(darkBoard(), 3, [lost(3, 2, 120_000)]))).toEqual(["Nimbus bid for Oakline, and its board said no."]);
    // Never a city's name, which the player may not have seen.
    expect(JSON.stringify(beatLines(beatOf(darkBoard(), 1, [won(1, 3, 1)])))).not.toContain(cityName(2));
  });

  it("a bid is told with the rival's other moves, in the order they were made", () => {
    const events = [{ kind: "raised", companyId: 3 as CompanyId, amount: 250_000 }, won(3, 2, 120_000), { kind: "listed", companyId: 3 as CompanyId }] as const;
    expect(beatLines(beatOf(board(), 3, events))).toEqual(["Nimbus raised $250K.", `Nimbus bid ${money(120_000)} for Oakline, and its board said yes.`, "Nimbus went public."]);
  });

  it("a company that has agreed says so in place of no move", () => {
    // Zipp has agreed to buy the Incumbent: when the Incumbent's turn comes, it gives no orders.
    const state = withDeal(board(), 1, 3);
    expect(beatLines(beatOf(state, 3, [ended(3)]))).toEqual(["Nimbus has agreed to be bought, and gave no orders."]);
    expect(beatLines(beatOf(state, 3, []))).toEqual(["Nimbus has agreed to be bought, and gave no orders."]);
    // The buyer itself has not: it reads as a company with nothing to tell does.
    expect(beatLines(beatOf(state, 1, [ended(1)]))).toEqual(["Zipp made no move you could see."]);
    // A rival that no one has agreed to buy reads as it did.
    expect(beatLines(beatOf(state, 2, [ended(2)]))).toEqual(["Oakline made no move you could see."]);
    expect(beatLines(beatOf(board(), 3, [ended(3)]))).toEqual(["Nimbus made no move you could see."]);
    // A company that has something else to tell tells that, not its sale.
    expect(beatLines(beatOf(state, 3, [{ kind: "raised", companyId: 3 as CompanyId, amount: 250_000 }]))).toEqual(["Nimbus raised $250K."]);
    // The first deal that names it holds: a later bid for the same company is no deal.
    const twice = withDeal(state, 2, 3);
    expect(beatLines(beatOf(twice, 3, []))).toEqual(["Nimbus has agreed to be bought, and gave no orders."]);
  });

  it("a rival's other moves are as they were", () => {
    expect(beatLines(beatOf(board(), 1, [{ kind: "raised", companyId: 1 as CompanyId, amount: 400_000 }, { kind: "listed", companyId: 1 as CompanyId }]))).toEqual(["Zipp raised $400K.", "Zipp went public."]);
    expect(beatLines(beatOf(board(), 3, [{ kind: "officeOpened", companyId: 3 as CompanyId, cityId: 3, cost: 50_000 }]))).toEqual([`Nimbus opened an office in ${cityName(3)}.`]);
    expect(beatLines(beatOf(board(), 3, [{ kind: "campaign", companyId: 3 as CompanyId, cityId: 2, cost: 40_000 }]))).toEqual(["Nimbus made no move you could see."]);
    expect(beatLines(beatOf(board(), 1, [{ kind: "poachWon", companyId: 1 as CompanyId, targetId: 0, chance: 0.5, cost: 1 }]))).toEqual(["Zipp hired one of your people away."]);
    expect(beatLines(beatOf(board(), 1, [{ kind: "poachLost", companyId: 1 as CompanyId, targetId: 2, chance: 0.5, cost: 1 }]))).toEqual(["Zipp made no move you could see."]);
    expect(beatLines(beatOf(board(), 3, [{ kind: "unitMoved", companyId: 3 as CompanyId, unit: 1, from: tileAt(11), to: tileAt(8), moves: 1 }]))).toEqual(["Nimbus moved a dev team into your view."]);
    expect(beatLines(beatOf(board(), 2, []))).toEqual(["Oakline made no move you could see."]);
    for (const line of beatLines(beatOf(board(), 3, [{ kind: "listed", companyId: 3 as CompanyId }]))) expect(line).not.toMatch(/bid|agreed|bought/);
  });
});
