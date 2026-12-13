import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig, UnitRules } from "../../config";
import { withMap } from "../../map/testKit";
import { mapHelp } from "./mapHelp";

// The shipped numbers are tuned (the build plan's Task 11), so every number read here in words is one the test sets.

const SHIPPED = MAP_CAREER.map.units;

/** The game's config with some of the dev teams' numbers replaced. */
const withUnits = (units: Partial<UnitRules>): MapCareerConfig => withMap({ units }, MAP_CAREER);

/**
 * Dev teams on: 1 team and 1 more a branch, `max` at most (0: switched off), walking `moves` hexes a year, at
 * × `techValley` in a tech valley, and crowding each other on a tile.
 */
const teamsConfig = (moves: number, techValley: number, max = 4): MapCareerConfig =>
  withUnits({
    cap: { base: 1, perBranch: 1, max },
    moves,
    devTeam: { ...SHIPPED.devTeam, crowding: [1, 0.75, 0.6, 0.5], talent: { ...SHIPPED.devTeam.talent, techValley } },
  });

const ON = teamsConfig(3, 2);
const OFF = teamsConfig(3, 2, 0);

/** What the Orders section says of which orders take one, with no dev teams in the game: as it read before them. */
const ORDERS_OFF = "Opening an office, a campaign, a scout and a poach each take one; closing an office, raising money and going public take none.";

const titles = (config: MapCareerConfig): string[] => mapHelp(config).map((section) => section.title);
const sectionOf = (title: string, config: MapCareerConfig): string => mapHelp(config).find((section) => section.title === title)?.text ?? "";

describe("how to play the map career, with dev teams", () => {
  it("a Dev teams section after Campaigns and poaching, with the config's numbers", () => {
    const at = titles(ON).indexOf("Dev teams");
    expect(titles(ON)[at - 1]).toBe("Campaigns and poaching");
    expect(titles(ON)[at + 1]).toBe("Rent and compute");

    const text = sectionOf("Dev teams", ON);
    for (const words of ["4 at most", "3 hexes a year", "× 2"]) expect(text).toContain(words);
    const other = sectionOf("Dev teams", teamsConfig(4, 3));
    for (const words of ["4 at most", "4 hexes a year", "× 3"]) expect(other).toContain(words);
    expect(other).not.toContain("3 hexes a year");
    expect(other).not.toContain("tech valley × 2");

    // Every number of the section, each set here to a value of its own.
    const all = sectionOf(
      "Dev teams",
      withUnits({
        cap: { base: 2, perBranch: 3, max: 9 },
        moves: 5,
        hillsCost: 4,
        sight: 1,
        devTeam: {
          priceSalaryYears: 1,
          upkeepSalaryYears: 2,
          work: 1,
          openGround: 0.25,
          crowding: [1, 0.8, 0.7],
          talent: { consumerMetro: 1.1, techValley: 2.5, financeHub: 1.2, universityTown: 1.6, powerTown: 0.7, offshoreHub: 1.3 },
        },
      }),
    );
    for (const words of [
      "It costs a year of a salary at once",
      "then 2 years of a salary every year",
      "2 teams, and 3 more for each branch, 9 at most",
      "5 hexes a year",
      "hills count as 4 hexes",
      "consumer metro × 1.1",
      "tech valley × 2.5",
      "finance hub × 1.2",
      "university town × 1.6",
      "power town × 0.7",
      "offshore talent hub × 1.3",
      "open ground × 0.25",
      "with two there each works at × 0.8",
      "with three or more at × 0.7",
      "within 1 hex of it",
    ]) {
      expect(all).toContain(words);
    }

    // What the section is there to say, whatever the numbers.
    for (const words of [
      "Product work",
      "with an order",
      "where you have an office",
      "never crosses water",
      "takes no order",
      "yours or anyone's",
      "only where you can see the ground now",
    ]) {
      expect(text).toContain(words);
    }
  });

  it("an upkeep of a quarter of a year's salary is said as three months, and a whole or half year as before", () => {
    const upkeep = (upkeepSalaryYears: number): string =>
      sectionOf("Dev teams", withUnits({ cap: { base: 1, perBranch: 1, max: 4 }, devTeam: { ...SHIPPED.devTeam, upkeepSalaryYears } }));
    expect(upkeep(0.25)).toContain("then three months of a salary every year you keep it.");
    expect(upkeep(0.5)).toContain("then half a year of a salary every year you keep it.");
    expect(upkeep(1)).toContain("then a year of a salary every year you keep it.");
    expect(upkeep(2)).toContain("then 2 years of a salary every year you keep it.");
  });

  it("teams that do not crowd each other are not said to", () => {
    const crowding = (list: readonly number[]): string =>
      sectionOf("Dev teams", withUnits({ cap: { base: 1, perBranch: 1, max: 4 }, devTeam: { ...SHIPPED.devTeam, crowding: list } }));
    expect(crowding([1])).not.toBe("");
    expect(crowding([1])).not.toMatch(/crowd|same tile/);
    expect(crowding([1, 0.8])).toContain("crowd each other: with two or more there each works at × 0.8.");
    expect(crowding([1, 0.75, 0.6, 0.5])).toContain(
      "crowd each other: with two there each works at × 0.75, with three at × 0.6 and with four or more at × 0.5.",
    );
  });

  it("none with the switch off", () => {
    expect(titles(OFF)).not.toContain("Dev teams");
    expect(titles(OFF)).toEqual(titles(ON).filter((title) => title !== "Dev teams"));
    for (const section of mapHelp(OFF)) expect(`${section.title} ${section.text}`).not.toMatch(/dev team/i);
    // Every other section but Orders reads the same with teams on.
    for (const section of mapHelp(OFF)) {
      if (section.title !== "Orders") expect(section.text).toBe(sectionOf(section.title, ON));
    }
    expect(sectionOf("Orders", OFF)).toContain(ORDERS_OFF);
  });

  it("Orders names a hire among the orders that take one", () => {
    const orders = sectionOf("Orders", ON);
    expect(orders).toContain("Opening an office, a campaign, a scout, a poach and hiring a dev team each take one;");
    expect(orders).toContain("closing an office, raising money, going public, and moving or disbanding a dev team take none.");
    // The rest of the section is as it reads with teams off.
    const [before, after] = sectionOf("Orders", OFF).split(ORDERS_OFF);
    expect(orders.startsWith(before ?? "?")).toBe(true);
    expect(orders.endsWith(after ?? "?")).toBe(true);
  });

  it("the section says no turn, quarter or sound", () => {
    for (const config of [ON, teamsConfig(4, 3), MAP_CAREER]) {
      for (const title of ["Dev teams", "Orders"]) {
        const text = `${title} ${sectionOf(title, config)}`;
        expect(text).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
        expect(text).not.toMatch(/sound/i);
      }
    }
  });
});
