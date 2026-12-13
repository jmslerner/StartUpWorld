// A fuzz of the ground (docs/map-career-rules.md, rulings 41 to 43), as units.fuzz.test.ts is of the teams' rules:
// careers on the design's numbers with dev teams on, in which every company tries a few random actions before its bot
// plays its turn (unitsFuzzKit.ts, whose draws are seeded, so the run is the same every time). With the ground off the
// market is the offices' alone, year after year; with it on, users are conserved and counted tile by tile.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { presenceOf } from "./reach";
import { groundOf } from "./ground";
import { replayMapCareer } from "./replay";
import { GROUND_DESIGN, withMap } from "./testKit";
import type { MapCareerRecord } from "./types";
import { unitsOf } from "./units";
import { fuzzedCareer } from "./unitsFuzzKit";
import type { FuzzedCareer } from "./unitsFuzzKit";
import { resolveYear } from "./year";

const CAREERS = 8;
/** The config of TEAMS_DESIGN again, by the two numbers that switch the ground off: not TEAMS_DESIGN itself, so that
 *  comparing its careers with that config's would compare the same code with itself and prove nothing. */
const OFF: MapCareerConfig = withMap({ reach: { teamPresence: 0 }, cpu: { teamGround: 0 } }, GROUND_DESIGN);
const ON: MapCareerConfig = GROUND_DESIGN;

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

/** Each seed's fuzzed career with the ground on, played once for the tests that read it. */
const played = new Map<number, FuzzedCareer>();
const careerOf = (seed: number): FuzzedCareer => {
  const career = played.get(seed) ?? fuzzedCareer(seed, ON);
  played.set(seed, career);
  return career;
};

describe("a fuzz of the ground", () => {
  it(
    "with the ground off, the market is the offices' alone, year after year",
    () => {
      let withBlock = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = fuzzedCareer(seed, OFF);
        expect(career.years[career.years.length - 1]?.state.outcome, `seed ${seed}`).not.toBeNull();
        for (const { opening, played: board, log } of career.years) {
          const where = `seed ${seed}, year ${opening.turn}`;
          for (const { id } of board.companies) {
            const ground = groundOf(board.map, id, OFF).presence;
            const offices = presenceOf(board.map, id, OFF);
            expect(ground.length, where).toBe(offices.length);
            for (let tile = 0; tile < offices.length; tile++) {
              if (!Object.is(ground[tile], offices[tile])) expect.fail(`${where}, company ${id}, tile ${tile}: ${ground[tile]} against ${offices[tile]}`);
            }
          }
          expect("won" in (log.map.units ?? {}), where).toBe(false);
          if (log.map.units !== undefined) {
            withBlock += 1;
            expect(Object.keys(log.map.units), where).toEqual(["work", "upkeep", "hired"]);
          }
        }
      }
      // Years with teams were played, so the block's keys were looked at.
      expect(withBlock).toBeGreaterThan(0);
    },
    60_000,
  );

  it(
    "with the ground on: users conserved, users equal the tiles' sum, nothing is NaN",
    () => {
      let wonByTeams = 0;
      let withBlock = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = careerOf(seed);
        expect(career.years[career.years.length - 1]?.state.outcome, `seed ${seed}`).not.toBeNull();
        for (const { opening, played: board, state: after, log } of career.years) {
          const where = `seed ${seed}, year ${opening.turn}`;
          // The pool is new users, those churned and those waiting: all of it is won or unserved.
          const { newUsers, churned, carriedIn } = log.career.market;
          const won = sum(log.career.companies.map((report) => report?.users.won ?? 0));
          expect(newUsers + churned + carriedIn, where).toBe(won + log.map.unserved);
          for (const company of after.companies) expect(sum(after.map.tileUsers[company.id] as Uint32Array), where).toBe(company.users);
          expect(hasNaN(after.companies), where).toBe(false);
          expect(hasNaN(log), where).toBe(false);

          const block = log.map.units;
          if (block === undefined) continue;
          withBlock += 1;
          // With the ground on the block counts what the teams won, for every company.
          const counts = block.won;
          expect(counts, where).toBeDefined();
          expect(counts?.length, where).toBe(board.companies.length);
          for (const { id } of board.companies) {
            const teamWon = counts?.[id] as number;
            const gained = log.career.companies[id]?.users.won ?? 0;
            expect(Number.isInteger(teamWon) && teamWon >= 0, `${where}, company ${id}`).toBe(true);
            // A team wins some of the users its company won, never more; and a company with no team as the year closed won none that way.
            expect(teamWon, `${where}, company ${id}`).toBeLessThanOrEqual(gained);
            if (unitsOf(board.map, id).length === 0) expect(teamWon, `${where}, company ${id}`).toBe(0);
            wonByTeams += teamWon;
          }
        }
      }
      expect(withBlock).toBeGreaterThan(0);
      // Over all the careers the teams won users: a count that was always 0 would pass by chance.
      expect(wonByTeams).toBeGreaterThan(0);
    },
    60_000,
  );

  it(
    "careers with the ground on replay from their records",
    () => {
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = careerOf(seed);
        const record: MapCareerRecord = { setup: career.setup, seed, years: career.years.map((year) => year.actions) };
        const replayed = replayMapCareer(record, ON);
        expect(replayed.logs, `seed ${seed}`).toEqual(career.years.map((year) => year.log));
        expect(replayed.state, `seed ${seed}`).toEqual(career.years[career.years.length - 1]?.state);
        // The record cut short after a few years gives that year's state.
        for (const year of [1, 5, 10]) {
          if (career.years.length < year) continue;
          const cut = replayMapCareer({ ...record, years: record.years.slice(0, year) }, ON);
          expect(cut.state, `seed ${seed}, after ${year} years`).toEqual(career.years[year - 1]?.state);
        }
      }
    },
    60_000,
  );

  it(
    "resolveYear from a year's opening equals the stepped year",
    () => {
      let compared = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = careerOf(seed);
        for (const year of [1, 5, 10]) {
          const stepped = career.years[year - 1];
          if (stepped === undefined) continue;
          const where = `seed ${seed}, year ${year}`;
          const resolved = resolveYear(stepped.opening, stepped.actions, seed, ON);
          expect(resolved.state, where).toEqual(stepped.state);
          expect(resolved.log, where).toEqual(stepped.log);
          compared += 1;
        }
      }
      expect(compared).toBeGreaterThan(CAREERS);
    },
    60_000,
  );
});
