import { describe, expect, it } from "vitest";
import { TEAMS } from "../../map/testKit";
import type { MapGame } from "../../state/mapStore";
import { createMapProbe } from "./mapProbe";
import type { MapCareerProbe } from "./mapProbe";

/** A probe on a link made by hand, as mapProbe.path.test.ts makes one, with or without a drag to read. */
const probeWith = (drag?: () => number | null): MapCareerProbe =>
  createMapProbe({
    game: () => ({ phase: "planning", state: null, choice: null, lastLog: null }) as MapGame,
    view: () => ({ status: "starting", handle: null }),
    scene: () => null,
    rivals: {
      play: () => Promise.reject(new Error("no rival plays here")),
      where: () => "main",
      warm: () => undefined,
      timings: () => [],
      dispose: () => undefined,
    },
    config: TEAMS,
    ...(drag === undefined ? {} : { drag }),
  });

describe("the map career's probe and a dev team's drag", () => {
  it("reads the team being dragged now, and null when none is", () => {
    let dragged: number | null = null;
    const probe = probeWith(() => dragged);
    expect(probe.walkDrag()).toBeNull();
    dragged = 2;
    expect(probe.walkDrag()).toBe(2);
    dragged = null;
    expect(probe.walkDrag()).toBeNull();
  });

  it("with no drag wired (a probe made by hand) there is none to read", () => {
    expect(probeWith().walkDrag()).toBeNull();
  });
});
