import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import { withMap } from "../../map/testKit";
import { careerHelp } from "../careerHelp";
import { mapHelp } from "./mapHelp";

const MAP_SECTIONS = ["The map", "Your home city", "Offices and reach", "Orders", "Scouting", "Campaigns and poaching", "Rent and compute"];

const sectionOf = (title: string, config = MAP_CAREER): string => mapHelp(config).find((section) => section.title === title)?.text ?? "";

describe("how to play the map career", () => {
  it("the map's sections, then the career's without the office and the market", () => {
    const career = careerHelp(MAP_CAREER).filter((section) => section.title !== "The 3D office" && section.title !== "The market");
    expect(mapHelp(MAP_CAREER).map((section) => section.title)).toEqual([...MAP_SECTIONS, ...career.map((section) => section.title)]);
    expect(mapHelp(MAP_CAREER).slice(MAP_SECTIONS.length)).toEqual(career);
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
