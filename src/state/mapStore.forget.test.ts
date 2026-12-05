/**
 * The crash screen's mark (MAP_FORGET_KEY) against a new map career: a mark whose remove failed must not delete the
 * career started after it. Choosing the home, the new career's first save, clears it.
 */
import { describe, expect, it } from "vitest";
import { createMapPlay, refreshMapPoint } from "./mapPlay";
import { mainThreadRunner } from "./mapRivals";
import { MAP_FORGET_KEY, MAP_PLAYING_KEY, memorySaveStore, type MapSaveStore } from "./mapSave";
import { createMapStore } from "./mapStore";

/** localStorage as a map of keys. */
const storage = (entries: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(entries));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      kept.set(key, value);
    },
    removeItem: (key: string) => {
      kept.delete(key);
    },
  };
};

/** A memory store whose removes fail while `failing` is on. */
const flaky = () => {
  const inner = memorySaveStore();
  const control = { failing: true };
  const store: MapSaveStore & { peek(): unknown } = {
    read: () => inner.read(),
    write: (save) => inner.write(save),
    remove: () => (control.failing ? Promise.reject(new Error("blocked")) : inner.remove()),
    peek: () => inner.peek(),
  };
  return { store, control };
};

describe("the crash's mark and a new map career", () => {
  it("a career started after a mark whose remove failed is not deleted on the next load", async () => {
    const { store: saves } = flaky();
    const flag = storage({ [MAP_FORGET_KEY]: "1" });
    // The load after the crash: the remove fails, so the mark stays.
    await refreshMapPoint(createMapPlay(flag, true), saves, flag);
    expect(flag.kept.has(MAP_FORGET_KEY)).toBe(true);

    // A new map career in that same session: its home chosen, its first save written.
    const game = createMapStore({ saves, rivals: mainThreadRunner(), flag });
    game.getState().start("Check Co", 1);
    game.getState().chooseHome(game.getState().choice?.candidates[0] as number);
    await game.getState().saved();
    expect(flag.kept.has(MAP_FORGET_KEY)).toBe(false);
    expect(flag.kept.get(MAP_PLAYING_KEY)).toBe("1");

    // The next load offers the new career, and the save is still there for the reload's resume.
    const next = createMapPlay(flag, true);
    await refreshMapPoint(next, saves, flag);
    expect(next.getState()).toMatchObject({ point: { turn: 1, over: false }, refused: false });
    expect(saves.peek()).not.toBeUndefined();
    expect(next.getState().intent).toEqual({ kind: "resume" });
  });

  it("while choosing, nothing is saved, and the mark stays for the save it stands for", async () => {
    const { store: saves } = flaky();
    const flag = storage({ [MAP_FORGET_KEY]: "1" });
    const game = createMapStore({ saves, rivals: mainThreadRunner(), flag });
    game.getState().start("Check Co", 1);
    await game.getState().saved();
    expect(flag.kept.has(MAP_FORGET_KEY)).toBe(true);
  });
});
