import { describe, expect, it } from "vitest";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER } from "../config";
import { CAREER_PITCHES } from "../engine/cast";
import { defaultPlan } from "../engine/plan";
import { homeChoiceOf } from "../map/home";
import { opening, withTeams } from "../map/testKit";
import type { MapCareerState, MapUnit } from "../map";
import { MAP_SAVE_VERSION, memorySaveStore, parseMapSave } from "./mapSave";
import type { MapSave } from "./mapSave";

const setup = newGameSetup(1, "Check Co", "human", CAREER_PITCHES);

/** The opening state of seed 1, opened, as a save: the generator's home, the draft the plan starts from, no milestones. */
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

/** The opening state with the player's Dev team 1 and the first rival's Dev team 2, each in a city (cities stand on land). */
const withTwoTeams = (): MapCareerState => {
  const state = opening();
  const [first, second] = state.map.cities;
  if (first === undefined || second === undefined) throw new Error("The map has fewer than two cities.");
  return withTeams(state, [
    { companyId: 0, number: 1, tile: first.tile },
    { companyId: 1, number: 2, tile: second.tile, movesLeft: 0, hiredTurn: 0 },
  ]);
};

describe("the map career's save: dev teams", () => {
  it("a save from before dev teams is migrated: no team, this build's version, the rest as it was", () => {
    const save = saveOf(opening());
    const { units, ...before } = save.state.map;
    expect(units).toEqual([]);
    const parsed = parseMapSave({ ...save, version: 1, state: { ...save.state, map: before } });
    expect(parsed?.version).toBe(MAP_SAVE_VERSION);
    expect(parsed?.state.map.units).toEqual([]);
    expect(parsed).toEqual(save);
  });

  it("a migration leaves the record it read as it was", async () => {
    const save = saveOf(opening());
    const { units, ...before } = save.state.map;
    expect(units).toEqual([]);
    const store = memorySaveStore();
    await store.write({ ...save, version: 1, state: { ...save.state, map: before } } as unknown as MapSave);
    const old = (await store.read()) as { version: number; state: { map: Record<string, unknown> } };
    expect(parseMapSave(old)).toEqual(save);
    expect(old.version).toBe(1);
    expect("units" in old.state.map).toBe(false);
  });

  it("this build's saves are version 4, and versions 2 and 5 are refused", () => {
    expect(MAP_SAVE_VERSION).toBe(4);
    const save = saveOf(opening());
    expect(save.version).toBe(4);
    expect(parseMapSave(save)).toEqual(save);
    expect(parseMapSave({ ...save, version: 2 })).toBeNull();
    expect(parseMapSave({ ...save, version: 5 })).toBeNull();
    // Version 2 was never written (two older tests use it as another version's save): it is not migrated either.
    const { units, ...before } = save.state.map;
    expect(units).toEqual([]);
    expect(parseMapSave({ ...save, version: 2, state: { ...save.state, map: before } })).toBeNull();
  });

  it("a version 1 record that is not a map career is refused, and nothing throws", () => {
    const save = saveOf(opening());
    const bad: [string, unknown][] = [
      ["the browser check's record", { version: 1, setup: "not a setup", state: null }],
      ["nothing but a version", { version: 1 }],
      ["a state that is text", { version: 1, state: "x" }],
      ["a state with no map", { version: 1, state: { map: null } }],
      ["a map career with its fog one row short", { ...save, version: 1, state: { ...save.state, map: { ...save.state.map, fog: save.state.map.fog.slice(1) } } }],
    ];
    for (const [name, value] of bad) expect(parseMapSave(value), name).toBeNull();
  });

  it("a save with dev teams reads back as it was", async () => {
    const state = withTwoTeams();
    expect(state.map.units).toHaveLength(2);
    for (const unit of state.map.units) expect(state.map.grid.terrain[unit.tile]).not.toBe(0);
    const save = saveOf(state);
    const store = memorySaveStore();
    await store.write(save);
    const back = parseMapSave(await store.read());
    expect(back).toEqual(save);
    expect(back?.state.map.units).toEqual([
      { kind: "devTeam", companyId: 0, number: 1, tile: state.map.cities[0]?.tile, hiredTurn: state.turn, movesLeft: 3 },
      { kind: "devTeam", companyId: 1, number: 2, tile: state.map.cities[1]?.tile, hiredTurn: 0, movesLeft: 0 },
    ]);
  });

  it("a team that breaks the save's shape is refused", () => {
    const good = saveOf(withTwoTeams());
    expect(parseMapSave(good)).toEqual(good);
    const [mine, theirs] = good.state.map.units as [MapUnit, MapUnit];
    const { terrain, width, height } = good.state.map.grid;
    const water = terrain.indexOf(0);
    expect(water).toBeGreaterThanOrEqual(0);

    /** The player's team with some of its fields replaced, beside the rival's team as it was. */
    const changed = (patch: Record<string, unknown>): unknown => withUnits(good, [{ ...mine, ...patch }, theirs]);
    const bad: [string, unknown][] = [
      ["no list of teams", withUnits(good, undefined)],
      ["teams that are not a list", withUnits(good, { 0: mine })],
      ["a team that is not a record", withUnits(good, [mine, null])],
      ["another kind", changed({ kind: "other" })],
      ["no kind", changed({ kind: undefined })],
      ["company 4", changed({ companyId: 4 })],
      ["company -1", changed({ companyId: -1 })],
      ["company 1.5", changed({ companyId: 1.5 })],
      ["number 0", changed({ number: 0 })],
      ["number 1.5", changed({ number: 1.5 })],
      ["a number twice in one company", withUnits(good, [mine, { ...mine, tile: theirs.tile }, theirs])],
      ["tile -1", changed({ tile: -1 })],
      ["the grid's size as a tile", changed({ tile: width * height })],
      ["tile 0.5", changed({ tile: 0.5 })],
      ["a water tile", changed({ tile: water })],
      ["hired in turn 1.5", changed({ hiredTurn: 1.5 })],
      ["no turn of hire", changed({ hiredTurn: undefined })],
      ["-1 moves left", changed({ movesLeft: -1 })],
      ["0.5 moves left", changed({ movesLeft: 0.5 })],
    ];
    for (const [name, value] of bad) expect(parseMapSave(value), name).toBeNull();

    // The same number in two companies is no clash, nor are two teams on one tile.
    const shared = withUnits(good, [mine, { ...theirs, number: mine.number, tile: mine.tile }]);
    expect(parseMapSave(shared)).toEqual(shared);
  });
});
