import { describe, expect, it } from "vitest";
import { CITY_NAMES } from "./cityNames";
import { demandFor, drawMap, generateMap, incumbentBranchCities } from "./generate";
import { tileDistance } from "./hex";
import { MAP_TEST, withMap } from "./testKit";
import type { City, CityType } from "./types";

const SEEDS = 1_000;
const config = MAP_TEST;
const { width } = config.map.grid;

const maps = Array.from({ length: SEEDS }, (_, i) => ({ seed: i + 1, ...generateMap(i + 1, config) }));

describe("the map generator, seeds 1 to 1,000 on MAP_TEST", () => {
  it("14 cities, matching the bag", () => {
    for (const { cities } of maps) {
      expect(cities).toHaveLength(14);
      const counted: Record<string, number> = {};
      for (const city of cities) counted[city.type] = (counted[city.type] ?? 0) + 1;
      expect(counted).toEqual(config.map.cities.bag);
      cities.forEach((city, id) => expect(city.id).toBe(id));
    }
  }, 60_000);

  it("each city is on land, off the outer ring and at least 5 hexes from every other", () => {
    for (const { grid, cities } of maps) {
      for (const city of cities) {
        expect(grid.terrain[city.tile]).toBe(1);
        const column = city.tile % width;
        const row = Math.floor(city.tile / width);
        expect(column).toBeGreaterThanOrEqual(1);
        expect(column).toBeLessThanOrEqual(34);
        expect(row).toBeGreaterThanOrEqual(1);
        expect(row).toBeLessThanOrEqual(23);
        expect(grid.cityAt[city.tile]).toBe(city.id);
        for (const other of cities) {
          if (other.id !== city.id) expect(tileDistance(city.tile, other.tile, width)).toBeGreaterThanOrEqual(5);
        }
      }
      const cityTiles = new Set(cities.map((city) => city.tile));
      const strays = [...grid.cityAt.keys()].filter((tile) => !cityTiles.has(tile) && grid.cityAt[tile] !== -1);
      expect(strays).toEqual([]);
    }
  }, 60_000);

  it("city names are unique and come from their type's list", () => {
    for (const { cities } of maps) {
      expect(new Set(cities.map((city) => city.name)).size).toBe(cities.length);
      for (const city of cities) expect(CITY_NAMES[city.type]).toContain(city.name);
    }
  }, 60_000);

  it("terrain is a quarter water and 15% hills", () => {
    for (const { grid } of maps) {
      expect(grid.terrain).toHaveLength(900);
      let water = 0;
      let hills = 0;
      for (const kind of grid.terrain) {
        if (kind === 0) water++;
        if (kind === 2) hills++;
      }
      expect(water).toBe(225);
      expect(hills).toBe(135);
    }
  }, 60_000);

  it("demand is never negative, is 0 on water and sums to 1", () => {
    for (const { grid } of maps) {
      let sum = 0;
      const wrong: number[] = [];
      grid.demand.forEach((value, tile) => {
        if (value < 0 || (grid.terrain[tile] === 0 && value !== 0)) wrong.push(tile);
        sum += value;
      });
      expect(wrong).toEqual([]);
      expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
    }
  }, 60_000);

  it("homes follow B3", () => {
    for (const { cities, homes } of maps) {
      expect(homes).toHaveLength(4);
      const incumbent = homes[0] as number;
      expect(cities[incumbent]?.type).toBe("consumerMetro");
      const startups = homes.slice(1);
      expect(new Set(homes).size).toBe(4);
      const branches = incumbentBranchCities(cities, incumbent, width, config);
      for (const home of startups) {
        expect(cities[home]?.type).not.toBe("consumerMetro");
        expect(branches).not.toContain(home);
      }
      for (const a of homes) {
        for (const b of homes) {
          if (a !== b) {
            const there = tileDistance((cities[a] as City).tile, (cities[b] as City).tile, width);
            expect(there).toBeGreaterThanOrEqual(6);
          }
        }
      }
    }
  }, 60_000);

  it("the kept map is the first try within the spread, or the fairest of 50", () => {
    for (const { seed, grid, cities, homes, spread, tries } of maps) {
      if (spread <= 0.1) {
        for (let k = 1; k < tries; k++) {
          const drawn = drawMap(seed, k, config);
          if (drawn !== null) expect(drawn.spread).toBeGreaterThan(0.1);
        }
        expect(drawMap(seed, tries, config)).toEqual({ grid, cities, homes, spread });
      } else {
        expect(tries).toBe(50);
        for (let k = 1; k <= 50; k++) {
          const drawn = drawMap(seed, k, config);
          if (drawn !== null) expect(drawn.spread).toBeGreaterThanOrEqual(spread);
        }
      }
    }
  }, 60_000);

  it("the same seed gives the same map, and seeds 1 and 2 differ", () => {
    for (const { seed, grid, cities, homes } of maps) {
      const again = generateMap(seed, config);
      expect(again.grid).toEqual(grid);
      expect(again.cities).toEqual(cities);
      expect(again.homes).toEqual(homes);
    }
    const [one, two] = maps;
    expect(two?.grid).not.toEqual(one?.grid);
    expect(two?.cities).not.toEqual(one?.cities);
  }, 60_000);
});

describe("the generator's rules on small made-up maps", () => {
  const SIDE = 9;
  const centre = 4 * SIDE + 4;
  const city = (id: number, type: CityType, tile: number): City => ({ id, name: `City ${id}`, type, tile });

  it("demandFor halves with each hex and stops after 3", () => {
    const terrain = new Uint8Array(SIDE * SIDE).fill(1);
    const demand = demandFor(SIDE, SIDE, terrain, [city(0, "consumerMetro", centre)], config);
    // Along the centre's row, tile centre + d is d hexes away.
    const at = (d: number): number => demand[centre + d] as number;
    expect(tileDistance(centre, centre + 4, SIDE)).toBe(4);
    expect(at(1) / at(0)).toBeCloseTo(0.5, 12);
    expect(at(2) / at(0)).toBeCloseTo(0.25, 12);
    expect(at(3) / at(0)).toBeCloseTo(0.125, 12);
    expect(at(4)).toBe(0);

    const hilly = terrain.slice();
    hilly[centre - 1] = 2;
    const withHills = demandFor(SIDE, SIDE, hilly, [city(0, "consumerMetro", centre)], config);
    expect((withHills[centre - 1] as number) / (withHills[centre + 1] as number)).toBeCloseTo(0.5, 12);
  });

  it("incumbentBranchCities are the two nearest other cities, the lower id on a tie", () => {
    // Along the centre's row: id 3 is 2 hexes away, ids 0 and 2 are 3 away, id 4 is 4 away.
    const cities = [
      city(0, "techValley", centre + 3),
      city(1, "consumerMetro", centre),
      city(2, "financeHub", centre - 3),
      city(3, "powerTown", centre + 2),
      city(4, "universityTown", centre + 4),
    ];
    expect(cities.map((c) => tileDistance(centre, c.tile, SIDE))).toEqual([3, 0, 3, 2, 4]);
    expect(incumbentBranchCities(cities, 1, SIDE, config)).toEqual([3, 0]);

    for (const { cities: drawn, homes } of maps) {
      const home = homes[0] as number;
      const from = (drawn[home] as City).tile;
      const expected = drawn
        .filter((c) => c.id !== home)
        .map((c) => ({ id: c.id, d: tileDistance(from, c.tile, width) }))
        .sort((a, b) => a.d - b.d || a.id - b.id)
        .slice(0, 2)
        .map((c) => c.id);
      expect(incumbentBranchCities(drawn, home, width, config)).toEqual(expected);
    }
  }, 60_000);

  it("a city bag that does not sum to the city count is refused", () => {
    const short = withMap({ cities: { bag: { ...config.map.cities.bag, consumerMetro: 2 } } });
    expect(() => drawMap(1, 1, short)).toThrow("The city bag holds 13 cities, not the 14 of cities.count.");
    expect(() => generateMap(1, withMap({ cities: { count: 15 } }))).toThrow(
      "The city bag holds 14 cities, not the 15 of cities.count.",
    );
  });
});

describe("CITY_NAMES", () => {
  it("has at least 8 names per type and no name in two lists", () => {
    const all = Object.values(CITY_NAMES).flat();
    for (const names of Object.values(CITY_NAMES)) expect(names.length).toBeGreaterThanOrEqual(8);
    expect(new Set(all).size).toBe(all.length);
    expect(Object.keys(CITY_NAMES).sort()).toEqual(Object.keys(config.map.cities.bag).sort());
  });
});
