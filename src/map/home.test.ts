import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { MAP_DESIGN } from "../config.design";
import { FOUR_SEATS } from "../engine/testKit";
import { generateMap, incumbentBranchCities } from "./generate";
import { choiceView, homeChoiceOf, homePreview } from "./home";
import { tileDistance, tilesWithin } from "./hex";
import { createMapCareer } from "./setup";
import { MAP_TEST, withMap } from "./testKit";
import type { City } from "./types";
import { mapViewFor } from "./view";

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

describe("the home choice", () => {
  it("offers the generator's home first, then free cities within the radius, nearest first, at most four", () => {
    for (const seed of SEEDS) {
      const { cities, homes, grid } = generateMap(seed, MAP_TEST);
      const mine = homes[1] as number;
      const branches = incumbentBranchCities(cities, homes[0] as number, grid.width, MAP_TEST);
      const { generated, candidates } = homeChoiceOf(FOUR_SEATS, seed, MAP_TEST);
      expect(generated).toBe(mine);
      expect(candidates[0]).toBe(mine);
      expect(candidates.length).toBeLessThanOrEqual(4);
      const from = (id: number): number => tileDistance((cities[mine] as City).tile, (cities[id] as City).tile, grid.width);
      const free = cities.filter((c) => c.id !== mine && !homes.includes(c.id) && !branches.includes(c.id) && from(c.id) <= 8);
      const others = candidates.slice(1);
      for (const id of others) expect(free.map((c) => c.id)).toContain(id);
      expect(others).toEqual(free.map((c) => c.id).sort((a, b) => from(a) - from(b) || a - b).slice(0, 3));
    }
  });

  it("a seed with no free city near still offers the generator's home", () => {
    const config = withMap({ homeChoice: { radius: 0 } });
    for (const seed of [1, 2, 3]) {
      const choice = homeChoiceOf(FOUR_SEATS, seed, config);
      expect(choice.candidates).toEqual([choice.generated]);
      expect(() => createMapCareer(FOUR_SEATS, seed, config, choice.generated)).not.toThrow();
    }
  });

  it("a rival's home and the Incumbent's branch cities are never offered, however near", () => {
    const config = withMap({ homeChoice: { radius: 99, most: 14 } });
    const { cities, homes, grid } = generateMap(1, config);
    const branches = incumbentBranchCities(cities, homes[0] as number, grid.width, config);
    const { candidates } = homeChoiceOf(FOUR_SEATS, 1, config);
    expect(candidates).toHaveLength(9);
    for (const id of [...homes.slice(0, 1), ...homes.slice(2), ...branches]) expect(candidates).not.toContain(id);
    expect(candidates).toContain(homes[1]);
  });

  it("the preview: no office of the player's, in view only round the cities offered", () => {
    const { state, choice } = homePreview(FOUR_SEATS, 1, MAP_TEST);
    const full = createMapCareer(FOUR_SEATS, 1, MAP_TEST);
    expect(state.map.offices.some((o) => o.companyId === 0)).toBe(false);
    const view = new Set(choiceView(state, choice, MAP_TEST));
    const fog = state.map.fog[0] as Uint8Array;
    for (let t = 0; t < fog.length; t++) expect(fog[t]).toBe(view.has(t) ? 2 : 0);
    const shown = mapViewFor(state, 0).cities.map((c) => c.id);
    for (const id of choice.candidates) expect(shown).toContain(id);
    expect(state.map.offices.filter((o) => o.companyId !== 0)).toEqual(full.map.offices.filter((o) => o.companyId !== 0));
    expect(state.map.tileUsers[0]).toEqual(full.map.tileUsers[0]);
    for (const id of [1, 2, 3]) {
      expect(state.map.fog[id]).toEqual(full.map.fog[id]);
      expect(state.map.tileUsers[id]).toEqual(full.map.tileUsers[id]);
    }
  });

  it("choiceView is every tile within viewRadius of a candidate, ascending, each once", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { state, choice } = homePreview(FOUR_SEATS, seed, MAP_TEST);
      const { width, height } = state.map.grid;
      const expected = new Set(
        choice.candidates.flatMap((id) =>
          tilesWithin((state.map.cities[id] as City).tile, MAP_TEST.map.homeChoice.viewRadius, width, height),
        ),
      );
      const view = choiceView(state, choice, MAP_TEST);
      expect(view).toEqual([...expected].sort((a, b) => a - b));
    }
  });

  it("the preview shows no city but those offered", () => {
    const cases: [number, MapCareerConfig][] = [
      ...SEEDS.map((s): [number, MapCareerConfig] => [s, MAP_TEST]),
      ...Array.from({ length: 300 }, (_, i): [number, MapCareerConfig] => [i + 1, MAP_CAREER]),
    ];
    for (const [seed, config] of cases) {
      const { state, choice } = homePreview(FOUR_SEATS, seed, config);
      const shown = mapViewFor(state, 0).cities.map((c) => c.id).sort((a, b) => a - b);
      expect(shown).toEqual(choice.candidates.slice().sort((a, b) => a - b));
    }
  }, 60_000);

  it("the choice is the seed's: the same seed gives the same choice", () => {
    expect(homeChoiceOf(FOUR_SEATS, 7, MAP_TEST)).toEqual(homeChoiceOf(FOUR_SEATS, 7, MAP_TEST));
    const first = homeChoiceOf(FOUR_SEATS, 1, MAP_TEST).candidates;
    expect(SEEDS.some((s) => JSON.stringify(homeChoiceOf(FOUR_SEATS, s, MAP_TEST).candidates) !== JSON.stringify(first))).toBe(true);
  });

  it("the choice's numbers", () => {
    expect(MAP_CAREER.map.homeChoice).toEqual({ radius: 8, most: 4, viewRadius: 3 });
    expect(MAP_DESIGN.homeChoice).toEqual({ radius: 8, most: 4, viewRadius: 3 });
  });
});
