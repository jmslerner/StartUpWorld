import { afterEach, describe, expect, it, vi } from "vitest";
import { answerRival } from "../ai/map/worker";
import type { RivalReply, RivalRequest } from "../ai/map/worker";
import { takeRivalTurn } from "../ai/map/takeTurn";
import { MAP_CAREER } from "../config";
import type { CompanyId } from "../engine/types";
import { opening } from "../map/testKit";
import { WORKER_PATIENCE_MS, createRivalRunner, mainThreadRunner } from "./mapRivals";
import type { WorkerLike } from "./mapRivals";

interface FakeWorker extends WorkerLike {
  terminated: boolean;
  requests: RivalRequest[];
  fail(): void;
  /** Answer every held request, newest first. */
  flushReversed(): void;
}

/** A worker as the browser's: messages are cloned each way and answered on a microtask. */
const fakeWorker = (options: { answers?: boolean; hold?: boolean; errorReply?: boolean } = {}): FakeWorker => {
  const { answers = true, hold = false, errorReply = false } = options;
  const held: RivalReply[] = [];
  const reply = (r: RivalReply): void => {
    queueMicrotask(() => worker.onmessage?.({ data: structuredClone(r) }));
  };
  const worker: FakeWorker = {
    terminated: false,
    requests: [],
    onmessage: null,
    onerror: null,
    postMessage(m) {
      worker.requests.push(m);
      if (!answers) return;
      const answer: RivalReply = errorReply ? { id: m.id, error: "boom" } : answerRival(structuredClone(m));
      if (hold) held.push(answer);
      else reply(answer);
    },
    terminate() {
      worker.terminated = true;
    },
    fail() {
      worker.onerror?.(new Error("worker died"));
    },
    flushReversed() {
      for (const r of held.splice(0).reverse()) reply(r);
    },
  };
  return worker;
};

const start = opening();
const rivals = start.map.turnOrder.slice(1) as CompanyId[];
const local = (id: CompanyId, from = start) => takeRivalTurn(from, id, 1, MAP_CAREER);
/** The board when the second rival is to move. */
const afterFirst = local(rivals[0] as CompanyId).state;

afterEach(() => {
  vi.useRealTimers();
});

describe("createRivalRunner", () => {
  it("a worker and the main thread give the same turn", async () => {
    const worker = createRivalRunner(() => fakeWorker());
    const here = mainThreadRunner();
    let a = opening();
    let b = opening();
    for (const id of rivals) {
      const there = await worker.play(a, id, 1);
      const here1 = await here.play(b, id, 1);
      expect(there).toEqual(here1);
      expect(there).toEqual(takeRivalTurn(b, id, 1, MAP_CAREER));
      a = there.state;
      b = here1.state;
    }
    expect(worker.where()).toBe("worker");
    expect(here.where()).toBe("main");
  });

  it("a worker that does not answer in time is dropped, and the turn is played here", async () => {
    vi.useFakeTimers();
    const silent = fakeWorker({ answers: false });
    const runner = createRivalRunner(() => silent);
    const id = rivals[0] as number;
    const turn = runner.play(opening(), id, 1);
    await vi.advanceTimersByTimeAsync(WORKER_PATIENCE_MS);
    expect(await turn).toEqual(takeRivalTurn(opening(), id, 1, MAP_CAREER));
    expect(silent.terminated).toBe(true);
    expect(runner.where()).toBe("main");
  });

  it("no worker: the main thread plays", async () => {
    const id = rivals[0] as CompanyId;
    const none = createRivalRunner(() => null);
    expect(await none.play(start, id, 1)).toEqual(local(id));
    expect(none.where()).toBe("main");
    const throws = createRivalRunner(() => {
      throw new Error("no workers here");
    });
    expect(await throws.play(start, id, 1)).toEqual(local(id));
    expect(throws.where()).toBe("main");
  });

  it("a worker that errs is dropped for that turn and every later one", async () => {
    const worker = fakeWorker({ answers: false });
    const spawn = vi.fn(() => worker);
    const runner = createRivalRunner(spawn);
    const [first, second] = rivals as [CompanyId, CompanyId];
    const turn = runner.play(start, first, 1);
    worker.fail();
    expect(await turn).toEqual(local(first));
    expect(worker.terminated).toBe(true);
    expect(await runner.play(afterFirst, second, 1)).toEqual(local(second, afterFirst));
    expect(worker.requests).toHaveLength(1);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(runner.where()).toBe("main");
  });

  it("an error reply is played here", async () => {
    const worker = fakeWorker({ errorReply: true });
    const runner = createRivalRunner(() => worker);
    const id = rivals[0] as CompanyId;
    expect(await runner.play(start, id, 1)).toEqual(local(id));
    expect(worker.terminated).toBe(true);
    expect(runner.where()).toBe("main");
  });

  it("replies are matched by their id", async () => {
    const worker = fakeWorker({ hold: true });
    const runner = createRivalRunner(() => worker);
    const [first, second] = rivals as [CompanyId, CompanyId];
    const a = runner.play(start, first, 1);
    const b = runner.play(afterFirst, second, 1);
    worker.flushReversed();
    expect(await a).toEqual(local(first));
    expect(await b).toEqual(local(second, afterFirst));
    expect(worker.requests.map((r) => r.id)).toEqual([1, 2]);
    expect(runner.where()).toBe("worker");
  });

  it("dispose terminates the worker", async () => {
    const worker = fakeWorker();
    const runner = createRivalRunner(() => worker);
    await runner.play(start, rivals[0] as CompanyId, 1);
    runner.dispose();
    expect(worker.terminated).toBe(true);
  });

  it("timings has one entry per play", async () => {
    const runner = createRivalRunner(() => fakeWorker());
    expect(runner.timings()).toEqual([]);
    await runner.play(start, rivals[0] as CompanyId, 1);
    await runner.play(afterFirst, rivals[1] as CompanyId, 1);
    const timings = runner.timings();
    expect(timings).toHaveLength(2);
    expect(timings.every((ms) => ms >= 0)).toBe(true);
  });

  it("warm spawns once, before any play", async () => {
    const worker = fakeWorker();
    const spawn = vi.fn(() => worker);
    const runner = createRivalRunner(spawn);
    expect(spawn).not.toHaveBeenCalled();
    runner.warm();
    runner.warm();
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(worker.requests).toHaveLength(0);
    await runner.play(start, rivals[0] as CompanyId, 1);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(runner.where()).toBe("worker");
  });
});
