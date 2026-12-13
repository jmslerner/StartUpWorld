import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import { withMap } from "../../map/testKit";
import { careerHelp } from "../careerHelp";
import { mapHelp } from "./mapHelp";

const MAP_SECTIONS = ["The map", "Your home city", "Offices and reach", "Orders", "Scouting", "Campaigns and poaching", "Dev teams", "Rent and compute", "Buying a rival"];

const sectionOf = (title: string, config = MAP_CAREER): string => mapHelp(config).find((section) => section.title === title)?.text ?? "";

describe("how to play the map career", () => {
  it("the map's sections, then the career's without the office, the market and sound, its year in the map's words", () => {
    const career = careerHelp(MAP_CAREER).filter((section) => !["The 3D office", "The market", "Sound"].includes(section.title));
    expect(mapHelp(MAP_CAREER).map((section) => section.title)).toEqual([...MAP_SECTIONS, ...career.map((section) => section.title)]);
    const own = mapHelp(MAP_CAREER).slice(MAP_SECTIONS.length);
    for (const [index, section] of own.entries()) {
      if (section.title !== "One year at a time") expect(section).toEqual(career[index]);
    }
  });

  it("one year at a time: orders, the plan, End, then the rivals one after the other; never all planning at once", () => {
    const year = sectionOf("One year at a time");
    for (const words of ["orders", "End", "one after the other", "news card"]) expect(year).toContain(words);
    expect(year).not.toContain("at the same time");
    expect(year).not.toBe(careerHelp(MAP_CAREER).find((section) => section.title === "One year at a time")?.text);
  });

  it("promises no sound and no Sound menu, which the map career's screen does not have", () => {
    const all = mapHelp(MAP_CAREER)
      .map((section) => `${section.title} ${section.text}`)
      .join(" ");
    expect(all).not.toMatch(/sound/i);
  });

  it("its numbers are the config's", () => {
    expect(sectionOf("Orders")).toContain("3 orders");
    expect(sectionOf("Orders", withMap({ orders: { base: 5 } }))).toContain("5 orders");
    expect(sectionOf("Offices and reach")).toContain("3 hexes");
    expect(sectionOf("Offices and reach", withMap({ reach: { hqRadius: 4, branchRadius: 1 } }))).toMatch(/4 hexes.*1 hex\b/);
    expect(sectionOf("Scouting", withMap({ fog: { scoutRadius: 2, scoutRange: 6 } }))).toMatch(/2 hexes.*6 hexes/);
    expect(sectionOf("Rent and compute")).toContain("2022");
    expect(sectionOf("The map")).toContain("14 cities");
  });

  it("no section says turn or quarter", () => {
    const all = mapHelp(MAP_CAREER)
      .map((section) => `${section.title} ${section.text}`)
      .join(" ");
    expect(all).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
  });
});
