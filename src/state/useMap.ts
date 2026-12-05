// The app's one map career store, and the hook the map career's screen reads it with: saved in IndexedDB, its rivals
// played in a worker, and the flag that reopens it on a reload in localStorage. Made on its first call, so importing
// this file does nothing. Browser wiring: the map career's browser check proves it (scripts/map-career-check.mjs).

import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { RivalReply } from "../ai/map/worker";
import { createRivalRunner, type RivalRunner, type WorkerLike } from "./mapRivals";
import { indexedDbSaveStore } from "./mapSave";
import { createMapStore, type MapGame } from "./mapStore";
import { browserStorage } from "./useGame";

/**
 * A browser's Worker as the runner's WorkerLike. A Worker is not one as it stands: its `onmessage` takes a
 * MessageEvent and its `onerror` an ErrorEvent. Setting a listener here sets the worker's to one that passes the event
 * on; null clears it.
 */
export const asWorkerLike = (worker: Worker): WorkerLike => {
  let onmessage: WorkerLike["onmessage"] = null;
  let onerror: WorkerLike["onerror"] = null;
  return {
    postMessage: (message) => worker.postMessage(message),
    terminate: () => worker.terminate(),
    get onmessage() {
      return onmessage;
    },
    set onmessage(listener) {
      onmessage = listener;
      worker.onmessage = listener === null ? null : (event: MessageEvent) => listener({ data: event.data as RivalReply });
    },
    get onerror() {
      return onerror;
    },
    set onerror(listener) {
      onerror = listener;
      worker.onerror = listener === null ? null : (event: ErrorEvent) => listener(event);
    },
  };
};

/** The rivals' worker, or null where none can be had: the runner then plays the rivals on the page's thread. */
const spawn = (): WorkerLike | null => {
  try {
    return asWorkerLike(new Worker(new URL("./rivalWorker.ts", import.meta.url), { type: "module" }));
  } catch {
    return null;
  }
};

export interface MapApp {
  readonly store: StoreApi<MapGame>;
  /** The runner the store plays its rivals with: the browser check reads its timings and where it plays. */
  readonly rivals: RivalRunner;
}

let app: MapApp | null = null;

/** The app's map career, made on the first call and kept for the page's life. */
export const appMap = (): MapApp => {
  if (app === null) {
    const rivals = createRivalRunner(spawn);
    app = { rivals, store: createMapStore({ saves: indexedDbSaveStore(), rivals, flag: browserStorage() }) };
  }
  return app;
};

/** Select state straight from the map career's store (a stored value or an action), never a freshly built object. */
export const useMap = <T>(selector: (state: MapGame) => T): T => useStore(appMap().store, selector);
