import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import { formatMapReport } from "./mapReport";
import { runMapBatch, runMapCareer } from "./runMap";

const config = MAP_CAREER;
const checkpointYears = config.map.sim.checkpointYears;

describe("the map career's simulator", () => {
  it("a batch is a pure function of its seeds", () => {
    expect(runMapBatch(3, 1, config)).toEqual(runMapBatch(3, 1, config));
  }, 60_000);

  it("a map career records what a career records", () => {
    const career = runMapCareer(1, config);
    expect(career.seed).toBe(1);
    // A winner, or a wipeout.
    expect(career.winner === null).toBe(career.winnerSeat === null);
    expect(career.companies.length).toBeGreaterThanOrEqual(4);
    expect(career.companies.slice(0, 4).map((company) => company.founded)).toEqual([1, 1, 1, 1]);
    expect(career.player).toBe(career.companies[0]);
    expect(Object.keys(career.checkpoints).map(Number)).toEqual([...checkpointYears]);
    for (const snapshots of Object.values(career.checkpoints)) expect(snapshots).toHaveLength(4);
  }, 60_000);

  it("it records the map's facts", () => {
    const career = runMapCareer(2, config);
    expect(typeof career.map.fallback).toBe("boolean");
    expect(career.map.spread).toBeGreaterThanOrEqual(0);
    expect(career.map.unserved).toBeGreaterThanOrEqual(0);
    expect(career.map.privateHires).toBeGreaterThanOrEqual(0);
    const years = Object.keys(career.map.branches).map(Number);
    expect(years.sort()).toEqual(Object.keys(career.checkpoints).map(Number).sort());
    for (const year of years) {
      const branches = career.map.branches[year];
      expect(branches).toHaveLength(4);
      for (const count of branches) expect(Number.isInteger(count) && count >= 0).toBe(true);
    }
  }, 60_000);

  it("the report names the five targets, the fairness fallback and the target not yet measured", () => {
    const report = formatMapReport(runMapBatch(6, 1, config), config);
    expect(report).toContain("Targets");
    expect(report).toMatch(/fairness fallback/);
    expect(report).toContain("not measured until Phase 2");
  }, 120_000);
});
