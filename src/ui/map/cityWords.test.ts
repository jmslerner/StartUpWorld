import { describe, expect, it } from "vitest";
import type { CityType } from "../../map";
import { MAP_TEST } from "../../map/testKit";
import { bonusWords, cityTypeName, marketWords } from "./cityWords";

const TYPES: readonly CityType[] = ["consumerMetro", "techValley", "financeHub", "universityTown", "powerTown", "offshoreHub"];

describe("a city's words", () => {
  it("names every type in plain words", () => {
    expect(TYPES.map(cityTypeName)).toEqual([
      "Consumer metro",
      "Tech valley",
      "Finance hub",
      "University town",
      "Power town",
      "Offshore talent hub",
    ]);
  });

  it("says each bonus in the rules' own number", () => {
    expect(bonusWords("techValley", MAP_TEST)).toBe("Product work × 1.1 for a company with an office here");
    expect(bonusWords("financeHub", MAP_TEST)).toBe("Valuation × 1.1 for a company with an office here");
    expect(bonusWords("powerTown", MAP_TEST)).toBe("Compute cost × 0.6 for a company with an office here");
    expect(bonusWords("consumerMetro", MAP_TEST)).toBe("No bonus: the largest market");
  });

  it("says how large a market is", () => {
    expect(marketWords("consumerMetro", MAP_TEST)).toBe("the largest market");
    expect(marketWords("financeHub", MAP_TEST)).toBe("a large market");
    expect(marketWords("universityTown", MAP_TEST)).toBe("a mid-sized market");
    expect(marketWords("powerTown", MAP_TEST)).toBe("a small market");
  });

  it("every type has a name, bonus words and market words, and none says turn or quarter", () => {
    for (const type of TYPES) {
      for (const words of [cityTypeName(type), bonusWords(type, MAP_TEST), marketWords(type, MAP_TEST)]) {
        expect(words.length).toBeGreaterThan(0);
        expect(words).not.toMatch(/\b(turns?|quarters?)\b/i);
      }
    }
  });

  it("a bonus that does nothing yet says it comes later", () => {
    expect(bonusWords("universityTown", MAP_TEST)).toBe(
      "Research × 1.25 for a company with an office here, once research comes in a later version",
    );
    expect(bonusWords("universityTown", MAP_TEST)).toContain("later");
  });

  it("a no-bonus city's words say it plainly and claim no more than the rules give", () => {
    expect(bonusWords("offshoreHub", MAP_TEST)).toBe("No bonus, but a company with an office here gets first pick of some of each year's candidates");
    expect(bonusWords("offshoreHub", MAP_TEST)).not.toContain("only");
  });
});
