import { describe, expect, it } from "vitest";
import { boardTile, teamBoard, TEAMS } from "./testKit";
import { stepCost, walkCost } from "./units";

const HQ = boardTile(6);
const NEAR = boardTile(7, 11);

describe("a step and a walk on the grid", () => {
  it("a tile off the grid has no step and no walk", () => {
    const { map } = teamBoard();
    const size = map.grid.width * map.grid.height;
    const off = [-1, 1.5, size, size + 1, Number.NaN, Number.POSITIVE_INFINITY];
    for (const tile of off) {
      expect(stepCost(map, 0, tile, TEAMS), `a step onto tile ${tile}`).toBeNull();
      expect(walkCost(map, 0, HQ, tile, TEAMS), `a walk to tile ${tile}`).toBeNull();
      expect(walkCost(map, 0, tile, HQ, TEAMS), `a walk from tile ${tile}`).toBeNull();
      expect(walkCost(map, 0, tile, tile, TEAMS), `a walk from tile ${tile} to itself`).toBeNull();
    }

    // The grid's own tiles are as they were: land costs 1, hills their cost, water and unexplored ground nothing.
    expect(stepCost(map, 0, NEAR, TEAMS)).toBe(1);
    expect(stepCost(map, 0, boardTile(8), TEAMS)).toBe(TEAMS.map.units.hillsCost);
    expect(stepCost(map, 0, boardTile(4), TEAMS)).toBeNull();
    expect(stepCost(map, 0, boardTile(20), TEAMS)).toBeNull();
    expect(walkCost(map, 0, HQ, NEAR, TEAMS)).toBe(2);
    expect(walkCost(map, 0, HQ, HQ, TEAMS)).toBe(0);
    expect(walkCost(map, 0, HQ, size - 1, TEAMS)).toBeNull(); // the last tile is on the grid, and unexplored
  });
});
