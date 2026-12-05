// Which game the app shows: the map career's screen while an intent is set, else the first screen and the classic
// stores. Also the map save the first screen can offer, read from the save itself, and a save this build refused.
// Only types come from the map: this module is in the first screen's bundle.

import { createStore, type StoreApi } from "zustand/vanilla";
import type { StorageLike } from "./gameStore";
import { MAP_FORGET_KEY, MAP_PLAYING_KEY, mapPointOf, parseMapSave, type MapPoint, type MapSaveStore } from "./mapSave";

/** What the map career's screen is opened for: a new career, or the one in the save. */
export type MapIntent = { readonly kind: "new"; readonly name: string; readonly seed: number } | { readonly kind: "resume" };

export interface MapPlay {
  /** Non-null: the map career's screen is up. */
  readonly intent: MapIntent | null;
  /** The map save the first screen can offer. */
  readonly point: MapPoint | null;
  /** A map save was refused and removed; stays true until `open`. */
  readonly refused: boolean;
  open(intent: MapIntent): void;
  close(point: MapPoint | null): void;
  /** The save as read: its point, and whether one was refused (kept true once true, until `open`). */
  setSaved(point: MapPoint | null, refused: boolean): void;
}

/** The key is set; storage that cannot be read holds nothing. */
const holds = (flag: Pick<StorageLike, "getItem"> | null, key: string): boolean => {
  try {
    return flag !== null && flag.getItem(key) !== null;
  } catch {
    return false;
  }
};

/** A map career in play when the page was left reopens, on a machine that can play it. */
export const createMapPlay = (flag: Pick<StorageLike, "getItem"> | null, canMap: boolean): StoreApi<MapPlay> =>
  createStore<MapPlay>()((set, get) => ({
    intent: canMap && holds(flag, MAP_PLAYING_KEY) ? { kind: "resume" } : null,
    point: null,
    refused: false,
    open: (intent) => set({ intent, refused: false }),
    close: (point) => set({ intent: null, point }),
    setSaved: (point, refused) => set({ point, refused: get().refused || refused }),
  }));

/**
 * Read the map save for the first screen: its point, or, for a save this build refuses, removed and told. A save the
 * crash screen marked is removed first, and the mark after it, so a remove that fails is tried again on the next load.
 */
export const refreshMapPoint = async (
  play: StoreApi<MapPlay>,
  saves: MapSaveStore | null,
  flag: Pick<StorageLike, "getItem" | "removeItem"> | null,
): Promise<void> => {
  const { setSaved } = play.getState();
  if (holds(flag, MAP_FORGET_KEY)) {
    try {
      await saves?.remove();
      flag?.removeItem(MAP_FORGET_KEY);
    } catch {
      // The save or the mark is still there: the next load tries again. Either way there is no save to offer.
    }
    setSaved(null, false);
    return;
  }
  let value: unknown = null;
  try {
    value = saves === null ? null : await saves.read();
  } catch {
    // A store that cannot be read holds no save the first screen can offer.
  }
  if (value === null || value === undefined) {
    setSaved(null, false);
    return;
  }
  const save = parseMapSave(value);
  if (save === null) {
    try {
      await saves?.remove();
    } catch {
      // Not removed: the next load meets it again, and refuses it again.
    }
    setSaved(null, true);
    return;
  }
  setSaved(mapPointOf(save.state), false);
};
