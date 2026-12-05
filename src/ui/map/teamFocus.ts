/**
 * The dev team the map career's screen has in focus (docs/map-career-rules.md, B20): the lowest-numbered of the
 * player's teams on the selected tile with moves left, while the player plans. The map draws the tiles it can still
 * walk to this year brighter, and the walk to the tile under the pointer as a path; nothing else is focused.
 */
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { unitsOf, walkCosts } from "../../map";
import type { MapCareerState, MapUnit, TileIndex, WalkCosts } from "../../map";
import { PLAYER_ID } from "../../state/player";

/** No team in focus: no tile to brighten and no walk. */
export interface NoFocus {
  readonly unit: null;
  /** The tiles the team can walk to with the moves it has left, ascending; none with no team focused. */
  readonly reach: readonly TileIndex[];
  readonly walk?: undefined;
}

/** A team in focus, with the way it would go to any tile of ground the player has seen, however far. */
export interface TeamInFocus {
  readonly unit: MapUnit;
  /** The tiles the team can walk to with the moves it has left, ascending. */
  readonly reach: readonly TileIndex[];
  /**
   * The cheapest walk from the team's tile to every tile the player has seen and a team may step on, with no limit
   * to the moves: each tile's cost (-1 where there is no way) and the tile it was reached from. A hovered tile past the
   * moves left still has its cost, and the reach is the tiles of it that cost no more than the moves left.
   */
  readonly walk: WalkCosts;
}

export type TeamFocus = NoFocus | TeamInFocus;

/**
 * No team in focus: one object and one list for every call. The screen's map is made again whenever the reach it is
 * given is another list, so a new empty list for each tile selected would redraw every tile on every click.
 */
const NO_FOCUS: NoFocus = Object.freeze({ unit: null, reach: Object.freeze([]) });

/** The tiles a walk reaches with `moves` moves or fewer, ascending; the tile it starts from is not one. */
const reachOf = (walk: WalkCosts, moves: number): TileIndex[] => {
  const found: TileIndex[] = [];
  for (let tile = 0; tile < walk.cost.length; tile++) {
    const cost = walk.cost[tile] as number;
    if (cost >= 1 && cost <= moves) found.push(tile);
  }
  return found;
};

/**
 * The focus for the selected tile. With no state (no year being planned), no tile, or no team of the player's on the
 * tile with moves left, it is the same frozen `{ unit: null, reach: [] }` every time.
 */
export const teamFocus = (state: MapCareerState | null, tile: TileIndex | null, config: MapCareerConfig = MAP_CAREER): TeamFocus => {
  if (state === null || tile === null) return NO_FOCUS;
  const unit = unitsOf(state.map, PLAYER_ID).find((own) => own.tile === tile && own.movesLeft > 0);
  if (unit === undefined) return NO_FOCUS;
  // One walk, to wherever it goes: the reach is the part of it the moves left cover, as `reachable` finds it.
  const walk = walkCosts(state.map, PLAYER_ID, unit.tile, Infinity, config);
  return { unit, reach: reachOf(walk, unit.movesLeft), walk };
};
