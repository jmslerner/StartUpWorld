/**
 * Which change the map is given with a scene of the rivals' moves on show, and the holder that hands it over once.
 *
 * The map is told what moved only when the scene it is given is the very next one of the same year: the screen's paced
 * play, one more move on show each time, with the map showing the move before it. Skip and reduced motion show moves
 * at once and pace nothing; a resume starts a screen in the middle of the year with no scene before; a new career or
 * map is another run. In each the map draws the scene as it stands, and so ends whatever was moving.
 */
import { mapChangeBetween } from "../../scene/mapChange";
import type { RivalBeat } from "../../state/mapStore";
import type { MapChange, MapScene } from "../../world/types/map";
import type { BeatPace } from "./rivalBeats";

export interface BeatChangeInput {
  /** How the rivals' moves are on show; null while none are. */
  readonly pace: Pick<BeatPace, "mode"> | null;
  /** How many of the moves are on show now with `after`: 0 is the board before the first. */
  readonly visible: number;
  /** How many were on show with the scene the map holds; null when that scene was none of this year's moves. */
  readonly last: number | null;
  /** The scene the map shows now, or null before any. */
  readonly before: MapScene | null;
  /** The scene of the move on show. */
  readonly after: MapScene;
  /** The moves so far, in order. */
  readonly beats: readonly Pick<RivalBeat, "companyId" | "events">[];
}

/** What moved from `before` to `after` by the move now on show; undefined when the map is to draw `after` as it stands. */
export const changeForBeat = ({ pace, visible, last, before, after, beats }: BeatChangeInput): MapChange | undefined => {
  if (pace === null || pace.mode !== "paced" || before === null || before === after) return undefined;
  // This move is the one right after the one the map shows.
  if (visible < 1 || last !== visible - 1) return undefined;
  const beat = beats[visible - 1];
  return beat === undefined ? undefined : (mapChangeBetween(before, after, beat) ?? undefined);
};

/** A value held for whoever draws the scene it came with: taken once, and gone, so it is never played twice. */
export const oneShot = <T>(): { put(value: T | undefined): void; take(): T | undefined } => {
  let held: T | undefined;
  return {
    put: (value) => {
      held = value;
    },
    take: () => {
      const value = held;
      held = undefined;
      return value;
    },
  };
};
