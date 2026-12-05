import { describe, expect, it } from "vitest";
import { endYear } from "../../map";
import type { MapCareerState, MapEvent, MapLog, MapYearLog } from "../../map";
import { endTurns, MAP_TEST } from "../../map/testKit";
import { mapYearView } from "./mapYear";
import { board, cityName } from "./testBoard";

// On the board the player has seen city 0 (its home) and city 3, never cities 1 and 2.

/** The board's year played out with nothing done: the state after it, and its log with some of the map's part replaced. */
const yearWith = (map: Partial<MapLog>): { after: MapCareerState; log: MapYearLog } => {
  const state = board();
  const { state: after, log } = endYear(endTurns(state, state.map.turnOrder), 1, MAP_TEST);
  return { after, log: { ...log, map: { ...log.map, ...map } } };
};

/** By city id, for four companies: the player's row as given, the rivals' all 0. */
const byCity = (player: readonly number[]): readonly (readonly number[])[] => [player, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];

describe("the map's lines of the year's report", () => {
  it("users won near a city the player has not seen are counted under Elsewhere", () => {
    const { after, log } = yearWith({ wonByCity: byCity([5, 40, 0, 7]), lostByCity: byCity([2, 0, 3, 0]) });
    const view = mapYearView(after, log);
    expect(view.byCity).toEqual([
      { name: cityName(0), won: 5, lost: 2 },
      { name: cityName(3), won: 7, lost: 0 },
      { name: "Elsewhere", won: 40, lost: 3 },
    ]);
    expect(JSON.stringify(view)).not.toContain(cityName(1));
    expect(JSON.stringify(view)).not.toContain(cityName(2));
  });

  it("a seen city with no users won or lost has no row, and no Elsewhere row is empty", () => {
    const { after, log } = yearWith({ wonByCity: byCity([0, 0, 0, 7]), lostByCity: byCity([0, 0, 0, 1]) });
    expect(mapYearView(after, log).byCity).toEqual([{ name: cityName(3), won: 7, lost: 1 }]);
  });

  it("the player's own offices opened and closed, in words", () => {
    const events: MapEvent[] = [
      { kind: "settings", companyId: 0 },
      { kind: "officeOpened", companyId: 0, cityId: 3, cost: 40_000 },
      { kind: "scouted", companyId: 0, tile: 12 * 36 + 8, revealed: 4 },
      { kind: "officeClosed", companyId: 0, cityId: 3 },
    ];
    const rival: MapEvent[] = [{ kind: "officeOpened", companyId: 3, cityId: 0, cost: 40_000 }];
    const { after, log } = yearWith({ events: [events, [], [], rival] });
    expect(mapYearView(after, log).offices).toEqual([`You opened an office in ${cityName(3)}.`, `You closed your office in ${cityName(3)}.`]);
  });

  it("rent, compute, one-off costs, private hires and unserved users are the log's", () => {
    const { after, log } = yearWith({
      rent: [12_000, 1, 1, 1],
      compute: [3_400, 2, 2, 2],
      orders: [56_000, 3, 3, 3],
      privateHires: [2, 4, 4, 4],
      unserved: 789,
    });
    expect(mapYearView(after, log)).toMatchObject({ rent: 12_000, compute: 3_400, orders: 56_000, privateHires: 2, unserved: 789 });
  });
});
