import { describe, expect, it } from "vitest";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER } from "../config";
import { CAREER_PITCHES } from "../engine/cast";
import { defaultPlan } from "../engine/plan";
import { homeChoiceOf } from "../map/home";
import { opening, withTeams } from "../map/testKit";
import type { MapCareerState, MapUnit } from "../map";
import { MAP_SAVE_VERSION, parseMapSave } from "./mapSave";
import type { MapSave } from "./mapSave";

const setup = newGameSetup(1, "Check Co", "human", CAREER_PITCHES);

const saveOf = (state: MapCareerState): MapSave => ({
  version: MAP_SAVE_VERSION,
  setup,
  seed: 1,
  home: homeChoiceOf(setup, 1, MAP_CAREER).generated,
  actions: [[]],
  state,
  draft: defaultPlan(state.companies[0]),
  lastLog: null,
  reportOpen: false,
  milestones: [],
});

/** The save with its teams replaced by anything at all. */
const withUnits = (save: MapSave, units: unknown): unknown => ({ ...save, state: { ...save.state, map: { ...save.state.map, units } } });

/** The opening state with the player's Dev teams 1 and 2 and the first rival's Dev team 1, each in a city. */
const withThreeTeams = (): MapCareerState => {
  const state = opening();
  const [first, second] = state.map.cities;
  if (first === undefined || second === undefined) throw new Error("The map has fewer than two cities.");
  return withTeams(state, [
    { companyId: 0, number: 1, tile: first.tile },
    { companyId: 0, number: 2, tile: second.tile },
    { companyId: 1, number: 1, tile: second.tile },
  ]);
};

describe("the map career's save: the order of the teams", () => {
  it("teams out of order are refused", () => {
    const good = saveOf(withThreeTeams());
    const [mine, mineToo, theirs] = good.state.map.units as [MapUnit, MapUnit, MapUnit];
    // In order, by company and then by number, the save reads back as it was.
    expect([mine, mineToo, theirs].map((unit) => [unit.companyId, unit.number])).toEqual([[0, 1], [0, 2], [1, 1]]);
    expect(parseMapSave(good)).toEqual(good);
    expect(parseMapSave(withUnits(good, [mine, mineToo, theirs]))).toEqual(good);
    expect(parseMapSave(withUnits(good, [theirs]))).toEqual(withUnits(good, [theirs]));

    const bad: [string, unknown][] = [
      ["a company's teams by number, the larger first", withUnits(good, [mineToo, mine, theirs])],
      ["a rival's team before the player's", withUnits(good, [theirs, mine, mineToo])],
      ["a rival's team between the player's", withUnits(good, [mine, theirs, mineToo])],
      ["the list reversed", withUnits(good, [theirs, mineToo, mine])],
    ];
    for (const [name, value] of bad) expect(parseMapSave(value), name).toBeNull();
  });
});
