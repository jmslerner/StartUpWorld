import { describe, expect, it } from "vitest";
import type { Company, CompanyId } from "../engine/types";
import { applyAction, buyoutPrice, endYear, startYear } from "../map";
import type { MapCareerState, MapYearLog } from "../map";
import { BUYOUTS, buyoutBoard, withMapCompany } from "../map/testKit";
import { milestonesOf } from "./careerRecord";
import type { Milestone } from "./careerRecord";
import { mapMilestonesOf } from "./mapMilestones";

const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;

/** The year's last state as the store holds it, the log the year ended with, and the board it left. */
interface Closed {
  readonly before: MapCareerState;
  readonly log: MapYearLog;
  readonly after: MapCareerState;
}

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

/**
 * The state with a deal written as the buyout order leaves it: a `buyoutWon` event in the buyer's book, and the price
 * taken off its cash. No roll is played, so no test here depends on one.
 */
const agreed = (state: MapCareerState, buyerId: CompanyId, targetId: CompanyId): MapCareerState => {
  const price = buyoutPrice(state, targetId, BUYOUTS);
  const event = { kind: "buyoutWon", companyId: buyerId, targetId, price, chance: 0.5 };
  const paid = withMapCompany(state, buyerId, { cash: company(state, buyerId).cash - price });
  return { ...paid, map: { ...paid.map, books: paid.map.books.map((book, id) => (id === buyerId ? { ...book, events: [...book.events, event] } : book)) } };
};

/** Every mover's turn ended, then the year resolved: what the store holds before the year's end, the log and the board after it. */
const closing = (state: MapCareerState): Closed => {
  let before = state.map.open ? state : startYear(state, 1, BUYOUTS).state;
  for (const id of before.map.turnOrder.slice(before.map.mover)) before = applyAction(before, id, { kind: "endTurn" }, 1, BUYOUTS).state;
  const { state: after, log } = endYear(before, 1, BUYOUTS);
  return { before, log, after };
};

/** A player with the cash to buy, and an Incumbent whose cash stays above $0. */
const rich = (): MapCareerState => withMapCompany(withMapCompany(buyoutBoard(), NIMBUS, { cash: 2_000_000 }), PLAYER, { cash: 50_000_000 });

/** A company whose one rescue is spent and whose cash is far below $0, so that it goes bankrupt in the year. */
const doomed = (state: MapCareerState, id: CompanyId): MapCareerState => {
  const career = company(state, id).career as NonNullable<Company["career"]>;
  const patch = { cash: -1_000_000_000, career: { ...career, rescue: { turn: 0, reason: "bankrupt" as const } } };
  const next = withMapCompany(state, id, patch);
  return { ...next, map: { ...next.map, books: next.map.books.map((book, owner) => (owner === id ? { ...book, opened: { ...book.opened, ...patch } } : book)) } };
};

const rivalOuts = (milestones: readonly Milestone[]): Extract<Milestone, { kind: "rivalOut" }>[] =>
  milestones.filter((milestone): milestone is Extract<Milestone, { kind: "rivalOut" }> => milestone.kind === "rivalOut");

/** A milestone without its buyer: what the career's own record would hold. */
const unbought = (milestone: Milestone): Milestone => {
  if (milestone.kind !== "rivalOut") return milestone;
  const rest = { ...milestone };
  delete rest.buyer;
  return rest;
};

describe("the map career's milestones", () => {
  it("a bought rival's milestone names its buyer: a rival by name, the player as you", () => {
    // The player buys Oakline and the Incumbent buys Zipp, in the same year.
    const { before, log, after } = closing(agreed(agreed(rich(), PLAYER, OAKLINE), NIMBUS, ZIPP));
    const milestones = mapMilestonesOf(before, log, after);
    const turn = log.career.turn;
    expect(rivalOuts(milestones)).toEqual([
      { kind: "rivalOut", turn, seat: ZIPP, name: "Zipp", founded: 1, reason: "acquired", buyer: "Nimbus" },
      { kind: "rivalOut", turn, seat: OAKLINE, name: "Oakline", founded: 1, reason: "acquired", buyer: "you" },
    ]);
    // The buyer is named as the board held it before the year closed.
    expect(rivalOuts(milestones)[0]?.buyer).toBe(company(before, NIMBUS).name);
  });

  it("every other milestone is the career's own", () => {
    // A year with a deal: the career's own record, but for the buyer on the one it bought.
    const { before, log, after } = closing(agreed(rich(), NIMBUS, ZIPP));
    const own = milestonesOf(before, log.career, after);
    expect(rivalOuts(own)).toHaveLength(1);
    expect(mapMilestonesOf(before, log, after).map(unbought)).toEqual(own);

    // A year with a deal and a bankrupt rival: the bankrupt one is as the career wrote it, with no key for a buyer.
    const mixed = closing(agreed(doomed(rich(), OAKLINE), NIMBUS, ZIPP));
    const milestones = mapMilestonesOf(mixed.before, mixed.log, mixed.after);
    const bankrupt = rivalOuts(milestones).find((milestone) => milestone.seat === OAKLINE);
    expect(bankrupt).toMatchObject({ reason: "bankrupt", name: "Oakline" });
    expect("buyer" in (bankrupt as object)).toBe(false);
    expect(rivalOuts(milestones).find((milestone) => milestone.seat === ZIPP)).toMatchObject({ reason: "acquired", buyer: "Nimbus" });
    expect(milestones.map(unbought)).toEqual(milestonesOf(mixed.before, mixed.log.career, mixed.after));

    // A year with no deal at all: the career's own, the very same list.
    const plain = closing(rich());
    expect(plain.log.map.buyouts).toBeUndefined();
    expect(mapMilestonesOf(plain.before, plain.log, plain.after)).toEqual(milestonesOf(plain.before, plain.log.career, plain.after));
  });

  it("a deal whose buyer went out still names it", () => {
    // Zipp agreed to buy the Incumbent and then went bankrupt in the year: the deal takes nothing, and the Incumbent is
    // out as bought all the same.
    const { before, log, after } = closing(agreed(doomed(rich(), ZIPP), ZIPP, NIMBUS));
    expect(log.map.buyouts).toMatchObject([{ buyerId: ZIPP, targetId: NIMBUS, taken: false }]);
    const outs = rivalOuts(mapMilestonesOf(before, log, after));
    expect(outs.find((milestone) => milestone.seat === NIMBUS)).toMatchObject({ reason: "acquired", name: "Nimbus", buyer: "Zipp" });
    expect(outs.find((milestone) => milestone.seat === ZIPP)).toMatchObject({ reason: "bankrupt" });
  });

  it("a chain names each seat's own buyer", () => {
    // Zipp agreed to buy the Incumbent; then Oakline agreed to buy Zipp: Zipp is bought by Oakline, the Incumbent by Zipp.
    const board = withMapCompany(rich(), OAKLINE, { cash: 20_000_000 });
    const { before, log, after } = closing(agreed(agreed(board, ZIPP, NIMBUS), OAKLINE, ZIPP));
    const outs = rivalOuts(mapMilestonesOf(before, log, after));
    expect(outs.map((milestone) => [milestone.seat, milestone.buyer])).toEqual([
      [ZIPP, "Oakline"],
      [NIMBUS, "Zipp"],
    ]);
  });
});
