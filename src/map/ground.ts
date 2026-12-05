// The ground (docs/map-career-rules.md, rulings 41 and 42): what a company holds on every tile of the map when the
// year's new users are split. Its offices' presence (B6, reach.ts) plus its dev teams', and the pull of its campaigns.
// A team's presence is the office's built the same way: powers are built by multiplication, never by a power
// function, so a replay is the same in every runtime. It lives apart from reach.ts because units.ts imports reach.ts
// and the ground reads the teams on the map. Everything here is pure: it reads a map and changes nothing.

import type { MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { tileDistance, tilesWithin } from "./hex";
import { cityOf, officeRadius, officesOf, presenceOf } from "./reach";
import type { MapState } from "./types";

/**
 * A company's dev teams' presence on every tile: over its teams, the highest `reach.teamPresence` times
 * `reach.presenceFalloff` to the tile's distance from the team, out to `reach.teamRadius`, and 0 beyond every team's
 * reach. The highest counts, never the sum. Every tile of the grid within the radius gets it, water among them. All 0
 * with `teamPresence` at 0 or less, and for a company with no team.
 */
export const teamPresenceOf = (map: MapState, companyId: CompanyId, config: MapCareerConfig): Float64Array => {
  const { width, height } = map.grid;
  const { teamPresence, teamRadius, presenceFalloff } = config.map.reach;
  const presence = new Float64Array(width * height);
  if (teamPresence <= 0) return presence;
  const byDistance: number[] = [teamPresence];
  for (let d = 1; d <= teamRadius; d++) byDistance.push((byDistance[d - 1] as number) * presenceFalloff);
  for (const unit of map.units) {
    if (unit.companyId !== companyId) continue;
    for (const tile of tilesWithin(unit.tile, teamRadius, width, height)) {
      const here = byDistance[tileDistance(unit.tile, tile, width)] as number;
      if (here > (presence[tile] as number)) presence[tile] = here;
    }
  }
  return presence;
};

/**
 * A company's campaigns' boost on every tile: `campaign.pull` on the tiles each of its campaigns' offices reach, and 1
 * elsewhere. It is set, never multiplied, so two campaigns over one tile still give `campaign.pull`. A campaign in a
 * city where the company no longer has an office boosts nothing.
 */
export const campaignBoostOf = (map: MapState, companyId: CompanyId, config: MapCareerConfig): Float64Array => {
  const { width, height } = map.grid;
  const boost = new Float64Array(width * height).fill(1);
  for (const campaign of map.campaigns) {
    if (campaign.companyId !== companyId) continue;
    const office = officesOf(map, companyId).find((own) => own.cityId === campaign.cityId);
    if (office === undefined) continue;
    for (const tile of tilesWithin(cityOf(map, campaign.cityId).tile, officeRadius(office, config), width, height)) {
      boost[tile] = config.map.campaign.pull;
    }
  }
  return boost;
};

/** What a company holds on every tile, by tile. */
export interface Ground {
  /** The offices' presence (`presenceOf`). */
  readonly office: Float64Array;
  /** The dev teams' presence (`teamPresenceOf`). */
  readonly team: Float64Array;
  /** `office` plus `team`, tile by tile, with no cap: a team on an HQ's tile makes 1.5. */
  readonly presence: Float64Array;
  /** The campaigns' boost (`campaignBoostOf`). */
  readonly boost: Float64Array;
}

/**
 * A company's ground on the map as it is handed over. It takes no viewer: a caller that must respect a fog hands it a
 * map that holds only what its company may see.
 */
export const groundOf = (map: MapState, companyId: CompanyId, config: MapCareerConfig): Ground => {
  const office = presenceOf(map, companyId, config);
  const team = teamPresenceOf(map, companyId, config);
  const presence = office.map((here, tile) => here + (team[tile] as number));
  return { office, team, presence, boost: campaignBoostOf(map, companyId, config) };
};
