// Offices and reach (docs/map-career-rules.md, B6): which offices a company has, how far each one reaches, and the
// company's presence on every tile. Sizes come from the map's own grid, so a hand-built map of any size works.

import type { MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { tileDistance, tilesWithin } from "./hex";
import type { City, MapState, Office } from "./types";

export const officesOf = (map: MapState, companyId: CompanyId): Office[] =>
  map.offices.filter((office) => office.companyId === companyId);

/** How many hexes an office reaches: `reach.hqRadius` for an HQ, `reach.branchRadius` for a branch. */
export const officeRadius = (office: Office, config: MapCareerConfig): number =>
  office.hq ? config.map.reach.hqRadius : config.map.reach.branchRadius;

/** A city by id; throws for an id the map does not have. */
export const cityOf = (map: MapState, cityId: number): City => {
  const city = map.cities[cityId];
  if (city === undefined) throw new Error(`There is no city ${cityId}.`);
  return city;
};

/**
 * A company's presence on every tile: over its offices, the highest `presenceFalloff` to the tile's distance from
 * the office, out to the office's radius, and 0 beyond every office's reach. Powers are built by multiplication.
 */
export const presenceOf = (map: MapState, companyId: CompanyId, config: MapCareerConfig): Float64Array => {
  const { width, height } = map.grid;
  const { presenceFalloff } = config.map.reach;
  const presence = new Float64Array(width * height);
  for (const office of officesOf(map, companyId)) {
    const radius = officeRadius(office, config);
    const byDistance: number[] = [1];
    for (let d = 1; d <= radius; d++) byDistance.push((byDistance[d - 1] as number) * presenceFalloff);
    const centre = cityOf(map, office.cityId).tile;
    for (const tile of tilesWithin(centre, radius, width, height)) {
      const here = byDistance[tileDistance(centre, tile, width)] as number;
      if (here > (presence[tile] as number)) presence[tile] = here;
    }
  }
  return presence;
};
