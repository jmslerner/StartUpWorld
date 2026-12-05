import { describe, expect, it } from "vitest";
import { TEAMS } from "../../map/testKit";
import type { MapGame } from "../../state/mapStore";
import type { HoverCard } from "./hoverCard";
import { createMapProbe } from "./mapProbe";
import type { MapCareerProbe } from "./mapProbe";

/** A probe on a link made by hand, as mapProbe.buyout.test.ts makes one, with or without a card to read. */
const probeWith = (card?: () => HoverCard | null): MapCareerProbe =>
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
    ...(card === undefined ? {} : { card }),
  });

describe("the map career's probe and the hover card", () => {
  it("reads the card the page shows now, as the page shows it, and null when there is none", () => {
    let shown: HoverCard | null = null;
    const probe = probeWith(() => shown);
    expect(probe.hoverCard()).toBeNull();
    shown = { title: "Hills", lines: ["A dev team here works at × 0.5 (open ground)"] };
    expect(probe.hoverCard()).toEqual({ title: "Hills", lines: ["A dev team here works at × 0.5 (open ground)"] });
    // Read, never changed: the same card again, and the page's own object.
    expect(probe.hoverCard()).toBe(shown);
    shown = null;
    expect(probe.hoverCard()).toBeNull();
  });

  it("with no card wired (a probe made by hand) there is none to read", () => {
    expect(probeWith().hoverCard()).toBeNull();
  });
});
