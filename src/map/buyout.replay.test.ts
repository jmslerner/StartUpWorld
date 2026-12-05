// Replaying careers with buyouts: the fuzzed careers of unitsFuzzKit.ts, whose companies bid for every other company
// they may, replay from their recorded actions to the same states and logs (a bid's answer is rolled from the seed, the
// year, the buyer and the target alone, so a replay finds the same one); and a year stopped in the middle, copied as a
// save would copy it, ends as the whole year did.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { applyAction } from "./actions";
import { replayMapCareer } from "./replay";
import { BUYOUTS_DESIGN } from "./testKit";
import type { MapAction, MapCareerRecord, MapCareerState } from "./types";
import { fuzzedCareer } from "./unitsFuzzKit";
import type { FuzzedCareer } from "./unitsFuzzKit";
import { endYear, startYear } from "./year";

const CONFIG: MapCareerConfig = BUYOUTS_DESIGN;
const CAREERS = 8;

/** Each seed's fuzzed career, played once for both tests. */
const careers = new Map<number, FuzzedCareer>();
const careerOf = (seed: number): FuzzedCareer => {
  const career = careers.get(seed) ?? fuzzedCareer(seed, CONFIG, true);
  careers.set(seed, career);
  return career;
};

/** A mover's turn from its recorded actions, ended as `resolveYear` ends it if the record did not. */
const recordedTurn = (state: MapCareerState, id: CompanyId, actions: readonly MapAction[] | null, seed: number): MapCareerState => {
  let now = state;
  for (const action of actions ?? []) now = applyAction(now, id, action, seed, CONFIG).state;
  return now.map.turnOrder[now.map.mover] === id ? applyAction(now, id, { kind: "endTurn" }, seed, CONFIG).state : now;
};

const bidsIn = (actions: readonly (readonly MapAction[] | null)[]): number =>
  actions.reduce((count, list) => count + (list ?? []).filter((action) => action.kind === "buyout").length, 0);

describe("replaying a map career with buyouts", () => {
  it(
    "fuzzed careers with buyouts replay to the same states and logs",
    () => {
      let bids = 0;
      let deals = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = careerOf(seed);
        const record: MapCareerRecord = { setup: career.setup, seed, years: career.years.map((year) => year.actions) };
        bids += career.years.reduce((count, year) => count + bidsIn(year.actions), 0);
        deals += career.years.reduce((count, year) => count + (year.log.map.buyouts?.length ?? 0), 0);

        const replayed = replayMapCareer(record, CONFIG);
        expect(replayed.logs, `seed ${seed}`).toEqual(career.years.map((year) => year.log));
        expect(replayed.state, `seed ${seed}`).toEqual(career.years[career.years.length - 1]?.state);
        expect(replayed.state.outcome, `seed ${seed}`).not.toBeNull();
        // Every year's state too: the record cut short after each of a few years gives that year's state.
        for (const year of [1, 5, 10, 25]) {
          const cut = replayMapCareer({ ...record, years: record.years.slice(0, year) }, CONFIG);
          expect(cut.state, `seed ${seed}, after ${year} years`).toEqual(career.years[year - 1]?.state);
        }
      }
      // The records hold bids and the careers closed deals: a replay that dropped them would not pass by chance.
      expect(bids).toBeGreaterThan(CAREERS);
      expect(deals).toBeGreaterThan(0);
    },
    60_000,
  );

  it(
    "a year stopped after any mover, cloned and resumed with the recorded actions, ends identically",
    () => {
      let bids = 0;
      let dealYears = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = careerOf(seed);
        // Years 2, 5 and 10 and the year of the career's first accepted bid.
        const firstDeal = career.years.findIndex((year) => year.log.map.buyouts !== undefined) + 1;
        const years = [...new Set([2, 5, 10, ...(firstDeal > 0 ? [firstDeal] : [])])];
        for (const year of years) {
          const recorded = career.years[year - 1];
          if (recorded === undefined) throw new Error(`seed ${seed} has no year ${year}`);
          bids += bidsIn(recorded.actions);
          if (recorded.log.map.buyouts !== undefined) dealYears += 1;

          const opened = startYear(recorded.opening, seed, CONFIG).state;
          const movers = opened.map.turnOrder;
          for (let stop = 1; stop <= movers.length; stop++) {
            const where = `seed ${seed}, year ${year}, stopped after ${stop} of ${movers.length}`;
            let now = opened;
            for (const id of movers.slice(0, stop)) now = recordedTurn(now, id, recorded.actions[id] ?? null, seed);
            now = structuredClone(now);
            for (const id of movers.slice(stop)) now = recordedTurn(now, id, recorded.actions[id] ?? null, seed);
            const resumed = endYear(now, seed, CONFIG);
            expect(resumed.state, where).toEqual(recorded.state);
            expect(resumed.log, where).toEqual(recorded.log);
          }
        }
      }
      // The years tried hold bids, and some of them a deal.
      expect(bids).toBeGreaterThan(0);
      expect(dealYears).toBeGreaterThan(0);
    },
    60_000,
  );
});
