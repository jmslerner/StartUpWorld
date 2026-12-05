// The map career in progress, kept in IndexedDB beside the race's and the classic career's saves and never in their place.
//
// The map's state holds typed arrays (terrain, demand, fog, each company's users by tile), which IndexedDB keeps as
// they are in a structured clone and JSON cannot; so this save has its own store, its own version and its own shape
// check. A save this build cannot use is refused (null), as the other saves are; one from before dev teams or before
// buyouts is migrated as it is read. Writes go one at a time, in the order they were asked, and a save waiting behind
// one in flight is replaced by a newer one. Only types come from the map: this module is in the first screen's bundle
// and must not pull in the map's rules.

import { MAP_CAREER, type MapCareerConfig } from "../config";
import type { GameSetup, Plan, TurnLog } from "../engine/types";
import type { MapAction, MapCareerState, MapYearLog } from "../map";
import { isCareerRecord, type CareerRecord } from "./careerRecord";
import { PLAYER_ID } from "./player";
import { isGame, isPlan, isRecord, isTurnLog } from "./shape";

/**
 * Bump whenever the map career's save changes shape, so an older save is refused instead of breaking this build.
 * Version 4 is the first with buyouts: the map's state holds last year's valuations (ruling 51). Version 3 was the first
 * with dev teams; a version 3 save is migrated as it is read, and so is a version 1 save, from before dev teams, which
 * goes on as a version 3 (ruling 39). Version 2 is skipped and was never written: two older tests
 * (src/state/mapStore.test.ts, src/state/mapPlay.test.ts) use it as their save from another version, and it has to stay one.
 */
export const MAP_SAVE_VERSION = 4;
/** The version of the saves made before dev teams. */
const BEFORE_TEAMS_VERSION = 1;
/** The version of the saves made before buyouts: with dev teams, and no last valuations. The other one this build reads. */
const BEFORE_BUYOUTS_VERSION = 3;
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
 * turn, and with a whole number of moves left, 0 or more; and the list is in order, by company, then number.
 */
const unitsOk = (units: unknown, companies: number, terrain: Uint8Array): boolean => {
  if (!Array.isArray(units)) return false;
  const taken = new Set<string>();
  let last = { companyId: -1, number: 0 };
  for (const unit of units as readonly unknown[]) {
    if (!isRecord(unit) || unit.kind !== "devTeam") return false;
    const { companyId, number, tile, hiredTurn, movesLeft } = unit;
    if (!wholeNumber(companyId) || companyId < 0 || companyId >= companies) return false;
    if (!wholeNumber(number) || number < 1) return false;
    const name = `${companyId}:${number}`;
    if (taken.has(name)) return false;
    taken.add(name);
    if (companyId < last.companyId || (companyId === last.companyId && number < last.number)) return false;
    last = { companyId, number };
    if (!wholeNumber(tile) || tile < 0 || tile >= terrain.length || terrain[tile] === 0) return false;
    if (!wholeNumber(hiredTurn) || !wholeNumber(movesLeft) || movesLeft < 0) return false;
  }
  return true;
};

/** Last year's valuations (ruling 51): a list with one finite number of 0 or more for each company. */
const valuationsOk = (values: unknown, companies: number): boolean => {
  if (!Array.isArray(values) || values.length !== companies) return false;
  for (let seat = 0; seat < companies; seat++) {
    const value: unknown = values[seat];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return false;
  }
  return true;
};

/**
 * The map's arrays: the grid's terrain and demand, and per company a fog and a users-by-tile row, all of width × height.
 * Then its dev teams and last year's valuations.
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
  return rows(map.fog, Uint8Array) && rows(map.tileUsers, Uint32Array) && unitsOk(map.units, companies, terrain) && valuationsOk(map.lastValuation, companies);
};

/** Whether the report of the last year is one this build can show: a game's log and a map's. */
const usableLog = (log: unknown, seats: number): log is Record<string, unknown> & { readonly career: TurnLog } =>
  isRecord(log) && isTurnLog(log.career, seats) && isRecord(log.map);

/**
 * The valuations each company closed last year at, as a save from before buyouts can say them (ruling 51): for each seat,
 * the report's valuation when that seat has a report of a company that stayed in the game, the state's company in it is
 * not out and the seat is not one a newcomer took; else 0. With no usable report, all 0. Read from a record not yet
 * checked, so each step looks before it reads.
 */
const valuationsFrom = (state: Record<string, unknown>, lastLog: unknown): number[] => {
  const companies: readonly unknown[] = Array.isArray(state.companies) ? state.companies : [];
  const seats = companies.length;
  if (!usableLog(lastLog, seats)) return companies.map(() => 0);
  const { entrants } = lastLog.career;
  return companies.map((company, seat) => {
    const report = lastLog.career.companies[seat];
    if (!isRecord(company) || company.out !== null || (entrants ?? []).includes(seat)) return 0;
    if (report === null || report === undefined || report.out !== null) return 0;
    return Number.isFinite(report.valuation) && report.valuation >= 0 ? report.valuation : 0;
  });
};

/**
 * A save from before dev teams as one of the build before buyouts' (ruling 39): no team, and version 3. Anything else goes
 * on as it is, for the checks to refuse or accept.
 */
const withTeams = (value: unknown): unknown => {
  if (!isRecord(value) || value.version !== BEFORE_TEAMS_VERSION) return value;
  const { state } = value;
  if (!isRecord(state) || !isRecord(state.map)) return value;
  return { ...value, version: BEFORE_BUYOUTS_VERSION, state: { ...state, map: { ...state.map, units: [] } } };
};

/**
 * A save from before buyouts as one of this build's (ruling 51): the map's last valuations, read from the save's own last
 * report, and this build's version; the rest as it was. A save from before dev teams is given its teams first. One that
 * already holds valuations (a build between the two) keeps them. Anything else goes on as it is, for the checks to refuse
 * or accept.
 */
const migrated = (read: unknown): unknown => {
  const value = withTeams(read);
  if (!isRecord(value) || value.version !== BEFORE_BUYOUTS_VERSION) return value;
  const { state } = value;
  if (!isRecord(state) || !isRecord(state.map)) return value;
  const { map } = state;
  const lastValuation = Object.hasOwn(map, "lastValuation") ? map.lastValuation : valuationsFrom(state, value.lastLog);
  return { ...value, version: MAP_SAVE_VERSION, state: { ...state, map: { ...map, lastValuation } } };
};

/** The save, or null for another version or a shape this build cannot play. A save from before dev teams is migrated first. */
export const parseMapSave = (read: unknown, config: MapCareerConfig = MAP_CAREER): MapSave | null => {
  const value = migrated(read);
  if (!isRecord(value) || value.version !== MAP_SAVE_VERSION) return null;
  if (!wholeNumber(value.seed) || !wholeNumber(value.home)) return null;
  const { setup, state, actions, draft, milestones } = value;
  if (!isRecord(setup) || !Array.isArray(setup.seats) || setup.seats.length !== 4) return null;
  if (!isGame(state, config) || !mapShapeOk((state as unknown as { map?: unknown }).map, state.companies.length)) return null;
  // The player's company is never bought (spec A2 #8): no game of this build holds one that was.
  if (state.companies[PLAYER_ID]?.out?.reason === "acquired") return null;
  if (!Array.isArray(actions) || !actions.every(Array.isArray)) return null;
  if (!isPlan(draft) || !isCareerRecord(milestones, 4)) return null;
  // A report that cannot be shown is dropped; the game itself is still good.
  const log = value.lastLog;
  const lastLog = usableLog(log, state.companies.length) ? (log as unknown as MapYearLog) : null;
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
