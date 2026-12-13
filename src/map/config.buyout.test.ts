import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import type { MapRules } from "../config";
import { MAP_DESIGN } from "../config.design";
import type { BuyoutReason } from "./types";
import { BUYOUTS, BUYOUTS_DESIGN, TEAMS, TEAMS_DESIGN } from "./testKit";

const REASONS: readonly BuyoutReason[] = ["runway", "rescued", "hype", "bootstrapper", "public"];

describe("the map career's config: buyouts", () => {
  it("the design's buyout numbers, with the switch off; the game's switch on", () => {
    expect(MAP_DESIGN.buyout).toEqual({
      perYear: 0,
      weakRatio: 0.5,
      weakRunway: 1,
      premium: 1.3,
      floorSalaryYears: 1,
      base: 0.5,
      min: 0.1,
      max: 0.9,
      reasons: { runway: 0.3, rescued: 0.2, hype: 0.1, bootstrapper: -0.3, public: -0.2 },
      botYears: 3,
      botBidAt: 0.5,
    });
    expect(MAP_CAREER.map.buyout.perYear).toBeGreaterThan(0);
  });

  it("numbers a bid can be worked out with, in the design and in the game", () => {
    const blocks: [string, MapRules][] = [
      ["the design", MAP_DESIGN],
      ["the game", MAP_CAREER.map],
    ];
    for (const [name, map] of blocks) {
      const rules = map.buyout;
      expect(Number.isInteger(rules.perYear), name).toBe(true);
      expect(rules.perYear, name).toBeGreaterThanOrEqual(0);
      expect(rules.weakRatio, name).toBeGreaterThan(0);
      expect(rules.weakRatio, name).toBeLessThanOrEqual(1);
      expect(Number.isFinite(rules.weakRunway), name).toBe(true);
      expect(rules.weakRunway, name).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(rules.floorSalaryYears), name).toBe(true);
      expect(rules.floorSalaryYears, name).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(rules.premium), name).toBe(true);
      expect(rules.premium, name).toBeGreaterThan(0);
      expect(Number.isFinite(rules.botYears), name).toBe(true);
      expect(rules.botYears, name).toBeGreaterThan(0);
      expect(rules.min, name).toBeGreaterThanOrEqual(0);
      expect(rules.min, name).toBeLessThanOrEqual(rules.base);
      expect(rules.base, name).toBeLessThanOrEqual(rules.max);
      expect(rules.max, name).toBeLessThanOrEqual(1);
      expect(rules.botBidAt, name).toBeGreaterThanOrEqual(0);
      expect(rules.botBidAt, name).toBeLessThanOrEqual(1);
      expect(Object.keys(rules.reasons).sort(), name).toEqual([...REASONS].sort());
      for (const reason of REASONS) expect(Number.isFinite(rules.reasons[reason]), `${name}: ${reason}`).toBe(true);
    }
  });

  it("BUYOUTS and BUYOUTS_DESIGN switch buyouts on and change nothing else", () => {
    expect(BUYOUTS.map.buyout).toEqual({ ...TEAMS.map.buyout, perYear: 1 });
    expect(TEAMS.map.buyout.perYear).toBe(0);
    expect({ ...BUYOUTS.map, buyout: null }).toEqual({ ...TEAMS.map, buyout: null });
    expect({ ...BUYOUTS, map: null }).toEqual({ ...TEAMS, map: null });

    expect(BUYOUTS_DESIGN.map.buyout).toEqual({ ...TEAMS_DESIGN.map.buyout, perYear: 1 });
    expect(TEAMS_DESIGN.map.buyout.perYear).toBe(0);
    expect({ ...BUYOUTS_DESIGN.map, buyout: null }).toEqual({ ...TEAMS_DESIGN.map, buyout: null });
    expect({ ...BUYOUTS_DESIGN, map: null }).toEqual({ ...TEAMS_DESIGN, map: null });
  });
});
