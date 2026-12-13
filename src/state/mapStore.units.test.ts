import { describe, expect, it } from "vitest";
import type { StoreApi } from "zustand/vanilla";
import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { reachable, replayMapCareer, startYear, unitOf, unitPrice, unitsOf, unitUpkeep, walkCost } from "../map";
import type { MapAction, MapCareerState, MapUnit } from "../map";
import { withMap } from "../map/testKit";
import { mainThreadRunner } from "./mapRivals";
import type { RivalRunner } from "./mapRivals";
import { MAP_SAVE_VERSION, memorySaveStore, parseMapSave } from "./mapSave";
import type { MapSave } from "./mapSave";
import { createMapStore } from "./mapStore";
import type { MapGame } from "./mapStore";

type Store = StoreApi<MapGame>;

/** "Check Co" on seed 1, its first offered city chosen. */
const chosen = (store: Store): Store => {
  store.getState().start("Check Co", 1);
  const choice = store.getState().choice;
  store.getState().chooseHome((choice?.candidates[0]) as number);
  return store;
};

/**
 * A runner that plays `after` rivals on the page's thread, on `config`, then returns a promise it never settles;
 * `waiting` resolves when that request is made.
 */
const held = (after: number, config: MapCareerConfig = MAP_CAREER): RivalRunner & { waiting: Promise<void> } => {
  const inner = mainThreadRunner(config);
  let made = 0;
  let asked!: () => void;
  const waiting = new Promise<void>((resolve) => {
    asked = resolve;
  });
  return {
    waiting,
    play(...args: Parameters<RivalRunner["play"]>) {
      made += 1;
      if (made <= after) return inner.play(...args);
      asked();
      return new Promise<never>(() => undefined);
    },
    where: () => inner.where(),
    warm: () => undefined,
    timings: () => inner.timings(),
    dispose: () => inner.dispose(),
  };
};

const game = (store: Store): MapGame => store.getState();
const open = (store: Store): MapCareerState => game(store).state as MapCareerState;
const team = (store: Store, number = 1): MapUnit => unitOf(open(store).map, 0, number) as MapUnit;

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const move = (unit: number, tile: number): MapAction => ({ kind: "moveUnit", unit, tile });

/**
 * The player's Dev team 1 hired at its headquarters, then walked one step: to the first tile it reaches whose walk
 * costs 1 move, so it stands there with moves left. The two orders, as taken.
 */
const hireAndWalk = (store: Store): readonly [MapAction, MapAction] => {
  const hired = hire(game(store).home as number);
  expect(game(store).act(hired)).toBeNull();
  const from = team(store).tile;
  const step = reachable(open(store).map, team(store), MAP_CAREER).find((tile) => walkCost(open(store).map, 0, from, tile, MAP_CAREER) === 1);
  const walked = move(1, step as number);
  expect(game(store).act(walked)).toBeNull();
  return [hired, walked];
};

describe("the map career's store, with dev teams", () => {
  it("a career saved before dev teams, in the middle of the rivals' moves, resumes, ends the year and replays", async () => {
    // (Review Focus 3) Played with teams off, as the build before them, and stopped after one rival.
    const OFF = withMap({ units: { cap: { ...MAP_CAREER.map.units.cap, max: 0 } } }, MAP_CAREER);
    const saves = memorySaveStore();
    const runner = held(1, OFF);
    const first = chosen(createMapStore({ saves, rivals: runner, flag: null, config: OFF }));
    void first.getState().playYear();
    await runner.waiting;
    await first.getState().saved();
    const save = parseMapSave(await saves.read(), OFF) as MapSave;
    const { units, ...before } = save.state.map;
    expect(units).toEqual([]);
    await saves.write({ ...save, version: 1, state: { ...save.state, map: before } } as unknown as MapSave);

    const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    expect(await second.getState().resume()).toBe(true);
    const { state, actions, setup, home } = second.getState();
    expect(state?.turn).toBe(2);
    expect(Array.isArray(state?.map.units)).toBe(true);
    await second.getState().saved();
    expect(parseMapSave(await saves.read())?.version).toBe(MAP_SAVE_VERSION);
    const replayed = replayMapCareer({ setup: setup!, seed: 1, home: home!, years: actions.slice(0, 1) }, MAP_CAREER).state;
    expect(startYear(replayed, 1, MAP_CAREER).state).toEqual(state);
  });

  it("a hire and a walk are taken, recorded and saved; a reload keeps the team where it stands, with its moves left", async () => {
    const saves = memorySaveStore();
    const first = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag: null }));
    const hq = open(first).map.cities[game(first).home as number]?.tile as number;
    const ordersBefore = open(first).map.ordersLeft[0] as number;

    const [hired, walked] = hireAndWalk(first);
    // Taken: the team stands where it walked to, with the moves the walk left it. A hire takes an order; a walk none.
    const to = (walked as { tile: number }).tile;
    const cost = walkCost(open(first).map, 0, hq, to, MAP_CAREER) as number;
    const moves = MAP_CAREER.map.units.moves;
    // One step of a year's several: the reload below is held with moves left.
    expect(cost).toBe(1);
    expect(moves - cost).toBeGreaterThan(0);
    expect(unitsOf(open(first).map, 0)).toEqual([{ kind: "devTeam", companyId: 0, number: 1, tile: to, hiredTurn: 1, movesLeft: moves - cost }]);
    expect(open(first).map.ordersLeft[0]).toBe(ordersBefore - 1);
    // Recorded: this year's actions hold both, in the order given.
    expect(game(first).actions).toEqual([[[hired, walked], [], [], []]]);

    // Saved, as this build's version.
    await game(first).saved();
    const save = parseMapSave(await saves.read());
    expect(save?.version).toBe(MAP_SAVE_VERSION);
    expect(save?.state.map.units).toEqual(open(first).map.units);

    // A reload: the same team on the same tile with the same moves left, in the same year, with the same record.
    const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    expect(await game(second).resume()).toBe(true);
    expect(game(second).phase).toBe("planning");
    expect(open(second).map.units).toEqual(open(first).map.units);
    expect(game(second).state).toEqual(game(first).state);
    expect(game(second).actions).toEqual(game(first).actions);
    // It walks on from there with what it has left, and no farther. Its reach is the same as before the reload, and
    // is not empty.
    const left = moves - cost;
    const reach = reachable(open(second).map, team(second), MAP_CAREER);
    expect(reach).toEqual(reachable(open(first).map, team(first), MAP_CAREER));
    expect(reach.length).toBeGreaterThan(0);
    // A tile it has a way to that costs more than it has left: refused, and nothing changes.
    const { width, height } = open(second).map.grid;
    const way = (tile: number): number | null => walkCost(open(second).map, 0, to, tile, MAP_CAREER);
    const tooFar = Array.from({ length: width * height }, (_, tile) => tile).find((tile) => (way(tile) ?? 0) > left);
    expect(tooFar).toBeDefined();
    expect(reach).not.toContain(tooFar);
    const before = game(second).state;
    expect(game(second).act(move(1, tooFar as number))).toMatch(/^Too far this year/);
    expect(game(second).state).toBe(before);
    // The farthest tile of its reach: taken, and the team stands there with what that walk leaves it.
    const on = reach.reduce((far, tile) => ((way(tile) as number) > (way(far) as number) ? tile : far));
    const onCost = way(on) as number;
    expect(onCost).toBeGreaterThanOrEqual(1);
    expect(onCost).toBeLessThanOrEqual(left);
    expect(game(second).act(move(1, on))).toBeNull();
    expect(team(second).tile).toBe(on);
    expect(team(second).movesLeft).toBe(left - onCost);
    expect(game(second).actions).toEqual([[[hired, walked, move(1, on)], [], [], []]]);
  });

  it("after End, the record replays to the store's state", async () => {
    const store = chosen(createMapStore({ saves: memorySaveStore(), rivals: mainThreadRunner(), flag: null }));
    hireAndWalk(store);
    const price = unitPrice(open(store), MAP_CAREER);
    const upkeep = unitUpkeep(open(store), MAP_CAREER);
    await game(store).playYear();
    expect(game(store).over).toBe(false);
    expect(open(store).turn).toBe(2);
    // The year turned: the team stands where it walked to, with a whole year's moves again.
    expect(team(store).movesLeft).toBe(MAP_CAREER.map.units.moves);

    // The second year: a walk on its new moves, then a disband, and End.
    const onward = move(1, reachable(open(store).map, team(store), MAP_CAREER)[0] as number);
    expect(game(store).act(onward)).toBeNull();
    expect(game(store).act({ kind: "disbandUnit", unit: 1 })).toBeNull();
    expect(unitsOf(open(store).map, 0)).toEqual([]);
    await game(store).playYear();
    expect(game(store).over).toBe(false);

    const { setup, home, actions, state } = game(store);
    expect(actions[1]?.[0]?.slice(0, 2)).toEqual([onward, { kind: "disbandUnit", unit: 1 }]);
    const replayed = replayMapCareer({ setup: setup!, seed: 1, home: home!, years: actions.slice(0, 2) }, MAP_CAREER);
    expect(startYear(replayed.state, 1, MAP_CAREER).state).toEqual(state);
    // The replay gives the report the store showed; and in its first year the player's team was paid for, once.
    expect(replayed.logs[1]).toEqual(game(store).lastLog);
    expect(replayed.logs[0]?.map.units?.hired[0]).toBe(price);
    expect(replayed.logs[0]?.map.units?.upkeep[0]).toBe(upkeep);
  });
});
