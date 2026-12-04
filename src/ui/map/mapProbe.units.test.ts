import { describe, expect, it } from "vitest";
import type { MapCareerState } from "../../map";
import { boardTile, TEAMS, teamBoard, withTeams } from "../../map/testKit";
import { mapSceneFor } from "../../scene/mapScene";
import type { MapGame } from "../../state/mapStore";
import type { MapScene } from "../../world/types/map";
import { createMapProbe } from "./mapProbe";
import type { MapCareerProbe } from "./mapProbe";

/** The player's headquarters on the team board. */
const HQ = boardTile(6);

/**
 * A probe on a link made by hand: a game planning on `state`, no view, the scene given, a runner that never ran, and
 * the test config with dev teams on.
 */
const probeOn = (state: MapCareerState, scene: MapScene | null): MapCareerProbe =>
  createMapProbe({
    game: () => ({ phase: "planning", state, choice: null }) as MapGame,
    view: () => ({ status: "starting", handle: null }),
    scene: () => scene,
    rivals: {
      play: () => Promise.reject(new Error("no rival plays here")),
      where: () => "main",
      warm: () => undefined,
      timings: () => [],
      dispose: () => undefined,
    },
    config: TEAMS,
  });

describe("the map career's probe and dev teams", () => {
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
