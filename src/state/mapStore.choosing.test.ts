/**
 * Giving up while choosing a home: nothing of the new career is saved yet, so the save on disk is the earlier career's.
 * "Abandon" then must not remove it: it leaves as "Save and leave" does, and the first screen still offers it.
 */
import { describe, expect, it } from "vitest";
import { createMapPlay, refreshMapPoint } from "./mapPlay";
import { mainThreadRunner } from "./mapRivals";
import { MAP_PLAYING_KEY, memorySaveStore, parseMapSave } from "./mapSave";
import { createMapStore } from "./mapStore";

/** localStorage as a map of keys. */
const storage = () => {
  const kept = new Map<string, string>();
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

describe("abandoning while choosing a home", () => {
  it("keeps the earlier career's save, and the first screen still offers it", async () => {
    const saves = memorySaveStore();
    const flag = storage();
    const store = createMapStore({ saves, rivals: mainThreadRunner(), flag });

    // A career played a year and left with its save.
    store.getState().start("Check Co", 1);
    store.getState().chooseHome(store.getState().choice?.candidates[0] as number);
    await store.getState().playYear();
    store.getState().closeReport();
    await store.getState().leave();
    const kept = saves.peek();
    expect(parseMapSave(kept)?.state.turn).toBe(2);

    // A new career, given up while its home is still being chosen.
    store.getState().start("Other Co", 2);
    expect(store.getState().phase).toBe("choosing");
    await store.getState().abandon();
    expect(store.getState().phase).toBe("off");

    // The earlier career's save is still there, untouched, and offered.
    expect(saves.peek()).toBe(kept);
    const play = createMapPlay(flag, true);
    await refreshMapPoint(play, saves, flag);
    expect(play.getState()).toMatchObject({ point: { turn: 2, over: false }, refused: false });
    // Nothing was in play when the page was left: a reload lands on the first screen, which offers it.
    expect(flag.kept.has(MAP_PLAYING_KEY)).toBe(false);

    // And it resumes.
    const again = createMapStore({ saves, rivals: mainThreadRunner(), flag });
    expect(await again.getState().resume()).toBe(true);
    expect(again.getState().state?.turn).toBe(2);
  });

  it("abandoning a career whose home is chosen still removes its save", async () => {
    const saves = memorySaveStore();
    const store = createMapStore({ saves, rivals: mainThreadRunner(), flag: storage() });
    store.getState().start("Check Co", 1);
    store.getState().chooseHome(store.getState().choice?.candidates[0] as number);
    await store.getState().saved();
    expect(saves.peek()).not.toBeUndefined();
    await store.getState().abandon();
    expect(saves.peek()).toBeUndefined();
  });
});
