// The map career in progress, kept in IndexedDB beside the race's and the classic career's saves and never in their place.
//
// The map's state holds typed arrays (terrain, demand, fog, each company's users by tile), which IndexedDB keeps as
// they are in a structured clone and JSON cannot; so this save has its own store, its own version and its own shape
// check. A save this build cannot use is refused (null), as the other saves are; one from before dev teams is migrated
// as it is read. Writes go one at a time, in the order they were asked, and a save waiting behind one in flight is
// replaced by a newer one. Only types come from the map: this module is in the first screen's bundle and must not pull
// in the map's rules.

import { MAP_CAREER, type MapCareerConfig } from "../config";
import type { GameSetup, Plan } from "../engine/types";
import type { MapAction, MapCareerState, MapYearLog } from "../map";
import { isCareerRecord, type CareerRecord } from "./careerRecord";
import { PLAYER_ID } from "./player";
import { isGame, isPlan, isRecord, isTurnLog } from "./shape";

/**
 * Bump whenever the map career's save changes shape, so an older save is refused instead of breaking this build.
 * Version 3 is the first with dev teams; a version 1 save, from before them, is migrated as it is read (ruling 39).
 * Version 2 is skipped and was never written: two older tests (src/state/mapStore.test.ts, src/state/mapPlay.test.ts)
 * use it as their save from another version, and it has to stay one.
 */
export const MAP_SAVE_VERSION = 3;
/** The version of the saves made before dev teams: the only other one this build reads. */
const BEFORE_TEAMS_VERSION = 1;
export const MAP_DB = "startupworld";
export const MAP_DB_STORE = "mapCareer";
export const MAP_SAVE_ID = "current";
/** Where the browser remembers that a map career is in play, for a reload (localStorage). */
export const MAP_PLAYING_KEY = "startupworld:map:playing";
/** Set by the crash screen: the map save is to be removed on the next load (localStorage). */
export const MAP_FORGET_KEY = "startupworld:map:forget";

export interface MapSave {
  readonly version: number;
  readonly setup: GameSetup;
  readonly seed: number;
  readonly home: number;
  /** By year, then company id; this year's so far. */
  readonly actions: readonly (readonly (readonly MapAction[])[])[];
  readonly state: MapCareerState;
  readonly draft: Plan;
  readonly lastLog: MapYearLog | null;
  readonly reportOpen: boolean;
  readonly milestones: CareerRecord;
}

export interface MapSaveStore {
  read(): Promise<unknown>;
  write(save: MapSave): Promise<void>;
  remove(): Promise<void>;
}

/** Structured clones in and out, as IndexedDB keeps them. `fail` makes the next writes reject. */
export const memorySaveStore = (): MapSaveStore & { peek(): unknown; fail(on: boolean): void } => {
  let kept: unknown;
  let failing = false;
  return {
    read: () => Promise.resolve(kept === undefined ? null : structuredClone(kept)),
    write(save) {
      if (failing) return Promise.reject(new Error("The save was refused."));
      kept = structuredClone(save);
      return Promise.resolve();
    },
    remove() {
      kept = undefined;
      return Promise.resolve();
    },
    peek: () => kept,
    fail(on) {
      failing = on;
    },
  };
};

const settle = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB failed."));
  });

/** null where the browser has no IndexedDB; a store whose calls reject where it refuses to open one. */
export const indexedDbSaveStore = (factory: IDBFactory | null = typeof indexedDB === "undefined" ? null : indexedDB): MapSaveStore | null => {
  if (factory === null) return null;
  let opened: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    if (opened === null) {
      const attempt = new Promise<IDBDatabase>((resolve, reject) => {
        const request = factory.open(MAP_DB, 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(MAP_DB_STORE)) request.result.createObjectStore(MAP_DB_STORE);
        };
        request.onsuccess = () => {
          const db = request.result;
          // A connection the browser closes, or another tab's upgrade wants closed, is forgotten: the next call opens afresh.
          const forget = (): void => {
            if (opened === attempt) opened = null;
          };
          db.onclose = forget;
          db.onversionchange = () => {
            forget();
            db.close();
          };
          resolve(db);
        };
        request.onerror = () => reject(request.error ?? new Error("IndexedDB would not open."));
        // `blocked` is advisory: success or error follows, and rejecting here would leak the connection that then opens.
      });
      // A refusal is not kept: the next call tries again.
      opened = attempt;
      attempt.catch(() => {
        if (opened === attempt) opened = null;
      });
    }
    return opened;
  };
  const run = async <T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(MAP_DB_STORE, mode);
    } catch (error) {
      opened = null; // a connection that cannot start a transaction is dead
      throw error;
    }
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB aborted."));
    });
    // When the request fails first, `done` rejects later with nobody waiting: the request's own error is the one told.
    done.catch(() => undefined);
    const result = await settle(request(transaction.objectStore(MAP_DB_STORE)));
    await done;
    return result;
  };
  return {
    read: async () => (await run("readonly", (store) => store.get(MAP_SAVE_ID))) ?? null,
    write: async (save) => {
      await run("readwrite", (store) => store.put(save, MAP_SAVE_ID));
    },
    remove: async () => {
      await run("readwrite", (store) => store.delete(MAP_SAVE_ID));
    },
  };
};

const wholeNumber = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);

/**
 * The map's dev teams (ruling 39): a list in which each is a dev team of one of the game's companies, with a whole
 * number of 1 or more that no other team of its company has, on a tile of the grid that is not water, hired in a whole
 * turn, and with a whole number of moves left, 0 or more.
 */
const unitsOk = (units: unknown, companies: number, terrain: Uint8Array): boolean => {
  if (!Array.isArray(units)) return false;
  const taken = new Set<string>();
  for (const unit of units as readonly unknown[]) {
    if (!isRecord(unit) || unit.kind !== "devTeam") return false;
    const { companyId, number, tile, hiredTurn, movesLeft } = unit;
    if (!wholeNumber(companyId) || companyId < 0 || companyId >= companies) return false;
    if (!wholeNumber(number) || number < 1) return false;
    const name = `${companyId}:${number}`;
    if (taken.has(name)) return false;
    taken.add(name);
    if (!wholeNumber(tile) || tile < 0 || tile >= terrain.length || terrain[tile] === 0) return false;
    if (!wholeNumber(hiredTurn) || !wholeNumber(movesLeft) || movesLeft < 0) return false;
  }
  return true;
};

/**
 * The map's arrays: the grid's terrain and demand, and per company a fog and a users-by-tile row, all of width × height.
 * Then its dev teams.
 */
const mapShapeOk = (map: unknown, companies: number): boolean => {
  if (!isRecord(map) || !isRecord(map.grid)) return false;
  const { width, height, terrain, demand } = map.grid;
  if (!wholeNumber(width) || !wholeNumber(height) || width < 1 || height < 1) return false;
  const tiles = width * height;
  if (!(terrain instanceof Uint8Array) || terrain.length !== tiles) return false;
  if (!(demand instanceof Float64Array) || demand.length !== tiles) return false;
  const rows = (value: unknown, type: typeof Uint8Array | typeof Uint32Array): boolean =>
    Array.isArray(value) && value.length === companies && value.every((row) => row instanceof type && row.length === tiles);
  return rows(map.fog, Uint8Array) && rows(map.tileUsers, Uint32Array) && unitsOk(map.units, companies, terrain);
};

/**
 * A save from before dev teams as one of this build's (ruling 39): no team, this build's version, the rest as it was.
 * Anything else goes on as it is, for the checks to refuse or accept.
 */
const migrated = (value: unknown): unknown => {
  if (!isRecord(value) || value.version !== BEFORE_TEAMS_VERSION) return value;
  const { state } = value;
  if (!isRecord(state) || !isRecord(state.map)) return value;
  return { ...value, version: MAP_SAVE_VERSION, state: { ...state, map: { ...state.map, units: [] } } };
};

/** The save, or null for another version or a shape this build cannot play. A save from before dev teams is migrated first. */
export const parseMapSave = (read: unknown, config: MapCareerConfig = MAP_CAREER): MapSave | null => {
  const value = migrated(read);
  if (!isRecord(value) || value.version !== MAP_SAVE_VERSION) return null;
  if (!wholeNumber(value.seed) || !wholeNumber(value.home)) return null;
  const { setup, state, actions, draft, milestones } = value;
  if (!isRecord(setup) || !Array.isArray(setup.seats) || setup.seats.length !== 4) return null;
  if (!isGame(state, config) || !mapShapeOk((state as unknown as { map?: unknown }).map, state.companies.length)) return null;
  if (!Array.isArray(actions) || !actions.every(Array.isArray)) return null;
  if (!isPlan(draft) || !isCareerRecord(milestones, 4)) return null;
  // A report that cannot be shown is dropped; the game itself is still good.
  const log = value.lastLog;
  const lastLog = isRecord(log) && isTurnLog(log.career, state.companies.length) && isRecord(log.map) ? (log as unknown as MapYearLog) : null;
  return {
    version: MAP_SAVE_VERSION,
    setup: setup as unknown as GameSetup,
    seed: value.seed,
    home: value.home,
    actions: actions as MapSave["actions"],
    state: state as unknown as MapCareerState,
    draft,
    lastLog,
    reportOpen: value.reportOpen === true && lastLog !== null,
    milestones,
  };
};

/** Where a map career stands: the turn it is at, or, once over, the turn it ended in (as the classic career's point). */
export interface MapPoint {
  readonly turn: number;
  readonly over: boolean;
}

export const mapPointOf = (state: MapCareerState): MapPoint => {
  const out = state.companies[PLAYER_ID].out;
  return out !== null || state.outcome !== null ? { turn: out?.turn ?? state.outcome?.turn ?? state.turn, over: true } : { turn: state.turn, over: false };
};

export interface MapSaver {
  /** Queued; writes go one at a time, and only the latest waiting one is written. */
  save(save: MapSave): void;
  /** Every save asked for so far is written or has failed. */
  saved(): Promise<void>;
  /** After the writes before it; a save after it is written after it. */
  remove(): Promise<void>;
}

type Job =
  | { readonly kind: "save"; readonly save: MapSave }
  | { readonly kind: "remove"; readonly resolve: () => void; readonly reject: (error: unknown) => void };

export const createMapSaver = (store: MapSaveStore, onError?: (error: unknown) => void): MapSaver => {
  const waiting: Job[] = [];
  let running: Promise<void> | null = null;
  let busy = false;

  // The first job starts before this returns: a save asked for goes out at once when none is in flight.
  const run = async (): Promise<void> => {
    busy = true;
    for (let job = waiting.shift(); job !== undefined; job = waiting.shift()) {
      if (job.kind === "save") {
        try {
          await store.write(job.save);
        } catch (error) {
          onError?.(error);
        }
      } else {
        try {
          await store.remove();
          job.resolve();
        } catch (error) {
          job.reject(error);
        }
      }
    }
    busy = false;
  };
  const push = (job: Job): void => {
    const last = waiting[waiting.length - 1];
    if (job.kind === "save" && last?.kind === "save") waiting[waiting.length - 1] = job;
    else waiting.push(job);
    if (!busy) running = run();
  };

  return {
    save: (save) => push({ kind: "save", save }),
    saved: () => (busy && running !== null ? running : Promise.resolve()),
    remove: () => new Promise<void>((resolve, reject) => push({ kind: "remove", resolve, reject })),
  };
};
