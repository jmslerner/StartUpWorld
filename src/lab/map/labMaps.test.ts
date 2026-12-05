import { describe, expect, it } from "vitest";
import { newGameSetup } from "../../ai/names";
import { MAP_CAREER } from "../../config";
import { CAREER_PITCHES } from "../../engine/index";
import { createMapCareer, neighbourTiles, tileDistance } from "../../map/index";
import { mapSceneFor, sameMapScene } from "../../scene/mapScene";
import { hoverTiles, labMapCareer, labMapConfig, labMapScene, MAP_LAB_DEFAULTS, mapLabOptionsFromQuery } from "./labMaps";

const LARGE = 60_000;

describe("the lab's maps", () => {
  it("the lab's first map is the career's opening, through the player's fog", () => {
    expect(MAP_LAB_DEFAULTS).toEqual({ seed: 1, size: "36x25", years: 0, reveal: false });
    expect(labMapConfig("36x25")).toBe(MAP_CAREER);
    const opening = mapSceneFor({ state: createMapCareer(newGameSetup(1, "Your Startup", "human", CAREER_PITCHES), 1, MAP_CAREER), seed: 1 });
    const scene = labMapScene(MAP_LAB_DEFAULTS);
    expect(sameMapScene(scene, opening)).toBe(true);
    // Through the fog: not every tile is in view, and the ground of what is unexplored is withheld.
    expect(scene.fog.some((fog) => fog === 0)).toBe(true);
  });

  it("the large map is 128 x 80 with 48 cities, 8 of each type", { timeout: LARGE }, () => {
    const config = labMapConfig("128x80");
    expect(config.map.grid).toEqual({ ...MAP_CAREER.map.grid, width: 128, height: 80 });
    expect(config.map.cities).toEqual({
      ...MAP_CAREER.map.cities,
      count: 48,
      bag: { consumerMetro: 8, techValley: 8, financeHub: 8, universityTown: 8, powerTown: 8, offshoreHub: 8 },
    });
    // Everything else is the career's own.
    expect({ ...config, map: { ...config.map, grid: null, cities: null } }).toEqual({ ...MAP_CAREER, map: { ...MAP_CAREER.map, grid: null, cities: null } });

    const scene = labMapScene({ ...MAP_LAB_DEFAULTS, size: "128x80", reveal: true });
    expect([scene.width, scene.height, scene.ground.length]).toEqual([128, 80, 128 * 80]);
    expect(scene.cities).toHaveLength(48);
    const byType = new Map<string, number>();
    for (const city of scene.cities) byType.set(city.type, (byType.get(city.type) ?? 0) + 1);
    expect([...byType.values()]).toEqual([8, 8, 8, 8, 8, 8]);
  });

  it("reveal shows every city, office and tile in view", () => {
    const options = { ...MAP_LAB_DEFAULTS, years: 4, reveal: true };
    const state = labMapCareer(options);
    const scene = labMapScene(options);
    expect(scene.fog.every((fog) => fog === 2)).toBe(true);
    expect(scene.ground.every((ground) => ground !== 3)).toBe(true);
    expect(scene.cities).toHaveLength(state.map.cities.length);
    expect(scene.offices).toHaveLength(state.map.offices.length);
    // Only the drawing is revealed: the bots played on their own fog, so the career is the one played without it.
    const hidden = labMapCareer({ ...options, reveal: false });
    expect(state.companies).toEqual(hidden.companies);
    expect(state.map.offices).toEqual(hidden.map.offices);
    expect(state.map.fog.slice(1)).toEqual(hidden.map.fog.slice(1));
    expect(hidden.map.fog[0].some((fog) => fog !== 2)).toBe(true);
  });

  it("years are played by the bots, and the same options give the same map", () => {
    const options = { ...MAP_LAB_DEFAULTS, years: 10 };
    const state = labMapCareer(options);
    expect(state.turn).toBe(11);
    expect(state.outcome).toBeNull();
    expect(state.map.open).toBe(false);
    // The companies opened offices beyond their first.
    expect(state.map.offices.length).toBeGreaterThan(labMapCareer(MAP_LAB_DEFAULTS).map.offices.length);
    expect(sameMapScene(labMapScene(options), labMapScene(options))).toBe(true);
    expect(sameMapScene(labMapScene(options), labMapScene({ ...options, seed: 2 }))).toBe(false);
  });

  it("hover tiles are land, clear of every city, with land all round", () => {
    const scene = labMapScene({ ...MAP_LAB_DEFAULTS, reveal: true });
    const { width, height } = scene;
    for (const hexes of [1, 2, 3]) {
      const tiles = hoverTiles(scene, hexes);
      expect(tiles.length, String(hexes)).toBeGreaterThan(0);
      expect(tiles).toEqual([...tiles].sort((a, b) => a - b));
      for (const tile of tiles) {
        expect(scene.ground[tile]).toBe(1);
        const around = neighbourTiles(tile, width, height);
        expect(around).toHaveLength(6);
        for (const next of around) expect(scene.ground[next]).toBe(1);
        for (const city of scene.cities) expect(tileDistance(tile, city.tile, width)).toBeGreaterThanOrEqual(hexes);
      }
    }
    // Every tile that passes is there: none is missed.
    const all = Array.from({ length: width * height }, (_, tile) => tile).filter(
      (tile) =>
        scene.ground[tile] === 1 &&
        neighbourTiles(tile, width, height).filter((next) => scene.ground[next] === 1).length === 6 &&
        scene.cities.every((city) => tileDistance(tile, city.tile, width) >= 2),
    );
    expect(hoverTiles(scene, 2)).toEqual(all);
    // Unexplored tiles are no land the player knows of.
    const fogged = labMapScene(MAP_LAB_DEFAULTS);
    for (const tile of hoverTiles(fogged, 2)) expect(fogged.fog[tile]).not.toBe(0);
  });

  it("the address gives the options, as the office lab reads its numbers", () => {
    expect(mapLabOptionsFromQuery("?seed=9&size=128x80&years=3&reveal=1&panel=0")).toEqual({ seed: 9, size: "128x80", years: 3, reveal: true, panelOpen: false });
    expect(mapLabOptionsFromQuery("")).toEqual({ ...MAP_LAB_DEFAULTS, panelOpen: true });
    expect(mapLabOptionsFromQuery("?size=9x9&years=99&seed=-4")).toEqual({ ...MAP_LAB_DEFAULTS, size: "36x25", years: 48, seed: 0, panelOpen: true });
    expect(mapLabOptionsFromQuery("?seed=99999999999&years=1.5")).toEqual({ ...MAP_LAB_DEFAULTS, seed: 0xffffffff, years: 0, panelOpen: true });
    // Only "1" reveals, and only "0" closes the controls.
    expect(mapLabOptionsFromQuery("?reveal=yes&panel=no")).toMatchObject({ reveal: false, panelOpen: true });
  });
});
