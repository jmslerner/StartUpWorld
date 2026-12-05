import { afterEach, describe, expect, it, vi } from "vitest";
import { stepCost, unitOf, walkCost, walkCosts } from "../../map";
import type { MapCareerState, MapUnit, TileIndex } from "../../map";
import { act, boardTile, GROUND, playYear, TEAMS, teamBoard, teamMap, withTeams } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { createHoverStore } from "./hoverStore";
import { ordersView } from "./mapOrders";
import { teamFocus } from "./teamFocus";
import { watchWalkPath, walkPreview, type PathSink } from "./walkPath";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6; water on column 4,
// hills on column 8; city 3, a finance hub, on column 9; city 1, a tech valley the player has not seen, on column 13;
// city 2, the Incumbent's headquarters, on column 30, never seen. The player has columns 3 to 9 in view and has seen
// columns 2 and 10 of the row.

afterEach(() => {
  vi.restoreAllMocks();
});

const HQ = boardTile(6);
const BESIDE = boardTile(7);
/** Open land two moves from the headquarters, by way of the land up and to the right of it (the lowest tile that is one step on). */
const NEAR = boardTile(7, 11);
const ON_THE_WAY = boardTile(6, 11);
const WATER = boardTile(4);
const HILLS = boardTile(8);
const CITY3 = boardTile(9);
const VALLEY = boardTile(13);
const FAR_HQ = boardTile(30);

const HIRE = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 } as const;
/** The board after the player hired Dev team 1 at its headquarters: 3 moves left. */
const hired = (): MapCareerState => act(teamBoard(), 0, HIRE, 1, TEAMS);
/** The board with Dev team 1 at its headquarters and only `movesLeft` moves left. */
const withMoves = (movesLeft: number): MapCareerState => withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ, movesLeft }]);

const focusAt = (state: MapCareerState, tile: TileIndex = HQ) => teamFocus(state, tile, TEAMS);
const everyTile = (state: MapCareerState): TileIndex[] =>
  Array.from({ length: state.map.grid.width * state.map.grid.height }, (_, tile) => tile);

describe("the preview of a walk", () => {
  it("the path follows walkCosts' links from the hovered tile back to the team and its length is the walk's cost", () => {
    const state = hired();
    const focus = focusAt(state);
    const whole = walkCosts(state.map, 0, HQ, Infinity, TEAMS);
    expect(focus.reach.length).toBeGreaterThan(10);

    for (const tile of focus.reach) {
      const preview = walkPreview(focus, tile);
      expect(preview, `tile ${tile}`).not.toBeNull();
      const path = preview?.path ?? [];
      // The walk's own chain, followed from the hovered tile back to the team and turned round: first step first.
      const chain: TileIndex[] = [];
      for (let at = tile; at !== HQ; at = whole.prev[at] as number) chain.unshift(at);
      expect(path).toEqual(chain);
      expect(path.at(-1)).toBe(tile);
      // The team's own tile is where the walk starts, not a step of it.
      expect(path).not.toContain(HQ);
      // Its length, in moves: each tile entered costs what the rules say it costs, and they add up to the walk's cost.
      const moves = path.reduce((sum, step) => sum + (stepCost(state.map, 0, step, TEAMS) as number), 0);
      expect(moves).toBe(whole.cost[tile]);
      expect(preview?.cost).toBe(whole.cost[tile]);
      // On open land every step is one move, so the path has as many tiles as the walk has moves.
      if (path.every((step) => state.map.grid.terrain[step] === 1)) expect(path.length).toBe(preview?.cost);
    }

    // Hills cost more than a step: two tiles, and more moves than tiles.
    const hills = walkPreview(focus, HILLS);
    expect(hills?.path.length).toBeLessThan(hills?.cost ?? 0);
    expect(hills?.path.at(-1)).toBe(HILLS);
  });

  it("the cost equals the one the Orders button prints", () => {
    for (const state of [hired(), withMoves(1), withMoves(2)]) {
      const focus = focusAt(state);
      const unit = focus.unit as MapUnit;
      let compared = 0;
      for (const tile of everyTile(state)) {
        const orders = ordersView(state, draftFor(state, TEAMS), tile, TEAMS);
        const button = orders.teams.here.find((order) => order.key === `move:${unit.number}:${tile}`);
        const preview = walkPreview(focus, tile);
        if (tile === HQ) {
          expect(button).toBeUndefined();
          expect(preview).toBeNull();
          continue;
        }
        const printed = /\((\d+) of (\d+) moves?\)$/.exec(button?.label ?? "");
        // A tile the button prints no cost for (water, ground not explored) has no preview either.
        if (printed === null) {
          expect(preview, `tile ${tile}`).toBeNull();
          continue;
        }
        compared += 1;
        expect(preview?.cost).toBe(Number(printed[1]));
        expect(preview?.movesLeft).toBe(Number(printed[2]));
        expect(preview?.cost).toBe(walkCost(state.map, 0, unit.tile, tile, TEAMS));
        // Within the moves left, the words are the button's own, as a card line: "Dev team 1: 2 of 3 moves".
        if (preview !== null && preview.cost <= preview.movesLeft) {
          expect(button?.label.replace(/^Move (Dev team \d+) here \((.*)\)$/, "$1: $2")).toBe(preview.text);
        }
      }
      expect(compared, "tiles with a printed cost").toBeGreaterThan(30);
    }
  });

  it("says its words as the button does", () => {
    const three = focusAt(hired());
    expect(walkPreview(three, BESIDE)?.text).toBe("Dev team 1: 1 of 3 moves");
    expect(walkPreview(three, NEAR)?.text).toBe("Dev team 1: 2 of 3 moves");
    // One move left reads as one move.
    expect(walkPreview(focusAt(withMoves(1)), BESIDE)?.text).toBe("Dev team 1: 1 of 1 move");
    // The team's number is the one on the focus, not the first.
    const second = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ, movesLeft: 0 },
      { companyId: 0, number: 2, tile: HQ },
    ]);
    expect(walkPreview(focusAt(second), BESIDE)?.text).toBe("Dev team 2: 1 of 3 moves");
  });

  it("a tile outside the reach has no path", () => {
    const state = withMoves(1);
    const focus = focusAt(state);
    expect(focus.reach).not.toContain(NEAR);
    const near = walkPreview(focus, NEAR);
    expect(near).not.toBeNull();
    expect(near?.path).toEqual([]);
    expect(near?.cost).toBe(2);
    expect(near?.text).toBe("Too far: 2 moves, 1 left");

    // Every tile with a cost that the moves left do not cover: no path, the cost and the moves left in its words.
    let far = 0;
    for (const tile of everyTile(state)) {
      const preview = walkPreview(focus, tile);
      if (preview === null || focus.reach.includes(tile)) continue;
      far += 1;
      expect(preview.path, `tile ${tile}`).toEqual([]);
      expect(preview.cost).toBeGreaterThan(1);
      expect(preview.text).toBe(`Too far: ${preview.cost} moves, 1 left`);
    }
    expect(far).toBeGreaterThan(5);
    // Within the reach there is a path, on the same team.
    expect(walkPreview(focus, BESIDE)?.path).toEqual([BESIDE]);
    // A tile past the moves left now is within them the year after: the cost is the walk's, not the budget's.
    expect(walkPreview(focusAt(hired()), NEAR)?.path.length).toBe(2);
  });

  it("water, ground not explored, the team's own tile and no tile say nothing about a walk", () => {
    const focus = focusAt(hired());
    expect(walkPreview(focus, WATER)).toBeNull();
    expect(walkPreview(focus, VALLEY)).toBeNull();
    expect(walkPreview(focus, FAR_HQ)).toBeNull();
    expect(walkPreview(focus, HQ)).toBeNull();
    expect(walkPreview(focus, null)).toBeNull();
    // A number that is no tile of the map.
    for (const nowhere of [-1, 1.5, Number.NaN, 25 * 36, 1e9]) expect(walkPreview(focus, nowhere)).toBeNull();
    // With no team in focus there is no walk to preview.
    const none = teamFocus(hired(), boardTile(5), TEAMS);
    expect(none.unit).toBeNull();
    expect(walkPreview(none, BESIDE)).toBeNull();
    expect(walkPreview(teamFocus(null, null), BESIDE)).toBeNull();
  });

  it("no path runs over ground the player has not seen, or over water, and a path may cross ground only seen", () => {
    let steps = 0;
    let seenOnly = 0;
    // A team at the edge of what the player sees, too: its walks run out over ground seen once and not in view now.
    const atEdge = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: CITY3 }]);
    for (const [state, at] of [[hired(), HQ], [withMoves(1), HQ], [atEdge, CITY3]] as const) {
      const focus = focusAt(state, at);
      const fog = state.map.fog[0] as Uint8Array;
      for (const tile of everyTile(state)) {
        const preview = walkPreview(focus, tile);
        if (preview === null) continue;
        // Whatever is said of a tile, the tile itself has been seen and is no water.
        expect(fog[tile]).toBeGreaterThan(0);
        expect(state.map.grid.terrain[tile]).not.toBe(0);
        for (const step of preview.path) {
          steps += 1;
          if (fog[step] === 1) seenOnly += 1;
          expect(fog[step], `tile ${step} of the walk to ${tile}`).toBeGreaterThan(0);
          expect(state.map.grid.terrain[step]).not.toBe(0);
        }
      }
    }
    expect(steps).toBeGreaterThan(20);
    // The edge of the player's view is on some of them: ground seen once, and not in view now, is ground it knows.
    expect(seenOnly).toBeGreaterThan(0);
    // The words name no city and no rival: a walk to the finance hub with a rival's branch is a cost and nothing else.
    const hub = walkPreview(focusAt(hired()), CITY3);
    expect(hub?.text).toMatch(/^(Dev team 1: \d+ of 3 moves|Too far: \d+ moves, 3 left)$/);
  });

  it("no word says turn or quarter", () => {
    for (const state of [hired(), withMoves(1), withMoves(2)]) {
      const focus = focusAt(state);
      for (const tile of everyTile(state)) {
        const text = walkPreview(focus, tile)?.text ?? "";
        expect(text).not.toMatch(/turn|quarter/i);
      }
    }
  });

  it("a preview never changes the game: the state is as it was, and the year played from it is the year played without", () => {
    const state = withTeams(teamMap(GROUND), [{ companyId: 0, number: 1, tile: HQ }], GROUND);
    const untouched = structuredClone(state);
    const focus = teamFocus(state, HQ, GROUND);
    for (const tile of everyTile(state)) walkPreview(focus, tile);
    expect(state).toEqual(untouched);

    const read = playYear(state, {}, 1, GROUND);
    const unread = playYear(untouched, {}, 1, GROUND);
    expect(read.state).toEqual(unread.state);
    expect(read.log).toEqual(unread.log);
    expect(unitOf(read.state.map, 0, 1)).toEqual(unitOf(unread.state.map, 0, 1));
  });
});

/** A sink that remembers each path it was given. */
const sinkOf = (): PathSink & { readonly calls: (readonly TileIndex[] | null)[] } => {
  const calls: (readonly TileIndex[] | null)[] = [];
  return { calls, setPath: (tiles) => void calls.push(tiles === null ? null : [...tiles]) };
};

describe("the watch that gives the map the path", () => {
  const WAY_TO_NEAR = [ON_THE_WAY, NEAR];

  it("hovering a tile the team can walk to gives the map its path, once; leaving takes it off", () => {
    const hovers = createHoverStore();
    const sink = sinkOf();
    const told = vi.fn();
    const watch = watchWalkPath(hovers, { focus: focusAt(hired()), sink, on: true }, told);
    // Over nothing, nothing is drawn and nothing is asked of the map.
    expect(sink.calls).toEqual([]);

    hovers.set({ tile: NEAR, label: "Open land" });
    expect(sink.calls).toEqual([WAY_TO_NEAR]);
    expect(watch.shown()).toEqual(WAY_TO_NEAR);
    expect(told).toHaveBeenLastCalledWith(WAY_TO_NEAR);

    // A word for the same tile, a chip's enter and leave, the same tile again: the same path, and the map is not asked again.
    hovers.set({ label: "Open land (again)" });
    hovers.set({ chip: { seat: 0, unit: 1, tile: HQ } });
    hovers.set({ chip: null });
    expect(sink.calls).toEqual([WAY_TO_NEAR]);

    hovers.set({ tile: BESIDE });
    expect(sink.calls).toEqual([WAY_TO_NEAR, [BESIDE]]);

    hovers.set({ tile: null, label: null });
    expect(sink.calls).toEqual([WAY_TO_NEAR, [BESIDE], null]);
    expect(watch.shown()).toBeNull();
    expect(told).toHaveBeenLastCalledWith(null);
    // Over nothing again: nothing more to take off.
    hovers.set({ tile: null });
    expect(sink.calls).toHaveLength(3);
    watch.dispose();
  });

  it("a tile with no path (too far, water, ground not explored, the team's own) takes any path off and draws none", () => {
    const hovers = createHoverStore();
    const sink = sinkOf();
    const watch = watchWalkPath(hovers, { focus: focusAt(withMoves(1)), sink, on: true });
    hovers.set({ tile: BESIDE });
    expect(sink.calls).toEqual([[BESIDE]]);
    for (const tile of [NEAR, WATER, VALLEY, HQ]) {
      hovers.set({ tile });
      expect(watch.shown(), `tile ${tile}`).toBeNull();
    }
    // One path, one clearing, however many tiles with none the pointer crossed.
    expect(sink.calls).toEqual([[BESIDE], null]);
    watch.dispose();
  });

  it("with the preview off nothing is drawn, whatever the pointer does, and it comes back with the preview", () => {
    const hovers = createHoverStore();
    const sink = sinkOf();
    const focus = focusAt(hired());
    const watch = watchWalkPath(hovers, { focus, sink, on: false });
    hovers.set({ tile: NEAR });
    expect(sink.calls).toEqual([]);
    watch.update({ focus, sink, on: true });
    expect(sink.calls).toEqual([WAY_TO_NEAR]);
    watch.update({ focus, sink, on: false });
    expect(sink.calls).toEqual([WAY_TO_NEAR, null]);
    hovers.set({ tile: BESIDE });
    expect(sink.calls).toHaveLength(2);
    watch.dispose();
  });

  it("another focus (the selection moved, or the year turned) is read at once; none takes the path off", () => {
    const hovers = createHoverStore();
    const sink = sinkOf();
    const watch = watchWalkPath(hovers, { focus: focusAt(hired()), sink, on: true });
    hovers.set({ tile: NEAR });
    expect(watch.shown()).toEqual(WAY_TO_NEAR);
    // With one move left NEAR is too far: the path goes.
    watch.update({ focus: focusAt(withMoves(1)), sink, on: true });
    expect(watch.shown()).toBeNull();
    // The team's tile no longer selected: no focus, no path.
    watch.update({ focus: focusAt(hired(), boardTile(5)), sink, on: true });
    expect(watch.shown()).toBeNull();
    watch.update({ focus: focusAt(hired()), sink, on: true });
    expect(watch.shown()).toEqual(WAY_TO_NEAR);
    watch.dispose();
  });

  it("another world is given the path again, and the one it replaces is left alone", () => {
    const hovers = createHoverStore();
    const first = sinkOf();
    const second = sinkOf();
    const focus = focusAt(hired());
    const watch = watchWalkPath(hovers, { focus, sink: first, on: true });
    hovers.set({ tile: NEAR });
    expect(first.calls).toEqual([WAY_TO_NEAR]);
    watch.update({ focus, sink: second, on: true });
    expect(second.calls).toEqual([WAY_TO_NEAR]);
    expect(first.calls).toEqual([WAY_TO_NEAR]);
    // No world yet: nothing to draw on, and nothing shown.
    watch.update({ focus, sink: null, on: true });
    expect(watch.shown()).toBeNull();
    watch.dispose();
  });

  it("a map that throws is no reason to throw into the pointer's store, or to stop drawing later paths", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const hovers = createHoverStore();
    let failing = true;
    const calls: (readonly TileIndex[] | null)[] = [];
    const sink: PathSink = {
      setPath: (tiles) => {
        if (failing) throw new Error("the map is gone");
        calls.push(tiles);
      },
    };
    const other = vi.fn();
    hovers.subscribe(other);
    const watch = watchWalkPath(hovers, { focus: focusAt(hired()), sink, on: true });
    expect(() => hovers.set({ tile: NEAR })).not.toThrow();
    expect(error).toHaveBeenCalledTimes(1);
    // The other listeners were told all the same.
    expect(other).toHaveBeenCalledTimes(1);
    failing = false;
    hovers.set({ tile: BESIDE });
    expect(calls).toEqual([[BESIDE]]);
    expect(() => watch.dispose()).not.toThrow();
  });

  it("disposing takes the path off, stops listening, and may be said twice", () => {
    const hovers = createHoverStore();
    const sink = sinkOf();
    const watch = watchWalkPath(hovers, { focus: focusAt(hired()), sink, on: true });
    hovers.set({ tile: NEAR });
    watch.dispose();
    expect(sink.calls).toEqual([WAY_TO_NEAR, null]);
    hovers.set({ tile: BESIDE });
    expect(sink.calls).toHaveLength(2);
    expect(() => watch.dispose()).not.toThrow();
    watch.update({ focus: focusAt(hired()), sink, on: true });
    expect(sink.calls).toHaveLength(2);
  });

  it("hands the map a copy: the map keeping it, or changing it, changes nothing here", () => {
    const hovers = createHoverStore();
    const kept: (TileIndex[] | null)[] = [];
    const watch = watchWalkPath(hovers, {
      focus: focusAt(hired()),
      sink: { setPath: (tiles) => void kept.push(tiles as TileIndex[] | null) },
      on: true,
    });
    hovers.set({ tile: NEAR });
    const given = kept[0] as TileIndex[];
    given.length = 0;
    expect(watch.shown()).toEqual(WAY_TO_NEAR);
    watch.dispose();
  });
});
