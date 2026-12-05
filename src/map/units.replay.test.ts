// Replaying careers with dev teams: the fuzzed careers of unitsFuzzKit.ts, whose companies hire, walk and disband
// teams at random, replay from their recorded actions to the same states and logs; and a year stopped in the middle,
// copied as a save would copy it, ends as the whole year did.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { applyAction } from "./actions";
import { replayMapCareer } from "./replay";
import { TEAMS_DESIGN } from "./testKit";
import type { MapAction, MapCareerRecord, MapCareerState } from "./types";
import { fuzzedCareer } from "./unitsFuzzKit";
import type { FuzzedCareer } from "./unitsFuzzKit";
import { endYear, startYear } from "./year";

const CONFIG: MapCareerConfig = TEAMS_DESIGN;
const CAREERS = 8;
const UNIT_KINDS: readonly MapAction["kind"][] = ["hireUnit", "moveUnit", "disbandUnit"];

/** Each seed's fuzzed career, played once for both tests. */
const careers = new Map<number, FuzzedCareer>();
const careerOf = (seed: number): FuzzedCareer => {
  const career = careers.get(seed) ?? fuzzedCareer(seed, CONFIG);
  careers.set(seed, career);
  return career;
};

/** A mover's turn from its recorded actions, ended as `resolveYear` ends it if the record did not. */
const recordedTurn = (state: MapCareerState, id: CompanyId, actions: readonly MapAction[] | null, seed: number): MapCareerState => {
  let now = state;
  for (const action of actions ?? []) now = applyAction(now, id, action, seed, CONFIG).state;
  return now.map.turnOrder[now.map.mover] === id ? applyAction(now, id, { kind: "endTurn" }, seed, CONFIG).state : now;
};

const unitActions = (actions: readonly (readonly MapAction[] | null)[]): number =>
  actions.reduce((count, list) => count + (list ?? []).filter((action) => UNIT_KINDS.includes(action.kind)).length, 0);

describe("replaying a map career with dev teams", () => {
  it(
    "fuzzed careers with teams replay to the same states and logs",
    () => {
      let teamActions = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = careerOf(seed);
        const record: MapCareerRecord = { setup: career.setup, seed, years: career.years.map((year) => year.actions) };
        teamActions += career.years.reduce((count, year) => count + unitActions(year.actions), 0);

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
      // The records hold teams' actions: a replay that dropped them would not pass by chance.
      expect(teamActions).toBeGreaterThan(CAREERS);
    },
    60_000,
  );

  it(
    "a year stopped after any mover, cloned and resumed with the recorded actions, ends identically",
    () => {
      let teamActions = 0;
      let teamsStanding = 0;
      for (let seed = 1; seed <= CAREERS; seed++) {
        const career = careerOf(seed);
        for (const year of [1, 5, 10]) {
          const recorded = career.years[year - 1];
          if (recorded === undefined) throw new Error(`seed ${seed} has no year ${year}`);
          teamActions += unitActions(recorded.actions);
          teamsStanding += recorded.played.map.units.length;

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
      // The years tried hold teams and their actions.
      expect(teamActions).toBeGreaterThan(0);
      expect(teamsStanding).toBeGreaterThan(0);
    },
    60_000,
  );
});
