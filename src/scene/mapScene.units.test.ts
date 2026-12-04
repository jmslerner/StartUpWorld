import { describe, expect, it } from "vitest";
import type { MapCareerState } from "../map/index";
import { boardTile, MAP_TEST, teamBoard, withTeams } from "../map/testKit";
import type { TeamSpec } from "../map/testKit";
import type { MapScene, MapUnitMark } from "../world/types/map";
import { mapSceneFor, sameMapScene } from "./mapScene";
import type { MapSceneInput } from "./mapScene";

/** The player's headquarters on the team board: column 6 of its row. The player has columns 3 to 9 in view. */
const HQ = boardTile(6);
const INCUMBENT = 3;

const scene = (state: MapCareerState, reach?: MapSceneInput["reach"]): MapScene => mapSceneFor({ state, seed: 7, reach });
const marks = (state: MapCareerState): readonly MapUnitMark[] => scene(state).units;
const board = (teams: readonly TeamSpec[] = []): MapCareerState => withTeams(teamBoard(), teams);
const fogOf = (state: MapCareerState, tile: number): number => (state.map.fog[0] as Uint8Array)[tile];

describe("dev teams in the map scene", () => {
  it("your teams always, a rival's only on a tile in your view", () => {
    const game = board([
      { companyId: 0, number: 1, tile: HQ },
      // The player's own second team stands where its fog has not reached (the kit leaves the fog as it is).
      { companyId: 0, number: 2, tile: boardTile(20) },
      { companyId: INCUMBENT, number: 1, tile: boardTile(9) },
      { companyId: INCUMBENT, number: 2, tile: boardTile(10) },
    ]);
    expect([HQ, boardTile(20), boardTile(9), boardTile(10)].map((tile) => fogOf(game, tile))).toEqual([2, 0, 2, 1]);
    // In tile order: a mark is its company's seat, its tile and its place on the tile.
    expect(marks(game)).toEqual([
      { seat: 0, tile: HQ, slot: 0 },
      { seat: INCUMBENT, tile: boardTile(9), slot: 0 },
      { seat: 0, tile: boardTile(20), slot: 0 },
    ]);
  });

  it("a rival's team out of view is not drawn", () => {
    const none = board();
    // On a tile the player has only seen, on one it has never looked at, and another rival's beside that.
    const hidden = board([
      { companyId: INCUMBENT, number: 1, tile: boardTile(10) },
      { companyId: INCUMBENT, number: 2, tile: boardTile(20) },
      { companyId: 1, number: 1, tile: boardTile(21) },
    ]);
    expect([boardTile(10), boardTile(20), boardTile(21)].map((tile) => fogOf(hidden, tile))).toEqual([1, 0, 0]);
    expect(marks(hidden)).toEqual([]);
    // Nothing of them reaches the scene: it is the scene of a map with no team at all, wherever they stand.
    expect(sameMapScene(scene(hidden), scene(none))).toBe(true);
    const elsewhere = board([
      { companyId: INCUMBENT, number: 1, tile: boardTile(2) },
      { companyId: INCUMBENT, number: 2, tile: boardTile(30) },
      { companyId: 1, number: 1, tile: boardTile(13) },
    ]);
    expect(fogOf(elsewhere, boardTile(2))).toBe(1);
    expect(sameMapScene(scene(elsewhere), scene(none))).toBe(true);
    // The same team one step on, into view, is drawn.
    const shown = board([{ companyId: INCUMBENT, number: 1, tile: boardTile(9) }]);
    expect(marks(shown)).toEqual([{ seat: INCUMBENT, tile: boardTile(9), slot: 0 }]);
    expect(sameMapScene(scene(shown), scene(none))).toBe(false);
  });

  it("a van for each team, by seat then number on its tile, four at most", () => {
    const crowd = boardTile(7);
    // Five teams on one tile in view, listed out of order, and two on the tile before it.
    const game = board([
      { companyId: INCUMBENT, number: 2, tile: crowd },
      { companyId: 1, number: 1, tile: crowd },
      { companyId: 0, number: 2, tile: crowd },
      { companyId: INCUMBENT, number: 1, tile: crowd },
      { companyId: 0, number: 1, tile: crowd },
      { companyId: INCUMBENT, number: 3, tile: HQ },
      { companyId: 0, number: 3, tile: HQ },
    ]);
    expect(fogOf(game, crowd)).toBe(2);
    expect(marks(game)).toEqual([
      { seat: 0, tile: HQ, slot: 0 },
      { seat: INCUMBENT, tile: HQ, slot: 1 },
      { seat: 0, tile: crowd, slot: 0 },
      { seat: 0, tile: crowd, slot: 1 },
      { seat: 1, tile: crowd, slot: 2 },
      { seat: INCUMBENT, tile: crowd, slot: 3 },
    ]);
    // The fifth, the Incumbent's second there, gets no mark; with the player's second gone it moves up to the fourth place.
    const four = board([
      { companyId: INCUMBENT, number: 2, tile: crowd },
      { companyId: 1, number: 1, tile: crowd },
      { companyId: INCUMBENT, number: 1, tile: crowd },
      { companyId: 0, number: 1, tile: crowd },
    ]);
    expect(marks(four).map((mark) => [mark.seat, mark.slot])).toEqual([[0, 0], [1, 1], [INCUMBENT, 2], [INCUMBENT, 3]]);
  });

  it("the reach: 1 on the tiles given, else none", () => {
    const game = board([{ companyId: 0, number: 1, tile: HQ }]);
    const given = [boardTile(7), boardTile(5)];
    const { reach, width, height } = scene(game, given);
    expect(reach).toBeInstanceOf(Uint8Array);
    expect(reach?.length).toBe(width * height);
    const lit = Array.from(reach ?? [], (value, tile) => (value === 1 ? tile : -1)).filter((tile) => tile >= 0);
    expect(lit).toEqual([boardTile(5), boardTile(7)]);
    expect(Array.from(reach ?? []).every((value) => value === 0 || value === 1)).toBe(true);
    // The list given is read, not kept.
    expect(given).toEqual([boardTile(7), boardTile(5)]);
    // No list: no reach.
    expect(scene(game).reach).toBeNull();
    expect(mapSceneFor({ state: game, seed: 7, reach: undefined }).reach).toBeNull();
  });

  it("an empty reach gives null", () => {
    const game = board([{ companyId: 0, number: 1, tile: HQ }]);
    expect(scene(game, []).reach).toBeNull();
    expect(sameMapScene(scene(game, []), scene(game))).toBe(true);
  });

  it("sameMapScene tells scenes apart by their teams and their reach", () => {
    const team: TeamSpec = { companyId: 0, number: 1, tile: HQ };
    const rival: TeamSpec = { companyId: INCUMBENT, number: 1, tile: boardTile(9) };
    const game = board([team, rival]);
    const reach = [boardTile(5), boardTile(7)];
    const shown = scene(game, reach);
    const differs = (other: MapScene): void => {
      expect(sameMapScene(shown, other)).toBe(false);
      expect(sameMapScene(other, shown)).toBe(false);
    };
    // The same teams and the same reach, in whatever order its tiles were listed: the same scene.
    expect(sameMapScene(shown, scene(board([rival, team]), [boardTile(7), boardTile(5)]))).toBe(true);
    expect(sameMapScene(shown, shown)).toBe(true);
    // By their teams: one moved, one gone, one more, another company's, another place on its tile.
    differs(scene(board([{ ...team, tile: boardTile(5) }, rival]), reach));
    differs(scene(board([team]), reach));
    differs(scene(board([team, rival, { companyId: 0, number: 2, tile: boardTile(5) }]), reach));
    differs(scene(board([team, { ...rival, companyId: 1 }]), reach));
    differs({ ...shown, units: shown.units.map((mark, index) => (index === 0 ? { ...mark, slot: 1 } : mark)) });
    // By their reach: another tile, one more, one fewer, none.
    differs(scene(game, [boardTile(5), boardTile(8)]));
    differs(scene(game, [...reach, boardTile(8)]));
    differs(scene(game, [boardTile(5)]));
    differs(scene(game));
    differs(scene(game, []));
    // A team that only spent its moves stands where it stood: the same scene.
    expect(sameMapScene(shown, scene(board([{ ...team, movesLeft: 0 }, rival]), reach))).toBe(true);
  });

  it("no team, no reach: the scene is as it was", () => {
    for (const game of [teamBoard(), teamBoard(MAP_TEST)]) {
      const { units, reach, ...rest } = scene(game);
      expect(units).toEqual([]);
      expect(reach).toBeNull();
      expect(Object.keys(rest).sort()).toEqual(["cities", "companies", "fog", "ground", "height", "offices", "owner", "runId", "width"]);
    }
    // Teams on or off, the board with none on it gives the same scene.
    expect(sameMapScene(scene(teamBoard()), scene(teamBoard(MAP_TEST)))).toBe(true);
  });
});
