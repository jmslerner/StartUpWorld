// A fuzz of the buyouts (docs/map-career-rules.md, B11 and rulings 45 to 52), as units.fuzz.test.ts is of the teams'
// rules: careers on the design's numbers with buyouts switched on, in which every company, before its bot plays its
// turn, tries a few random actions and then a bid for every other company, and takes those the rules allow
// (unitsFuzzKit.ts, whose draws are seeded, so the run is the same every time). After every year the year's
// invariants must hold, the merger's among them.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { pendingBuyouts } from "./buyout";
import { BUYOUTS_DESIGN } from "./testKit";
import type { MapCareerState, MapEvent } from "./types";
import { fuzzedCareer } from "./unitsFuzzKit";
import { resolveYear } from "./year";

const CONFIG: MapCareerConfig = BUYOUTS_DESIGN;
const CAREERS = 8;

const sum = (values: ArrayLike<number>): number => {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i] as number;
  return total;
};

/** Whether any number in the value, its typed arrays included, is NaN. */
const hasNaN = (value: unknown): boolean => {
  if (typeof value === "number") return Number.isNaN(value);
  if (ArrayBuffer.isView(value)) return Array.from(value as unknown as ArrayLike<number>).some(Number.isNaN);
  if (Array.isArray(value)) return value.some(hasNaN);
  if (typeof value === "object" && value !== null) return Object.values(value).some(hasNaN);
  return false;
};

const bidsOf = (state: MapCareerState, kind: string): MapEvent[] => state.map.books.flatMap((book) => book.events.filter((event) => event.kind === kind));

describe("a fuzz of the buyouts", () => {
  it(
    "8 careers in which every company bids for every other it may, keep every invariant, year after year",
    () => {
      let accepted = 0;
      let refused = 0;
      let taken = 0;
      let notTaken = 0;
      let teams = 0;
      let gained = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = fuzzedCareer(seed, CONFIG, true);
        expect(career.years[career.years.length - 1]?.state.outcome, `seed ${seed}`).not.toBeNull();

        for (const { opening, actions, played, state: after, log } of career.years) {
          const where = `seed ${seed}, year ${opening.turn}`;
          // The year from its opening, in one go, is the year stepped.
          const resolved = resolveYear(opening, actions, seed, CONFIG);
          expect(resolved.state, where).toEqual(after);
          expect(resolved.log, where).toEqual(log);

          // The pool is new users, those churned and those waiting: all of it is won or unserved.
          const { newUsers, churned, carriedIn } = log.career.market;
          const won = sum(log.career.companies.map((report) => report?.users.won ?? 0));
          expect(newUsers + churned + carriedIn, where).toBe(won + log.map.unserved);

          // Users are the tiles' sum, and the carry is the tiles' carry (ruling 9).
          for (const company of after.companies) expect(sum(after.map.tileUsers[company.id] as Uint32Array), `${where}, company ${company.id}`).toBe(company.users);
          expect(after.carryOverUsers, where).toBe(sum(after.map.tileCarry));

          // A company that is out holds no office, no team and no user, and nobody.
          for (const company of after.companies) {
            if (company.out === null) continue;
            const at = `${where}, company ${company.id}`;
            expect(after.map.offices.filter((office) => office.companyId === company.id), at).toEqual([]);
            expect(after.map.units.filter((unit) => unit.companyId === company.id), at).toEqual([]);
            expect(sum(after.map.tileUsers[company.id] as Uint32Array), at).toBe(0);
            expect([company.users, company.headcount], at).toEqual([0, 0]);
          }

          // The deals of the year are the year's books' as the turns ended them, in that order, each of a buyer that was in the game
          // as the year opened and a target that was.
          const deals = log.map.buyouts ?? [];
          expect(deals.map(({ buyerId, targetId, price }) => ({ buyerId, targetId, price })), where).toEqual(pendingBuyouts(played.map));
          expect("buyouts" in log.map, where).toBe(deals.length > 0);
          expect(deals.length, where).toBe(bidsOf(played, "buyoutWon").length);
          for (const deal of deals) {
            const at = `${where}, ${deal.buyerId} buys ${deal.targetId}`;
            expect(opening.companies[deal.buyerId]?.out, at).toBeNull();
            expect(opening.companies[deal.targetId]?.out, at).toBeNull();
            const gone = after.companies[deal.targetId]?.out;
            expect(gone?.reason, at).toBe("acquired");
            // A taken deal moves the target's users, and its people up to the cap with the rest freed; one not taken moves nothing.
            if (deal.taken) {
              taken += 1;
              teams += deal.teams;
              gained += deal.offices.length;
              expect(after.companies[deal.buyerId]?.out, at).toBeNull();
              expect(deal.users, at).toBe(gone?.users);
              expect(deal.people + deal.freed, at).toBe(gone?.headcount);
            } else {
              notTaken += 1;
              expect(after.companies[deal.buyerId]?.out, at).not.toBeNull();
              expect([deal.users, deal.people, deal.cash, deal.offices, deal.teams], at).toEqual([0, 0, 0, [], 0]);
              expect(deal.freed, at).toBe(gone?.headcount);
            }
            expect(deal.offices, at).toEqual([...deal.offices].sort((a, b) => a - b));
            expect(deal.people >= 0 && deal.freed >= 0 && deal.cash >= 0, at).toBe(true);
          }

          // Last year's valuations: one number of 0 or more for each company, and none for one that is out.
          expect(after.map.lastValuation, where).toHaveLength(4);
          for (const [id, value] of after.map.lastValuation.entries()) {
            expect(Number.isFinite(value) && value >= 0, `${where}, company ${id}`).toBe(true);
            if (after.companies[id]?.out !== null) expect(value, `${where}, company ${id}`).toBe(0);
          }
          expect(hasNaN(after.companies), where).toBe(false);
          expect(hasNaN(after.map.lastValuation), where).toBe(false);
          expect(hasNaN(log), where).toBe(false);
          // The player's company is never bought.
          expect(after.companies[0]?.out?.reason, where).not.toBe("acquired");
          accepted += bidsOf(played, "buyoutWon").length;
          refused += bidsOf(played, "buyoutLost").length;
        }
      }
      // Over all the careers a bid is accepted and one is refused, a deal is taken and one is not: a count that was always 0 would pass by chance.
      expect(accepted).toBeGreaterThan(0);
      expect(refused).toBeGreaterThan(0);
      expect(taken).toBeGreaterThan(0);
      expect(notTaken).toBeGreaterThan(0);
      // Offices and dev teams changed hands.
      expect(gained).toBeGreaterThan(0);
      expect(teams).toBeGreaterThan(0);
    },
    60_000,
  );
});
