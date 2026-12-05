import { describe, expect, it } from "vitest";
import { branchesOf, bonusFactor, citiesInRange, demandReached, hasBonus, presenceOf, sharedCities } from "./reach";
import type { HandMapSpec } from "./testKit";
import { handMap, MAP_TEST } from "./testKit";
import type { MapCareerState } from "./types";

const ROW = 12;
const WIDTH = 36;
const tileAt = (col: number): number => ROW * WIDTH + col;

/** Company 0 (the player) has its HQ in city 0 and the Incumbent (3) its HQ in city 4. */
const spec = (extra: Partial<HandMapSpec> = {}): HandMapSpec => ({
  width: WIDTH,
  height: 25,
  cities: [
    { type: "consumerMetro", col: 10, row: ROW }, // 0
    { type: "financeHub", col: 15, row: ROW }, // 1
    { type: "financeHub", col: 19, row: ROW }, // 2
    { type: "techValley", col: 30, row: ROW }, // 3
    { type: "consumerMetro", col: 33, row: ROW }, // 4
  ],
  offices: [
    { companyId: 0, cityId: 0, hq: true },
    { companyId: 3, cityId: 4, hq: true },
  ],
  ...extra,
});

const withOffices = (state: MapCareerState, extra: { companyId: number; cityId: number }[]): MapCareerState => ({
  ...state,
  map: {
    ...state.map,
    offices: [...state.map.offices, ...extra.map((office) => ({ ...office, hq: false, openedTurn: 1 }))],
  },
});

describe("reach", () => {
  it("presence is 0.7^d out to 3 hexes from an HQ and 2 from a branch", () => {
    const state = handMap(spec());
    const hq = presenceOf(state.map, 0, MAP_TEST);
    [1, 0.7, 0.49, 0.343, 0].forEach((expected, d) => expect(hq[tileAt(10 + d)]).toBeCloseTo(expected, 12));

    const branched = withOffices(state, [{ companyId: 0, cityId: 3 }]);
    const branch = presenceOf(branched.map, 0, MAP_TEST);
    [1, 0.7, 0.49, 0].forEach((expected, d) => expect(branch[tileAt(30 + d)]).toBeCloseTo(expected, 12));
  });

  it("presence is the highest over the company's offices", () => {
    // An HQ at col 10 and a branch at col 15: col 12 is 2 from the HQ and 3 from the branch (out of its reach);
    // add a branch at col 13 to make col 12 one from a branch (0.7) and 2 from the HQ (0.49).
    const state = withOffices(handMap(spec({ cities: [...spec().cities, { type: "powerTown", col: 13, row: ROW }] })), [
      { companyId: 0, cityId: 5 },
    ]);
    const presence = presenceOf(state.map, 0, MAP_TEST);
    expect(presence[tileAt(12)]).toBeCloseTo(0.7, 12);
    expect(presence[tileAt(11)]).toBeCloseTo(0.7, 12);
    expect(presence[tileAt(13)]).toBeCloseTo(1, 12);
  });

  it("citiesInRange counts from any office", () => {
    const state = handMap(spec());
    // The HQ is at col 10: cities 0 (0), 1 (5) and 2 (9) are within 9.
    expect(citiesInRange(state.map, 0, 5)).toEqual([0, 1]);
    expect(citiesInRange(state.map, 0, 9)).toEqual([0, 1, 2]);
    expect(citiesInRange(state.map, 0, 0)).toEqual([0]);
    const branched = withOffices(state, [{ companyId: 0, cityId: 3 }]);
    expect(citiesInRange(branched.map, 0, 3)).toEqual([0, 3, 4]);
    expect(citiesInRange(state.map, 2, 50)).toEqual([]);
  });

  it("sharedCities", () => {
    const state = withOffices(handMap(spec()), [
      { companyId: 0, cityId: 1 },
      { companyId: 0, cityId: 4 },
      { companyId: 3, cityId: 1 },
      { companyId: 3, cityId: 2 },
    ]);
    expect(sharedCities(state.map, 0, 3)).toEqual([1, 4]);
    expect(sharedCities(state.map, 3, 0)).toEqual([1, 4]);
    expect(sharedCities(state.map, 0, 2)).toEqual([]);
  });

  it("branchesOf leaves out the HQ", () => {
    const state = withOffices(handMap(spec()), [{ companyId: 0, cityId: 1 }]);
    expect(branchesOf(state.map, 0).map((office) => office.cityId)).toEqual([1]);
    expect(branchesOf(state.map, 3)).toEqual([]);
  });

  it("a bonus counts once however many offices give it", () => {
    const state = handMap(spec());
    expect(bonusFactor(state.map, 0, "valuation", MAP_TEST)).toBe(1);
    expect(hasBonus(state.map, 0, "valuation", MAP_TEST)).toBe(false);

    const one = withOffices(state, [{ companyId: 0, cityId: 1 }]);
    expect(hasBonus(one.map, 0, "valuation", MAP_TEST)).toBe(true);
    expect(bonusFactor(one.map, 0, "valuation", MAP_TEST)).toBeCloseTo(1.1, 12);

    const two = withOffices(state, [
      { companyId: 0, cityId: 1 },
      { companyId: 0, cityId: 2 },
    ]);
    expect(bonusFactor(two.map, 0, "valuation", MAP_TEST)).toBeCloseTo(1.1, 12);
    expect(bonusFactor(two.map, 0, "productWork", MAP_TEST)).toBe(1);
  });

  it("demandReached is the demand on the tiles a company reaches", () => {
    // No office: nothing is reached.
    expect(demandReached(handMap(spec()).map, 1, MAP_TEST)).toBe(0);

    // Every company's HQ is in the first city, so each starts with users it reaches.
    const everyHq = [0, 1, 2, 3].map((companyId) => ({ companyId, cityId: 0, hq: true }));
    // One city on a small all-land board, the HQ in it: its radius covers every tile, so all the demand is reached.
    const alone = handMap({ width: 3, height: 3, cities: [{ type: "consumerMetro", col: 1, row: 1 }], offices: everyHq });
    expect(demandReached(alone.map, 0, MAP_TEST)).toBeCloseTo(1, 12);

    // Two cities far apart: the HQ reaches the first one's demand, a branch in the second adds that city's.
    const apart = handMap({
      width: 20,
      height: 3,
      cities: [
        { type: "consumerMetro", col: 2, row: 1 },
        { type: "techValley", col: 17, row: 1 },
      ],
      offices: everyHq,
    });
    const before = demandReached(apart.map, 0, MAP_TEST);
    const after = demandReached(withOffices(apart, [{ companyId: 0, cityId: 1 }]).map, 0, MAP_TEST);
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(1);
    expect(after).toBeGreaterThan(before);
    expect(after).toBeLessThanOrEqual(1 + 1e-12);
  });
});
