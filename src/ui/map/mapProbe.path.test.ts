import { describe, expect, it } from "vitest";
import { TEAMS } from "../../map/testKit";
import type { MapGame } from "../../state/mapStore";
import { createMapProbe } from "./mapProbe";
import type { MapCareerProbe } from "./mapProbe";

/** A probe on a link made by hand, as mapProbe.card.test.ts makes one, with or without a path to read. */
const probeWith = (path?: () => readonly number[] | null): MapCareerProbe =>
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
    ...(path === undefined ? {} : { path }),
  });

describe("the map career's probe and the walk's path", () => {
  it("reads the path the page has given the map now, and null when there is none", () => {
    let shown: readonly number[] | null = null;
    const probe = probeWith(() => shown);
    expect(probe.walkPath()).toBeNull();
    shown = [517, 518, 554];
    expect(probe.walkPath()).toEqual([517, 518, 554]);
    // Read, never changed: the page's own list.
    expect(probe.walkPath()).toBe(shown);
    shown = null;
    expect(probe.walkPath()).toBeNull();
  });

  it("with no path wired (a probe made by hand) there is none to read", () => {
    expect(probeWith().walkPath()).toBeNull();
  });
});
