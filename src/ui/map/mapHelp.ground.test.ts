import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { withMap } from "../../map/testKit";
import { mapHelp } from "./mapHelp";

// The shipped numbers are tuned (the build plan's Task 11 and 18), so every number read here in words is one the test
// sets itself.

const SHIPPED = MAP_CAREER.map.units;

/**
 * The game's config with dev teams on (`max` at most; 0 switches them off), a team's presence and radius, and the work
 * of a team alone on a × 1 tile (`work`, with the lone team's crowding at 1) as given.
 */
const config = (teamPresence: number, teamRadius: number, work = 1, max = 4): MapCareerConfig =>
  withMap(
    {
      units: { cap: { base: 1, perBranch: 1, max }, devTeam: { ...SHIPPED.devTeam, work, crowding: [1, 0.75, 0.6, 0.5] } },
      reach: { teamPresence, teamRadius },
    },
    MAP_CAREER,
  );

const ON = config(0.4, 2);
const NO_PRESENCE = config(0, 2);
const OFF = config(0.4, 2, 1, 0);

const titles = (of: MapCareerConfig): string[] => mapHelp(of).map((section) => section.title);
const sectionOf = (title: string, of: MapCareerConfig): string => mapHelp(of).find((section) => section.title === title)?.text ?? "";

/** The sentence a team's presence adds to the Dev teams section, as it reads on the numbers set here. */
const PRESENCE =
  "A team also wins you users: it gives you presence where it stands, 0.4 on its own tile where an office gives 1, and less on the tiles within 2 hexes of it. " +
  "It needs no office of yours for that, and where you have one the two add up. The users it wins stay yours when it walks on. ";

describe("how to play the map career, and the ground a dev team wins", () => {
  it("Dev teams says what a team's presence is, from the config", () => {
    const text = sectionOf("Dev teams", ON);
    for (const words of [
      "0.4 on its own tile where an office gives 1",
      "within 2 hexes of it",
      "the two add up",
      "stay yours when it walks on",
      "It needs no office of yours for that",
    ]) {
      expect(text).toContain(words);
    }
    // The whole sentence, and its place: after the walking, before the sight.
    expect(text).toContain(`${PRESENCE}A team keeps the ground within`);
    expect(text.indexOf("A team also wins you users")).toBeGreaterThan(text.indexOf("Disbanding a team is free too"));

    // Another presence and another radius: the numbers are the config's.
    const other = sectionOf("Dev teams", config(0.75, 1));
    expect(other).toContain("0.75 on its own tile where an office gives 1, and less on the tiles within 1 hex of it.");
    expect(other).not.toContain("0.4 on its own tile");
    expect(other).not.toContain("tiles within 2 hexes");
    expect(sectionOf("Dev teams", config(1, 3))).toContain("1 on its own tile where an office gives 1, and less on the tiles within 3 hexes of it.");
  });

  it("with a radius of 0 it names no tiles round it", () => {
    const text = sectionOf("Dev teams", config(0.4, 0));
    expect(text).toContain("0.4 on its own tile where an office gives 1. It needs no office of yours for that, and where you have one the two add up.");
    expect(text).not.toMatch(/and less on the tiles/);
    expect(text).not.toMatch(/within 0/);
    expect(text).toContain("stay yours when it walks on");
  });

  it("no such sentence with the presence at 0, and none with teams off", () => {
    // Teams on and no presence: the section is the presence's sentence short, word for word.
    const bare = sectionOf("Dev teams", NO_PRESENCE);
    expect(bare).not.toContain("wins you users");
    expect(bare).not.toMatch(/presence/i);
    expect(sectionOf("Dev teams", ON).replace(PRESENCE, "")).toBe(bare);
    // The presence moves nothing else of the section.
    expect(sectionOf("Dev teams", config(0.9, 1)).replace(/A team also wins you users.*?walks on\. /, "")).toBe(bare);

    // Teams off: no section, and no section says a team wins users.
    expect(titles(OFF)).not.toContain("Dev teams");
    for (const section of mapHelp(OFF)) {
      expect(`${section.title} ${section.text}`).not.toMatch(/dev team/i);
      expect(section.text).not.toContain("wins you users");
    }
    // With the presence at 0 and teams off, the same.
    expect(titles(config(0, 2, 1, 0))).toEqual(titles(OFF));
  });

  it("what a × 1 tile is worth is said, from the config", () => {
    const text = (work: number, of = config(0.4, 2, work)): string => sectionOf("Dev teams", of);
    expect(text(0.4)).toContain("Alone on a × 1 tile a team adds 0.4 Product work a year. Where a team stands multiplies its work:");
    expect(text(1)).toContain("Alone on a × 1 tile a team adds 1 Product work a year. Where a team stands multiplies its work:");
    expect(text(2.5)).toContain("adds 2.5 Product work a year");
    // It is said with the presence at 0 as well: the section gave each place's multiplier and never what is multiplied.
    expect(text(0.4, config(0, 2, 0.4))).toContain("Alone on a × 1 tile a team adds 0.4 Product work a year. ");
    expect(text(0.4)).not.toContain("adds 1 Product");
    // After the walking and the disbanding, before the places' multipliers.
    const at = text(1).indexOf("Alone on a × 1 tile");
    expect(at).toBeGreaterThan(text(1).indexOf("Disbanding a team is free too, and ends its upkeep."));
    expect(at).toBeLessThan(text(1).indexOf("Where a team stands multiplies its work"));
    // Work times the lone team's crowding, written whole: 1.5 × 0.6 is 0.8999999999999999 to the machine.
    const awkward = withMap({ units: { devTeam: { ...SHIPPED.devTeam, work: 1.5, crowding: [0.6, 0.5] } } }, ON);
    expect(sectionOf("Dev teams", awkward)).toContain("adds 0.9 Product work a year.");
  });

  it("The map is true with and without teams", () => {
    for (const of of [ON, NO_PRESENCE, OFF, config(0, 2, 1, 0), MAP_CAREER]) {
      const text = sectionOf("The map", of);
      expect(text).toContain("and a company wins them only on the tiles it reaches.");
      expect(text).not.toContain("its offices reach");
      expect(text).not.toMatch(/dev team/i);
    }
    // No section but Orders differs between teams on and off (the Dev teams section is the one teams add).
    for (const [on, off] of [[ON, OFF], [NO_PRESENCE, OFF], [ON, config(0, 2, 1, 0)]] as const) {
      expect(titles(on)).toEqual(titles(off).flatMap((title) => (title === "Rent and compute" ? ["Dev teams", title] : [title])));
      for (const section of mapHelp(off)) {
        if (section.title !== "Orders") expect(section.text, section.title).toBe(sectionOf(section.title, on));
      }
    }
    // "Offices and reach" is as it was.
    expect(sectionOf("Offices and reach", ON)).toContain("Your presence is strongest at an office and falls to 70% with each hex out;");
    expect(sectionOf("Offices and reach", ON)).toContain("each tile's new users are shared between the companies that reach it by pull and presence.");
    expect(sectionOf("Offices and reach", ON)).not.toMatch(/dev team/i);
  });

  it("no turn, quarter or sound", () => {
    for (const of of [ON, config(0.4, 0), NO_PRESENCE, OFF, MAP_CAREER]) {
      for (const title of ["The map", "Dev teams", "Orders"]) {
        const text = `${title} ${sectionOf(title, of)}`;
        expect(text).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
        expect(text).not.toMatch(/sound/i);
      }
    }
  });
});
