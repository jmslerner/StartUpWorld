import { describe, expect, it } from "vitest";
import { MAP_CAREER, CAREER } from "../config";
import { MAP_CAREER_DESIGN, MAP_DESIGN } from "../config.design";
import { STREAM } from "../engine/rng";
import { changedNumbers } from "../sim/changes";
import { MAP_TEST, withMap } from "./testKit";

describe("the map career's config", () => {
  it("MAP_CAREER without map is CAREER", () => {
    expect(Object.fromEntries(Object.entries(MAP_CAREER).filter(([key]) => key !== "map"))).toEqual(CAREER);
  });

  it("the design and the shipped config have the same keys", () => {
    const oneSided = changedNumbers(MAP_CAREER_DESIGN, MAP_CAREER).filter((change) => change.start === undefined || change.now === undefined);
    expect(oneSided).toEqual([]);
  });

  it("the generator tries 400 draws for a fair map, and the design keeps the plan's 50", () => {
    expect(MAP_CAREER.map.homes.tries).toBe(400);
    expect(MAP_DESIGN.homes.tries).toBe(50);
  });

  it("the map block is plain data that survives a JSON round trip", () => {
    expect(JSON.parse(JSON.stringify(MAP_CAREER.map))).toEqual(MAP_CAREER.map);
  });

  it("every stream id is unique, and the eleven old ones are unchanged", () => {
    expect(STREAM).toEqual({
      eventRoll: 1, eventCard: 2, eventTarget: 3, hiringOrder: 4, poachOrder: 5, poach: 6, board: 7, cpuNoise: 8,
      names: 9, poachTarget: 10, entrant: 11, mapGen: 12, mapTurnOrder: 13, mapAction: 14, mapCpu: 15, mapStory: 16,
      mapResearch: 17,
    });
    const ids = Object.values(STREAM);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("the city-type bag sums to the city count", () => {
    const { bag, count } = MAP_DESIGN.cities;
    expect(Object.values(bag).reduce((sum, n) => sum + n, 0)).toBe(count);
    expect(bag).toEqual({ consumerMetro: 3, techValley: 2, financeHub: 2, universityTown: 3, powerTown: 2, offshoreHub: 2 });
    expect(count).toBe(14);
  });

  it("every compute share names an era, and every era from 2022 has one", () => {
    const { firstYear, shareByEra } = MAP_CAREER_DESIGN.map.compute;
    const eras = MAP_CAREER_DESIGN.career.eras.filter((era) => era.firstYear >= firstYear).map((era) => era.id);
    expect(Object.keys(shareByEra).sort()).toEqual(["agents", "ambient", "winter-ai"]);
    expect(Object.keys(shareByEra).sort()).toEqual(eras.slice().sort());
    for (const id of Object.keys(shareByEra)) expect(MAP_CAREER_DESIGN.career.eras.some((era) => era.id === id)).toBe(true);
  });

  it("B4's table", () => {
    expect(MAP_DESIGN.cityTypes).toEqual({
      consumerMetro: { demand: 3, rentFactor: 1, privateShare: 0, bonus: "none", factor: 1 },
      techValley: { demand: 1.5, rentFactor: 1.5, privateShare: 0.25, bonus: "productWork", factor: 1.1 },
      financeHub: { demand: 1.5, rentFactor: 1.5, privateShare: 0, bonus: "valuation", factor: 1.1 },
      universityTown: { demand: 1, rentFactor: 0.5, privateShare: 0.25, bonus: "research", factor: 1.25 },
      powerTown: { demand: 0.5, rentFactor: 0.5, privateShare: 0, bonus: "compute", factor: 0.6 },
      offshoreHub: { demand: 0.5, rentFactor: 0.5, privateShare: 0.5, bonus: "none", factor: 1 },
    });
  });

  it("withMap replaces one number and keeps the rest", () => {
    const changed = withMap({ reach: { hqRadius: 1 } });
    expect(changed.map.reach).toEqual({ ...MAP_TEST.map.reach, hqRadius: 1 });
    expect(changed.map.grid).toBe(MAP_TEST.map.grid);
    expect(MAP_TEST.map.reach.hqRadius).toBe(MAP_DESIGN.reach.hqRadius);
    expect(changed.career).toBe(MAP_TEST.career);
  });
});
