import { describe, expect, it, vi } from "vitest";
import { newGameSetup } from "../ai/names";
import { CAREER_PITCHES } from "../engine/cast";
import { defaultPlan } from "../engine/plan";
import { homeChoiceOf } from "../map/home";
import { opening } from "../map/testKit";
import type { MapCareerState } from "../map";
import { MAP_CAREER } from "../config";
import { PLAYER_ID } from "./player";
import { MAP_SAVE_VERSION, createMapSaver, indexedDbSaveStore, mapPointOf, memorySaveStore, parseMapSave } from "./mapSave";
import type { MapSave, MapSaveStore } from "./mapSave";

const setup = newGameSetup(1, "Check Co", "human", CAREER_PITCHES);

/** The opening state of seed 1, opened, as a save: the generator's home, the draft the plan starts from, no milestones. */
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

/** A memory store whose writes wait for a credit: release() grants one, used by the write in flight or kept for the next. */
const slowStore = () => {
  const inner = memorySaveStore();
  const written: MapSave[] = [];
  let credits = 0;
  let flight = 0;
  const waiting: (() => void)[] = [];
  const store: MapSaveStore & { release(): void; inFlight(): number; written(): MapSave[] } = {
    read: () => inner.read(),
    remove: () => inner.remove(),
    async write(save) {
      flight += 1;
      if (credits > 0) credits -= 1;
      else await new Promise<void>((resolve) => waiting.push(resolve));
      await inner.write(save);
      written.push(save);
      flight -= 1;
    },
    release() {
      const next = waiting.shift();
      if (next) next();
      else credits += 1;
    },
    inFlight: () => flight,
    written: () => written,
  };
  return store;
};

describe("the map career's save", () => {
  it("a save from another version is refused", async () => {
    const store = memorySaveStore();
    await store.write({ ...saveOf(opening()), version: MAP_SAVE_VERSION + 1 });
    expect(parseMapSave(await store.read())).toBeNull();
    await store.write(saveOf(opening()));
    expect(parseMapSave(await store.read())).toEqual(saveOf(opening()));
  });

  it("a save read back is the save, typed arrays included", async () => {
    const store = memorySaveStore();
    const save = saveOf(opening());
    await store.write(save);
    const back = parseMapSave(await store.read());
    expect(back).toEqual(save);
    expect(back?.state.map.fog[0]).toBeInstanceOf(Uint8Array);
    expect(back?.state.map.grid.demand).toBeInstanceOf(Float64Array);
  });

  it("nothing saved reads as nothing", async () => {
    expect(await memorySaveStore().read()).toBeNull();
    expect(parseMapSave(null)).toBeNull();
  });

  it("a save that is not a map career is refused", () => {
    const good = saveOf(opening());
    const cloned = (): Record<string, unknown> => structuredClone(good) as unknown as Record<string, unknown>;
    const withMap = (change: (map: Record<string, unknown>) => void): unknown => {
      const copy = cloned();
      const state = copy.state as Record<string, unknown>;
      change(state.map as Record<string, unknown>);
      return copy;
    };
    const bad: [string, unknown][] = [
      ["no map", { ...good, state: { ...good.state, map: undefined } }],
      ["terrain a plain array", withMap((map) => ((map.grid as Record<string, unknown>).terrain = [...good.state.map.grid.terrain]))],
      ["three companies", { ...good, state: { ...good.state, companies: good.state.companies.slice(0, 3) } }],
      ["fog one row short", withMap((map) => (map.fog = good.state.map.fog.slice(1)))],
      ["demand the wrong length", withMap((map) => ((map.grid as Record<string, unknown>).demand = new Float64Array(3)))],
      ["tileUsers the wrong type", withMap((map) => (map.tileUsers = good.state.map.fog))],
      ["home 1.5", { ...good, home: 1.5 }],
      ["seed 1.5", { ...good, seed: 1.5 }],
      ["actions not arrays", { ...good, actions: [1] }],
      ["draft missing", { ...good, draft: undefined }],
      ["milestones of another size", { ...good, milestones: "no" }],
      ["null", null],
      ["text", "text"],
    ];
    for (const [name, value] of bad) expect(parseMapSave(value), name).toBeNull();
  });

  it("a report that cannot be shown is dropped, the game kept", () => {
    const save = { ...saveOf(opening()), lastLog: { career: {}, map: {} }, reportOpen: true } as unknown as MapSave;
    const back = parseMapSave(structuredClone(save));
    expect(back).not.toBeNull();
    expect(back?.lastLog).toBeNull();
    expect(back?.reportOpen).toBe(false);
  });

  it("writes go one at a time and the last one wins", async () => {
    const store = slowStore();
    const saver = createMapSaver(store);
    const [a, b, c] = [1, 2, 3].map((seed) => ({ ...saveOf(opening()), seed }));
    saver.save(a as MapSave);
    saver.save(b as MapSave);
    saver.save(c as MapSave);
    expect(store.inFlight()).toBe(1);
    store.release();
    store.release();
    await saver.saved();
    expect(store.written().map((save) => save.seed)).toEqual([1, 3]);
    expect((await store.read()) as MapSave).toMatchObject({ seed: 3 });
  });

  it("a failed write is told and the next one still goes", async () => {
    const store = memorySaveStore();
    const onError = vi.fn();
    const saver = createMapSaver(store, onError);
    store.fail(true);
    saver.save({ ...saveOf(opening()), seed: 1 });
    await saver.saved();
    expect(onError).toHaveBeenCalledTimes(1);
    store.fail(false);
    saver.save({ ...saveOf(opening()), seed: 2 });
    await saver.saved();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(store.peek()).toMatchObject({ seed: 2 });
  });

  it("remove waits for the writes before it, and a save after it is written", async () => {
    const store = slowStore();
    const saver = createMapSaver(store);
    saver.save({ ...saveOf(opening()), seed: 1 });
    let removed = false;
    const removal = saver.remove().then(() => (removed = true));
    saver.save({ ...saveOf(opening()), seed: 2 });
    await Promise.resolve();
    expect(removed).toBe(false);
    store.release();
    await removal;
    expect(store.written().map((save) => save.seed)).toEqual([1]);
    store.release();
    await saver.saved();
    expect(store.written().map((save) => save.seed)).toEqual([1, 2]);
    expect(await store.read()).toMatchObject({ seed: 2 });
  });

  it("a save is written again after the queue went idle", async () => {
    const store = memorySaveStore();
    const saver = createMapSaver(store);
    saver.save({ ...saveOf(opening()), seed: 1 });
    await saver.saved();
    saver.save({ ...saveOf(opening()), seed: 2 });
    await saver.saved();
    expect(store.peek()).toMatchObject({ seed: 2 });
  });

  it("no IndexedDB: no store", () => {
    expect(indexedDbSaveStore(null)).toBeNull();
  });

  it("a browser that refuses to open the database rejects each call", async () => {
    const factory = {
      open() {
        throw new Error("denied");
      },
    } as unknown as IDBFactory;
    const store = indexedDbSaveStore(factory);
    expect(store).not.toBeNull();
    await expect(store?.read()).rejects.toThrow("denied");
    await expect(store?.write(saveOf(opening()))).rejects.toThrow("denied");
    await expect(store?.remove()).rejects.toThrow("denied");
  });

  it("where a career stands", () => {
    const state = opening();
    expect(mapPointOf(state)).toEqual({ turn: 1, over: false });
    const out = { ...state, turn: 10, companies: state.companies.map((c, i) => (i === PLAYER_ID ? { ...c, out: { turn: 9 } } : c)) } as unknown as MapCareerState;
    expect(mapPointOf(out)).toEqual({ turn: 9, over: true });
  });

  describe("the IndexedDB adapter on a hand-made factory", () => {
    interface FakeRequest {
      result: unknown;
      error: Error | null;
      onsuccess: (() => void) | null;
      onerror: (() => void) | null;
      onupgradeneeded: (() => void) | null;
      onblocked: (() => void) | null;
    }
    const request = (): FakeRequest => ({ result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null });

    /** `failRequests`: each get/put/delete fails and its transaction then aborts, as a full disk does. */
    const fakeFactory = (options: { failRequests?: boolean; blockFirst?: boolean } = {}) => {
      const dbs: { closed: boolean; onclose: (() => void) | null; onversionchange: (() => void) | null; broken: boolean }[] = [];
      let opens = 0;
      const factory = {
        open() {
          opens += 1;
          const req = request();
          const db = {
            closed: false,
            broken: false,
            onclose: null as (() => void) | null,
            onversionchange: null as (() => void) | null,
            objectStoreNames: { contains: () => true },
            close() {
              db.closed = true;
            },
            transaction() {
              if (db.broken) throw new Error("InvalidStateError");
              const tx = { oncomplete: null as (() => void) | null, onerror: null as (() => void) | null, onabort: null as (() => void) | null, error: null as Error | null };
              const run = (): FakeRequest => {
                const r = request();
                setTimeout(() => {
                  if (options.failRequests) {
                    r.error = new Error("quota");
                    r.onerror?.();
                    tx.error = r.error;
                    tx.onabort?.();
                  } else {
                    r.result = undefined;
                    r.onsuccess?.();
                    tx.oncomplete?.();
                  }
                }, 0);
                return r;
              };
              return { ...tx, set oncomplete(f: () => void) { tx.oncomplete = f; }, set onerror(f: () => void) { tx.onerror = f; }, set onabort(f: () => void) { tx.onabort = f; }, get error() { return tx.error; }, objectStore: () => ({ get: run, put: run, delete: run }) };
            },
          };
          dbs.push(db);
          req.result = db;
          setTimeout(() => {
            if (options.blockFirst && opens === 1) req.onblocked?.();
            setTimeout(() => req.onsuccess?.(), 0);
          }, 0);
          return req;
        },
      };
      return { factory: factory as unknown as IDBFactory, dbs, opens: () => opens };
    };

    it("a failed request is told once, with no unhandled rejection after it", async () => {
      const seen: unknown[] = [];
      const listener = (reason: unknown): void => void seen.push(reason);
      process.on("unhandledRejection", listener);
      try {
        const store = indexedDbSaveStore(fakeFactory({ failRequests: true }).factory);
        await expect(store?.write(saveOf(opening()))).rejects.toThrow("quota");
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(seen).toEqual([]);
      } finally {
        process.off("unhandledRejection", listener);
      }
    });

    it("a blocked open is waited out, not rejected, and its connection is the one used", async () => {
      const fake = fakeFactory({ blockFirst: true });
      const store = indexedDbSaveStore(fake.factory);
      await expect(store?.read()).resolves.toBeNull();
      expect(fake.dbs[0]?.closed).toBe(false);
      expect(fake.opens()).toBe(1);
    });

    it("a connection the browser closes is opened again on the next call", async () => {
      const fake = fakeFactory();
      const store = indexedDbSaveStore(fake.factory);
      await store?.read();
      fake.dbs[0]!.broken = true;
      fake.dbs[0]!.onclose?.();
      await expect(store?.read()).resolves.toBeNull();
      expect(fake.opens()).toBe(2);
    });

    it("another tab's upgrade closes this connection, and the next call opens afresh", async () => {
      const fake = fakeFactory();
      const store = indexedDbSaveStore(fake.factory);
      await store?.read();
      fake.dbs[0]!.onversionchange?.();
      expect(fake.dbs[0]?.closed).toBe(true);
      await expect(store?.read()).resolves.toBeNull();
      expect(fake.opens()).toBe(2);
    });

    it("a connection that cannot start a transaction is dropped, and the next call opens afresh", async () => {
      const fake = fakeFactory();
      const store = indexedDbSaveStore(fake.factory);
      await store?.read();
      fake.dbs[0]!.broken = true;
      await expect(store?.read()).rejects.toThrow("InvalidStateError");
      await expect(store?.read()).resolves.toBeNull();
      expect(fake.opens()).toBe(2);
    });
  });
});
