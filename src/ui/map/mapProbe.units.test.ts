import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { reachable, tileDistance, unitOf } from "../../map";
import type { MapCareerState, MapUnit } from "../../map";
import { boardTile, TEAMS, teamBoard, withMap, withTeams } from "../../map/testKit";
import { mapSceneFor } from "../../scene/mapScene";
import type { MapGame, MapPhase } from "../../state/mapStore";
import type { MapScene } from "../../world/types/map";
import { createMapProbe } from "./mapProbe";
import type { MapCareerProbe } from "./mapProbe";

/** The player's headquarters on the team board. */
const HQ = boardTile(6);

/**
 * A probe on a link made by hand: a game on `state` (planning, unless another phase is given), no view, the scene
 * given, a runner that never ran, and the test config with dev teams on unless another is given.
 */
const probeOn = (
  state: MapCareerState | null,
  scene: MapScene | null,
  phase: MapPhase = "planning",
  config: MapCareerConfig = TEAMS,
): MapCareerProbe =>
  createMapProbe({
    game: () => ({ phase, state, choice: null }) as MapGame,
    view: () => ({ status: "starting", handle: null }),
    scene: () => scene,
    rivals: {
      play: () => Promise.reject(new Error("no rival plays here")),
      where: () => "main",
      warm: () => undefined,
      timings: () => [],
      dispose: () => undefined,
    },
    config,
  });

/** The Incumbent's two teams: one on city 3's tile, in the player's view, and one on column 20, out of it. */
const INCUMBENTS = [
  { companyId: 3, number: 1, tile: boardTile(9) },
  { companyId: 3, number: 2, tile: boardTile(20) },
] as const;

/** The team board with the player's team 1 on its headquarters, and the Incumbent's two. */
const withAll = (movesLeft?: number): MapCareerState =>
  withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ, movesLeft }, ...INCUMBENTS]);

describe("the map career's probe and dev teams", () => {
  it("the probe's teams", () => {
    const state = withAll();
    const unit = unitOf(state.map, 0, 1) as MapUnit;
    const probe = probeOn(state, null);
    expect(probe.units()).toEqual([{ number: 1, tile: HQ, movesLeft: 3 }]);

    // At the cap no office can hire; without the player's team its headquarters can. Only while the player plans.
    expect(probe.hireable()).toEqual([]);
    const free = withTeams(teamBoard(), INCUMBENTS);
    expect(probeOn(free, null).hireable()).toEqual([0]);
    expect(probeOn(free, null).units()).toEqual([]);
    expect(probeOn(free, null, "rivals").hireable()).toEqual([]);

    expect(probe.reachable(1)).toEqual(reachable(state.map, unit, TEAMS));
    expect(probe.reachable(1).length).toBeGreaterThan(0);
    expect(probe.reachable(2)).toEqual([]);
    // With one move left, only what one move reaches.
    const tired = withAll(1);
    expect(probeOn(tired, null).units()).toEqual([{ number: 1, tile: HQ, movesLeft: 1 }]);
    expect(probeOn(tired, null).reachable(1)).toEqual(reachable(tired.map, unitOf(tired.map, 0, 1) as MapUnit, TEAMS));
    expect(probeOn(tired, null).reachable(1).length).toBeLessThan(probe.reachable(1).length);

    expect(probe.inView(boardTile(9))).toBe(true);
    expect(probe.inView(boardTile(20))).toBe(false);
    // Seen, but not in view now.
    expect(probe.inView(boardTile(10))).toBe(false);
    expect(probe.hiddenRivalUnits()).toBe(1);
    expect(probeOn(teamBoard(), null).hiddenRivalUnits()).toBe(0);
    // A rival's team on ground the player has seen but cannot see now is hidden too; a team of the player's own never is.
    const more = withTeams(state, [
      { companyId: 1, number: 1, tile: boardTile(10) },
      { companyId: 0, number: 2, tile: boardTile(10) },
    ]);
    expect(probeOn(more, null).hiddenRivalUnits()).toBe(2);
  });

  it("the probe's farthest tile and a team's sight", () => {
    const state = withAll();
    const unit = unitOf(state.map, 0, 1) as MapUnit;
    const probe = probeOn(state, null);
    const { width } = state.map.grid;

    // The lowest-index tile among those the team reaches at the greatest distance from where it stands.
    let farthest: number | null = null;
    let most = 0;
    for (const tile of reachable(state.map, unit, TEAMS)) {
      const far = tileDistance(HQ, tile, width);
      if (far > most) {
        most = far;
        farthest = tile;
      }
    }
    expect(most).toBe(3);
    expect(probe.farthest(1)).toBe(farthest);

    // The headquarters stands clear of the map's edge: its own tile and the two rings round it.
    const sight = probe.sight(1);
    expect(sight).toHaveLength(19);
    expect(new Set(sight).size).toBe(19);
    expect(sight).toContain(HQ);
    for (const tile of sight) expect(tileDistance(HQ, tile, width)).toBeLessThanOrEqual(2);

    // The sight is the config's: at 1 hex, the team's tile and the ring round it.
    const short = probeOn(state, null, "planning", withMap({ units: { sight: 1 } }, TEAMS)).sight(1);
    expect(short).toHaveLength(7);
    for (const tile of short) expect(tileDistance(HQ, tile, width)).toBeLessThanOrEqual(1);

    // A team with no moves left reaches nothing, and still sees.
    const spent = probeOn(withAll(0), null);
    expect(spent.farthest(1)).toBeNull();
    expect(spent.sight(1)).toHaveLength(19);

    // Team 2 is the Incumbent's number, not one of the player's.
    expect(probe.farthest(2)).toBeNull();
    expect(probe.sight(2)).toEqual([]);
  });

  it("with no career the probe's teams are empty", () => {
    const probe = probeOn(null, null);
    expect(probe.units()).toEqual([]);
    expect(probe.hireable()).toEqual([]);
    expect(probe.reachable(1)).toEqual([]);
    expect(probe.inView(HQ)).toBe(false);
    expect(probe.hiddenRivalUnits()).toBe(0);
    expect(probe.farthest(1)).toBeNull();
    expect(probe.sight(1)).toEqual([]);
  });

  it("the probe's scene: its marks and its reach", () => {
    const state = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ }]);
    const sceneWith = (reach?: readonly number[]): MapScene => mapSceneFor({ state, seed: 1, career: 1, reach });

    const lit = probeOn(state, sceneWith([boardTile(7), boardTile(5)]));
    expect(lit.sceneUnits()).toEqual([{ seat: 0, tile: HQ }]);
    expect(lit.sceneReach()).toEqual([boardTile(5), boardTile(7)]);

    // No reach given: the scene draws none.
    const plain = probeOn(state, sceneWith());
    expect(plain.sceneUnits()).toEqual([{ seat: 0, tile: HQ }]);
    expect(plain.sceneReach()).toBeNull();
    expect(probeOn(state, sceneWith([])).sceneReach()).toBeNull();

    // No scene shown yet.
    const dark = probeOn(state, null);
    expect(dark.sceneUnits()).toBeNull();
    expect(dark.sceneReach()).toBeNull();

    // A scene with no team has no mark, which is not the same as no scene.
    expect(probeOn(teamBoard(), mapSceneFor({ state: teamBoard(), seed: 1, career: 1 })).sceneUnits()).toEqual([]);
  });
});
