import { describe, expect, it, vi } from "vitest";
import type { StoreApi } from "zustand/vanilla";
import { MAP_CAREER } from "../config";
import type { CompanyId } from "../engine/types";
import { actionBlocker, replayMapCareer, startYear, tileDistance } from "../map";
import type { MapAction, MapCareerState } from "../map";
import { workingCompany } from "./mapDraft";
import { mainThreadRunner } from "./mapRivals";
import type { RivalRunner } from "./mapRivals";
import { MAP_PLAYING_KEY, memorySaveStore, parseMapSave } from "./mapSave";
import type { MapSave, MapSaveStore } from "./mapSave";
import { createMapStore } from "./mapStore";
import type { MapGame } from "./mapStore";

type Store = StoreApi<MapGame>;

const stubFlag = () => ({ setItem: vi.fn(), removeItem: vi.fn() });

/** A store on a new memory save store, with a stub flag. */
const fresh = (rivals: RivalRunner = mainThreadRunner()): Store =>
  createMapStore({ saves: memorySaveStore(), rivals, flag: stubFlag() });

/** "Check Co" on seed 1, its first offered city chosen. */
const chosen = (store: Store): Store => {
  store.getState().start("Check Co", 1);
  const choice = store.getState().choice;
  store.getState().chooseHome((choice?.candidates[0]) as number);
  return store;
};

/** A runner that counts its `warm` calls. */
const counting = (inner: RivalRunner = mainThreadRunner()): RivalRunner & { warms: number } => {
  const runner = {
    warms: 0,
    play: (...args: Parameters<RivalRunner["play"]>) => inner.play(...args),
    where: () => inner.where(),
    warm() {
      runner.warms += 1;
    },
    timings: () => inner.timings(),
    dispose: () => inner.dispose(),
  };
  return runner;
};

/** A runner that plays `after` rivals, then returns a promise it never settles; `waiting` resolves when that request is made. */
const held = (after: number): RivalRunner & { warms: number; waiting: Promise<void> } => {
  const inner = mainThreadRunner();
  let made = 0;
  let asked!: () => void;
  const waiting = new Promise<void>((resolve) => {
    asked = resolve;
  });
  const runner = {
    ...counting(inner),
    waiting,
    play(...args: Parameters<RivalRunner["play"]>) {
      made += 1;
      if (made <= after) return inner.play(...args);
      asked();
      return new Promise<never>(() => undefined);
    },
  };
  runner.warm = () => {
    runner.warms += 1;
  };
  return runner;
};

/** A runner whose plays resolve when the test calls `release()`. */
const deferred = (): RivalRunner & { warms: number; release(): void } => {
  const inner = mainThreadRunner();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const runner = { ...counting(inner), release, play: (...args: Parameters<RivalRunner["play"]>) => gate.then(() => inner.play(...args)) };
  runner.warm = () => {
    runner.warms += 1;
  };
  return runner;
};

const game = (store: Store): MapGame => store.getState();
const open = (store: Store): MapCareerState => game(store).state as MapCareerState;

/** The first tile the player may scout, or null. */
const scoutable = (state: MapCareerState): MapAction | null => {
  for (let tile = 0; tile < state.map.grid.width * state.map.grid.height; tile++) {
    const action: MapAction = { kind: "scout", tile };
    if (actionBlocker(state, 0, action, MAP_CAREER) === null) return action;
  }
  return null;
};

describe("the map career's store", () => {
  it("a reload in the middle of the rivals' turns ends the year as an unbroken one does", async () => {
    const reference = chosen(fresh());
    await reference.getState().playYear();

    const saves = memorySaveStore();
    const runner = held(1);
    const first = createMapStore({ saves, rivals: runner, flag: null });
    chosen(first);
    void first.getState().playYear();
    await runner.waiting;
    await first.getState().saved();

    const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    expect(await second.getState().resume()).toBe(true);
    expect(second.getState().state).toEqual(reference.getState().state);
    expect(second.getState().actions).toEqual(reference.getState().actions);
    expect(second.getState().lastLog).toEqual(reference.getState().lastLog);
  });

  it("a rival's reply that comes after leave changes nothing", async () => {
    const saves = memorySaveStore();
    const runner = deferred();
    const store = chosen(createMapStore({ saves, rivals: runner, flag: null }));
    const playing = store.getState().playYear();
    await store.getState().leave();
    const kept = parseMapSave(await saves.read());
    runner.release();
    await playing;
    await store.getState().saved();
    expect(store.getState().phase).toBe("off");
    expect(store.getState().state).toBeNull();
    expect(parseMapSave(await saves.read())).toEqual(kept);
  });

  it("start offers the choice: the preview, the cities, nothing saved", () => {
    const saves = memorySaveStore();
    const flag = stubFlag();
    const store = createMapStore({ saves, rivals: mainThreadRunner(), flag });
    store.getState().start("Check Co", 1);
    const { phase, choice, state } = game(store);
    expect(phase).toBe("choosing");
    expect(choice?.candidates[0]).toBe(choice?.generated);
    expect(state?.map.offices.some((office) => office.companyId === 0)).toBe(false);
    expect(saves.peek()).toBeUndefined();
    expect(flag.setItem).not.toHaveBeenCalled();
  });

  it("choosing a home opens 1990 with the HQ there, and saves", async () => {
    const saves = memorySaveStore();
    const flag = stubFlag();
    const runner = counting();
    const store = createMapStore({ saves, rivals: runner, flag });
    store.getState().start("Check Co", 1);
    const cityId = game(store).choice?.candidates[0] as number;
    store.getState().chooseHome(cityId);
    await store.getState().saved();
    const state = open(store);
    expect(game(store).phase).toBe("planning");
    expect(state.turn).toBe(1);
    expect(state.map.open).toBe(true);
    const mine = state.map.offices.filter((office) => office.companyId === 0);
    expect(mine).toEqual([expect.objectContaining({ cityId, hq: true })]);
    expect(game(store).home).toBe(cityId);
    expect(game(store).actions).toEqual([[[], [], [], []]]);
    expect(parseMapSave(await saves.read())?.home).toBe(cityId);
    expect(flag.setItem).toHaveBeenCalledWith(MAP_PLAYING_KEY, "1");
    expect(runner.warms).toBe(1);
  });

  it("an order is taken at once, recorded and saved; one the rules refuse says why and changes nothing", async () => {
    const saves = memorySaveStore();
    const store = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag: null }));
    const before = open(store);
    const scout = scoutable(before) as MapAction;
    expect(scout).not.toBeNull();
    expect(game(store).act(scout)).toBeNull();
    expect(game(store).actions[0]?.[0]).toEqual([scout]);
    expect(open(store).map.ordersLeft[0]).toBe((before.map.ordersLeft[0] as number) - 1);
    await game(store).saved();
    expect(parseMapSave(await saves.read())?.actions[0]?.[0]).toEqual([scout]);

    const taken = open(store);
    const { width, height } = taken.map.grid;
    const range = MAP_CAREER.map.fog.scoutRange;
    const farOf = (tile: number): boolean =>
      taken.map.offices.filter((office) => office.companyId === 0).every((office) => tileDistance(taken.map.cities[office.cityId]!.tile, tile, width) > range);
    const far = Array.from({ length: width * height }, (_, tile) => tile).find(farOf) as number;
    expect(far).toBeDefined();
    const refused: MapAction = { kind: "scout", tile: far };
    const reason = actionBlocker(taken, 0, refused, MAP_CAREER);
    expect(reason).not.toBeNull();
    expect(game(store).act(refused)).toBe(reason);
    expect(open(store)).toBe(taken);
    expect(game(store).actions[0]?.[0]).toEqual([scout]);
  });

  it("settings and endTurn are not orders: End sends them", () => {
    const store = chosen(fresh());
    const before = open(store);
    for (const action of [{ kind: "endTurn" }, { ...game(store).draft, kind: "settings" }] as unknown as MapAction[]) {
      expect(game(store).act(action)).toBe("Use End to end the year.");
    }
    expect(open(store)).toBe(before);
  });

  it("End plays the rivals in order and opens the next year with the report", async () => {
    const store = chosen(fresh());
    const order = open(store).map.turnOrder.slice(1);
    await game(store).playYear();
    const { beats, actions, lastLog, reportOpen, phase } = game(store);
    expect(beats.map((beat) => beat.companyId)).toEqual(order);
    for (const beat of beats) expect(beat.actions).toEqual(actions[0]?.[beat.companyId]);
    expect(open(store).turn).toBe(2);
    expect(open(store).map.open).toBe(true);
    expect(reportOpen).toBe(true);
    expect(phase).toBe("planning");
    expect(lastLog?.career.companies).toHaveLength(4);
    expect(actions).toHaveLength(2);
    expect(actions[1]).toEqual([[], [], [], []]);
    expect(game(store).milestones.length).toBeGreaterThan(0);
  });

  it("the record replays to the store's state", async () => {
    const store = chosen(fresh());
    for (let year = 0; year < 3; year++) {
      const scout = scoutable(open(store));
      if (scout !== null) expect(game(store).act(scout)).toBeNull();
      await game(store).playYear();
    }
    const { setup, home, actions, state } = game(store);
    const replayed = replayMapCareer({ setup: setup!, seed: 1, home: home!, years: actions.slice(0, 3) }, MAP_CAREER).state;
    expect(startYear(replayed, 1, MAP_CAREER).state).toEqual(state);
  });

  it("an order that takes a person off work refits the draft", () => {
    const store = chosen(fresh());
    const state = open(store);
    const scouted = state.map.cities
      .map((city) => ({ kind: "scout", tile: city.tile }) as MapAction)
      .find((action) => actionBlocker(state, 0, action, MAP_CAREER) === null);
    expect(scouted).toBeDefined();
    expect(game(store).act(scouted as MapAction)).toBeNull();
    const city = open(store).map.cities.find((candidate) => actionBlocker(open(store), 0, { kind: "openOffice", cityId: candidate.id }, MAP_CAREER) === null);
    expect(city).toBeDefined();
    const people = (): number => Object.values(game(store).draft!.allocation).reduce((a, b) => a + b, 0);
    expect(people()).toBe(workingCompany(state).headcount);
    expect(game(store).act({ kind: "openOffice", cityId: (city as { id: number }).id })).toBeNull();
    const after = workingCompany(open(store)).headcount;
    expect(after).toBeLessThan(workingCompany(state).headcount);
    expect(people()).toBe(after - game(store).draft!.layoffs);
  });

  it("a browser that refuses to save: the game goes on, and says so", async () => {
    const saves = memorySaveStore();
    const store = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag: null }));
    await game(store).saved();
    expect(game(store).unsaved).toBe(false);
    saves.fail(true);
    expect(game(store).act(scoutable(open(store)) as MapAction)).toBeNull();
    await game(store).saved();
    expect(game(store).unsaved).toBe(true);
    expect(game(store).actions[0]?.[0]).toHaveLength(1);

    const none = createMapStore({ saves: null, rivals: mainThreadRunner(), flag: null });
    expect(none.getState().unsaved).toBe(true);
    chosen(none);
    expect(none.getState().unsaved).toBe(true);
    await none.getState().playYear();
    expect(open(none).turn).toBe(2);
    await none.getState().leave();
    expect(none.getState().phase).toBe("off");
  });

  it("leave keeps the save, abandon removes it, and both clear the flag", async () => {
    const saves = memorySaveStore();
    const flag = stubFlag();
    const kept = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag }));
    await game(kept).leave();
    expect(game(kept).phase).toBe("off");
    expect(game(kept).state).toBeNull();
    expect(saves.peek()).toBeDefined();
    expect(flag.removeItem).toHaveBeenCalledWith(MAP_PLAYING_KEY);

    const other = memorySaveStore();
    const gone = chosen(createMapStore({ saves: other, rivals: mainThreadRunner(), flag }));
    flag.removeItem.mockClear();
    await game(gone).abandon();
    expect(game(gone).phase).toBe("off");
    expect(other.peek()).toBeUndefined();
    expect(flag.removeItem).toHaveBeenCalledWith(MAP_PLAYING_KEY);
  });

  it("a resume with no save it can play says false and clears the flag", async () => {
    const played = memorySaveStore();
    chosen(createMapStore({ saves: played, rivals: mainThreadRunner(), flag: null }));
    await Promise.resolve();
    const old = { ...(parseMapSave(await played.read()) as MapSave), version: 2 };
    const another = memorySaveStore();
    await another.write(old);
    const refusing: MapSaveStore = { ...memorySaveStore(), read: () => Promise.reject(new Error("no")) };

    for (const saves of [memorySaveStore(), another, null, refusing]) {
      const flag = stubFlag();
      const store = createMapStore({ saves, rivals: mainThreadRunner(), flag });
      expect(await store.getState().resume()).toBe(false);
      expect(store.getState().phase).toBe("off");
      expect(flag.removeItem).toHaveBeenCalledWith(MAP_PLAYING_KEY);
    }
  });

  it("a resume that finds a save plays on and sets the flag", async () => {
    const saves = memorySaveStore();
    const first = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag: null }));
    expect(game(first).act(scoutable(open(first)) as MapAction)).toBeNull();
    await game(first).saved();
    const flag = stubFlag();
    const runner = counting();
    const second = createMapStore({ saves, rivals: runner, flag });
    expect(await second.getState().resume()).toBe(true);
    expect(game(second).phase).toBe("planning");
    expect(game(second).state).toEqual(game(first).state);
    expect(game(second).draft).toEqual(game(first).draft);
    expect(flag.setItem).toHaveBeenCalledWith(MAP_PLAYING_KEY, "1");
    expect(runner.warms).toBe(1);
  });

  it("a career over is resumed as over, with no year opened", async () => {
    const saves = memorySaveStore();
    const store = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag: null }));
    await game(store).saved();
    const save = parseMapSave(await saves.read()) as MapSave;
    const out = { turn: 1, reason: "bankrupt" as const, users: 0, headcount: 0 };
    const state = {
      ...save.state,
      map: { ...save.state.map, open: false },
      companies: save.state.companies.map((company) => (company.id === (0 as CompanyId) ? { ...company, out } : company)),
    };
    const over = memorySaveStore();
    await over.write({ ...save, state });

    const rivals = counting();
    const second = createMapStore({ saves: over, rivals, flag: null });
    expect(await second.getState().resume()).toBe(true);
    expect(game(second).over).toBe(true);
    const before = game(second).state;
    await game(second).playYear();
    expect(game(second).state).toBe(before);
    expect(game(second).beats).toEqual([]);
  });

  it("each start and each resume is a new career", async () => {
    const saves = memorySaveStore();
    const store = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    const first = game(store).career;
    store.getState().start("Check Co", 1);
    const started = game(store).career;
    expect(started).toBe(first + 1);
    store.getState().chooseHome(game(store).choice?.candidates[0] as number);
    expect(game(store).career).toBe(started);
    await game(store).saved();
    expect(await store.getState().resume()).toBe(true);
    expect(game(store).career).toBe(started + 1);
    store.getState().start("Check Co", 2);
    expect(game(store).career).toBe(started + 2);
  });

  it("a read that resolves after leave changes nothing", async () => {
    const real = memorySaveStore();
    chosen(createMapStore({ saves: real, rivals: mainThreadRunner(), flag: null }));
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slow: MapSaveStore = { ...real, read: () => gate.then(() => real.read()) };
    const flag = stubFlag();
    const store = createMapStore({ saves: slow, rivals: mainThreadRunner(), flag });
    const resuming = store.getState().resume();
    await store.getState().leave();
    const career = game(store).career;
    release();
    expect(await resuming).toBe(false);
    expect(game(store).phase).toBe("off");
    expect(game(store).state).toBeNull();
    expect(game(store).career).toBe(career);
    expect(flag.setItem).not.toHaveBeenCalled();
  });

  it("a flag set by a new career survives an earlier leave that finishes late", async () => {
    const real = memorySaveStore();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slow: MapSaveStore = { ...real, write: (save) => gate.then(() => real.write(save)) };
    const flags = new Set<string>();
    const flag = { setItem: (key: string) => void flags.add(key), removeItem: (key: string) => void flags.delete(key) };
    const store = chosen(createMapStore({ saves: slow, rivals: mainThreadRunner(), flag }));
    const leaving = store.getState().leave();
    chosen(store);
    expect(flags.has(MAP_PLAYING_KEY)).toBe(true);
    release();
    await leaving;
    expect(flags.has(MAP_PLAYING_KEY)).toBe(true);
  });

  it("a city that is not offered is a failure the screen can show", () => {
    const store = fresh();
    store.getState().start("Check Co", 1);
    const offered = new Set(game(store).choice?.candidates);
    const other = (game(store).state?.map.cities ?? []).find((city) => !offered.has(city.id)) as { id: number };
    store.getState().chooseHome(other.id);
    expect(game(store).failure?.message).toBe("That city cannot be your home.");
    expect(game(store).phase).toBe("choosing");
  });

  it("the draft is edited in place and saved", async () => {
    const saves = memorySaveStore();
    const store = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag: null }));
    game(store).setDraft({ marketing: 10_000 });
    expect(game(store).draft?.marketing).toBe(10_000);
    await game(store).saved();
    expect(parseMapSave(await saves.read())?.draft.marketing).toBe(10_000);
    game(store).closeReport();
    expect(game(store).reportOpen).toBe(false);
  });
});
