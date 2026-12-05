import { describe, expect, it } from "vitest";
import { FOUR_SEATS } from "../engine/testKit";
import { generateMap, incumbentBranchCities } from "./generate";
import { choiceView, homeChoiceOf } from "./home";
import { tilesWithin } from "./hex";
import { replayMapCareer } from "./replay";
import { createMapCareer } from "./setup";
import { MAP_TEST, playYear } from "./testKit";
import type { City } from "./types";

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

describe("createMapCareer with a home", () => {
  it("a home that is not offered is refused", () => {
    const { homes, cities, grid } = generateMap(1, MAP_TEST);
    const offered = homeChoiceOf(FOUR_SEATS, 1, MAP_TEST).candidates;
    const branch = incumbentBranchCities(cities, homes[0] as number, grid.width, MAP_TEST)[0] as number;
    for (const home of [homes[0] as number, homes[2] as number, homes[3] as number, branch, -1, 99]) {
      expect(offered).not.toContain(home);
      expect(() => createMapCareer(FOUR_SEATS, 1, MAP_TEST, home)).toThrow("That city cannot be your home.");
    }
  });

  it("the generator's home, chosen, differs only in what the player saw while choosing", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const without = createMapCareer(FOUR_SEATS, seed, MAP_TEST);
      const { generated, candidates } = homeChoiceOf(FOUR_SEATS, seed, MAP_TEST);
      expect(candidates[0]).toBe(generated);
      const chosen = createMapCareer(FOUR_SEATS, seed, MAP_TEST, generated);
      const view = new Set(choiceView(without, homeChoiceOf(FOUR_SEATS, seed, MAP_TEST), MAP_TEST));
      expect({ ...chosen, map: { ...chosen.map, fog: [] } }).toEqual({ ...without, map: { ...without.map, fog: [] } });
      expect(chosen.map.fog.slice(1)).toEqual(without.map.fog.slice(1));
      const before = without.map.fog[0] as Uint8Array;
      const after = chosen.map.fog[0] as Uint8Array;
      for (let t = 0; t < before.length; t++) expect(after[t]).toBe(Math.max(before[t] as number, view.has(t) ? 1 : 0));
    }
  });

  const other = (): { seed: number; generated: number; home: number } => {
    for (const seed of SEEDS) {
      const { generated, candidates } = homeChoiceOf(FOUR_SEATS, seed, MAP_TEST);
      if (candidates.length >= 2) return { seed, generated, home: candidates[1] as number };
    }
    throw new Error("no seed offers two cities");
  };

  it("another city moves the HQ, the reach and the view, and leaves the generator's home empty", () => {
    const { seed, generated, home } = other();
    const without = createMapCareer(FOUR_SEATS, seed, MAP_TEST);
    const state = createMapCareer(FOUR_SEATS, seed, MAP_TEST, home);
    const mine = state.map.offices.filter((o) => o.companyId === 0);
    expect(mine).toEqual([{ companyId: 0, cityId: home, hq: true, openedTurn: 1 }]);
    expect(state.map.offices.some((o) => o.cityId === generated)).toBe(false);
    const { width, height } = state.map.grid;
    const fog = state.map.fog[0] as Uint8Array;
    for (const t of tilesWithin((state.map.cities[home] as City).tile, MAP_TEST.map.reach.hqRadius, width, height)) {
      expect(fog[t]).toBe(2);
    }
    expect(state.map.offices.filter((o) => o.companyId !== 0)).toEqual(without.map.offices.filter((o) => o.companyId !== 0));
    expect(state.map.fog.slice(1)).toEqual(without.map.fog.slice(1));
  });

  it("a record holds the home and replays to it", () => {
    const { seed, home } = other();
    let state = createMapCareer(FOUR_SEATS, seed, MAP_TEST, home);
    for (let year = 0; year < 2; year++) state = playYear(state, {}, seed, MAP_TEST).state;
    const nobody = [null, null, null, null];
    const replayed = replayMapCareer({ setup: FOUR_SEATS, seed, home, years: [nobody, nobody] }, MAP_TEST).state;
    expect(replayed).toEqual(state);
  });
});
