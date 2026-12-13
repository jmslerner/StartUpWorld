import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { withMap } from "../../map/testKit";
import { mapTourSteps } from "./mapTour";

/** The game's config with dev teams on (`max` at most; 0 off) and a team's presence as given. */
const config = (max: number, teamPresence: number): MapCareerConfig =>
  withMap({ units: { cap: { base: 1, perBranch: 1, max } }, reach: { teamPresence } }, MAP_CAREER);

const ON = config(4, 0.5);
const NO_PRESENCE = config(4, 0);
const OFF = config(0, 0.5);

/** What the orders step ends with when a team wins users, and when it does not (the last build's). */
const WINS = " A dev team, hired with an order where you have an office, walks the map, builds your product faster and wins you users where it stands.";
const BUILDS = " A dev team, hired with an order where you have an office, walks the map and builds your product faster.";

const stepOf = (id: string, of: MapCareerConfig): string => mapTourSteps(of).find((step) => step.id === id)?.text ?? "";

describe("the map career's start tour, and the ground a dev team wins", () => {
  it("the orders step says a team wins users, with the ground on", () => {
    const off = stepOf("office", OFF);
    expect(off).not.toBe("");
    expect(off).not.toMatch(/dev team/i);
    // On: the off text plus the new sentence. With the presence at 0 and teams on: plus the one it was.
    expect(stepOf("office", ON)).toBe(`${off}${WINS}`);
    expect(stepOf("office", NO_PRESENCE)).toBe(`${off}${BUILDS}`);
    expect(stepOf("office", NO_PRESENCE)).not.toContain("wins you users");
    // Any presence above 0 says it, whatever its size; teams off say nothing even with the presence on.
    expect(stepOf("office", config(1, 0.1))).toBe(`${off}${WINS}`);
    expect(stepOf("office", config(0, 3))).toBe(off);

    // No new step, and no other step is told differently by the ground.
    expect(mapTourSteps(ON).map((step) => step.id)).toEqual(mapTourSteps(OFF).map((step) => step.id));
    for (const step of mapTourSteps(ON)) {
      if (step.id !== "office") expect(step).toEqual(mapTourSteps(OFF).find((other) => other.id === step.id));
    }
  });

  it("Your city says the tiles you reach, for every config", () => {
    const WORDS = "and you win users only on tiles you reach. Tiles in your colour are where you have the most users.";
    for (const of of [ON, NO_PRESENCE, OFF, MAP_CAREER]) {
      const text = stepOf("city", of);
      expect(text).toContain(WORDS);
      expect(text).not.toContain("an office of yours reaches");
      expect(text).not.toMatch(/dev team/i);
    }
    // One text for every config, with the headquarters' reach from the config.
    expect(stepOf("city", ON)).toBe(stepOf("city", OFF));
    expect(stepOf("city", NO_PRESENCE)).toBe(stepOf("city", OFF));
    expect(stepOf("city", ON)).toMatch(/^Your headquarters is in your home city\. It reaches the tiles within \d+ hexes? of it, /);
  });

  it("still no turn or quarter", () => {
    for (const of of [ON, NO_PRESENCE, OFF]) {
      const all = mapTourSteps(of)
        .map((step) => `${step.title} ${step.text}`)
        .join(" ");
      expect(all).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
    }
  });
});
