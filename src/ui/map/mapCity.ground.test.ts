import { describe, expect, it } from "vitest";
import { neighbourTiles, teamPresenceOf, tileDistance } from "../../map";
import type { MapCareerState } from "../../map";
import { boardTile, GROUND, TEAMS, teamBoard, withTeams } from "../../map/testKit";
import { tileView } from "./mapCity";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6; water on column 4,
// hills on column 8; city 3, a finance hub with the Incumbent's branch, on column 9. The player sees columns 2 to 10
// of the row and has 3 to 9 in view; columns 1 and below are not explored. Seat 3 is Nimbus, the Incumbent.

const WORDS = "Your dev team gives you presence here.";
const WIDTH = 36;
const HEIGHT = 25;

/** A copy of the state with the player's fog on some tiles set by hand. */
const withFog = (state: MapCareerState, levels: Readonly<Record<number, 0 | 1 | 2>>): MapCareerState => {
  const fog = (state.map.fog[0] as Uint8Array).slice();
  for (const [tile, level] of Object.entries(levels)) fog[Number(tile)] = level;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

describe("what the City panel says of a dev team's ground", () => {
  it("your team gives you presence on its tile and the six round it, and the panel says so", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }], GROUND);
    expect(tileView(state, boardTile(7, 11), GROUND).teams.ground).toBe(WORDS);
    for (const tile of neighbourTiles(boardTile(7, 11), WIDTH, HEIGHT)) expect(tileView(state, tile, GROUND).teams.ground).toBe(WORDS);
    expect("ground" in tileView(state, boardTile(6), GROUND).teams).toBe(tileDistance(boardTile(6), boardTile(7, 11), WIDTH) <= 1);
    expect("ground" in tileView(state, boardTile(3), GROUND).teams).toBe(false);
    // With the ground off the view is the last build's, key for key.
    expect(tileView(withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }]), boardTile(7, 11), TEAMS).teams).toEqual({
      yours: [1],
      rivals: [],
      rate: "A dev team here works at × 0.5 (open ground).",
    });
  });

  it("the word is said exactly where the rules count the player's presence, and nowhere else", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }], GROUND);
    const presence = teamPresenceOf(state.map, 0, GROUND);
    let said = 0;
    // Every tile of the rows the board's cities stand on and the rows beside them that the player has any view of.
    for (let row = 10; row <= 14; row++) {
      for (let col = 0; col < 16; col++) {
        const tile = boardTile(col, row);
        const view = tileView(state, tile, GROUND);
        const expected = view.fog !== 0 && (presence[tile] as number) > 0;
        expect("ground" in view.teams, `column ${col}, row ${row}`).toBe(expected);
        if (expected) said++;
      }
    }
    expect(said).toBe(7);
  });

  it("a team of the player's that stands where it has no office still says it: the tile has no city", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }], GROUND);
    const view = tileView(state, boardTile(7, 11), GROUND);
    expect(view.city).toBeNull();
    expect(view.teams).toEqual({ yours: [1], rivals: [], rate: "A dev team here works at × 0.5 (open ground).", ground: WORDS });
  });

  it("the word is the config's: with the presence at 0, nothing is said even where teams stand", () => {
    const state = withTeams(teamBoard(TEAMS), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }], TEAMS);
    for (const tile of [boardTile(7, 11), boardTile(6), boardTile(8)]) expect("ground" in tileView(state, tile, TEAMS).teams).toBe(false);
    // And a team of the player's with the presence on, but dev teams off: no team, no word.
    const off = teamBoard(GROUND);
    for (const tile of [boardTile(7, 11), boardTile(6)]) expect("ground" in tileView(off, tile, GROUND).teams).toBe(false);
  });

  it("a tile out of view says nothing of a rival's team's presence", () => {
    // (Review Focus 2) The Incumbent's team stands on ground the player has only seen (column 10) and on ground it has
    // not explored (column 11): column 10 is one hex from column 9, in view, and from column 11. Nothing of either shows.
    const bare = teamBoard(GROUND);
    const placed = withTeams(bare, [{ companyId: 3, number: 1, tile: boardTile(10) }, { companyId: 3, number: 2, tile: boardTile(11) }], GROUND);
    expect(placed.map.fog[0]?.[boardTile(10)]).toBe(1);
    expect(placed.map.fog[0]?.[boardTile(11)]).toBe(0);

    const inView = tileView(placed, boardTile(9), GROUND);
    const seenOnly = tileView(placed, boardTile(10), GROUND);
    const dark = tileView(placed, boardTile(11), GROUND);
    expect(inView.fog).toBe(2);
    expect(seenOnly.fog).toBe(1);
    expect(dark.fog).toBe(0);
    for (const view of [inView, seenOnly, dark]) {
      expect("ground" in view.teams).toBe(false);
      expect(JSON.stringify(view)).not.toMatch(/presence/i);
    }
    // The tile in view says no more than it said before the team stood there, and nor does any tile near it.
    for (const row of [11, 12, 13]) {
      for (let col = 7; col <= 13; col++) {
        const tile = boardTile(col, row);
        expect(tileView(placed, tile, GROUND), `column ${col}, row ${row}`).toEqual(tileView(bare, tile, GROUND));
      }
    }

    // A rival's team in view is told as a team (its place and its count), but its presence is not.
    const near = withTeams(bare, [{ companyId: 3, number: 1, tile: boardTile(8, 11) }], GROUND);
    const seen = tileView(near, boardTile(8, 11), GROUND);
    expect(seen.fog).toBe(2);
    expect(seen.teams.rivals).toEqual([{ name: "Nimbus", count: 1 }]);
    for (const tile of [boardTile(8, 11), ...neighbourTiles(boardTile(8, 11), WIDTH, HEIGHT)]) {
      const view = tileView(near, tile, GROUND);
      if (view.fog !== 0) expect("ground" in view.teams).toBe(false);
      expect(JSON.stringify(view)).not.toMatch(/presence/i);
    }

    // The player's own tile, with a rival's team on it: still only the rival's count.
    const both = withTeams(bare, [{ companyId: 3, number: 1, tile: boardTile(7, 11) }, { companyId: 0, number: 1, tile: boardTile(7, 11) }], GROUND);
    expect(tileView(both, boardTile(7, 11), GROUND).teams).toEqual({
      yours: [1],
      rivals: [{ name: "Nimbus", count: 1 }],
      rate: "A dev team here works at × 0.5 (open ground).",
      ground: WORDS,
    });
  });

  it("a rival's team out of view does not give the player's tile a word, though the tile holds the player's own", () => {
    // The player's team on the tile the Incumbent's team also stands on, the tile taken out of the view by hand: the
    // player's own presence is its own to be told; the rival's team, and so its presence, is not.
    const state = withFog(
      withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }, { companyId: 3, number: 1, tile: boardTile(7, 11) }], GROUND),
      { [boardTile(7, 11)]: 1 },
    );
    const view = tileView(state, boardTile(7, 11), GROUND);
    expect(view.fog).toBe(1);
    expect(view.teams.rivals).toEqual([]);
    expect(view.teams.ground).toBe(WORDS);
    expect(JSON.stringify(view)).not.toMatch(/Nimbus/);
  });

  it("no word on water or unexplored ground", () => {
    // A team beside water (column 5, the water on column 4) and one beside ground the player has not explored (column
    // 2, with column 1 dark): unexplored ground is `NO_TEAMS`'s shape, and water has the key only if the player's
    // presence is above 0 there, as the rules count it.
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: boardTile(5) }, { companyId: 0, number: 2, tile: boardTile(2) }], GROUND);
    const presence = teamPresenceOf(state.map, 0, GROUND);

    const dark = tileView(state, boardTile(1), GROUND);
    expect(dark.fog).toBe(0);
    expect((presence[boardTile(1)] as number) > 0).toBe(true);
    expect(dark.teams).toEqual({ yours: [], rivals: [], rate: null });
    expect("ground" in dark.teams).toBe(false);
    expect(JSON.stringify(dark)).not.toMatch(/presence|dev team/i);

    const water = tileView(state, boardTile(4), GROUND);
    expect(water.ground).toBe("Open water");
    expect(water.teams.rate).toBeNull();
    expect((presence[boardTile(4)] as number) > 0).toBe(true);
    expect("ground" in water.teams).toBe(true);

    // Water no team is near: no key at all.
    const far = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: boardTile(8, 11) }], GROUND);
    expect((teamPresenceOf(far.map, 0, GROUND)[boardTile(4)] as number) > 0).toBe(false);
    expect(tileView(far, boardTile(4), GROUND).teams).toEqual({ yours: [], rivals: [], rate: null });
  });
});
