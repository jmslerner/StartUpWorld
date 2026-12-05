import { afterEach, describe, expect, it } from "vitest";
import { MAP_TEST } from "../../map/testKit";
import type { MapGame } from "../../state/mapStore";
import { playCareerSound } from "../careerSound";
import { createMapProbe } from "./mapProbe";

/** A probe on a link made by hand, as mapProbe.units.test.ts makes one: no game, no view, no scene, a runner that never ran. */
const probe = () =>
  createMapProbe({
    game: () => ({ phase: "off", state: null, choice: null, lastLog: null, milestones: [] }) as unknown as MapGame,
    view: () => ({ status: "starting", handle: null }),
    scene: () => null,
    rivals: {
      play: () => Promise.reject(new Error("no rival plays here")),
      where: () => "main",
      warm: () => undefined,
      timings: () => [],
      dispose: () => undefined,
    },
    config: MAP_TEST,
  });

afterEach(() => {
  // Leave the log as it was found: twenty names, the Classic career's.
  for (let i = 0; i < 20; i++) playCareerSound("click");
});

describe("the map career's probe and its sounds", () => {
  it("reads the names of the last sounds asked for, oldest first, and changes nothing", () => {
    playCareerSound("tick");
    playCareerSound("ui-denied");
    const heard = probe().sounds();
    expect(heard.slice(-2)).toEqual(["tick", "ui-denied"]);
    // A copy: what a check does with it is its own.
    expect(heard).not.toBe(probe().sounds());
    expect(probe().sounds()).toEqual(heard);
  });

  it("keeps at most the last twenty", () => {
    for (let i = 0; i < 30; i++) playCareerSound("tick");
    expect(probe().sounds()).toHaveLength(20);
  });
});
