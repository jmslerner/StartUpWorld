import { describe, expect, it } from "vitest";
import { tilesWithin } from "./hex";
import { freshFog, refreshView, scoutBlocker, scouted } from "./fog";
import { handMap, MAP_TEST, withMap } from "./testKit";
import type { MapCareerState } from "./types";

const ROW = 12;
const WIDTH = 36;
const HEIGHT = 25;
const tileAt = (col: number, row = ROW): number => row * WIDTH + col;

const state = (): MapCareerState =>
  handMap({
    width: WIDTH,
    height: HEIGHT,
    cities: [
      { type: "consumerMetro", col: 6, row: ROW }, // 0: company 0's home
      { type: "techValley", col: 14, row: ROW }, // 1
      { type: "financeHub", col: 24, row: ROW }, // 2
      { type: "consumerMetro", col: 32, row: ROW }, // 3: the Incumbent's home
    ],
    offices: [
      { companyId: 0, cityId: 0, hq: true },
      { companyId: 3, cityId: 3, hq: true },
    ],
  });

const withBranch = (game: MapCareerState, companyId: number, cityId: number): MapCareerState => ({
  ...game,
  map: { ...game.map, offices: [...game.map.offices, { companyId, cityId, hq: false, openedTurn: 1 }] },
});

const countOf = (fog: Uint8Array, level: number): number => fog.filter((value) => value === level).length;

describe("fog", () => {
  it("freshFog knows only the company's own offices", () => {
    const game = state();
    const fog = freshFog(game.map, 0, MAP_TEST);
    // The HQ's reach (3) in view, out to 4 seen, nothing else.
    expect(countOf(fog, 2)).toBe(tilesWithin(tileAt(6), 3, WIDTH, HEIGHT).length);
    expect(countOf(fog, 1)).toBe(tilesWithin(tileAt(6), 4, WIDTH, HEIGHT).length - countOf(fog, 2));
    expect(fog[tileAt(6)]).toBe(2);
    expect(fog[tileAt(10)]).toBe(1);
    expect(fog[tileAt(11)]).toBe(0);
    // The Incumbent's home is nowhere near: the company knows nothing of it.
    expect(fog[tileAt(32)]).toBe(0);
    // A company with no office knows nothing.
    expect(countOf(freshFog(game.map, 1, MAP_TEST), 0)).toBe(WIDTH * HEIGHT);
  });

  it("refreshView puts a new office's reach in view at once", () => {
    const game = withBranch(state(), 0, 1);
    const before = game.map.fog[0] as Uint8Array;
    expect(before[tileAt(14)]).toBe(0);
    const next = refreshView(game.map, 0, MAP_TEST);
    const fog = next.fog[0] as Uint8Array;
    const reach = tilesWithin(tileAt(14), 2, WIDTH, HEIGHT);
    expect(reach).toHaveLength(19);
    for (const tile of reach) expect(fog[tile]).toBe(2);
    // The branch reveals its reach only, not 4 hexes.
    expect(fog[tileAt(17)]).toBe(0);
    // The HQ's view is kept, other companies' fog is untouched, and the old state is not written into.
    expect(fog[tileAt(6)]).toBe(2);
    expect(next.fog[3]).toEqual(game.map.fog[3]);
    expect(before[tileAt(14)]).toBe(0);
    expect(next.fog).not.toBe(game.map.fog);
  });

  it("a closed office's tiles fall back to seen", () => {
    const opened = refreshView(withBranch(state(), 0, 1).map, 0, MAP_TEST);
    const closed = refreshView({ ...opened, offices: opened.offices.filter((office) => office.hq) }, 0, MAP_TEST);
    const fog = closed.fog[0] as Uint8Array;
    for (const tile of tilesWithin(tileAt(14), 2, WIDTH, HEIGHT)) expect(fog[tile]).toBe(1);
    expect(fog[tileAt(6)]).toBe(2);
    expect(fog[tileAt(17)]).toBe(0);
  });

  it("a scout whose target is 9 hexes from every office is blocked", () => {
    const game = state();
    const blocked = "Too far: a scout reaches 8 hexes from an office.";
    expect(scoutBlocker(game.map, 0, tileAt(15), MAP_TEST)).toBe(blocked);
    expect(scoutBlocker(game.map, 0, tileAt(14), MAP_TEST)).toBeNull();
    expect(scoutBlocker(game.map, 0, tileAt(6), MAP_TEST)).toBeNull();
    // Measured from any office: the Incumbent's HQ is at col 32.
    expect(scoutBlocker(game.map, 3, tileAt(23), MAP_TEST)).toBe(blocked);
    expect(scoutBlocker(game.map, 3, tileAt(24), MAP_TEST)).toBeNull();
    const branched = withBranch(game, 0, 1);
    expect(scoutBlocker(branched.map, 0, tileAt(15), MAP_TEST)).toBeNull();
    // The range is read from the config, in the message too.
    const near = withMap({ fog: { scoutRange: 5 } });
    expect(scoutBlocker(game.map, 0, tileAt(12), near)).toBe("Too far: a scout reaches 5 hexes from an office.");
    expect(scoutBlocker(game.map, 0, tileAt(11), near)).toBeNull();
  });

  it("a scout is blocked off the grid", () => {
    const game = state();
    expect(scoutBlocker(game.map, 0, -1, MAP_TEST)).toBe("No such tile.");
    expect(scoutBlocker(game.map, 0, WIDTH * HEIGHT, MAP_TEST)).toBe("No such tile.");
    expect(scoutBlocker(game.map, 0, 2.5, MAP_TEST)).toBe("No such tile.");
  });

  it("a scout reveals exactly radius 3", () => {
    const game = state();
    const target = tileAt(14);
    const next = scouted(game.map, 0, target, MAP_TEST);
    const before = game.map.fog[0] as Uint8Array;
    const after = next.fog[0] as Uint8Array;
    const radius = new Set(tilesWithin(target, 3, WIDTH, HEIGHT));
    expect(radius.size).toBe(37);
    for (let tile = 0; tile < after.length; tile++) {
      if (radius.has(tile)) expect(after[tile], `tile ${tile}`).toBe(Math.max(before[tile] as number, 1));
      else expect(after[tile], `tile ${tile}`).toBe(before[tile]);
    }
    // Tiles already in view stay in view.
    const overlap = scouted(game.map, 0, tileAt(9), MAP_TEST).fog[0] as Uint8Array;
    expect(overlap[tileAt(6)]).toBe(2);
    expect(overlap[tileAt(12)]).toBe(1);
    // Nothing was written into the state's own arrays, and the other fogs are the same.
    expect(before[target]).toBe(0);
    expect(next.fog[3]).toBe(game.map.fog[3]);
  });
});
