// Where the rivals' turns are played, on the page's thread's side of the line: a worker while one answers, the main
// thread when it cannot be had, errs or goes silent. The worker only saves the page from freezing; the turn is the
// same function either way (takeRivalTurn), so a dropped worker changes how long a turn takes and nothing it says.
// Runs in the browser; the worker itself is src/state/rivalWorker.ts, and the store (Task 4) gives this its spawn.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { takeRivalTurn } from "../ai/map/takeTurn";
import type { MapTurn } from "../ai/map/takeTurn";
import type { RivalReply, RivalRequest } from "../ai/map/worker";
import type { CompanyId } from "../engine/types";
import type { MapCareerState } from "../map/types";

/** How long a worker may take to answer before it is dropped and the turn is played here. */
export const WORKER_PATIENCE_MS = 5_000;

export interface WorkerLike {
  postMessage(message: RivalRequest): void;
  onmessage: ((event: { readonly data: RivalReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

export interface RivalRunner {
  /** One rival's whole turn on `state`: in the worker while it answers, else here. Rejects only if it fails here too. */
  play(state: MapCareerState, companyId: CompanyId, seed: number): Promise<MapTurn>;
  where(): "worker" | "main";
  /** Spawn the worker now if none was spawned yet; plays later need not wait for it to boot. */
  warm(): void;
  /** How long each play took, in ms, oldest first. */
  timings(): readonly number[];
  dispose(): void;
}

interface Pending {
  readonly resolve: (turn: MapTurn) => void;
  readonly fail: () => void;
}

/** `spawn` returns null, or throws, where no worker can be had. */
export const createRivalRunner = (spawn: () => WorkerLike | null, config: MapCareerConfig = MAP_CAREER): RivalRunner => {
  let spawned = false;
  let worker: WorkerLike | null = null;
  let nextId = 1;
  const pending = new Map<number, Pending>();
  const times: number[] = [];

  /** Drop the worker for good; every request still waiting on it is played here. */
  const drop = (): void => {
    const gone = worker;
    worker = null;
    if (gone === null) return;
    gone.onmessage = null;
    gone.onerror = null;
    gone.terminate();
    const waiting = [...pending.values()];
    pending.clear();
    for (const request of waiting) request.fail();
  };

  const warm = (): void => {
    if (spawned) return;
    spawned = true;
    let made: WorkerLike | null = null;
    try {
      made = spawn();
    } catch {
      made = null;
    }
    if (made === null) return;
    made.onmessage = (event) => {
      const reply = event.data;
      const request = pending.get(reply.id);
      if (request === undefined) return;
      pending.delete(reply.id);
      if ("turn" in reply) {
        request.resolve(reply.turn);
        return;
      }
      request.fail();
      drop();
    };
    made.onerror = () => drop();
    worker = made;
  };

  const inWorker = (state: MapCareerState, companyId: CompanyId, seed: number): Promise<MapTurn | null> =>
    new Promise((resolve) => {
      const current = worker;
      if (current === null) return resolve(null);
      const id = nextId++;
      const timer = setTimeout(drop, WORKER_PATIENCE_MS);
      const settle = (turn: MapTurn | null): void => {
        clearTimeout(timer);
        resolve(turn);
      };
      pending.set(id, { resolve: settle, fail: () => settle(null) });
      try {
        current.postMessage({ id, state, companyId, seed });
      } catch {
        drop();
      }
    });

  return {
    async play(state, companyId, seed) {
      warm();
      const began = performance.now();
      const there = await inWorker(state, companyId, seed);
      const turn = there ?? takeRivalTurn(state, companyId, seed, config);
      times.push(performance.now() - began);
      return turn;
    },
    where: () => (worker === null ? "main" : "worker"),
    warm,
    timings: () => times,
    dispose: drop,
  };
};

/** The rivals played on the page's thread: no worker is ever spawned. */
export const mainThreadRunner = (config: MapCareerConfig = MAP_CAREER): RivalRunner => createRivalRunner(() => null, config);
