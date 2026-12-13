import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { withMap } from "../../map/testKit";
import { mapHelp } from "./mapHelp";

// The shipped numbers are tuned (the build plan's Task 18), so every number read here in words is one the test sets
// itself: the buyouts' own, and the dev teams' where they are said.

const SHIPPED = MAP_CAREER.map.buyout;

/** The game's config with the buyouts' numbers as given over the shipped ones; `perYear` 0 switches buyouts off. */
const config = (buyout: Partial<typeof SHIPPED>, teams = true): MapCareerConfig =>
  withMap({ buyout: { ...SHIPPED, ...buyout }, ...(teams ? {} : { units: { cap: { ...MAP_CAREER.map.units.cap, max: 0 } } }) }, MAP_CAREER);

const ON = config({ perYear: 1, weakRatio: 0.4, premium: 1.5, floorSalaryYears: 0.5, base: 0.4, min: 0.05, max: 0.95 });
const OFF = config({ perYear: 0, weakRatio: 0.4, premium: 1.5, floorSalaryYears: 0.5, base: 0.4, min: 0.05, max: 0.95 });

const titles = (of: MapCareerConfig): string[] => mapHelp(of).map((section) => section.title);
const sectionOf = (title: string, of: MapCareerConfig): string => mapHelp(of).find((section) => section.title === title)?.text ?? "";
const buying = (of: MapCareerConfig): string => sectionOf("Buying a rival", of);

/** What the section says on the numbers of ON, with the price's clause and the bids as given. */
const sectionFor = (price: string, bids: string): string =>
  "You can buy a weakened rival with an order. A rival is weakened when it is short of cash, has been rescued, or, once your company is worth something, is worth 40% of it or less. " +
  price +
  " Its board answers at once: the chance starts at 40%, the order lists what moves it, and it is never under 5% or over 95%. " +
  "A refusal costs you only the order. If the board says yes, the rival gives no more orders, and as the year closes its users become yours tile by tile, its offices become your branches in cities where you have none, " +
  `its people join you while your largest office has room, and its cash is yours. You may make ${bids}, and none in the last year. ` +
  "A rival may buy another the same way, and you are told of every bid. Nobody can buy your company.";

const PRICE = "The price is 1.5 times what it was worth as last year closed, and never less than half a year of its payroll; it comes from your cash, and is not one of the year's costs.";

describe("how to play the map career, and buying a rival", () => {
  it("Buying a rival comes after Rent and compute, with the config's numbers", () => {
    expect(titles(ON).indexOf("Buying a rival")).toBe(titles(ON).indexOf("Rent and compute") + 1);
    // Last of the map's own sections: the career's follow.
    expect(titles(ON)[titles(ON).indexOf("Buying a rival") + 1]).toBe("The goal");
    expect(buying(ON)).toBe(sectionFor(PRICE, "one bid a year"));

    // Every number of the section, each set to a value of its own.
    const other = config({ perYear: 3, weakRatio: 0.25, premium: 2, floorSalaryYears: 2, base: 0.35, min: 0.2, max: 0.8 });
    const text = buying(other);
    for (const words of [
      "is worth 25% of it or less",
      "The price is 2 times what it was worth as last year closed, and never less than 2 years of its payroll",
      "the chance starts at 35%",
      "it is never under 20% or over 80%",
      "You may make 3 bids a year, and none in the last year.",
    ]) {
      expect(text, words).toContain(words);
    }
    for (const gone of ["40%", "1.5 times", "half a year", "one bid", "5% or over 95%"]) expect(text).not.toContain(gone);
    // A quarter of a year, as a number the section may be tuned to.
    expect(buying(config({ floorSalaryYears: 0.25 }))).toContain("never less than three months of its payroll;");
  });

  it("with no floor it names none", () => {
    const text = buying(config({ perYear: 1, weakRatio: 0.4, premium: 1.5, floorSalaryYears: 0, base: 0.4, min: 0.05, max: 0.95 }));
    expect(text).toBe(sectionFor("The price is 1.5 times what it was worth as last year closed; it comes from your cash, and is not one of the year's costs.", "one bid a year"));
    expect(text).not.toMatch(/payroll|never less than/);
  });

  it("none with the switch off, and no other section changes", () => {
    expect(titles(OFF)).not.toContain("Buying a rival");
    expect(titles(OFF)).toEqual(titles(ON).filter((title) => title !== "Buying a rival"));
    // Every section but the two that name a bought rival's people and teams reads as it does with buyouts on.
    for (const section of mapHelp(OFF)) {
      if (section.title !== "Dev teams") expect(section.text, section.title).toBe(sectionOf(section.title, ON));
    }
    // Nothing a player reads says a thing of buying.
    for (const section of mapHelp(OFF)) expect(`${section.title} ${section.text}`, section.title).not.toMatch(/\bbuy|bought|\bbids?\b|buyout|weakened/i);
    // And the same on the shipped numbers, with the switch turned off there.
    for (const section of mapHelp(withMap({ buyout: { ...SHIPPED, perYear: 0 } }, MAP_CAREER))) {
      expect(`${section.title} ${section.text}`, section.title).not.toMatch(/\bbuy|bought|\bbids?\b|buyout|weakened/i);
    }
  });

  it("a bought rival's dev teams join you, said where dev teams are", () => {
    const joined = "When you buy a rival, its dev teams join you while you have room for them.";
    expect(sectionOf("Dev teams", ON)).toContain(joined);
    expect(sectionOf("Dev teams", ON).endsWith(joined)).toBe(true);
    // With buyouts off the section is the same less that sentence.
    expect(sectionOf("Dev teams", OFF)).not.toContain("buy");
    expect(sectionOf("Dev teams", ON)).toBe(`${sectionOf("Dev teams", OFF)} ${joined}`);
    // With no dev teams in the game there is no such section, and nothing of dev teams in the buying one.
    const noTeams = config({ perYear: 1, weakRatio: 0.4, premium: 1.5, floorSalaryYears: 0.5, base: 0.4, min: 0.05, max: 0.95 }, false);
    expect(titles(noTeams)).not.toContain("Dev teams");
    expect(buying(noTeams)).toBe(buying(ON));
    for (const section of mapHelp(noTeams)) expect(`${section.title} ${section.text}`).not.toMatch(/dev team/i);
  });

  it("it says no turn, quarter or sound", () => {
    for (const of of [ON, config({ perYear: 2 }), config({ floorSalaryYears: 0 }), MAP_CAREER]) {
      const text = `Buying a rival ${buying(of)}`;
      expect(text).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
      expect(text).not.toMatch(/sound/i);
    }
    const all = mapHelp(ON)
      .map((section) => `${section.title} ${section.text}`)
      .join(" ");
    expect(all).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
    expect(all).not.toMatch(/sound/i);
  });

  it("it says nobody can buy your company", () => {
    for (const of of [ON, config({ perYear: 2 }), config({ floorSalaryYears: 0 }), MAP_CAREER]) expect(buying(of)).toContain("Nobody can buy your company.");
    // A rival buying another, and every bid told, are said, too.
    expect(buying(ON)).toContain("A rival may buy another the same way, and you are told of every bid.");
  });
});
