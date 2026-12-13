// The map career's store with buyouts: a save from before them, stopped in the middle of the rivals' moves, resumes on this
// build's rules and is saved as this build's version; and a bid made through the store is taken, recorded and saved,
// answered the same after a reload, and replays from the record.

import { describe, expect, it } from "vitest";
import type { StoreApi } from "zustand/vanilla";
import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import type { CompanyId } from "../engine/types";
import { actionBlocker, replayMapCareer, startYear } from "../map";
import type { MapAction, MapCareerState } from "../map";
import { withMap } from "../map/testKit";
import { mainThreadRunner } from "./mapRivals";
import type { RivalRunner } from "./mapRivals";
import { MAP_SAVE_VERSION, memorySaveStore, parseMapSave } from "./mapSave";
import type { MapSave } from "./mapSave";
import { createMapStore } from "./mapStore";
import type { MapGame } from "./mapStore";

type Store = StoreApi<MapGame>;

/** "Check Co" on seed 1, its first offered city chosen. */
const chosen = (store: Store): Store => {
  store.getState().start("Check Co", 1);
  const choice = store.getState().choice;
  store.getState().chooseHome((choice?.candidates[0]) as number);
  return store;
};

/**
 * A runner that plays `after` rivals on the page's thread, on `config`, then returns a promise it never settles;
 * `waiting` resolves when that request is made.
 */
const held = (after: number, config: MapCareerConfig = MAP_CAREER): RivalRunner & { waiting: Promise<void> } => {
  const inner = mainThreadRunner(config);
  let made = 0;
  let asked!: () => void;
  const waiting = new Promise<void>((resolve) => {
    asked = resolve;
  });
  return {
    waiting,
    play(...args: Parameters<RivalRunner["play"]>) {
      made += 1;
      if (made <= after) return inner.play(...args);
      asked();
      return new Promise<never>(() => undefined);
    },
    where: () => inner.where(),
    warm: () => undefined,
    timings: () => inner.timings(),
    dispose: () => inner.dispose(),
  };
};

const game = (store: Store): MapGame => store.getState();
const open = (store: Store): MapCareerState => game(store).state as MapCareerState;
const bid = (targetId: CompanyId): MapAction => ({ kind: "buyout", targetId });

/** The shipped numbers with the bids' own changed: every company that burns cash may be bid for, and the floor is no more than the valuation's. */
const bidding = (odds: Partial<MapCareerConfig["map"]["buyout"]> = {}): MapCareerConfig =>
  withMap({ buyout: { ...MAP_CAREER.map.buyout, weakRunway: 99, floorSalaryYears: 0, ...odds } }, MAP_CAREER);

/** One year played through the store, and the first rival the player's bid for is allowed. */
const afterOneYear = async (config: MapCareerConfig, saves = memorySaveStore()): Promise<{ store: Store; saves: ReturnType<typeof memorySaveStore>; target: CompanyId }> => {
  const store = chosen(createMapStore({ saves, rivals: mainThreadRunner(config), flag: null, config }));
  await game(store).playYear();
  expect(open(store).turn).toBe(2);
  const target = open(store).companies.find((each) => each.id !== 0 && actionBlocker(open(store), 0, bid(each.id), config) === null)?.id;
  expect(target, "a rival the player may bid for").toBeDefined();
  return { store, saves, target: target as CompanyId };
};

describe("the map career's store, with buyouts", () => {
  it("a version 3 save stopped after one rival resumes, the rest may bid, the year closes and the record replays", async () => {
    // (Review Focus 1) Played with buyouts off, as the build before them, and stopped after one rival.
    const OFF = withMap({ buyout: { ...MAP_CAREER.map.buyout, perYear: 0 } }, MAP_CAREER);
    const saves = memorySaveStore();
    const runner = held(1, OFF);
    const first = chosen(createMapStore({ saves, rivals: runner, flag: null, config: OFF }));
    void first.getState().playYear();
    await runner.waiting;
    await first.getState().saved();
    const save = parseMapSave(await saves.read(), OFF) as MapSave;
    const { lastValuation, ...before } = save.state.map;
    expect(lastValuation).toEqual([0, 0, 0, 0]);
    await saves.write({ ...save, version: 3, state: { ...save.state, map: before } } as unknown as MapSave);

    const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    expect(await second.getState().resume()).toBe(true);
    const { state, actions, setup, home } = second.getState();
    expect(state?.turn).toBe(2);
    expect(state?.map.lastValuation).toHaveLength(4);
    await second.getState().saved();
    expect(parseMapSave(await saves.read())?.version).toBe(MAP_SAVE_VERSION);
    const replayed = replayMapCareer({ setup: setup!, seed: 1, home: home!, years: actions.slice(0, 1) }, MAP_CAREER).state;
    expect(startYear(replayed, 1, MAP_CAREER).state).toEqual(state);
  });

  it("a bid through the store is taken, recorded and saved; a reload keeps the board's answer; after End the record replays", async () => {
    const config = bidding();
    const { store, saves, target } = await afterOneYear(config);
    const cash = open(store).companies[0]?.cash as number;
    expect(game(store).act(bid(target))).toBeNull();
    // Taken: the board answered, once, and the price left the player's cash if it said yes.
    const events = open(store).map.books[0]?.events.filter((event) => event.kind === "buyoutWon" || event.kind === "buyoutLost") ?? [];
    expect(events).toHaveLength(1);
    const answer = events[0];
    const won = answer?.kind === "buyoutWon";
    expect(answer).toMatchObject({ companyId: 0, targetId: target });
    expect(open(store).companies[0]?.cash).toBe(won ? cash - (answer?.price as number) : cash);
    // Recorded: this year's actions hold the bid, and it alone.
    expect(game(store).actions[1]).toEqual([[bid(target)], [], [], []]);

    // Saved, as this build's version.
    await game(store).saved();
    const save = parseMapSave(await saves.read(), config);
    expect(save?.version).toBe(MAP_SAVE_VERSION);
    expect(save?.state.map.books[0]?.events).toEqual(open(store).map.books[0]?.events);

    // A reload: the same book, the same answer, the same record.
    const second = createMapStore({ saves, rivals: mainThreadRunner(config), flag: null, config });
    expect(await game(second).resume()).toBe(true);
    expect(game(second).phase).toBe("planning");
    expect(open(second).map.books[0]?.events).toEqual(open(store).map.books[0]?.events);
    expect(game(second).state).toEqual(game(store).state);
    expect(game(second).actions).toEqual(game(store).actions);

    // After End: the record replays to the store's state and report, and a company bought is out as bought.
    await game(store).playYear();
    expect(game(store).over).toBe(false);
    const { setup, home, actions, state } = game(store);
    const replayed = replayMapCareer({ setup: setup!, seed: 1, home: home!, years: actions.slice(0, 2) }, config);
    expect(startYear(replayed.state, 1, config).state).toEqual(state);
    expect(replayed.logs[1]).toEqual(game(store).lastLog);
    // The year's record is the bid, the plan and the end of the turn, in that order.
    expect(actions[1]?.[0]?.map((action) => action.kind)).toEqual(["buyout", "settings", "endTurn"]);
    if (won) {
      expect(state?.companies[target]?.out?.reason).toBe("acquired");
      expect(game(store).lastLog?.map.buyouts?.map((deal) => [deal.buyerId, deal.targetId])).toContainEqual([0, target]);
    }
  }, 60_000);

  it("the board's answer decides: a yes closes the deal with the year, a no leaves the rival in the game", async () => {
    for (const [answer, chance] of [["yes", 1], ["no", 0]] as const) {
      const config = bidding({ base: chance, min: chance, max: chance });
      const { store, target } = await afterOneYear(config);
      expect(game(store).act(bid(target)), answer).toBeNull();
      expect(open(store).map.books[0]?.events.map((event) => event.kind), answer).toEqual([answer === "yes" ? "buyoutWon" : "buyoutLost"]);
      await game(store).playYear();
      const { state, lastLog } = game(store);
      if (answer === "yes") {
        expect(state?.companies[target]?.out, answer).toMatchObject({ turn: 2, reason: "acquired" });
        expect(lastLog?.map.buyouts?.[0], answer).toMatchObject({ buyerId: 0, targetId: target, taken: true });
        // The player's company is not the buyer's to lose: it is in the game, with the target's users.
        expect(state?.companies[0]?.out, answer).toBeNull();
      } else {
        expect(state?.companies[target]?.out?.reason, answer).not.toBe("acquired");
        expect(lastLog?.map.buyouts?.some((deal) => deal.targetId === target), answer).toBeFalsy();
      }
    }
  }, 60_000);
});
