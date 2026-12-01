import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { handOutCandidates } from "../engine/hiring";
import type { HiringBid } from "../engine/hiring";
import { hireByReach, privateCandidates } from "./hiring";
import { handMap, MAP_TEST } from "./testKit";
import type { HandMapSpec } from "./testKit";
import type { MapCareerState } from "./types";

/** MAP_TEST with this many candidates a year. */
const withCandidates = (candidatesPerTurn: number): MapCareerConfig => ({
  ...MAP_TEST,
  hiring: { ...MAP_TEST.hiring, candidatesPerTurn },
});

// Private shares: a tech valley and a university town 0.25, an offshore hub 0.5, the others 0.
const CITIES: HandMapSpec["cities"] = [
  { type: "techValley", col: 2, row: 2 }, // 0
  { type: "offshoreHub", col: 8, row: 2 }, // 1
  { type: "universityTown", col: 14, row: 2 }, // 2
  { type: "consumerMetro", col: 20, row: 2 }, // 3
  { type: "powerTown", col: 26, row: 2 }, // 4
  { type: "financeHub", col: 32, row: 2 }, // 5: the Incumbent's home
];

/** Company 0 with an office in each of these cities, the first its HQ. */
const officesIn = (cityIds: readonly number[], config: MapCareerConfig): MapCareerState =>
  handMap(
    {
      width: 36,
      height: 5,
      cities: CITIES,
      offices: [
        ...cityIds.map((cityId, i) => ({ companyId: 0, cityId, hq: i === 0 })),
        { companyId: 3, cityId: 5, hq: true },
      ],
    },
    config,
  );

const bid = (id: number, hype: number, wanted: number, own: number): HiringBid & { readonly private: number } => ({
  id,
  hype,
  tieKey: 0,
  wanted,
  private: own,
});

describe("private candidates", () => {
  it("an office in a city with a private share gives round(share × the year's candidates)", () => {
    const two = withCandidates(2);
    const ten = withCandidates(10);
    expect(privateCandidates(officesIn([0], two), 0, two)).toBe(1); // 0.25 × 2 = 0.5, rounded up
    expect(privateCandidates(officesIn([1], two), 0, two)).toBe(1); // 0.5 × 2
    expect(privateCandidates(officesIn([0], ten), 0, ten)).toBe(3); // 0.25 × 10 = 2.5, rounded up
    expect(privateCandidates(officesIn([3], ten), 0, ten)).toBe(0); // a consumer metro has no private share
    expect(privateCandidates(officesIn([4], ten), 0, ten)).toBe(0);
    // Summed over the offices, the HQ among them: 3 + 5 + 3 + 0.
    expect(privateCandidates(officesIn([0, 1, 2, 3], ten), 0, ten)).toBe(11);
    // The Incumbent, at home in a finance hub, and a company with no office have none.
    expect(privateCandidates(officesIn([0, 1], ten), 3, ten)).toBe(0);
    expect(privateCandidates(officesIn([0, 1], ten), 1, ten)).toBe(0);
  });
});

describe("hiring by reach", () => {
  it("private candidates go to their company first", () => {
    // Company 1 has the higher hype and would take the one shared candidate; company 0's two come from its own.
    const result = hireByReach(1, [bid(0, 10, 2, 2), bid(1, 50, 3, 0)]);
    expect(result.privateHired).toEqual({ 0: 2, 1: 0 });
    expect(result.hired).toEqual({ 0: 2, 1: 1 });
    expect(result.picks).toEqual([1]);
    expect(result.candidates).toBe(1);
  });

  it("it hires no more than it wants", () => {
    const result = hireByReach(10, [bid(0, 10, 1, 4), bid(1, 50, 0, 3)]);
    expect(result.hired).toEqual({ 0: 1, 1: 0 });
    expect(result.privateHired).toEqual({ 0: 1, 1: 0 });
    expect(result.picks).toEqual([]);
  });

  it("spare private candidates join the shared pool", () => {
    // Company 0 wants one of its four; the other three and company 1's two join the one shared candidate.
    const result = hireByReach(1, [bid(0, 10, 1, 4), bid(1, 50, 0, 2), bid(2, 30, 9, 0)]);
    expect(result.candidates).toBe(6);
    expect(result.privateHired).toEqual({ 0: 1, 1: 0, 2: 0 });
    expect(result.hired).toEqual({ 0: 1, 1: 0, 2: 6 });
    expect(result.picks).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it("private candidates nobody hires leave every count whole", () => {
    const result = hireByReach(0, [bid(0, 10, 0, 3), bid(1, 50, 0, 0)]);
    expect(result).toEqual({ hired: { 0: 0, 1: 0 }, privateHired: { 0: 0, 1: 0 }, picks: [], candidates: 3 });
  });

  it("with no private candidates it is handOutCandidates", () => {
    const bids = [bid(0, 10, 3, 0), bid(1, 50, 2, 0), bid(2, 50, 4, 0), bid(3, 20, 0, 0)].map((entry, i) => ({
      ...entry,
      tieKey: 1 - i / 10,
    }));
    for (const shared of [0, 1, 4, 7, 20]) {
      const career = handOutCandidates(shared, bids);
      const result = hireByReach(shared, bids);
      expect(result.hired).toEqual(career.hired);
      expect(result.picks).toEqual(career.picks);
      expect(result.candidates).toBe(shared);
      expect(result.privateHired).toEqual({ 0: 0, 1: 0, 2: 0, 3: 0 });
    }
  });
});
