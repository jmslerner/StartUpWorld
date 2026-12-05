import { describe, expect, it } from "vitest";
import { applyAction } from "../../map";
import type { MapCareerState } from "../../map";
import { boardTile, endTurns, TEAMS, teamBoard, withTeams } from "../../map/testKit";
import { mapSceneFor } from "../../scene/mapScene";
import type { MapChange, MapScene } from "../../world/types/map";
import { changeForBeat, oneShot } from "./beatChange";
import type { BeatChangeInput } from "./beatChange";

// teamBoard: the player has columns 3 to 9 of row 12 in view; the Incumbent (seat 3) has teams on columns 9 and 8.

const INCUMBENT = 3;
const SEED = 7;

const start = (): MapCareerState => {
  const state = withTeams(teamBoard(), [
    { companyId: INCUMBENT, number: 1, tile: boardTile(9) },
    { companyId: INCUMBENT, number: 2, tile: boardTile(8) },
  ]);
  return endTurns(state, state.map.turnOrder.slice(0, state.map.turnOrder.indexOf(INCUMBENT)));
};

const walk = (state: MapCareerState, unit: number, col: number) => {
  const step = applyAction(state, INCUMBENT, { kind: "moveUnit", unit, tile: boardTile(col) }, SEED, TEAMS);
  return { state: step.state, beat: { companyId: INCUMBENT, events: step.events } };
};

const sceneOf = (state: MapCareerState): MapScene => mapSceneFor({ state, seed: SEED });

const GLIDE: MapChange = { glides: [{ seat: INCUMBENT, from: boardTile(9), to: boardTile(7) }], pulses: [] };

/** Two moves of the Incumbent's, one team each, and the scenes before, after the first and after the second. */
const year = () => {
  const from = start();
  const one = walk(from, 1, 7);
  const two = walk(one.state, 2, 6);
  return { scenes: [sceneOf(from), sceneOf(one.state), sceneOf(two.state)] as const, beats: [one.beat, two.beat] as const };
};

const input = (more: Partial<BeatChangeInput> = {}): BeatChangeInput => {
  const { scenes, beats } = year();
  return { pace: { mode: "paced" }, visible: 1, last: 0, before: scenes[0], after: scenes[1], beats, ...more };
};

describe("which change the map is given with a rival's move", () => {
  it("a paced year gives the change of the move that came next", () => {
    expect(changeForBeat(input())).toEqual(GLIDE);
  });

  it("the move on show is the one that is told: the second, with two on show", () => {
    const { scenes, beats } = year();
    const second = changeForBeat({ pace: { mode: "paced" }, visible: 2, last: 1, before: scenes[1], after: scenes[2], beats });
    expect(second).toEqual({ glides: [{ seat: INCUMBENT, from: boardTile(8), to: boardTile(6) }], pulses: [] });
  });

  it("Skip, reduced motion, and no year on show: none", () => {
    expect(changeForBeat(input({ pace: { mode: "skipped" } }))).toBeUndefined();
    expect(changeForBeat(input({ pace: { mode: "still" } }))).toBeUndefined();
    expect(changeForBeat(input({ pace: null }))).toBeUndefined();
  });

  it("a resume, a new career and a new map: no scene before, or none of this year's: none", () => {
    // The first scene a screen is given in the middle of the rivals' moves: nothing before it to move from.
    expect(changeForBeat(input({ before: null, last: null }))).toBeUndefined();
    // A scene before that was not the move before this one: a screen that came up on the second move.
    expect(changeForBeat(input({ last: null }))).toBeUndefined();
    // The board before the first move, and a scene that is not the year's: nothing to follow.
    expect(changeForBeat(input({ visible: 0, last: -1 }))).toBeUndefined();
    const { scenes } = year();
    expect(changeForBeat(input({ after: { ...scenes[1], runId: `${scenes[1].runId}:2` } }))).toBeUndefined();
  });

  it("a move that does not follow the last shown is not animated: a jump of two, or the same move again", () => {
    expect(changeForBeat(input({ visible: 2, last: 0 }))).toBeUndefined();
    expect(changeForBeat(input({ visible: 1, last: 1 }))).toBeUndefined();
    expect(changeForBeat(input({ visible: 1, last: 2 }))).toBeUndefined();
  });

  it("the same scene again, as a rerun of the effect gives, is none", () => {
    const { scenes } = year();
    expect(changeForBeat(input({ before: scenes[1], after: scenes[1], last: 1 }))).toBeUndefined();
    expect(changeForBeat(input({ before: scenes[1], after: scenes[1], last: 0 }))).toBeUndefined();
  });

  it("a move not yet in the list, or one with nothing to show moving, gives none", () => {
    expect(changeForBeat(input({ beats: [] }))).toBeUndefined();
    expect(changeForBeat(input({ beats: [{ companyId: INCUMBENT, events: [] }, { companyId: INCUMBENT, events: [] }] }))).toBeUndefined();
  });

  it("frozen inputs are not mutated", () => {
    const given = input();
    const kept = JSON.stringify(given.beats);
    Object.freeze(given.beats);
    for (const beat of given.beats) Object.freeze(beat.events);
    expect(changeForBeat(given)).toEqual(GLIDE);
    expect(JSON.stringify(given.beats)).toBe(kept);
  });
});

describe("a value handed over once", () => {
  it("is taken once, and then there is none", () => {
    const shot = oneShot<MapChange>();
    expect(shot.take()).toBeUndefined();
    shot.put(GLIDE);
    expect(shot.take()).toBe(GLIDE);
    expect(shot.take()).toBeUndefined();
  });

  it("the latest put is the one taken, and putting nothing clears it", () => {
    const shot = oneShot<number>();
    shot.put(1);
    shot.put(2);
    expect(shot.take()).toBe(2);
    shot.put(3);
    shot.put(undefined);
    expect(shot.take()).toBeUndefined();
  });
});
