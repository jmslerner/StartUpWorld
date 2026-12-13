/**
 * The pieces of a rival's move together, in node: a career played through the store with the baseline's plan in the
 * player's seat, and for each rival's move what the screen does with it: its scene, the change from the scene before
 * (changeForBeat), and the map system shown both. Whatever the changes name, every motion plays out in a few frames and
 * ends as a fresh drawing of the scene, byte for byte; no frame draws a rival's van where the player cannot see.
 */
import { describe, expect, it } from "vitest";
import { takeBaselineTurn } from "../../ai/map/takeTurn";
import { MAP_CAREER } from "../../config";
import { mapSceneFor } from "../../scene/mapScene";
import { mainThreadRunner } from "../../state/mapRivals";
import { memorySaveStore } from "../../state/mapSave";
import { createMapStore } from "../../state/mapStore";
import { PLAYER_ID } from "../../state/player";
import { HexMapSystem } from "../../world/map/HexMapSystem";
import { mapLayout, tileAtPoint } from "../../world/map/mapLayout";
import { MOTION_SECONDS } from "../../world/map/mapMotion";
import { drawingOf, vanPoints } from "../../world/map/motionKit";
import type { MapScene } from "../../world/types/map";
import { changeForBeat } from "./beatChange";

const YEARS = 8;
const SEED = 3;

describe("a played career's rival moves, on the map system", () => {
  it("each one plays in half a second at most, stays on tiles in view, and ends as the scene drawn at rest", async () => {
    const store = createMapStore({ saves: memorySaveStore(), rivals: mainThreadRunner(), flag: null });
    store.getState().start("Check Co", SEED);
    store.getState().chooseHome(store.getState().choice?.candidates[0] as number);
    const map = new HexMapSystem();
    let played = 0;
    let glides = 0;
    let comings = 0;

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
      const sceneOf = (board: typeof state): MapScene => mapSceneFor({ state: board, seed, career });
      // The year as the player ended it is on show first, drawn as it stands.
      let before = sceneOf(state);
      map.show(before);
      let shown = 0;
      const stop = store.subscribe((game) => {
        for (; shown < game.beats.length; shown++) {
          const beat = game.beats[shown];
          const after = sceneOf(beat.state);
          const change = changeForBeat({ pace: { mode: "paced" }, visible: shown + 1, last: shown, before, after, beats: game.beats });
          const layout = mapLayout(after.width, after.height);
          map.show(after, change);
          if (change !== undefined) glides += change.glides.length;
          // Frame by frame, as the loop would: the motion ends within half a second, and no van of a rival is drawn off the view.
          let seconds = 0;
          while (map.busy() && seconds < 2) {
            for (const point of vanPoints(map)) {
              const tile = tileAtPoint(layout, point);
              const mine = before.units.some((mark) => mark.seat === PLAYER_ID && mark.tile === tile) || after.units.some((mark) => mark.seat === PLAYER_ID && mark.tile === tile);
              // Under any van, the tile is in view, or it is one of the player's own, which are shown wherever they stand.
              expect(after.fog[tile] === 2 || before.fog[tile] === 2 || mine).toBe(true);
            }
            map.update(1 / 60, seconds);
            seconds += 1 / 60;
          }
          expect(map.busy()).toBe(false);
          expect(seconds).toBeLessThanOrEqual(MOTION_SECONDS + 1 / 60 + 1e-9);
          if (seconds > 0) comings += 1;
          const fresh = new HexMapSystem();
          fresh.show(after);
          expect(drawingOf(map)).toEqual(drawingOf(fresh));
          fresh.dispose();
          before = after;
          played += 1;
        }
      });
      await store.getState().playYear();
      stop();
      expect(store.getState().failure).toBeNull();
      store.getState().closeReport();
    }
    map.dispose();
    // Every rival's move was shown, and some of them moved something.
    expect(played).toBeGreaterThanOrEqual(YEARS * 2);
    expect(glides + comings).toBeGreaterThan(0);
  }, 120_000);
});
