import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import type { MapRules } from "../config";
import { MAP_DESIGN } from "../config.design";

describe("the map career's config: the disband line and the hire gates", () => {
  it("the disband line is at or under every hire gate, in the design and in the game", () => {
    // Decision 9: a bot that sheds a team must not hire straight back (ruling 37). It sheds a team while its runway is
    // under `cpu.teamDisbandRunway`, and it hires only where the hire leaves its gate, which is no more than the runway
    // before the hire: with the line at or under every gate, no hire can follow a shed in one turn. The tuning moves
    // both sides, and this holds it to the rule.
    const blocks: [string, MapRules][] = [
      ["the design", MAP_DESIGN],
      ["the game", MAP_CAREER.map],
    ];
    for (const [name, map] of blocks) {
      const line = map.cpu.teamDisbandRunway;
      expect(Number.isFinite(line), name).toBe(true);
      const gates: [string, number][] = [
        ...Object.entries(map.cpu.personalities).map(([style, personality]): [string, number] => [`the ${style}'s least runway`, personality.minRunway]),
        ["the baseline bot's team runway", map.baseline.teamRunway],
      ];
      expect(gates.length, name).toBe(4);
      for (const [gate, runway] of gates) expect(line, `${name}: the disband line against ${gate}`).toBeLessThanOrEqual(runway);
    }
  });
});
