import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import type { MapRules } from "../config";
import { MAP_DESIGN } from "../config.design";
import { GROUND, GROUND_DESIGN, TEAMS, TEAMS_DESIGN } from "./testKit";

describe("the map career's config: the ground", () => {
  it("the design holds the ground off; the game holds it on", () => {
    expect(MAP_DESIGN.reach.teamPresence).toBe(0);
    expect(MAP_DESIGN.reach.teamRadius).toBe(1);
    expect(MAP_DESIGN.cpu.teamGround).toBe(0);
    // The tuning moves these two, so the game's values are not pinned: only that the ground is on.
    expect(MAP_CAREER.map.reach.teamPresence).toBeGreaterThan(0);
    expect(MAP_CAREER.map.cpu.teamGround).toBeGreaterThanOrEqual(0);
  });

  it("numbers the ground can be worked out with, in the design and in the game", () => {
    const blocks: [string, MapRules][] = [
      ["the design", MAP_DESIGN],
      ["the game", MAP_CAREER.map],
    ];
    for (const [name, map] of blocks) {
      const { teamPresence, teamRadius } = map.reach;
      expect(Number.isFinite(teamPresence), name).toBe(true);
      expect(teamPresence, name).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(teamRadius), name).toBe(true);
      expect(teamRadius, name).toBeGreaterThanOrEqual(0);
      // So that every tile a team gives presence on is in its company's view already, and fog.ts does not change.
      expect(teamRadius, name).toBeLessThanOrEqual(map.units.sight);
      expect(Number.isFinite(map.cpu.teamGround), name).toBe(true);
      expect(map.cpu.teamGround, name).toBeGreaterThanOrEqual(0);
    }
  });

  it("GROUND and GROUND_DESIGN switch the ground on and change nothing else", () => {
    const on = { teamPresence: 0.5, teamRadius: 1 };
    expect(GROUND.map.reach).toEqual({ ...TEAMS.map.reach, ...on });
    expect({ ...GROUND.map, reach: null }).toEqual({ ...TEAMS.map, reach: null });
    expect({ ...GROUND, map: null }).toEqual({ ...TEAMS, map: null });

    expect(GROUND_DESIGN.map.reach).toEqual({ ...TEAMS_DESIGN.map.reach, ...on });
    expect(GROUND_DESIGN.map.cpu).toEqual({ ...TEAMS_DESIGN.map.cpu, teamGround: 25 });
    expect({ ...GROUND_DESIGN.map, reach: null, cpu: null }).toEqual({ ...TEAMS_DESIGN.map, reach: null, cpu: null });
    expect({ ...GROUND_DESIGN, map: null }).toEqual({ ...TEAMS_DESIGN, map: null });
  });
});
