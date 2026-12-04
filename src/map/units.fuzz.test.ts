// A fuzz of the dev teams' rules, as fuzz.test.ts is of the map's: careers on the design's numbers with dev teams
// switched on, in which every company, before its bot plays its turn, tries a few random actions (hires, walks and
// disbands among them) and takes those the rules allow. After every year the year's invariants must hold, the teams'
// among them. The careers come from unitsFuzzKit.ts, whose draws are seeded, so the run is the same every time.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { peopleCap, rulesForTurn } from "../engine/career";
import { TEAMS_DESIGN } from "./testKit";
import type { MapEvent } from "./types";
import { unitsOf, unitUpkeep, unitWork } from "./units";
import { fuzzedCareer } from "./unitsFuzzKit";
import { resolveYear } from "./year";

const CONFIG: MapCareerConfig = TEAMS_DESIGN;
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

const isHire = (event: MapEvent): boolean => event.kind === "unitHired";

describe("a fuzz of the dev teams' rules", () => {
  it(
    "8 careers with random legal actions, hires, walks and disbands among them, keep every invariant, year after year",
    () => {
      const { moves, cap } = CONFIG.map.units;
      const taken: Record<string, number> = {};
      let withBlock = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = fuzzedCareer(seed, CONFIG);
        for (const [kind, count] of Object.entries(career.taken)) taken[kind] = (taken[kind] ?? 0) + count;
        expect(career.years[career.years.length - 1]?.state.outcome, `seed ${seed}`).not.toBeNull();

        for (const { opening, actions, played, state: after, log } of career.years) {
          const where = `seed ${seed}, year ${opening.turn}`;
          const resolved = resolveYear(opening, actions, seed, CONFIG);
          expect(resolved.state, where).toEqual(after);
          expect(resolved.log, where).toEqual(log);

          // Users are conserved: last year's users and those waiting, with the year's new users, are this year's
          // users and those nobody served.
          const before = sum(opening.companies.map((company) => company.users)) + opening.carryOverUsers;
          const closing = sum(log.career.companies.map((report) => (report === null ? 0 : report.users.end)));
          expect(before + log.career.market.newUsers, where).toBe(closing + log.map.unserved);
          expect(after.carryOverUsers, where).toBe(sum(after.map.tileCarry));

          const people = peopleCap(rulesForTurn(CONFIG, opening.turn).career);
          for (const company of after.companies) {
            expect(sum(after.map.tileUsers[company.id] as Uint32Array), where).toBe(company.users);
            expect(company.headcount, where).toBeLessThanOrEqual(people);
          }
          expect(hasNaN(after.companies), where).toBe(false);
          expect(hasNaN(after.map.units), where).toBe(false);
          expect(hasNaN(log), where).toBe(false);

          // Every team is a company's that is in the game, and stands on ground its company has in view and that is
          // not water, with a whole number of moves from none to the year's.
          for (const unit of after.map.units) {
            const at = `${where}, company ${unit.companyId}'s Dev team ${unit.number}`;
            expect(after.companies[unit.companyId]?.out, at).toBeNull();
            expect((after.map.fog[unit.companyId] as Uint8Array)[unit.tile], at).toBe(2);
            expect(after.map.grid.terrain[unit.tile], at).not.toBe(0);
            expect(Number.isInteger(unit.movesLeft) && unit.movesLeft >= 0 && unit.movesLeft <= moves, at).toBe(true);
            expect(Number.isInteger(unit.number) && unit.number >= 1, at).toBe(true);
          }
          // The list is in order, by company and then by number; a company's numbers are its own, and it holds no
          // more teams than the most the rules ever allow.
          const sorted = after.map.units.slice().sort((a, b) => a.companyId - b.companyId || a.number - b.number);
          expect(after.map.units, where).toEqual(sorted);
          for (const company of after.companies) {
            const own = unitsOf(after.map, company.id);
            expect(new Set(own.map((unit) => unit.number)).size, where).toBe(own.length);
            expect(own.length, where).toBeLessThanOrEqual(cap.max);
            if (company.out !== null) expect(own, where).toEqual([]);
          }

          // The log's block is there exactly in a year in which a team was held as the year ended, or hired.
          const held = played.map.units.length > 0;
          const hired = played.map.books.some((book) => book.events.some(isHire));
          expect("units" in log.map, where).toBe(held || hired);
          const block = log.map.units;
          if (block === undefined) continue;
          withBlock += 1;
          // What it holds is the year's: each company's team work where its teams stood, the upkeep of those it held
          // and the prices it paid; and a report's total is its lines, the teams' among them.
          for (const company of opening.companies) {
            const { id } = company;
            const report = log.career.companies[id];
            const own = unitsOf(played.map, id);
            const prices = sum((log.map.events[id] ?? []).filter(isHire).map((event) => event.cost as number));
            expect(block.hired[id], where).toBe(prices);
            if (report === null || report === undefined) {
              expect([block.work[id], block.upkeep[id], block.hired[id]], where).toEqual([0, 0, 0]);
              continue;
            }
            expect(block.work[id], where).toBe(unitWork(played.map, id, CONFIG));
            expect(block.upkeep[id], where).toBe(own.length * unitUpkeep(played, CONFIG));
            const { costs } = report;
            const lines = costs.salaries + costs.marketing + costs.hiring + costs.poaching + costs.severance + (costs.moving ?? 0);
            const added = (log.map.rent[id] as number) + (log.map.compute[id] as number) + (log.map.orders[id] as number);
            expect(costs.total, where).toBe(lines + added + (block.upkeep[id] as number) + (block.hired[id] as number));
          }
        }
      }
      expect(taken.hireUnit ?? 0).toBeGreaterThan(0);
      expect(taken.moveUnit ?? 0).toBeGreaterThan(0);
      expect(taken.disbandUnit ?? 0).toBeGreaterThan(0);
      // Years with teams were played, so the block's numbers were looked at.
      expect(withBlock).toBeGreaterThan(0);
    },
    60_000,
  );
});
