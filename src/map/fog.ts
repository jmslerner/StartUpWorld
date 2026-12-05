// Fog (docs/map-career-rules.md, B5): for each company and tile, unexplored (0), seen (1) or in view (2). A tile is
// in view while the company has presence on it (B6) or one of its dev teams within `units.sight` of it (ruling 35),
// and stays seen once it has been revealed.

import type { MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { tileDistance, tilesWithin } from "./hex";
import { cityOf, officesOf, presenceOf } from "./reach";
import type { FogLevel, MapState, TileIndex } from "./types";
import { unitSight } from "./units";

/** A copy of the fog with each of the tiles raised to at least `level`; no tile is ever lowered. */
export const revealed = (fog: Uint8Array, tiles: readonly TileIndex[], level: FogLevel): Uint8Array => {
  const next = fog.slice();
  for (const tile of tiles) {
    if ((next[tile] as number) < level) next[tile] = level;
  }
  return next;
};

/**
 * A copy of the fog in which exactly the tiles with presence, and those a team sees (`sight` is 1), are in view; a
 * tile that drops out of view is seen.
 */
const inView = (fog: Uint8Array, presence: Float64Array, sight: Uint8Array): Uint8Array => {
  const next = fog.slice();
  for (let tile = 0; tile < next.length; tile++) {
    if ((presence[tile] as number) > 0 || sight[tile] === 1) next[tile] = 2;
    else if (next[tile] === 2) next[tile] = 1;
  }
  return next;
};

/**
 * A company's fog as it starts out, knowing only its own offices: every tile within `fog.startRadius` of one of them
 * seen, and its reach in view, with the sight of any team it holds.
 */
export const freshFog = (map: MapState, companyId: CompanyId, config: MapCareerConfig): Uint8Array => {
  const { width, height } = map.grid;
  const { startRadius } = config.map.fog;
  const near = officesOf(map, companyId).flatMap((office) =>
    tilesWithin(cityOf(map, office.cityId).tile, startRadius, width, height),
  );
  const seen = revealed(new Uint8Array(width * height), near, 1);
  return inView(seen, presenceOf(map, companyId, config), unitSight(map, companyId, config));
};

/** The state with one company's fog, and no other's, replaced. */
const withFog = (map: MapState, companyId: CompanyId, fog: Uint8Array): MapState => ({
  ...map,
  fog: map.fog.map((own, id) => (id === companyId ? fog : own)),
});

/**
 * The company's fog worked out again from its offices and its teams: in view exactly where it has presence or a team
 * sees, a tile that was in view and no longer is seen, and every other tile as it was.
 */
export const refreshView = (map: MapState, companyId: CompanyId, config: MapCareerConfig): MapState => {
  const own = map.fog[companyId] as Uint8Array;
  return withFog(map, companyId, inView(own, presenceOf(map, companyId, config), unitSight(map, companyId, config)));
};

/** Whether the company has seen the city's tile (seen or in view). */
export const citySeen = (map: MapState, companyId: CompanyId, cityId: number): boolean =>
  ((map.fog[companyId] as Uint8Array)[cityOf(map, cityId).tile] as number) > 0;

/** Why the company cannot scout this tile, in a sentence a player can read, or null when it can. */
export const scoutBlocker = (
  map: MapState,
  companyId: CompanyId,
  tile: TileIndex,
  config: MapCareerConfig,
): string | null => {
  const { width, height } = map.grid;
  if (!Number.isInteger(tile) || tile < 0 || tile >= width * height) return "No such tile.";
  const { scoutRange } = config.map.fog;
  const near = officesOf(map, companyId).some(
    (office) => tileDistance(cityOf(map, office.cityId).tile, tile, width) <= scoutRange,
  );
  return near ? null : `Too far: a scout reaches ${scoutRange} hexes from an office.`;
};

/** The company's fog with every tile within `fog.scoutRadius` of the target seen at least; nothing else changes. */
export const scouted = (map: MapState, companyId: CompanyId, tile: TileIndex, config: MapCareerConfig): MapState => {
  const { width, height } = map.grid;
  const around = tilesWithin(tile, config.map.fog.scoutRadius, width, height);
  return withFog(map, companyId, revealed(map.fog[companyId] as Uint8Array, around, 1));
};
