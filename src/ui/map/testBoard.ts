// The map career's panel tests share this board (Tasks 5 and 6). Not used by the game itself.
//
// mapViewFor's board (src/map/view.test.ts), on row 12 of a 36 × 25 map: city 0 is a consumer metro on column 6, the
// player's home; city 1 a tech valley on column 20, which the player has never seen; city 2 a consumer metro on column
// 30, the Incumbent's home (seat 3); and city 3 a finance hub on column 9, where the Incumbent has a branch. On one row
// the distance is the difference of columns: the player sees columns 2 to 10 and has 3 to 9 in view. All land.

import { refreshView } from "../../map/fog";
import type { MapCareerState, TileIndex } from "../../map";
import { handMap, MAP_TEST, opened } from "../../map/testKit";

export const ROW = 12;
export const WIDTH = 36;
export const INCUMBENT = 3;

/** The tile on the board's row at this column. */
export const tileAt = (column: number): TileIndex => ROW * WIDTH + column;

/** A city's name on the board, for what a panel must or must not say. */
export const cityName = (id: number): string => board().map.cities[id]?.name ?? "";

/** The board with its year opened, the player to move. */
export const board = (): MapCareerState => {
  const game = handMap({
    width: WIDTH,
    height: 25,
    cities: [
      { type: "consumerMetro", col: 6, row: ROW },
      { type: "techValley", col: 20, row: ROW },
      { type: "consumerMetro", col: 30, row: ROW },
      { type: "financeHub", col: 9, row: ROW },
    ],
    offices: [
      { companyId: 0, cityId: 0, hq: true },
      { companyId: INCUMBENT, cityId: 2, hq: true },
      { companyId: INCUMBENT, cityId: 3, hq: false },
    ],
  });
  return opened({ ...game, map: refreshView(game.map, INCUMBENT, MAP_TEST) });
};
