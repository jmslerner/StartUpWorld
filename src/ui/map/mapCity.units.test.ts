import { describe, expect, it } from "vitest";
import type { MapCareerState } from "../../map";
import { boardTile, MAP_TEST, TEAMS, teamBoard, withTeams } from "../../map/testKit";
import { tileView } from "./mapCity";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6; water on column 4,
// hills on column 8; city 3, a finance hub with the Incumbent's branch, on column 9; city 1, a tech valley the player
// has not seen, on column 13. The player has columns 3 to 9 in view. Seat 1 is Zipp, seat 3 Nimbus, the Incumbent.

const HQ = boardTile(6);
const CITY3 = boardTile(9);
const VALLEY = boardTile(13);

/** A copy of the state with the player's fog on one tile set by hand. */
const withFog = (state: MapCareerState, tile: number, level: 0 | 1 | 2): MapCareerState => {
  const fog = (state.map.fog[0] as Uint8Array).slice();
  fog[tile] = level;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

describe("what the player is told of the dev teams on a tile", () => {
  it("your teams and the rivals' in view on the tile, and what a team works at there", () => {
    const state = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ },
      { companyId: 3, number: 1, tile: CITY3 },
    ]);
    expect(tileView(state, HQ, TEAMS).teams).toEqual({ yours: [1], rivals: [], rate: "A dev team here works at × 1 (consumer metro)." });
    expect(tileView(state, CITY3, TEAMS).teams).toEqual({
      yours: [],
      rivals: [{ name: "Nimbus", count: 1 }],
      rate: "A dev team here works at × 1 (finance hub).",
    });

    // A tech valley the player has seen, and ground with no city: open land and hills alike.
    expect(tileView(withFog(state, VALLEY, 1), VALLEY, TEAMS).teams.rate).toBe("A dev team here works at × 2 (tech valley).");
    expect(tileView(state, boardTile(7), TEAMS).teams).toEqual({ yours: [], rivals: [], rate: "A dev team here works at × 0.5 (open ground)." });
    expect(tileView(state, boardTile(8), TEAMS).teams.rate).toBe("A dev team here works at × 0.5 (open ground).");

    // Several on one tile: yours by number, the rivals' counted by seat.
    const crowd = withTeams(teamBoard(), [
      { companyId: 3, number: 2, tile: CITY3 },
      { companyId: 0, number: 2, tile: CITY3 },
      { companyId: 1, number: 1, tile: CITY3 },
      { companyId: 0, number: 1, tile: CITY3 },
      { companyId: 1, number: 3, tile: CITY3 },
      { companyId: 1, number: 2, tile: HQ },
    ]);
    expect(tileView(crowd, CITY3, TEAMS).teams).toEqual({
      yours: [1, 2],
      rivals: [
        { name: "Zipp", count: 2 },
        { name: "Nimbus", count: 1 },
      ],
      rate: "A dev team here works at × 1 (finance hub).",
    });
    // By number whatever order the map holds them in.
    const shuffled = { ...crowd, map: { ...crowd.map, units: crowd.map.units.slice().reverse() } };
    expect(tileView(shuffled, CITY3, TEAMS).teams).toEqual(tileView(crowd, CITY3, TEAMS).teams);
  });

  it("a city seen but out of view lists no rival team", () => {
    // (Review Focus 2) City 3's tile, taken out of the player's view by hand, with one of the Incumbent's teams on it.
    const placed = withTeams(teamBoard(), [{ companyId: 3, number: 1, tile: boardTile(9) }]);
    const fog = (placed.map.fog[0] as Uint8Array).slice();
    fog[boardTile(9)] = 1;
    const state = { ...placed, map: { ...placed.map, fog: placed.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
    const view = tileView(state, boardTile(9), TEAMS);
    expect(view.fog).toBe(1);
    expect(view.city).not.toBeNull();
    expect(view.teams).toEqual({ yours: [], rivals: [], rate: "A dev team here works at × 1 (finance hub)." });
  });

  it("no rate on water, on unexplored ground, or with the switch off", () => {
    const state = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ },
      { companyId: 3, number: 1, tile: VALLEY },
    ]);
    // Water in view.
    const water = tileView(state, boardTile(4), TEAMS);
    expect(water.fog).toBe(2);
    expect(water.teams).toEqual({ yours: [], rivals: [], rate: null });

    // Unexplored ground says nothing: not the tech valley that stands there, nor the team on it.
    const dark = tileView(state, VALLEY, TEAMS);
    expect(dark.fog).toBe(0);
    expect(dark.teams).toEqual({ yours: [], rivals: [], rate: null });
    expect(JSON.stringify(dark)).not.toMatch(/tech valley|Nimbus/i);

    // With the switch off no tile speaks of teams.
    const off = teamBoard(MAP_TEST);
    for (const tile of [HQ, CITY3, boardTile(7), boardTile(4), VALLEY]) {
      expect(tileView(off, tile, MAP_TEST).teams).toEqual({ yours: [], rivals: [], rate: null });
    }
  });
});
