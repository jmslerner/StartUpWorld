/**
 * The dev team the map career's screen has in focus (docs/map-career-rules.md, B20): the lowest-numbered of the
 * player's teams on the selected tile with moves left, while the player plans. The map draws the tiles it can still
 * walk to this year brighter; nothing else is focused.
 */
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { reachable, unitsOf } from "../../map";
import type { MapCareerState, MapUnit, TileIndex } from "../../map";
import { PLAYER_ID } from "../../state/player";

export interface TeamFocus {
  readonly unit: MapUnit | null;
  /** The tiles the team can walk to with the moves it has left, ascending; none with no team focused. */
  readonly reach: readonly TileIndex[];
}

/**
 * No team in focus: one object and one list for every call. The screen's map is made again whenever the reach it is
 * given is another list, so a new empty list for each tile selected would redraw every tile on every click.
 */
const NO_FOCUS: TeamFocus = Object.freeze({ unit: null, reach: Object.freeze([]) });

/**
 * The focus for the selected tile. With no state (no year being planned), no tile, or no team of the player's on the
 * tile with moves left, it is the same frozen `{ unit: null, reach: [] }` every time.
 */
export const teamFocus = (state: MapCareerState | null, tile: TileIndex | null, config: MapCareerConfig = MAP_CAREER): TeamFocus => {
  if (state === null || tile === null) return NO_FOCUS;
  const unit = unitsOf(state.map, PLAYER_ID).find((own) => own.tile === tile && own.movesLeft > 0);
  return unit === undefined ? NO_FOCUS : { unit, reach: reachable(state.map, unit, config) };
};
