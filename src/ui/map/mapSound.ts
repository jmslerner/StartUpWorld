/**
 * Sound in the map career: the Classic career's sounds (src/audio, its mute and volume), played for what happens on the
 * map. Two layers.
 *
 * What to play is pure, and tested without a speaker: the cue each of the player's own orders earns (read from the
 * events the rules wrote into its year book, so any caller of the store's `act` is covered), the cue of a rival's move
 * (made of the events its line tells and nothing else, so a sound never says what the words withhold), the sound a year
 * earns as its report opens, and the ending's. All of them are tables in this file, so a cue is a data change.
 *
 * The player is thin: it watches the store read-only, holds the year's cue until its report is up, and asks for each
 * cue through `play`. It never writes the rules' state and never throws into the store: a zustand listener runs inside
 * `set`, and a throw there is the crash screen. A career that changes (a start, a resume, leaving) is not a transition:
 * nothing is replayed for what was already shown, and a muted game is not asked for anything at all.
 */
import type { StoreApi } from "zustand/vanilla";
import { getAudioEngine } from "../../audio/engine";
import type { PlayOptions, SoundName } from "../../audio/sounds";
import { MAP_CAREER } from "../../config";
import type { RulesConfig } from "../../engine/types";
import type { MapCareerState, MapEvent } from "../../map";
import type { CareerRecord } from "../../state/careerRecord";
import type { MapGame, RivalBeat } from "../../state/mapStore";
import { PLAYER_ID } from "../../state/player";
import type { MapWorldHandle } from "../../world/types/map";
import { careerEndView } from "../careerEnd";
import { playCareerSound, YEAR_SOUNDS, yearSoundFor } from "../careerSound";
import { GAME_END_SOUNDS } from "../sound";
import { inPlayersView, toldEvents } from "./rivalBeats";

/** A sound to ask the engine for, and how. */
export interface MapCue {
  readonly sound: SoundName;
  readonly options?: PlayOptions;
}

/** Where a tile sounds across the stereo field, -1 to 1, or null where it is not drawn. */
export type PanOf = (tile: number) => number | null;

/** The office world's spread of sounds across the stereo field (WorldSound's SOUND_PAN_SPREAD): the canvas is a window, not the stage. */
export const PAN_SPREAD = 0.6;
/** How loud a rival's move is beside the player's own acts, as the extra gain asked of the engine. */
export const RIVAL_GAIN = 0.6;

/** The cues that belong to no event: a refusal, End, a home chosen. */
export const FIXED_CUES = {
  refused: { sound: "ui-denied" },
  endPressed: { sound: "tick" },
  homeChosen: { sound: "setup-complete" },
} as const satisfies Readonly<Record<string, MapCue>>;

/** The player's own orders, by the event the rules write for each: the sound it is. */
const OWN_SOUNDS: Readonly<Partial<Record<string, SoundName>>> = {
  unitHired: "hire-arrival",
  unitMoved: "footsteps",
  unitDisbanded: "departure",
  officeOpened: "door-open",
  officeClosed: "door-close",
  campaign: "coins-out",
  scouted: "bubble-pop",
  raised: "raise-ok",
  listed: "cash-in",
  poachWon: "positive-small",
  poachLost: "negative-small",
  buyoutWon: "pitch-ok",
  buyoutLost: "pitch-fail",
};

/**
 * What a rival's move tells, by the event the rules write for it: the sound, and its rank (lowest is most important).
 * Only an event the player's line tells is heard (see `toldEvents`); one beat plays the one cue of its highest rank.
 */
const RIVAL_SOUNDS: Readonly<Partial<Record<string, { readonly sound: SoundName; readonly rank: number }>>> = {
  buyoutWon: { sound: "pitch-ok", rank: 0 },
  buyoutLost: { sound: "pitch-fail", rank: 1 },
  listed: { sound: "crowd-cheer", rank: 2 },
  raised: { sound: "raise-ok", rank: 3 },
  poachWon: { sound: "departure", rank: 4 },
  poachLost: { sound: "neutral", rank: 5 },
  officeOpened: { sound: "door-open", rank: 6 },
  officeClosed: { sound: "door-close", rank: 6 },
  unitHired: { sound: "hire-arrival", rank: 7 },
  unitMoved: { sound: "footsteps", rank: 8 },
  campaign: { sound: "phone-ring", rank: 9 },
};

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const numberOf = (value: unknown, fallback: number): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);

/** The footsteps of a walk that cost `moves`: a step for each, one to six. */
const stepsOf = (event: MapEvent): number => clamp(Math.round(numberOf(event.moves, 1)), 1, 6);
/** A raise's coins, by its size against the biggest on offer. */
const intensityOf = (event: MapEvent): number => clamp(numberOf(event.percent, 0) / 30, 0, 1);

/** The cue of one of the player's own events, or null for an event that has no sound (the plan's settings, the end of the move). */
const ownCue = (event: MapEvent, pan: PanOf | undefined): MapCue | null => {
  const sound = OWN_SOUNDS[event.kind];
  if (sound === undefined) return null;
  if (event.kind === "raised") return { sound, options: { intensity: intensityOf(event) } };
  if (event.kind !== "unitMoved") return { sound };
  // A walk is one set of footsteps, panned from where it began to where it ended; with no world, not panned.
  const steps = stepsOf(event);
  const from = pan !== undefined && typeof event.from === "number" ? pan(event.from) : null;
  const to = pan !== undefined && typeof event.to === "number" ? pan(event.to) : null;
  return { sound, options: from !== null && to !== null ? { steps, approach: 0, pan: from, panTo: to } : { steps, approach: 0 } };
};

type OrderView = Pick<MapGame, "career" | "phase" | "state">;

/**
 * The cues the player's own orders earned between two states of the store: its year book's events that are new, in the
 * order the rules wrote them. None across a career, a year or a phase, and none for a book that did not grow.
 */
export const orderCues = (prev: OrderView, next: OrderView, pan?: PanOf): readonly MapCue[] => {
  if (prev.career !== next.career || prev.phase !== "planning" || next.phase !== "planning") return [];
  if (prev.state === null || next.state === null || prev.state.turn !== next.state.turn) return [];
  const was = prev.state.map.books[PLAYER_ID]?.events;
  const now = next.state.map.books[PLAYER_ID]?.events;
  if (was === undefined || now === undefined || now.length <= was.length) return [];
  return now.slice(was.length).flatMap((event): MapCue[] => {
    const cue = ownCue(event, pan);
    return cue === null ? [] : [cue];
  });
};

interface Ranked {
  readonly rank: number;
  readonly cue: MapCue;
}

/** The cue of one told event of a rival's move, quieter than the player's own. */
const rivalCue = (event: MapEvent, sound: SoundName): MapCue => {
  if (event.kind === "raised") return { sound, options: { intensity: intensityOf(event), gain: RIVAL_GAIN } };
  if (event.kind === "unitMoved") return { sound, options: { steps: stepsOf(event), approach: 0, gain: RIVAL_GAIN } };
  return { sound, options: { gain: RIVAL_GAIN } };
};

/** The most important cue a rival's move tells, with its rank; null where the lines tell nothing to hear. */
const rankedCue = (beat: RivalBeat): Ranked | null => {
  let best: Ranked | null = null;
  for (const { event } of toldEvents(beat)) {
    const own = RIVAL_SOUNDS[event.kind];
    if (own === undefined || (best !== null && best.rank <= own.rank)) continue;
    // A walk is heard only when its whole way was under the player's eyes: footsteps from out of view would say where it came from.
    if (event.kind === "unitMoved" && !(typeof event.from === "number" && inPlayersView(beat.state, event.from))) continue;
    best = { rank: own.rank, cue: rivalCue(event, own.sound) };
  }
  return best;
};

/** The one cue of a rival's move, made of what its line tells and no more; null when there is nothing to hear. */
export const beatCue = (beat: RivalBeat): MapCue | null => rankedCue(beat)?.cue ?? null;

/**
 * The one cue of the rivals' moves `from` up to `to` (the strip's count before and after): the strongest of them, the
 * earliest on a tie. A jump over several moves (Skip, reduced motion) is a single cue, never a burst.
 */
export const shownCue = (beats: readonly RivalBeat[], from: number, to: number): MapCue | null => {
  let best: Ranked | null = null;
  for (let index = Math.max(0, from); index < Math.min(to, beats.length); index++) {
    const beat = beats[index];
    const ranked = beat === undefined ? null : rankedCue(beat);
    if (ranked !== null && (best === null || ranked.rank < best.rank)) best = ranked;
  }
  return best?.cue ?? null;
};

type CloseView = Pick<MapGame, "career" | "phase" | "state" | "lastLog" | "milestones" | "over">;

/**
 * The cue of the year that closed between two states of the store (the rivals' moves ended, the report new): the
 * Classic career's pick from the milestones the year added, except that a rival the player bought sounds as bought.
 * Null for anything but such a close, for a quiet year and for a career that is over.
 */
export const yearCue = (prev: CloseView, next: CloseView, config: RulesConfig = MAP_CAREER): MapCue | null => {
  if (prev.career !== next.career || prev.phase !== "rivals" || next.phase !== "planning") return null;
  if (prev.state === null || next.state === null || next.lastLog === null || next.lastLog === prev.lastLog) return null;
  const sound = yearSoundFor({
    config,
    before: { turn: prev.state.turn, record: prev.milestones },
    after: { turn: next.state.turn, record: next.milestones, over: next.over },
  });
  if (sound === null) return null;
  const bought = next.milestones.slice(prev.milestones.length).some((milestone) => milestone.kind === "rivalOut" && milestone.buyer === "you");
  return { sound: sound === YEAR_SOUNDS.rivalOut && bought ? "asset-acquired" : sound };
};

/** The ending's sound, by how the career ended; null while it goes on. */
export const endCue = (state: MapCareerState | null, record: CareerRecord, config: RulesConfig = MAP_CAREER): MapCue | null => {
  const view = state === null ? null : careerEndView(state, record, config);
  return view === null ? null : { sound: GAME_END_SOUNDS[view.sound] };
};

/**
 * Where a tile sounds, from where the world draws it across the canvas. `handle` and `width` are read each time, so a
 * world that comes and goes (a reloaded 3D view) is always the live one; null with no world, no width, or a tile the
 * world does not draw.
 */
export const mapPan =
  (handle: () => Pick<MapWorldHandle, "project"> | null, width: () => number): PanOf =>
  (tile) => {
    try {
      const at = handle()?.project({ kind: "tile", tile });
      const across = width();
      if (at === null || at === undefined || !(across > 0) || !Number.isFinite(at.x)) return null;
      return clamp((at.x / across) * 2 - 1, -1, 1) * PAN_SPREAD;
    } catch {
      return null;
    }
  };

export interface MapSoundDeps {
  readonly store: StoreApi<MapGame>;
  /** What asks the engine for a sound; the Classic career's, which keeps the names asked for. */
  readonly play?: (name: SoundName, options?: PlayOptions) => void;
  /** Whether nothing may sound: the shared engine's mute. A silenced game is not asked for anything. */
  readonly silenced?: () => boolean;
  readonly config?: RulesConfig;
}

export interface MapSound {
  /**
   * Hear the store from now on, read-only; the function returned stops it. `pan` says where a tile sounds in the stereo
   * field, read as each cue is made; with none, no cue is panned.
   */
  watch(pan?: PanOf): () => void;
  /** Give the rules' answer to an order its reason: a refusal is heard, and the reason handed back as it came. */
  answer(reason: string | null): string | null;
  /** The rivals' moves `from` to `to` have come on show: the one cue of them. */
  shown(beats: readonly RivalBeat[], from: number, to: number): void;
  /** The year's report is up: the cue its close earned, once. */
  reportOpened(): void;
  /** The report is closed: the ending, if it was the one that revealed it, once for the career. */
  reportClosed(): void;
}

export const createMapSound = ({
  store,
  play = playCareerSound,
  silenced = () => getAudioEngine().settings.isSilenced(),
  config = MAP_CAREER,
}: MapSoundDeps): MapSound => {
  /** The year's cue, held from its close until its report opens. */
  let pending: MapCue | null = null;
  /** The ending has sounded for this career. */
  let ended = false;

  /** A sound is a garnish: whatever goes wrong with one stays here, and a muted game is not asked. */
  const emit = (cue: MapCue | null): void => {
    if (cue === null) return;
    try {
      if (!silenced()) play(cue.sound, cue.options);
    } catch {
      // Nothing to do: the game goes on in silence.
    }
  };
  /** A pan that throws is no pan: the walk is heard, not placed. */
  const safe = (pan: PanOf | undefined): PanOf | undefined =>
    pan === undefined
      ? undefined
      : (tile) => {
          try {
            return pan(tile);
          } catch {
            return null;
          }
        };

  const changed = (next: MapGame, prev: MapGame, pan: PanOf | undefined): void => {
    // Another career (a start, a resume, leaving): nothing of what it holds is new.
    if (next.career !== prev.career) {
      pending = null;
      ended = false;
      return;
    }
    if (next.state === prev.state && next.phase === prev.phase && next.lastLog === prev.lastLog) return;
    if (prev.phase === "choosing" && next.phase === "planning") emit(FIXED_CUES.homeChosen);
    if (prev.phase === "planning" && next.phase === "rivals") emit(FIXED_CUES.endPressed);
    for (const cue of orderCues(prev, next, pan)) emit(cue);
    // The year closed: its cue is held for the report, replacing one that was never played.
    if (prev.phase === "rivals" && next.phase === "planning" && next.lastLog !== prev.lastLog) pending = yearCue(prev, next, config);
  };

  return {
    watch: (pan) => {
      const placed = safe(pan);
      return store.subscribe((next, prev) => {
        try {
          changed(next, prev, placed);
        } catch {
          // A listener that throws would take the store's `set` down with it, and the crash screen with that.
        }
      });
    },
    answer: (reason) => {
      if (reason !== null) emit(FIXED_CUES.refused);
      return reason;
    },
    shown: (beats, from, to) => {
      try {
        emit(shownCue(beats, from, to));
      } catch {
        // As above.
      }
    },
    reportOpened: () => {
      const cue = pending;
      pending = null;
      emit(cue);
    },
    reportClosed: () => {
      try {
        const { over, state, milestones } = store.getState();
        if (!over || ended) return;
        const cue = endCue(state, milestones, config);
        if (cue === null) return;
        ended = true;
        emit(cue);
      } catch {
        // As above.
      }
    },
  };
};
