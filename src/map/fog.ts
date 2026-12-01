// Fog (docs/map-career-rules.md, B5): for each company and tile, unexplored (0), seen (1) or in view (2). A tile is
// in view while the company has presence on it (B6), and stays seen once it has been revealed.

import type { MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { tilesWithin } from "./hex";
import { cityOf, officesOf, presenceOf } from "./reach";
import type { FogLevel, MapState, TileIndex } from "./types";

/** A copy of the fog with each of the tiles raised to at least `level`; no tile is ever lowered. */
export const revealed = (fog: Uint8Array, tiles: readonly TileIndex[], level: FogLevel): Uint8Array => {
  const next = fog.slice();
  for (const tile of tiles) {
    if ((next[tile] as number) < level) next[tile] = level;
  }
  return next;
};

/** A copy of the fog in which exactly the tiles with presence are in view; a tile that drops out of view is seen. */
const inView = (fog: Uint8Array, presence: Float64Array): Uint8Array => {
  const next = fog.slice();
  for (let tile = 0; tile < next.length; tile++) {
    if ((presence[tile] as number) > 0) next[tile] = 2;
    else if (next[tile] === 2) next[tile] = 1;
  }
  return next;
};

/**
 * A company's fog as it starts out, knowing only its own offices: every tile within `fog.startRadius` of one of them
 * seen, and its reach in view.
 */
export const freshFog = (map: MapState, companyId: CompanyId, config: MapCareerConfig): Uint8Array => {
  const { width, height } = map.grid;
  const { startRadius } = config.map.fog;
  const near = officesOf(map, companyId).flatMap((office) =>
    tilesWithin(cityOf(map, office.cityId).tile, startRadius, width, height),
  );
  const seen = revealed(new Uint8Array(width * height), near, 1);
  return inView(seen, presenceOf(map, companyId, config));
};
