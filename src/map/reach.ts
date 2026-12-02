// Offices and reach (docs/map-career-rules.md, B6): which offices a company has, how far each one reaches, and the
// company's presence on every tile. Sizes come from the map's own grid, so a hand-built map of any size works.

import type { CityBonus, MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { tileDistance, tilesWithin } from "./hex";
import type { City, MapState, Office } from "./types";

export const officesOf = (map: MapState, companyId: CompanyId): Office[] =>
  map.offices.filter((office) => office.companyId === companyId);

/** A company's offices other than its HQ. */
export const branchesOf = (map: MapState, companyId: CompanyId): Office[] =>
  officesOf(map, companyId).filter((office) => !office.hq);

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

/** The share of the map's demand on tiles where the company's presence is above 0. */
export const demandReached = (map: MapState, companyId: CompanyId, config: MapCareerConfig): number => {
  const presence = presenceOf(map, companyId, config);
  let reached = 0;
  for (let tile = 0; tile < presence.length; tile++) if ((presence[tile] as number) > 0) reached += map.grid.demand[tile] as number;
  return reached;
};

/** The ids of every city within `range` hexes of any of the company's offices, the cities it has an office in included. */
export const citiesInRange = (map: MapState, companyId: CompanyId, range: number): number[] => {
  const { width } = map.grid;
  const centres = officesOf(map, companyId).map((office) => cityOf(map, office.cityId).tile);
  return map.cities
    .filter((city) => centres.some((centre) => tileDistance(centre, city.tile, width) <= range))
    .map((city) => city.id);
};

/** The ids of the cities where both companies have an office. */
export const sharedCities = (map: MapState, a: CompanyId, b: CompanyId): number[] => {
  const theirs = new Set(officesOf(map, b).map((office) => office.cityId));
  return officesOf(map, a)
    .map((office) => office.cityId)
    .filter((cityId) => theirs.has(cityId))
    .sort((x, y) => x - y);
};

/** Whether the company has an office in a city whose type gives this bonus. */
export const hasBonus = (map: MapState, companyId: CompanyId, bonus: CityBonus, config: MapCareerConfig): boolean =>
  officesOf(map, companyId).some((office) => config.map.cityTypes[cityOf(map, office.cityId).type].bonus === bonus);

/** What the bonus multiplies by: the city type's factor once, however many offices give it, else 1. */
export const bonusFactor = (map: MapState, companyId: CompanyId, bonus: CityBonus, config: MapCareerConfig): number => {
  for (const office of officesOf(map, companyId)) {
    const rules = config.map.cityTypes[cityOf(map, office.cityId).type];
    if (rules.bonus === bonus) return rules.factor;
  }
  return 1;
};
