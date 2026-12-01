// Helpers for the map career's tests. Not used by the game itself.
//
// The map's rule tests run on MAP_TEST, never on MAP_CAREER: the career's frozen test numbers with the career's
// own rules switched on and the map's starting values, so tuning can never break one.

import type { MapCareerConfig, MapRules } from "../config";
import { CAREER_DESIGN, MAP_DESIGN } from "../config.design";
import { CAREER_RULES, CAREER_TEST } from "../engine/careerKit";

/** The race's design numbers played as a career on the map, with the map's starting values and no random card. */
export const MAP_TEST: MapCareerConfig = { ...CAREER_TEST, career: CAREER_RULES, sim: CAREER_DESIGN.sim, map: MAP_DESIGN };

/** A patch to the map's numbers: some of the keys of some of its blocks. */
export type MapPatch = { readonly [Block in keyof MapRules]?: Partial<MapRules[Block]> };

/**
 * A config with some of the map's numbers replaced. A block is replaced key by key, one level deep, so
 * `withMap({ reach: { hqRadius: 1 } })` keeps the rest of `reach`.
 */
export const withMap = (patch: MapPatch, base: MapCareerConfig = MAP_TEST): MapCareerConfig => {
  const blocks = (Object.keys(patch) as (keyof MapRules)[]).map((block) => [block, { ...base.map[block], ...patch[block] }]);
  return { ...base, map: { ...base.map, ...Object.fromEntries(blocks) } };
};
