/**
 * One map career played to its end through the store: the player takes the baseline's plan each year (its orders, then
 * its settings), the rivals move on the main thread, the save is a memory store. The career must end cleanly: over,
 * an outcome or the player out, no year opened after it, and the save reloading as over.
 */
import { describe, expect, it } from "vitest";
import { takeBaselineTurn } from "../ai/map/takeTurn";
import { MAP_CAREER } from "../config";
import { createMapPlay, refreshMapPoint } from "./mapPlay";
import { mainThreadRunner } from "./mapRivals";
import { memorySaveStore, parseMapSave } from "./mapSave";
import { createMapStore } from "./mapStore";
import { PLAYER_ID } from "./player";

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

const MOST_YEARS = MAP_CAREER.game.maxTurns;

/** Seed 1: the baseline's plan lasts to 2038, the last year, which ends the career by the turn limit. */
const TO_THE_LAST_YEAR = 1;
/** Seed 5: the baseline's plan gets the player fired in 2007. */
const OUT_EARLY = 5;

/** Plays the career on `seed` to its end and checks it ended cleanly; returns the years played and the end's state. */
const playToEnd = async (seed: number) => {
  const saves = memorySaveStore();
  const flag = storage();
  const store = createMapStore({ saves, rivals: mainThreadRunner(), flag });
  store.getState().start("Check Co", seed);
  store.getState().chooseHome(store.getState().choice?.candidates[0] as number);

  let years = 0;
  while (!store.getState().over) {
    expect(years).toBeLessThan(MOST_YEARS);
    const { state, seed: played } = store.getState();
    if (state === null || played === null) throw new Error("no career in play");
    // The baseline's plan in the player's seat: its orders taken one by one, then its settings as the draft.
    for (const action of takeBaselineTurn(state, PLAYER_ID, played, MAP_CAREER).actions) {
      if (action.kind === "endTurn") continue;
      if (action.kind === "settings") {
        const { allocation, marketing, price, layoffs, hireLimit } = action;
        store.getState().setDraft({ allocation, marketing, price, layoffs, hireLimit });
      } else {
        expect(store.getState().act(action)).toBeNull();
      }
    }
    await store.getState().playYear();
    expect(store.getState().failure).toBeNull();
    expect(store.getState().reportOpen).toBe(true);
    store.getState().closeReport();
    years += 1;
  }

  const end = store.getState();
  const state = end.state;
  if (state === null) throw new Error("the career has no state at its end");
  expect(end.phase).toBe("planning");
  expect(state.outcome !== null || state.companies[PLAYER_ID]?.out !== null).toBe(true);
  // No year is opened after the last: the year is closed and the record holds one list per year played.
  expect(state.map.open).toBe(false);
  expect(end.actions).toHaveLength(years);
  expect(years).toBeLessThanOrEqual(MOST_YEARS);

  // End does nothing more.
  await store.getState().playYear();
  expect(store.getState().state).toBe(state);
  expect(store.getState().actions).toHaveLength(years);

  // The save reloads as over: parsed, resumed, and offered as an ended career.
  await store.getState().saved();
  const save = parseMapSave(saves.peek());
  expect(save).not.toBeNull();
  expect(save?.state.turn).toBe(state.turn);
  const again = createMapStore({ saves, rivals: mainThreadRunner(), flag });
  expect(await again.getState().resume()).toBe(true);
  expect(again.getState()).toMatchObject({ phase: "planning", over: true, failure: null });
  expect(again.getState().state?.map.open).toBe(false);
  await again.getState().playYear();
  expect(again.getState().actions).toHaveLength(years);
  const play = createMapPlay(flag, true);
  await refreshMapPoint(play, saves, flag);
  expect(play.getState().point?.over).toBe(true);
  expect(play.getState().refused).toBe(false);
  return { years, state };
};

describe("a map career played to its end", () => {
  it("to its last year: the turn limit ends it, and nothing opens after 2038", async () => {
    const { years, state } = await playToEnd(TO_THE_LAST_YEAR);
    expect(years).toBe(MOST_YEARS);
    expect(state.outcome?.kind).toBe("turnLimit");
    expect(state.outcome?.turn).toBe(MOST_YEARS);
    expect(state.companies[PLAYER_ID]?.out).toBeNull();
  });

  it("with the player out early: the career ends that year, cleanly", async () => {
    const { years, state } = await playToEnd(OUT_EARLY);
    expect(years).toBeLessThan(MOST_YEARS);
    expect(state.companies[PLAYER_ID]?.out?.turn).toBe(years);
  });
});
