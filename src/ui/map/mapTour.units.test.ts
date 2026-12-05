import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { withMap } from "../../map/testKit";
import { mapTourSteps } from "./mapTour";

/** The game's config with dev teams on (`max` at most) or, at 0, off. */
const teams = (max: number): MapCareerConfig => withMap({ units: { cap: { base: 1, perBranch: 1, max } } }, MAP_CAREER);

const SENTENCE = " A dev team, hired with an order where you have an office, walks the map, builds your product faster and wins you users where it stands.";

const officeText = (config: MapCareerConfig): string => mapTourSteps(config).find((step) => step.id === "office")?.text ?? "";

describe("the map career's start tour, with dev teams", () => {
  it("the orders step says a word on dev teams when they are on, none when off", () => {
    const on = officeText(teams(4));
    const off = officeText(teams(0));
    expect(off).not.toBe("");
    expect(on).toBe(`${off}${SENTENCE}`);
    expect(off).not.toMatch(/dev team/i);

    // No new step, and no other step speaks of them.
    expect(mapTourSteps(teams(4)).map((step) => step.id)).toEqual(mapTourSteps(teams(0)).map((step) => step.id));
    for (const step of mapTourSteps(teams(4))) {
      if (step.id !== "office") expect(step).toEqual(mapTourSteps(teams(0)).find((other) => other.id === step.id));
    }
    for (const step of mapTourSteps(teams(0))) expect(`${step.title} ${step.text}`).not.toMatch(/dev team/i);
  });

  it("still no turn or quarter", () => {
    for (const config of [teams(4), teams(0)]) {
      const all = mapTourSteps(config)
        .map((step) => `${step.title} ${step.text}`)
        .join(" ");
      expect(all).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
    }
  });
});
