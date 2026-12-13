import { describe, expect, it } from "vitest";
import type { MapCareerState, MapEvent } from "../map/index";
import { applyAction } from "../map/index";
import { boardTile, endTurns, TEAMS, teamBoard, withTeams } from "../map/testKit";
import type { MapScene } from "../world/types/map";
import { mapChangeBetween } from "./mapChange";
import type { ChangeBeat } from "./mapChange";
import { mapSceneFor } from "./mapScene";

// The board is teamBoard's, row 12 of 36 columns. The player has columns 3 to 9 in view, has seen columns 2 and 10 and
// nothing beyond. The Incumbent (seat 3) has its branch in city 3, column 9, and sees columns 7 to 11 and more. City 0
// is the player's home, city 1 a tech valley on column 13 the player has never seen, city 2 the Incumbent's home.

const INCUMBENT = 3;
const SEED = 7;

/** The board with the Incumbent's dev teams at these columns (numbered from 1), the Incumbent the one to move. */
const board = (columns: readonly number[]): MapCareerState => {
  const state = withTeams(
    teamBoard(),
    columns.map((col, index) => ({ companyId: INCUMBENT, number: index + 1, tile: boardTile(col) })),
  );
  return endTurns(state, state.map.turnOrder.slice(0, state.map.turnOrder.indexOf(INCUMBENT)));
};

const sceneOf = (state: MapCareerState): MapScene => mapSceneFor({ state, seed: SEED });

/** The rules' own step of the Incumbent's team walking: the board after it and the events it wrote. */
const walked = (state: MapCareerState, unit: number, col: number): { readonly state: MapCareerState; readonly beat: ChangeBeat } => {
  const step = applyAction(state, INCUMBENT, { kind: "moveUnit", unit, tile: boardTile(col) }, SEED, TEAMS);
  return { state: step.state, beat: { companyId: INCUMBENT, events: step.events } };
};

const fogAt = (state: MapCareerState, col: number): number => (state.map.fog[0] as Uint8Array)[boardTile(col)];

const event = (kind: string, companyId: number, fields: Record<string, unknown>): MapEvent => ({ kind, companyId, ...fields }) as MapEvent;

describe("what the map may show moving between two scenes", () => {
  it("a walk with both ends in view gives one glide", () => {
    const before = board([9]);
    const { state, beat } = walked(before, 1, 8);
    expect([fogAt(before, 9), fogAt(before, 8)]).toEqual([2, 2]);
    expect(mapChangeBetween(sceneOf(before), sceneOf(state), beat)).toEqual({
      glides: [{ seat: INCUMBENT, from: boardTile(9), to: boardTile(8) }],
      pulses: [],
    });
  });

  it("a walk out of view gives none", () => {
    const before = board([9]);
    const { state, beat } = walked(before, 1, 12);
    expect(fogAt(before, 12)).toBe(0);
    expect(sceneOf(state).units).toEqual([]);
    // The van just goes: the scene alone says so, and nothing in the change names the tile it went to.
    expect(mapChangeBetween(sceneOf(before), sceneOf(state), beat)).toBeNull();
  });

  it("a walk onto a tile that is seen but not in view gives none either", () => {
    const before = board([9]);
    const { state, beat } = walked(before, 1, 10);
    expect(fogAt(before, 10)).toBe(1);
    expect(mapChangeBetween(sceneOf(before), sceneOf(state), beat)).toBeNull();
  });

  it("a walk into view gives none: the van comes up where it ends, and nothing points at where it began", () => {
    const before = board([11]);
    const { state, beat } = walked(before, 1, 9);
    expect(fogAt(before, 11)).toBe(0);
    expect(sceneOf(before).units).toEqual([]);
    expect(sceneOf(state).units).toEqual([{ seat: INCUMBENT, tile: boardTile(9), slot: 0 }]);
    expect(mapChangeBetween(sceneOf(before), sceneOf(state), beat)).toBeNull();
  });

  it("a walk out of sight and another in view in one move: only the one in view glides", () => {
    const before = board([9, 11]);
    const one = walked(before, 1, 8);
    const two = walked(one.state, 2, 12);
    const events = [...one.beat.events, ...two.beat.events];
    expect(mapChangeBetween(sceneOf(before), sceneOf(two.state), { companyId: INCUMBENT, events })).toEqual({
      glides: [{ seat: INCUMBENT, from: boardTile(9), to: boardTile(8) }],
      pulses: [],
    });
  });

  it("a team walked twice is one glide, from where it began to where it ends", () => {
    const before = board([9]);
    const first = walked(before, 1, 8);
    const second = walked(first.state, 1, 7);
    const events = [...first.beat.events, ...second.beat.events];
    expect(events).toHaveLength(2);
    expect(mapChangeBetween(sceneOf(before), sceneOf(second.state), { companyId: INCUMBENT, events })).toEqual({
      glides: [{ seat: INCUMBENT, from: boardTile(9), to: boardTile(7) }],
      pulses: [],
    });
  });

  it("a team that walks out of view and back to a tile it began on gives none", () => {
    const before = board([9]);
    const out = walked(before, 1, 10);
    const back = walked(out.state, 1, 9);
    const events = [...out.beat.events, ...back.beat.events];
    expect(mapChangeBetween(sceneOf(before), sceneOf(back.state), { companyId: INCUMBENT, events })).toBeNull();
  });

  it("with two teams of one company on a tile, one walks and one glide is given", () => {
    const before = board([9, 9]);
    expect(sceneOf(before).units.map((mark) => mark.slot)).toEqual([0, 1]);
    const { state, beat } = walked(before, 2, 8);
    expect(mapChangeBetween(sceneOf(before), sceneOf(state), beat)?.glides).toEqual([{ seat: INCUMBENT, from: boardTile(9), to: boardTile(8) }]);
  });

  it("a walk is glided only where both scenes hold its vans: an event alone is not read", () => {
    const before = board([9]);
    const same = sceneOf(before);
    // Events that say a team moved, over two scenes in which no van moved: nothing to glide.
    const claim = { companyId: INCUMBENT, events: [event("unitMoved", INCUMBENT, { unit: 1, from: boardTile(9), to: boardTile(8), moves: 1 })] };
    expect(mapChangeBetween(same, { ...same, units: [...same.units] }, claim)).toBeNull();
    // And over a team that left and a van that came on a tile the event does not name.
    const elsewhere = sceneOf(board([6]));
    expect(mapChangeBetween(same, elsewhere, claim)).toBeNull();
  });

  it("only the events of the company that moved are read", () => {
    const before = board([9]);
    const { state, beat } = walked(before, 1, 8);
    expect(mapChangeBetween(sceneOf(before), sceneOf(state), { companyId: 1, events: beat.events })).toBeNull();
  });

  it("an office opened or a campaign run in a city the player has seen gives a pulse on its tile", () => {
    const state = board([]);
    const scene = sceneOf(state);
    const cities = scene.cities.map((city) => city.id);
    expect(cities).toEqual([0, 3]);
    const opened = event("officeOpened", INCUMBENT, { cityId: 3, cost: 1 });
    const campaign = event("campaign", INCUMBENT, { cityId: 3, cost: 1 });
    expect(mapChangeBetween(scene, { ...scene }, { companyId: INCUMBENT, events: [opened, campaign] })).toEqual({
      glides: [],
      pulses: [
        { tile: boardTile(9), kind: "office" },
        { tile: boardTile(9), kind: "campaign" },
      ],
    });
  });

  it("none for a city the player has not seen", () => {
    const state = board([]);
    const scene = sceneOf(state);
    // City 1 (column 13) the player has never seen, city 2 (column 30) it has not either.
    const events = [1, 2].flatMap((cityId) => [event("officeOpened", INCUMBENT, { cityId, cost: 1 }), event("campaign", INCUMBENT, { cityId, cost: 1 })]);
    expect(mapChangeBetween(scene, { ...scene }, { companyId: INCUMBENT, events })).toBeNull();
  });

  it("the same pulse twice is one, and a closed office, a raise and a hire give none", () => {
    const scene = sceneOf(board([]));
    const events = [
      event("campaign", INCUMBENT, { cityId: 0, cost: 1 }),
      event("campaign", INCUMBENT, { cityId: 0, cost: 1 }),
      event("officeClosed", INCUMBENT, { cityId: 3 }),
      event("raised", INCUMBENT, { amount: 5 }),
      event("unitHired", INCUMBENT, { unit: 1, unitKind: "devTeam", cityId: 3, cost: 1 }),
    ];
    expect(mapChangeBetween(scene, { ...scene }, { companyId: INCUMBENT, events })?.pulses).toEqual([{ tile: boardTile(6), kind: "campaign" }]);
  });

  it("nothing changed, or another map, gives none", () => {
    const before = board([9]);
    const scene = sceneOf(before);
    const { state, beat } = walked(before, 1, 8);
    expect(mapChangeBetween(scene, scene, beat)).toBeNull();
    const other = { ...sceneOf(state), runId: `${scene.runId}:2` };
    expect(mapChangeBetween(scene, other, beat)).toBeNull();
    expect(mapChangeBetween(scene, { ...sceneOf(state), width: scene.width + 1 }, beat)).toBeNull();
    expect(mapChangeBetween(scene, sceneOf(state), { companyId: INCUMBENT, events: [] })).toBeNull();
  });

  it("the change is a function of the two scenes and the beat only: frozen inputs are not mutated", () => {
    const before = board([9, 11]);
    const one = walked(before, 1, 8);
    const two = walked(one.state, 2, 9);
    const events = [...one.beat.events, ...two.beat.events, event("campaign", INCUMBENT, { cityId: 3, cost: 1 })];
    const beat: ChangeBeat = { companyId: INCUMBENT, events };
    const scenes = [sceneOf(before), sceneOf(two.state)] as const;
    const reading = (scene: MapScene): unknown => ({
      ...scene,
      ground: Array.from(scene.ground),
      fog: Array.from(scene.fog),
      owner: Array.from(scene.owner),
      reach: scene.reach === null ? null : Array.from(scene.reach),
    });
    const kept = JSON.stringify([reading(scenes[0]), reading(scenes[1]), beat]);
    // Every list and record is frozen, so a write to any of them throws; the scenes' typed arrays cannot be frozen and are compared.
    const deepFreeze = (value: unknown): void => {
      if (typeof value !== "object" || value === null || ArrayBuffer.isView(value) || Object.isFrozen(value)) return;
      Object.freeze(value);
      for (const inner of Object.values(value)) deepFreeze(inner);
    };
    deepFreeze(scenes);
    deepFreeze(beat);
    const first = mapChangeBetween(scenes[0], scenes[1], beat);
    const again = mapChangeBetween(scenes[0], scenes[1], beat);
    expect(first).not.toBeNull();
    expect(again).toEqual(first);
    expect(JSON.stringify([reading(scenes[0]), reading(scenes[1]), beat])).toBe(kept);
    // What it hands out is its own, not a piece of the inputs.
    expect(first?.glides[0]).not.toBe(events[0]);
  });
});
