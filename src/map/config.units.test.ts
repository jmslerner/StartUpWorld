import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import type { UnitRules } from "../config";
import { MAP_CAREER_DESIGN, MAP_DESIGN } from "../config.design";
import { changedNumbers } from "../sim/changes";
import { MAP_TEST, TEAMS, TEAMS_DESIGN } from "./testKit";

const whole = (value: number): boolean => Number.isInteger(value);

describe("the map career's config: dev teams", () => {
  it("the design's dev team numbers, with the switch off; the game's switch on", () => {
    expect(MAP_DESIGN.units).toEqual({
      cap: { base: 1, perBranch: 1, max: 0 }, moves: 3, hillsCost: 2, sight: 2,
      devTeam: { priceSalaryYears: 0.5, upkeepSalaryYears: 1, work: 1, openGround: 0.5, crowding: [1, 0.75, 0.6, 0.5],
        talent: { consumerMetro: 1, techValley: 2, financeHub: 1, universityTown: 1.5, powerTown: 0.75, offshoreHub: 1.25 } },
    });
    // The block's numbers the game runs on that are not the design's: the switch, then each one Task 11 tunes.
    expect(changedNumbers(MAP_DESIGN.units, MAP_CAREER.map.units)).toEqual([
      { path: "cap.max", start: 0, now: 4 },
      { path: "devTeam.upkeepSalaryYears", start: 1, now: 0.25 },
    ]);
  });

  it("the bots' and the simulator's numbers for teams", () => {
    const { personalities, teamDisbandRunway } = MAP_DESIGN.cpu;
    expect([personalities.blitzscaler.maxTeams, personalities.bootstrapper.maxTeams, personalities.incumbent.maxTeams]).toEqual([2, 2, 1]);
    expect(teamDisbandRunway).toBe(0.5);
    expect(MAP_DESIGN.baseline.maxTeams).toBe(2);
    expect(MAP_DESIGN.baseline.teamRunway).toBe(1.5);
    expect(MAP_DESIGN.sim.targets.neverHiresShare).toEqual([0.4, 0.8]);
  });

  it("numbers a walk can be worked out with, in the design and in the game", () => {
    const blocks: [string, UnitRules, readonly string[]][] = [
      ["the design", MAP_DESIGN.units, Object.keys(MAP_DESIGN.cityTypes)],
      ["the game", MAP_CAREER.map.units, Object.keys(MAP_CAREER.map.cityTypes)],
    ];
    for (const [name, units, cityTypes] of blocks) {
      const { cap, moves, hillsCost, sight, devTeam } = units;
      expect([moves, hillsCost, sight].every(whole), name).toBe(true);
      expect(moves, name).toBeGreaterThanOrEqual(1);
      expect(hillsCost, name).toBeGreaterThanOrEqual(1);
      expect(hillsCost, name).toBeLessThanOrEqual(moves);
      expect(sight, name).toBeGreaterThanOrEqual(0);
      for (const count of [cap.base, cap.perBranch, cap.max]) {
        expect(whole(count), name).toBe(true);
        expect(count, name).toBeGreaterThanOrEqual(0);
      }

      expect(Object.keys(devTeam.talent).sort(), name).toEqual(cityTypes.slice().sort());
      for (const talent of Object.values(devTeam.talent)) expect(talent, name).toBeGreaterThan(0);
      expect(devTeam.openGround, name).toBeGreaterThan(0);

      const { crowding } = devTeam;
      expect(crowding.length, name).toBeGreaterThan(0);
      expect(crowding[0], name).toBe(1);
      crowding.forEach((share, index) => {
        expect(share, name).toBeGreaterThan(0);
        if (index > 0) expect(share, name).toBeLessThanOrEqual(crowding[index - 1] as number);
      });

      expect(devTeam.priceSalaryYears, name).toBeGreaterThanOrEqual(0);
      expect(devTeam.upkeepSalaryYears, name).toBeGreaterThanOrEqual(0);
    }
  });

  it("TEAMS and TEAMS_DESIGN switch the teams on and change nothing else", () => {
    const on = { base: 1, perBranch: 1, max: 4 };
    expect(TEAMS.map.units.cap).toEqual(on);
    expect(TEAMS.map.units).toEqual({ ...MAP_TEST.map.units, cap: on });
    expect({ ...TEAMS.map, units: null }).toEqual({ ...MAP_TEST.map, units: null });
    expect({ ...TEAMS, map: null }).toEqual({ ...MAP_TEST, map: null });

    expect(TEAMS_DESIGN.map.units.cap).toEqual(on);
    expect(TEAMS_DESIGN.map.units).toEqual({ ...MAP_CAREER_DESIGN.map.units, cap: on });
    expect({ ...TEAMS_DESIGN.map, units: null }).toEqual({ ...MAP_CAREER_DESIGN.map, units: null });
    expect({ ...TEAMS_DESIGN, map: null }).toEqual({ ...MAP_CAREER_DESIGN, map: null });
  });
});
