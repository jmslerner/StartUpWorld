import { describe, expect, it } from "vitest";
import { takeBaselineTurn, takeRivalTurn } from "../ai/map/takeTurn";
import { newGameSetup } from "../ai/names";
import type { MapCareerConfig } from "../config";
import { MAP_CAREER_DESIGN } from "../config.design";
import { isCpuKind } from "../engine/career";
import type { Company, CompanyId } from "../engine/types";
import { playMapCareer } from "../sim/runMap";
import { replayMapCareer } from "./replay";
import { createMapCareer } from "./setup";
import type { MapAction, MapCareerRecord, MapCareerState } from "./types";
import { endYear, resolveYear, startYear } from "./year";

const CONFIG: MapCareerConfig = MAP_CAREER_DESIGN;

/** The turn of the company whose move it is, by the bot its seat calls for. */
const botTurn = (state: MapCareerState, id: CompanyId, seed: number) =>
  isCpuKind((state.companies[id] as Company).controller) ? takeRivalTurn(state, id, seed, CONFIG) : takeBaselineTurn(state, id, seed, CONFIG);

/** A year stepped by hand: opened, each mover's bot turn in order, ended; with each company's actions. */
const steppedYear = (state: MapCareerState, seed: number) => {
  let now = startYear(state, seed, CONFIG).state;
  const actions: (readonly MapAction[] | null)[] = state.companies.map(() => null);
  for (const id of now.map.turnOrder) {
    const turn = botTurn(now, id, seed);
    actions[id] = turn.actions;
    now = turn.state;
  }
  return { ...endYear(now, seed, CONFIG), actions };
};

/** The state as the given year opens (year 1 is the first), replayed from the record. */
const openingOf = (record: MapCareerRecord, year: number): MapCareerState =>
  replayMapCareer({ ...record, years: record.years.slice(0, year - 1) }, CONFIG).state;

describe("replaying a map career", () => {
  it(
    "200 careers played by the bots replay from their records to identical states and logs",
    () => {
      for (let seed = 1; seed <= 200; seed++) {
        const played = playMapCareer(seed, CONFIG);
        const replayed = replayMapCareer(played.record, CONFIG);
        expect(played.state.outcome).not.toBeNull();
        expect(replayed.state).toEqual(played.state);
        expect(replayed.logs).toEqual(played.logs);

        if (seed === 1) {
          // The comparison looks inside typed arrays: one user moved on one tile is a different state.
          const changed = structuredClone(replayed.state);
          const users = changed.map.tileUsers[0] as Uint32Array;
          users[0] = (users[0] as number) + 1;
          expect(changed).not.toEqual(played.state);
        }
      }
    },
    120_000,
  );

  it(
    "resolveYear gives the same year as stepping through it",
    () => {
      for (let seed = 1; seed <= 5; seed++) {
        let state = createMapCareer(newGameSetup(seed, "Baseline", "baseline"), seed, CONFIG);
        while (state.outcome === null) {
          const stepped = steppedYear(state, seed);
          const resolved = resolveYear(state, stepped.actions, seed, CONFIG);
          expect(resolved.state).toEqual(stepped.state);
          expect(resolved.log).toEqual(stepped.log);
          state = stepped.state;
        }
      }
    },
    60_000,
  );

  it(
    "a year stopped after any mover and resumed ends identically",
    () => {
      for (let seed = 1; seed <= 5; seed++) {
        const { record } = playMapCareer(seed, CONFIG);
        for (const year of [1, 10, 30]) {
          expect(record.years.length).toBeGreaterThanOrEqual(year);
          const opening = openingOf(record, year);
          const whole = steppedYear(opening, seed);
          const opened = startYear(opening, seed, CONFIG).state;
          const movers = opened.map.turnOrder;
          for (let stop = 1; stop <= movers.length; stop++) {
            let now = opened;
            for (const id of movers.slice(0, stop)) now = botTurn(now, id, seed).state;
            now = structuredClone(now);
            for (const id of movers.slice(stop)) now = takeRivalTurn(now, id, seed, CONFIG).state;
            const resumed = endYear(now, seed, CONFIG);
            expect(resumed.state).toEqual(whole.state);
            expect(resumed.log).toEqual(whole.log);
          }
        }
      }
    },
    60_000,
  );

  it("a replay stops where the game ended, even if more years follow", () => {
    const played = playMapCareer(1, CONFIG);
    const last = played.record.years[played.record.years.length - 1] as readonly (readonly MapAction[] | null)[];
    const longer: MapCareerRecord = { ...played.record, years: [...played.record.years, last, last.map(() => null)] };
    const replayed = replayMapCareer(longer, CONFIG);
    expect(replayed.logs).toHaveLength(played.logs.length);
    expect(replayed.state).toEqual(played.state);
    expect(replayed.logs).toEqual(played.logs);
  }, 60_000);
});
