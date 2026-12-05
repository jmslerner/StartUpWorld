import { describe, expect, it } from "vitest";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER } from "../config";
import { CAREER_PITCHES } from "../engine/cast";
import { defaultPlan } from "../engine/plan";
import type { MapCareerState } from "../map";
import { homeChoiceOf } from "../map/home";
import { opening } from "../map/testKit";
import { createMapPlay, refreshMapPoint } from "./mapPlay";
import { MAP_FORGET_KEY, MAP_PLAYING_KEY, MAP_SAVE_VERSION, mapPointOf, memorySaveStore, type MapSave, type MapSaveStore } from "./mapSave";

const setup = newGameSetup(1, "Check Co", "human", CAREER_PITCHES);

/** The opening state of seed 1 as a save this build plays. */
const saveOf = (state: MapCareerState): MapSave => ({
  version: MAP_SAVE_VERSION,
  setup,
  seed: 1,
  home: homeChoiceOf(setup, 1, MAP_CAREER).generated,
  actions: [[]],
  state,
  draft: defaultPlan(state.companies[0]),
  lastLog: null,
  reportOpen: false,
  milestones: [],
});

/** localStorage as a map of keys. */
const flagOf = (entries: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(entries));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    removeItem: (key: string) => {
      kept.delete(key);
    },
  };
};

describe("which game the app shows", () => {
  it("a map career in play on reload reopens it, ahead of a lone classic save", () => {
    const flag = { getItem: (key: string) => (key === MAP_PLAYING_KEY ? "1" : null) };
    expect(createMapPlay(flag, true).getState().intent).toEqual({ kind: "resume" });
    expect(createMapPlay(flag, false).getState().intent).toBeNull();
    expect(createMapPlay(null, true).getState().intent).toBeNull();
    expect(createMapPlay({ getItem: () => null }, true).getState().intent).toBeNull();
    // Storage that throws is no flag.
    const blocked = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
    };
    expect(createMapPlay(blocked, true).getState().intent).toBeNull();
    expect(createMapPlay(flag, true).getState()).toMatchObject({ point: null, refused: false });
  });

  it("open and close", () => {
    const play = createMapPlay(null, true);
    play.getState().open({ kind: "new", name: "Check Co", seed: 7 });
    expect(play.getState().intent).toEqual({ kind: "new", name: "Check Co", seed: 7 });
    play.getState().close({ turn: 4, over: false });
    expect(play.getState().intent).toBeNull();
    expect(play.getState().point).toEqual({ turn: 4, over: false });
    play.getState().open({ kind: "resume" });
    play.getState().close(null);
    expect(play.getState()).toMatchObject({ intent: null, point: null });
  });

  it("a refused save is removed, and is a note, not a button", async () => {
    const saves = memorySaveStore();
    await saves.write({ ...saveOf(opening()), version: 2 });
    const play = createMapPlay(null, true);
    await refreshMapPoint(play, saves, flagOf());
    expect(play.getState()).toMatchObject({ point: null, refused: true });
    expect(saves.peek()).toBeUndefined();
    // A second read, the mount's or a refused resume's, finds nothing: the note stays.
    await refreshMapPoint(play, saves, flagOf());
    expect(play.getState()).toMatchObject({ point: null, refused: true });
    play.getState().close(null);
    expect(play.getState().refused).toBe(true);
    // Opening a career is the player moving on: the note goes.
    play.getState().open({ kind: "new", name: "Check Co", seed: 7 });
    expect(play.getState().refused).toBe(false);
  });

  it("a save it can play gives its point", async () => {
    const saves = memorySaveStore();
    const state = opening();
    await saves.write(saveOf(state));
    const play = createMapPlay(null, true);
    await refreshMapPoint(play, saves, flagOf());
    expect(play.getState()).toMatchObject({ point: mapPointOf(state), refused: false });
    expect(play.getState().point).toEqual({ turn: 1, over: false });
    expect(saves.peek()).not.toBeUndefined();
    // A point the screen handed back is replaced by what the save says.
    play.getState().close({ turn: 9, over: false });
    await refreshMapPoint(play, saves, flagOf());
    expect(play.getState().point).toEqual({ turn: 1, over: false });
  });

  it("a save marked after a crash is removed on the next load", async () => {
    const saves = memorySaveStore();
    await saves.write(saveOf(opening()));
    const flag = flagOf({ [MAP_FORGET_KEY]: "1" });
    const play = createMapPlay(flag, true);
    await refreshMapPoint(play, saves, flag);
    expect(saves.peek()).toBeUndefined();
    expect(flag.kept.has(MAP_FORGET_KEY)).toBe(false);
    expect(play.getState()).toMatchObject({ point: null, refused: false });
  });

  it("a mark whose remove fails stays, to be tried again on the next load", async () => {
    const saves: MapSaveStore = {
      read: () => Promise.resolve(saveOf(opening())),
      write: () => Promise.resolve(),
      remove: () => Promise.reject(new Error("blocked")),
    };
    const flag = flagOf({ [MAP_FORGET_KEY]: "1" });
    const play = createMapPlay(flag, true);
    await refreshMapPoint(play, saves, flag);
    expect(flag.kept.has(MAP_FORGET_KEY)).toBe(true);
    expect(play.getState()).toMatchObject({ point: null, refused: false });
  });

  it("a store that cannot be read is no save", async () => {
    const saves: MapSaveStore = {
      read: () => Promise.reject(new Error("blocked")),
      write: () => Promise.resolve(),
      remove: () => Promise.resolve(),
    };
    const play = createMapPlay(null, true);
    play.getState().close({ turn: 3, over: false });
    await refreshMapPoint(play, saves, flagOf());
    expect(play.getState()).toMatchObject({ point: null, refused: false });
  });

  it("no IndexedDB is no save", async () => {
    const play = createMapPlay(null, true);
    play.getState().close({ turn: 3, over: false });
    await refreshMapPoint(play, null, null);
    expect(play.getState()).toMatchObject({ point: null, refused: false });
    // The crash's mark is still honoured where there is no store: it is simply removed.
    const flag = flagOf({ [MAP_FORGET_KEY]: "1" });
    await refreshMapPoint(play, null, flag);
    expect(flag.kept.has(MAP_FORGET_KEY)).toBe(false);
  });
});
