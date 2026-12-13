/**
 * Rival motion is rendering over the rules' state: a year played with the screen building what moves from every rival's
 * move, as the screen does, ends in the same state, the same record and the same save as the year played without. Played
 * through the store with the baseline's plan in the player's seat, so that teams are hired and walk.
 */
import { describe, expect, it } from "vitest";
import { takeBaselineTurn } from "../ai/map/takeTurn";
import { MAP_CAREER } from "../config";
import { mapChangeBetween } from "../scene/mapChange";
import { mapSceneFor } from "../scene/mapScene";
import type { MapChange, MapScene } from "../world/types/map";
import { mainThreadRunner } from "./mapRivals";
import { memorySaveStore } from "./mapSave";
import { createMapStore } from "./mapStore";
import { PLAYER_ID } from "./player";

const YEARS = 7;
const SEED = 3;

interface Played {
  readonly state: unknown;
  readonly log: unknown;
  readonly actions: unknown;
  readonly beats: readonly unknown[];
  readonly save: unknown;
  /** The rivals' moves a change was built for, and of those the ones that gave one. */
  readonly built: number;
  readonly changed: number;
  /** Every move's change, with the player's fog as that move left it and the walks the move made. */
  readonly seen: readonly { readonly change: MapChange | null; readonly fog: Uint8Array; readonly walks: readonly { from: number; to: number }[] }[];
}

const playYears = async (withMotion: boolean): Promise<Played> => {
  const saves = memorySaveStore();
  const store = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
  store.getState().start("Check Co", SEED);
  store.getState().chooseHome(store.getState().choice?.candidates[0] as number);
  let built = 0;
  let changed = 0;
  const beats: unknown[] = [];
  const seen: Played["seen"][number][] = [];

  for (let year = 0; year < YEARS && !store.getState().over; year++) {
    const { state, seed, career } = store.getState();
    if (state === null || seed === null) throw new Error("no career in play");
    for (const action of takeBaselineTurn(state, PLAYER_ID, seed, MAP_CAREER).actions) {
      if (action.kind === "endTurn") continue;
      if (action.kind === "settings") {
        const { allocation, marketing, price, layoffs, hireLimit } = action;
        store.getState().setDraft({ allocation, marketing, price, layoffs, hireLimit });
      } else {
        store.getState().act(action);
      }
    }
    // What the screen does: the scene before the rivals move, then one change for each move as it comes in.
    const sceneOf = (board: typeof state): MapScene => mapSceneFor({ state: board, seed, career });
    let before = sceneOf(store.getState().state ?? state);
    let taken = 0;
    const stop = !withMotion
      ? () => undefined
      : store.subscribe((game) => {
          for (; taken < game.beats.length; taken++) {
            const beat = game.beats[taken];
            const after = sceneOf(beat.state);
            built += 1;
            const change = mapChangeBetween(before, after, beat);
            if (change !== null) changed += 1;
            seen.push({
              change,
              fog: beat.state.map.fog[PLAYER_ID] as Uint8Array,
              walks: beat.events.filter((event) => event.kind === "unitMoved").map((event) => ({ from: event.from as number, to: event.to as number })),
            });
            before = after;
          }
        });
    await store.getState().playYear();
    stop();
    expect(store.getState().failure).toBeNull();
    beats.push(store.getState().beats.map((beat) => ({ company: beat.companyId, events: beat.events })));
    store.getState().closeReport();
  }
  await store.getState().saved();
  const end = store.getState();
  return { state: end.state, log: end.lastLog, actions: end.actions, beats, save: saves.peek(), built, changed, seen };
};

describe("rival motion leaves the rules' state alone", () => {
  it("a career played with the changes built and played without: the same states, record, moves and save", async () => {
    const off = await playYears(false);
    const on = await playYears(true);
    // The screen was shown every rival's move, and some of them moved something.
    expect(on.built).toBeGreaterThanOrEqual(YEARS * 2);
    expect(on.changed).toBeGreaterThan(0);
    expect(off.built).toBe(0);
    expect(on.state).toEqual(off.state);
    expect(on.log).toEqual(off.log);
    expect(on.actions).toEqual(off.actions);
    expect(on.beats).toEqual(off.beats);
    expect(on.save).toEqual(off.save);
  }, 120_000);

  it("over a played career every glide has both ends in the player's view and every pulse is in a city it has seen", async () => {
    const { seen } = await playYears(true);
    let glides = 0;
    let pulses = 0;
    let hidden = 0;
    for (const { change, fog, walks } of seen) {
      for (const { from, to } of walks) if (fog[from] !== 2 || fog[to] !== 2) hidden += 1;
      for (const glide of change?.glides ?? []) {
        glides += 1;
        expect([fog[glide.from], fog[glide.to]]).toEqual([2, 2]);
      }
      for (const pulse of change?.pulses ?? []) {
        pulses += 1;
        expect(fog[pulse.tile]).toBeGreaterThan(0);
      }
    }
    // The gate was in play: walks with an end out of view were made, and some glides and pulses were given.
    expect(hidden).toBeGreaterThan(0);
    expect(glides + pulses).toBeGreaterThan(0);
  }, 120_000);
});
