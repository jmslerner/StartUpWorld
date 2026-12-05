import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { neighbourTiles } from "../../map";
import type { MapCareerState, MapYearLog } from "../../map";
import { boardTile, GROUND, playYear, TEAMS, teamBoard, teamMap, withTeams } from "../../map/testKit";
import type { MapGame, MapPhase } from "../../state/mapStore";
import { createMapProbe } from "./mapProbe";
import type { MapCareerProbe } from "./mapProbe";

const WIDTH = 36;
const HEIGHT = 25;
/** Open land a hex from the player's headquarters, clear of the map's edge: its tile and the six round it. */
const TEAM_TILE = boardTile(7, 11);

/**
 * A probe on a link made by hand, as mapProbe.units.test.ts makes one: a game on `state` with the last report given,
 * no view and no scene, a runner that never ran, and the config given.
 */
const probeOn = (
  state: MapCareerState | null,
  config: MapCareerConfig = GROUND,
  lastLog: MapYearLog | null = null,
  phase: MapPhase = "planning",
): MapCareerProbe =>
  createMapProbe({
    game: () => ({ phase, state, choice: null, lastLog }) as MapGame,
    view: () => ({ status: "starting", handle: null }),
    scene: () => null,
    rivals: {
      play: () => Promise.reject(new Error("no rival plays here")),
      where: () => "main",
      warm: () => undefined,
      timings: () => [],
      dispose: () => undefined,
    },
    config,
  });

/** The tile and the six round it, ascending. */
const roundOf = (tile: number): number[] => [tile, ...neighbourTiles(tile, WIDTH, HEIGHT)].sort((a, b) => a - b);

/** A log whose teams' block counts these users won, by company id; undefined: a block with no count. */
const logWith = (won: readonly number[] | undefined): MapYearLog => {
  const log = playYear(teamMap(GROUND), {}, 1, GROUND).log;
  return {
    ...log,
    map: { ...log.map, units: { work: [0, 0, 0, 0], upkeep: [0, 0, 0, 0], hired: [0, 0, 0, 0], ...(won === undefined ? {} : { won }) } },
  };
};

describe("the map career's probe and the ground a dev team wins", () => {
  it("the probe's ground", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: TEAM_TILE }], GROUND);
    // The seven tiles of the player's team, ascending.
    const seven = roundOf(TEAM_TILE);
    expect(seven).toHaveLength(7);
    expect(probeOn(state).groundTiles()).toEqual(seven);
    // With the ground off, none; and with no game, none.
    expect(probeOn(withTeams(teamBoard(TEAMS), [{ companyId: 0, number: 1, tile: TEAM_TILE }], TEAMS), TEAMS).groundTiles()).toEqual([]);
    expect(probeOn(state, TEAMS).groundTiles()).toEqual([]);
    expect(probeOn(null).groundTiles()).toEqual([]);
    // With no team of the player's, none.
    expect(probeOn(teamBoard(GROUND)).groundTiles()).toEqual([]);

    // Teams' reach is the player's: a rival's team adds no tile, and two teams of the player's add theirs once each.
    const rival = withTeams(state, [{ companyId: 3, number: 1, tile: boardTile(9) }], GROUND);
    expect(probeOn(rival).groundTiles()).toEqual(seven);
    const lone = withTeams(teamBoard(GROUND), [{ companyId: 3, number: 1, tile: boardTile(9) }], GROUND);
    expect(probeOn(lone).groundTiles()).toEqual([]);
    const two = withTeams(state, [{ companyId: 0, number: 2, tile: boardTile(8, 11) }], GROUND);
    const union = [...new Set([...seven, ...roundOf(boardTile(8, 11))])].sort((a, b) => a - b);
    expect(probeOn(two).groundTiles()).toEqual(union);
    expect(union.length).toBeGreaterThan(7);
    expect(union).toEqual(probeOn(two).groundTiles().slice().sort((a, b) => a - b));
  });

  it("the probe's count of the users the teams won", () => {
    // No report yet, no count.
    expect(probeOn(teamBoard(GROUND)).teamsWon()).toBeNull();
    expect(probeOn(null).teamsWon()).toBeNull();
    // A report: the count of the player's, which is the log's first entry.
    expect(probeOn(teamBoard(GROUND), GROUND, logWith([37, 5, 6, 7])).teamsWon()).toBe(37);
    expect(probeOn(teamBoard(GROUND), GROUND, logWith([0, 5, 6, 7])).teamsWon()).toBe(0);
    // A report of a year with the ground off, or with no teams' block at all: no count.
    expect(probeOn(teamBoard(GROUND), GROUND, logWith(undefined)).teamsWon()).toBeNull();
    const quiet = playYear(teamMap(GROUND), {}, 1, GROUND).log;
    expect(quiet.map.units).toBeUndefined();
    expect(probeOn(teamBoard(GROUND), GROUND, quiet).teamsWon()).toBeNull();
  });
});
