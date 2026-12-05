import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import { playMapCareer, runMapBatch, runMapCareer, type MapYear } from "./runMap";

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
    const played = playMapCareer(2, config);
    const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
    expect(career.map.fallback).toBe(played.state.map.generated.fallback);
    expect(career.map.spread).toBe(played.state.map.generated.spread);
    expect(career.map.unserved).toBe(sum(played.logs.map((log) => log.map.unserved)));
    expect(career.map.privateHires).toBe(sum(played.logs.flatMap((log) => log.map.privateHires)));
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

  it("it records the demand each company reaches and each home's type", () => {
    const career = runMapCareer(3, config);
    const played = playMapCareer(3, config);
    expect(Object.keys(career.map.reached).map(Number)).toEqual([...checkpointYears]);
    for (const shares of Object.values(career.map.reached)) {
      expect(shares).toHaveLength(4);
      for (const share of shares) expect(share >= 0 && share <= 1).toBe(true);
    }
    const opening = (played.years[0] as MapYear).opening;
    expect(career.map.homes).toHaveLength(4);
    const incumbent = opening.companies.findIndex((each) => each.archetype === "incumbent");
    expect(incumbent).toBeGreaterThanOrEqual(0);
    career.map.homes.forEach((type, seat) => {
      expect(type === "consumerMetro").toBe(seat === incumbent);
      const hq = opening.map.offices.find((office) => office.companyId === seat && office.hq);
      expect(type).toBe(opening.map.cities[(hq as { cityId: number }).cityId].type);
    });
  }, 60_000);
});
