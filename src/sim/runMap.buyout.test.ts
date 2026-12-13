// The bids and buyouts of a simulated map career (docs/map-career-rules.md, ruling 50 and "How the simulator measures the
// targets"): counted from the year logs, the buyouts closed with the year, the buyer's style and the users it took.
// Careers with buyouts are played on BUYOUTS_DESIGN: never on MAP_CAREER, whose numbers the tuning moves.

import { describe, expect, it } from "vitest";
import { yearOf } from "../engine/career";
import type { Controller } from "../engine/types";
import { BUYOUTS_DESIGN, TEAMS_DESIGN, withMap } from "../map/testKit";
import { buyPilot } from "./mapPilots";
import { playMapCareer, runMapCareer } from "./runMap";

const config = BUYOUTS_DESIGN;

/** What a career's own logs say, worked out here from the played career: every bid, and each buyout closed and taken. */
const expected = (played: ReturnType<typeof playMapCareer>): { bids: number; buyouts: { year: number; buyer: Controller; users: number }[] } => {
  const bids = played.logs.flatMap((log) => log.map.events.flat()).filter((event) => event.kind === "buyoutWon" || event.kind === "buyoutLost").length;
  const buyouts = played.years.flatMap(({ opening, log }) =>
    (log.map.buyouts ?? [])
      .filter((deal) => deal.taken)
      .map((deal) => ({ year: yearOf(opening.turn, config.career), buyer: opening.companies[deal.buyerId]?.controller as Controller, users: deal.users })),
  );
  return { bids, buyouts };
};

describe("the map career's simulator, with buyouts", () => {
  it("it counts the bids and records each buyout closed", () => {
    let withBuyout = 0;
    let withRefusal = 0;
    let closed = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const career = runMapCareer(seed, config);
      const played = playMapCareer(seed, config);
      const { bids, buyouts } = expected(played);
      expect(career.map.bids, `seed ${seed}`).toBe(bids);
      expect(career.map.buyouts, `seed ${seed}`).toEqual(buyouts);
      // A bid that lost is a bid and no buyout: the count is of both, and never under the buyouts closed.
      expect(bids, `seed ${seed}`).toBeGreaterThanOrEqual(buyouts.length);
      if (buyouts.length > 0) withBuyout++;
      if (bids > buyouts.length) withRefusal++;
      closed += buyouts.length;
      for (const buyout of buyouts) {
        expect(buyout.users).toBeGreaterThanOrEqual(0);
        expect(buyout.year).toBeGreaterThanOrEqual(config.career.firstYear);
        // The one style that buys, in these careers.
        expect(buyout.buyer).toBe("incumbent");
      }
    }
    // Careers where one closes, and one where a bid was refused, so that neither count is 0 by chance.
    expect(withBuyout).toBeGreaterThan(0);
    expect(withRefusal).toBeGreaterThan(0);
    expect(closed).toBeGreaterThan(0);
  }, 120_000);

  it("a pilot's bids are counted too, and a deal whose buyer went out as the year closed is no buyout", () => {
    let pilot = 0;
    let untaken = 0;
    // Seeds 4 and 5 hold a deal that was agreed and not carried out: the buyer was itself bought, or went out, that year.
    for (const seed of [1, 4, 5]) {
      const career = runMapCareer(seed, config, buyPilot);
      const played = playMapCareer(seed, config, buyPilot);
      const { bids, buyouts } = expected(played);
      expect(career.map.bids, `seed ${seed}`).toBe(bids);
      expect(career.map.buyouts, `seed ${seed}`).toEqual(buyouts);
      const deals = played.logs.flatMap((log) => log.map.buyouts ?? []);
      expect(buyouts.length, `seed ${seed}`).toBe(deals.filter((deal) => deal.taken).length);
      untaken += deals.filter((deal) => !deal.taken).length;
      pilot += buyouts.length;
    }
    expect(pilot).toBeGreaterThan(0);
    expect(untaken).toBeGreaterThan(0);
  }, 120_000);

  it("with the switch off, none", () => {
    const off = withMap({ buyout: { perYear: 0 } }, BUYOUTS_DESIGN);
    for (const [name, where] of [["TEAMS_DESIGN", TEAMS_DESIGN], ["BUYOUTS_DESIGN with the switch off", off]] as const) {
      for (const seed of [1, 2]) {
        const career = runMapCareer(seed, where);
        // The facts are there in every career the simulator plays, and read 0 and none.
        expect(career.map.bids, `${name}, seed ${seed}`).toBe(0);
        expect(career.map.buyouts, `${name}, seed ${seed}`).toEqual([]);
      }
    }
  }, 120_000);
});
