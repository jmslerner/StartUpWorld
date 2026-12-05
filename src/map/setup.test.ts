import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { newGameSetup } from "../ai/names";
import { splitByWeights } from "../engine/formulas";
import { createGame } from "../engine/setup";
import { FOUR_SEATS } from "../engine/testKit";
import type { GameSetup } from "../engine/types";
import { demandFor, generateMap, incumbentBranchCities } from "./generate";
import { tileDistance } from "./hex";
import { presenceOf } from "./reach";
import { createMapCareer, emptyBook } from "./setup";
import { handMap, MAP_TEST, newMapCareer } from "./testKit";
import type { City, MapCareerState } from "./types";

const withoutMap = (state: MapCareerState): Record<string, unknown> =>
  Object.fromEntries(Object.entries(state).filter(([key]) => key !== "map"));

/** Each company's fog: in view where it has presence, seen within `fog.startRadius` of its offices, else unexplored. */
const expectFogFromOffices = (state: MapCareerState, config: MapCareerConfig): void => {
  const { map } = state;
  const { width } = map.grid;
  for (const company of state.companies) {
    const presence = presenceOf(map, company.id, config);
    const officeTiles = map.offices
      .filter((office) => office.companyId === company.id)
      .map((office) => (map.cities[office.cityId] as City).tile);
    const fog = map.fog[company.id] as Uint8Array;
    expect(fog).toHaveLength(presence.length);
    for (let tile = 0; tile < fog.length; tile++) {
      const near = officeTiles.some((own) => tileDistance(own, tile, width) <= config.map.fog.startRadius);
      const expected = (presence[tile] as number) > 0 ? 2 : near ? 1 : 0;
      expect(fog[tile], `company ${company.id}, tile ${tile}`).toBe(expected);
    }
  }
};

/** Each company's tile users: its users spread by demand × presence, by largest remainder, none outside its reach. */
const expectUsersOnReach = (state: MapCareerState, config: MapCareerConfig): void => {
  const { map } = state;
  for (const company of state.companies) {
    const row = map.tileUsers[company.id] as Uint32Array;
    const presence = presenceOf(map, company.id, config);
    expect(row.reduce((sum, users) => sum + users, 0)).toBe(company.users);
    for (let tile = 0; tile < row.length; tile++) {
      if (presence[tile] === 0) expect(row[tile]).toBe(0);
    }
    const weights = Array.from(presence, (p, tile) => p * (map.grid.demand[tile] as number));
    expect(Array.from(row)).toEqual(splitByWeights(company.users, weights));
  }
};

describe("a map career's opening state", () => {
  it("without its map it is the career's opening state", () => {
    const setup = newGameSetup(7, "Acme", "baseline");
    const state = createMapCareer(setup, 7);
    expect(withoutMap(state)).toEqual(createGame(setup, MAP_CAREER));
    expect(Object.keys(state)).toEqual([...Object.keys(createGame(setup, MAP_CAREER)), "map"]);
  });

  it("the Incumbent has an HQ and two branches; each startup has an HQ", () => {
    const incumbentSeats = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const setup = newGameSetup(seed, "Acme", "baseline");
      const state = createMapCareer(setup, seed, MAP_TEST);
      const { cities, homes } = generateMap(seed, MAP_TEST);
      const incumbent = state.companies.find((company) => company.archetype === "incumbent");
      if (incumbent === undefined) throw new Error("No Incumbent in the setup.");
      incumbentSeats.add(incumbent.id);

      const branches = incumbentBranchCities(cities, homes[0] as number, MAP_TEST.map.grid.width, MAP_TEST);
      expect(branches).toHaveLength(2);
      const startups = state.companies.filter((company) => company.archetype === "startup");
      expect(startups).toHaveLength(3);
      const expected = [
        { companyId: incumbent.id, cityId: homes[0], hq: true, openedTurn: 1 },
        ...branches.map((cityId) => ({ companyId: incumbent.id, cityId, hq: false, openedTurn: 1 })),
        ...startups.map((company, i) => ({ companyId: company.id, cityId: homes[i + 1], hq: true, openedTurn: 1 })),
      ];
      const byCompany = (a: { companyId: number; hq: boolean }, b: { companyId: number; hq: boolean }): number =>
        a.companyId - b.companyId || Number(b.hq) - Number(a.hq);
      expect(state.map.offices.slice().sort(byCompany)).toEqual(expected.sort(byCompany));
      expect(state.map.cities).toEqual(cities);
    }
    expect(incumbentSeats.size).toBeGreaterThan(1);
  });

  it("the Incumbent's tile users sum to its 10K, all within its reach", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const state = newMapCareer(seed);
      const incumbent = state.companies[3];
      expect(incumbent?.archetype).toBe("incumbent");
      expect(incumbent?.users).toBe(10_000);
      expectUsersOnReach(state, MAP_TEST);
      for (const company of state.companies.slice(0, 3)) {
        expect((state.map.tileUsers[company.id] as Uint32Array).every((users) => users === 0)).toBe(true);
      }
    }
  });

  it("every tile within 4 hexes of a company's offices is seen, and its reach is in view", () => {
    expect(MAP_TEST.map.fog.startRadius).toBe(4);
    for (let seed = 1; seed <= 5; seed++) expectFogFromOffices(newMapCareer(seed), MAP_TEST);
  });

  it("orders are 0 until the year opens", () => {
    const state = newMapCareer();
    const { map } = state;
    expect(map.ordersLeft).toEqual([0, 0, 0, 0]);
    expect(map.actionsTaken).toEqual([0, 0, 0, 0]);
    expect(map.open).toBe(false);
    expect(map.turnOrder).toEqual([]);
    expect(map.mover).toBe(0);
    expect(map.campaigns).toEqual([]);
    expect(map.poached).toEqual([]);
    expect(map.books).toEqual(state.companies.map(emptyBook));
    const generated = generateMap(1, MAP_TEST);
    expect(map.generated).toEqual({
      spread: generated.spread,
      tries: generated.tries,
      fallback: generated.spread > MAP_TEST.map.homes.maxSpread,
    });
  });

  it("an empty book is the company as it stands and nothing done", () => {
    const company = newMapCareer().companies[0];
    if (company === undefined) throw new Error("No company 0.");
    expect(emptyBook(company)).toEqual({
      opened: company,
      settings: null,
      raise: null,
      listing: null,
      paid: { offices: 0, campaigns: 0, poaching: 0 },
      poach: null,
      poachedOut: 0,
      closedBranches: 0,
      cashAtEndTurn: null,
      actions: [],
      events: [],
    });
  });

  it("users are whole and conserved", () => {
    const state = newMapCareer();
    expect(state.carryOverUsers).toBe(0);
    expect(state.map.tileCarry).toHaveLength(MAP_TEST.map.grid.width * MAP_TEST.map.grid.height);
    expect(state.map.tileCarry.every((users) => users === 0)).toBe(true);
    for (const row of state.map.tileUsers) expect(row).toBeInstanceOf(Uint32Array);
  });

  it("a setup without exactly one Incumbent and three startups is refused", () => {
    const [player, blitz, boot, incumbent] = FOUR_SEATS.seats;
    if (player === undefined || blitz === undefined || boot === undefined || incumbent === undefined) {
      throw new Error("FOUR_SEATS has four seats.");
    }
    const refused: GameSetup[] = [
      { seats: [player, blitz, incumbent] },
      { seats: [player, blitz, boot, incumbent, { ...boot, name: "Fifth" }] },
      { seats: [player, blitz, boot, { ...boot, name: "Fourth" }] },
      { seats: [player, blitz, { ...incumbent, name: "Second" }, incumbent] },
    ];
    for (const setup of refused) {
      expect(() => createMapCareer(setup, 1, MAP_TEST)).toThrow("A map career needs one Incumbent and three startups.");
    }
  });

  it("handMap builds what it is told", () => {
    const width = 12;
    const height = 9;
    const water = [4 * width + 7];
    const hills = [3 * width + 9];
    const state = handMap({
      width,
      height,
      cities: [
        { type: "techValley", col: 2, row: 4 },
        { type: "consumerMetro", col: 9, row: 4 },
      ],
      offices: [
        { companyId: 0, cityId: 0, hq: true },
        { companyId: 3, cityId: 1, hq: true },
      ],
      water,
      hills,
    });
    const { map } = state;
    expect(map.grid.width).toBe(width);
    expect(map.grid.height).toBe(height);
    expect(map.cities.map(({ id, type, tile }) => ({ id, type, tile }))).toEqual([
      { id: 0, type: "techValley", tile: 4 * width + 2 },
      { id: 1, type: "consumerMetro", tile: 4 * width + 9 },
    ]);
    for (let tile = 0; tile < width * height; tile++) {
      expect(map.grid.terrain[tile]).toBe(water.includes(tile) ? 0 : hills.includes(tile) ? 2 : 1);
      expect(map.grid.cityAt[tile]).toBe(tile === 4 * width + 2 ? 0 : tile === 4 * width + 9 ? 1 : -1);
    }
    expect(map.grid.demand).toEqual(demandFor(width, height, map.grid.terrain, map.cities, MAP_TEST));
    expect(map.offices).toEqual([
      { companyId: 0, cityId: 0, hq: true, openedTurn: 1 },
      { companyId: 3, cityId: 1, hq: true, openedTurn: 1 },
    ]);
    expect(withoutMap(state)).toEqual(createGame(FOUR_SEATS, MAP_TEST));
    expectFogFromOffices(state, MAP_TEST);
    expectUsersOnReach(state, MAP_TEST);
    expect(map.tileUsers[3]?.[water[0] as number]).toBe(0);
    expect(map.fog[1]?.every((level) => level === 0)).toBe(true);
    expect(map.fog[2]?.every((level) => level === 0)).toBe(true);
    expect(map.books).toEqual(state.companies.map(emptyBook));
  });

  it("handMap takes a 1 × 1 grid with every HQ in one city", () => {
    const state = handMap({
      width: 1,
      height: 1,
      cities: [{ type: "powerTown", col: 0, row: 0 }],
      offices: [0, 1, 2, 3].map((companyId) => ({ companyId, cityId: 0, hq: true })),
    });
    expect(Array.from(state.map.grid.demand)).toEqual([1]);
    expect(state.map.tileUsers.map((row) => Array.from(row))).toEqual([[0], [0], [0], [10_000]]);
    expect(state.map.fog.map((row) => Array.from(row))).toEqual([[2], [2], [2], [2]]);
  });
});
