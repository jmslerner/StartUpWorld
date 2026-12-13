// The map career's save at version 4, the first with buyouts (docs/map-career-rules.md, ruling 51): last year's valuations
// in the map's state, which a save from before them lacks and is given from its own last report; the shape check that
// holds them; a bought rival's exit in the record; and a save in which the player was bought, which is refused.

import { describe, expect, it } from "vitest";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER } from "../config";
import { CAREER_PITCHES } from "../engine/cast";
import { defaultPlan } from "../engine/plan";
import type { Company, CompanyReport } from "../engine/types";
import { buyoutPrice } from "../map/buyout";
import { homeChoiceOf } from "../map/home";
import { createMapCareer } from "../map/setup";
import { BUYOUTS, buyoutBoard, playYear, withMapCompany } from "../map/testKit";
import type { MapCareerState, MapYearLog } from "../map";
import { applyAction } from "../map/actions";
import { endYear } from "../map/year";
import { FOUR_SEATS } from "../engine/testKit";
import type { CareerRecord } from "./careerRecord";
import { MAP_SAVE_VERSION, memorySaveStore, parseMapSave } from "./mapSave";
import type { MapSave } from "./mapSave";

const setup = newGameSetup(1, "Check Co", "human", CAREER_PITCHES);

/** The first year of seed 1 played on the game's numbers: the state it closes with and its report. */
const firstYear = (() => {
  let cached: { state: MapCareerState; log: MapYearLog } | null = null;
  return (): { state: MapCareerState; log: MapYearLog } => {
    cached ??= playYear(createMapCareer(setup, 1, MAP_CAREER), {}, 1, MAP_CAREER);
    return cached;
  };
})();

/** A save of a state and the report of the year that closed it, as this build writes one. */
const saveOf = (state: MapCareerState, lastLog: MapYearLog | null, milestones: CareerRecord = []): MapSave => ({
  version: MAP_SAVE_VERSION,
  setup,
  seed: 1,
  home: homeChoiceOf(setup, 1, MAP_CAREER).generated,
  actions: [[]],
  state,
  draft: defaultPlan(state.companies[0] as Company),
  lastLog,
  reportOpen: false,
  milestones,
});

/** The save as the build before buyouts wrote it: version 3, the map without its last valuations. */
const asVersion3 = (save: MapSave): unknown => {
  const { lastValuation, ...before } = save.state.map;
  expect(lastValuation).toHaveLength(4);
  return { ...save, version: 3, state: { ...save.state, map: before } };
};

/** The save with the report's company in a seat replaced. */
const withReport = (save: MapSave, seat: number, report: unknown): MapSave => {
  const log = save.lastLog as MapYearLog;
  return { ...save, lastLog: { ...log, career: { ...log.career, companies: log.career.companies.map((each, id) => (id === seat ? report : each)) } } } as MapSave;
};

const valuationsOf = (log: MapYearLog): number[] => log.career.companies.map((report) => (report as CompanyReport).valuation);

describe("the map career's save, with buyouts", () => {
  it("a version 3 save is migrated: last year's valuations from its last report, this build's version, the rest as it was", () => {
    const { state, log } = firstYear();
    expect(MAP_SAVE_VERSION).toBe(4);
    const save = saveOf(state, log);
    const old = asVersion3(save);
    // The valuations the year closed at are the report's, for companies that closed it.
    expect(state.map.lastValuation).toEqual(valuationsOf(log));
    expect(state.map.lastValuation.some((value) => value > 0)).toBe(true);
    const parsed = parseMapSave(old);
    expect(parsed?.version).toBe(4);
    expect(parsed?.state.map.lastValuation).toEqual(state.map.lastValuation);
    expect(parsed).toEqual(save);
  });

  it("a version 1 save is migrated twice over: no team, the valuations, this build's version", () => {
    const { state, log } = firstYear();
    const save = saveOf(state, log);
    const { units, lastValuation, ...before } = save.state.map;
    expect(units).toEqual([]);
    expect(lastValuation).toHaveLength(4);
    const parsed = parseMapSave({ ...save, version: 1, state: { ...save.state, map: before } });
    expect(parsed?.version).toBe(4);
    expect(parsed?.state.map.units).toEqual([]);
    expect(parsed?.state.map.lastValuation).toEqual(valuationsOf(log));
    expect(parsed).toEqual(save);
  });

  it("a migration leaves the record it read as it was", async () => {
    const { state, log } = firstYear();
    const save = saveOf(state, log);
    const store = memorySaveStore();
    await store.write(asVersion3(save) as MapSave);
    const old = (await store.read()) as { version: number; state: { map: Record<string, unknown> } };
    expect(parseMapSave(old)).toEqual(save);
    expect(old.version).toBe(3);
    expect("lastValuation" in old.state.map).toBe(false);
  });

  it("with no report, the valuations are 0", () => {
    const { state } = firstYear();
    const none = saveOf(state, null);
    const parsed = parseMapSave(asVersion3({ ...none, state: { ...none.state, map: { ...none.state.map, lastValuation: [1, 2, 3, 4] } } }));
    expect(parsed?.lastLog).toBeNull();
    expect(parsed?.state.map.lastValuation).toEqual([0, 0, 0, 0]);
    // A report that cannot be shown is dropped, and counts for nothing either.
    const broken = { ...(asVersion3(none) as Record<string, unknown>), lastLog: { career: "not a log", map: {} } };
    const loaded = parseMapSave(broken);
    expect(loaded?.lastLog).toBeNull();
    expect(loaded?.state.map.lastValuation).toEqual([0, 0, 0, 0]);
  });

  it("a seat that was out, a newcomer's, or has no report as the year closed reads 0", () => {
    const { state, log } = firstYear();
    const save = saveOf(state, log);
    const real = valuationsOf(log);
    // A seat with a valuation to lose.
    const target = real.findIndex((value, seat) => seat > 0 && value > 0);
    expect(target).toBeGreaterThan(0);
    const zeroed = (changed: unknown): number[] => {
      const parsed = parseMapSave(asVersion3(changed as MapSave));
      expect(parsed, "the save loads").not.toBeNull();
      return parsed?.state.map.lastValuation as number[];
    };
    const expected = real.map((value, seat) => (seat === target ? 0 : value));
    // The report says the company went out.
    expect(zeroed(withReport(save, target, { ...(log.career.companies[target] as CompanyReport), out: "bankrupt" }))).toEqual(expected);
    // There is no report for the seat.
    expect(zeroed(withReport(save, target, null))).toEqual(expected);
    // The state's company in the seat is out.
    const gone = { ...(state.companies[target] as Company), out: { turn: 1, reason: "fired" as const, users: 0, headcount: 0 }, users: 0, headcount: 0 };
    const outState = { ...state, companies: state.companies.map((each) => (each.id === target ? gone : each)) };
    expect(zeroed(saveOf(outState, log))).toEqual(expected);
    // The seat is among the report's entrants: a newcomer's, whatever the report held for the company before it.
    const entered = { ...log, career: { ...log.career, entrants: [target] } };
    expect(zeroed(saveOf(state, entered))).toEqual(expected);
    // A report whose valuation is below 0 reads 0, and the save still loads.
    expect(zeroed(withReport(save, target, { ...(log.career.companies[target] as CompanyReport), valuation: -5 }))).toEqual(expected);
  });

  it("a version 3 record that already holds valuations keeps them", () => {
    const { state, log } = firstYear();
    const save = saveOf(state, log);
    const kept = { ...(asVersion3(save) as Record<string, unknown>), state: { ...save.state, map: { ...save.state.map, lastValuation: [4, 3, 2, 1] } } };
    expect(parseMapSave(kept)?.state.map.lastValuation).toEqual([4, 3, 2, 1]);
  });

  it("valuations that break the shape are refused", () => {
    const { state, log } = firstYear();
    const save = saveOf(state, log);
    const withValuations = (lastValuation: unknown): unknown => ({ ...save, state: { ...save.state, map: { ...save.state.map, lastValuation } } });
    expect(parseMapSave(withValuations([0, 1, 2, 3]))).not.toBeNull();
    const bad: [string, unknown][] = [
      ["no list", undefined],
      ["not a list", { 0: 1, 1: 1, 2: 1, 3: 1 }],
      ["text", "1,2,3,4"],
      ["three entries", [1, 2, 3]],
      ["five entries", [1, 2, 3, 4, 5]],
      ["a negative", [1, -1, 3, 4]],
      ["a text", [1, "2", 3, 4]],
      ["not a number", [1, Number.NaN, 3, 4]],
      ["infinite", [1, Number.POSITIVE_INFINITY, 3, 4]],
      ["a hole", [1, undefined, 3, 4]],
    ];
    for (const [name, value] of bad) expect(parseMapSave(withValuations(value)), name).toBeNull();
    // As version 3 a record that carries bad valuations is refused as well.
    expect(parseMapSave({ ...(withValuations([1, -1, 3, 4]) as Record<string, unknown>), version: 3 })).toBeNull();
    // This build's version only: 2 was never written, and 5 is from a build to come.
    for (const version of [2, 5]) expect(parseMapSave({ ...save, version }), `version ${version}`).toBeNull();
  });
});

/** The buyout board with the player's deal for the Incumbent written as Task 10's order leaves it, and the year closed. */
const mergedYear = (): { state: MapCareerState; log: MapYearLog } => {
  const board = withMapCompany(withMapCompany(buyoutBoard(), 3, { cash: 2_000_000 }), 0, { cash: 50_000_000 });
  const price = buyoutPrice(board, 3, BUYOUTS);
  const event = { kind: "buyoutWon", companyId: 0, targetId: 3, price, chance: 0.5 };
  const agreed = withMapCompany(board, 0, { cash: 50_000_000 - price });
  let now: MapCareerState = { ...agreed, map: { ...agreed.map, books: agreed.map.books.map((book, id) => (id === 0 ? { ...book, events: [event] } : book)) } };
  for (const id of now.map.turnOrder) now = applyAction(now, id, { kind: "endTurn" }, 1, BUYOUTS).state;
  return endYear(now, 1, BUYOUTS);
};

describe("a save after a merger", () => {
  it("a save with a bought rival loads", async () => {
    // (Review Focus 5) The Incumbent bought by the player: out as bought, its milestone in the record.
    const { state, log } = mergedYear();
    expect(state.companies[3]?.out?.reason).toBe("acquired");
    expect(log.map.buyouts).toHaveLength(1);
    const milestones: CareerRecord = [{ kind: "rivalOut", turn: 2, seat: 3, name: "Nimbus", founded: 1, reason: "acquired", buyer: "Acme" }];
    const save: MapSave = { ...saveOf(state, log, milestones), setup: FOUR_SEATS };
    const saves = memorySaveStore();
    await saves.write(save);
    const loaded = parseMapSave(await saves.read(), BUYOUTS);
    expect(loaded).toEqual(save);
    expect(loaded?.milestones).toEqual(milestones);
    expect(loaded?.state.map.lastValuation).toEqual(state.map.lastValuation);
    // Without the buyer's name, as the milestone of a save from before buyouts' words: still a bought rival.
    const unnamed: CareerRecord = [{ kind: "rivalOut", turn: 2, seat: 3, name: "Nimbus", founded: 1, reason: "acquired" }];
    expect(parseMapSave(structuredClone({ ...save, milestones: unnamed }), BUYOUTS)?.milestones).toEqual(unnamed);
    // A rival fired before buyouts still reads as it did.
    const fired: CareerRecord = [{ kind: "rivalOut", turn: 2, seat: 3, name: "Nimbus", founded: 1, reason: "fired" }];
    expect(parseMapSave({ ...save, milestones: fired }, BUYOUTS)?.milestones).toEqual(fired);
  });

  it("a save in which the player was bought is refused", () => {
    const { state, log } = mergedYear();
    const save: MapSave = { ...saveOf(state, log), setup: FOUR_SEATS };
    expect(parseMapSave(save, BUYOUTS)).not.toBeNull();
    const player = state.companies[0] as Company;
    const bought = (reason: "acquired" | "bankrupt" | "fired"): unknown => ({
      ...save,
      state: { ...state, companies: state.companies.map((each) => (each.id === 0 ? { ...player, out: { turn: 2, reason, users: 0, headcount: 0 }, users: 0, headcount: 0 } : each)) },
    });
    expect(parseMapSave(bought("acquired"), BUYOUTS)).toBeNull();
    // The player out as it always could be, a game that is over, still loads.
    expect(parseMapSave(bought("bankrupt"), BUYOUTS)).not.toBeNull();
    expect(parseMapSave(bought("fired"), BUYOUTS)).not.toBeNull();
    // A rival bought is no such thing.
    expect(parseMapSave(save, BUYOUTS)?.state.companies[3]?.out?.reason).toBe("acquired");
  });
});
