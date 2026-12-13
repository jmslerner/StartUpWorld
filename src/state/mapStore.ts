// The map career's state: the career in progress, the plan being edited and the year's report. The rules live in
// src/map; this file moves the career along, keeps it saved and records it. An order is taken as soon as it is given;
// End plays the player's settings and then each rival in turn, one request each, saving after every one, so a reload
// in the middle of the rivals' turns resumes at the next mover and ends the year as an unbroken one does.
//
// One career is in play at a time. `career` is its identity: a new number per start and per resume, and every reply
// that comes after an await is dropped when the number has moved on (leaving, abandoning, starting again).

import { createStore, type StoreApi } from "zustand/vanilla";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER, type MapCareerConfig } from "../config";
import { CAREER_PITCHES } from "../engine/cast";
import type { CompanyId, GameSetup, Plan } from "../engine/types";
import { actionBlocker, applyAction, createMapCareer, endYear, homePreview, startYear } from "../map";
import type { HomeChoice, MapAction, MapCareerState, MapEvent, MapYearLog } from "../map";
import type { CareerRecord } from "./careerRecord";
import type { StorageLike } from "./gameStore";
import { draftFor, refitDraft, settingsOf } from "./mapDraft";
import { mapMilestonesOf } from "./mapMilestones";
import type { RivalRunner } from "./mapRivals";
import { MAP_FORGET_KEY, MAP_PLAYING_KEY, MAP_SAVE_VERSION, createMapSaver, parseMapSave } from "./mapSave";
import type { MapSave, MapSaveStore } from "./mapSave";
import { PLAYER_ID } from "./player";

export type MapPhase = "off" | "choosing" | "planning" | "rivals";

export interface RivalBeat {
  readonly companyId: CompanyId;
  readonly actions: readonly MapAction[];
  readonly events: readonly MapEvent[];
  /** The board after this rival's move. */
  readonly state: MapCareerState;
}

export interface MapGame {
  readonly phase: MapPhase;
  /** This career's identity: a new number per start and per resume. */
  readonly career: number;
  readonly seed: number | null;
  readonly setup: GameSetup | null;
  /** While choosing. */
  readonly choice: HomeChoice | null;
  /** While choosing, the preview. */
  readonly state: MapCareerState | null;
  readonly home: number | null;
  readonly actions: MapSave["actions"];
  readonly draft: Plan | null;
  readonly lastLog: MapYearLog | null;
  readonly reportOpen: boolean;
  /** This year's rivals, in the order they moved; after a resume in the middle of the year, only those that moved after the reload. */
  readonly beats: readonly RivalBeat[];
  readonly milestones: CareerRecord;
  /** The player is out for good, or the career has ended. */
  readonly over: boolean;
  /** A save failed: the game goes on, unsaved. */
  readonly unsaved: boolean;
  /** What went wrong in a rule, if anything did. The app shows its crash screen for it. */
  readonly failure: Error | null;
  start(name: string, seed: number): void;
  chooseHome(cityId: number): void;
  /** Take an order now. null when taken; else the rules' reason, and nothing changes. */
  act(action: MapAction): string | null;
  setDraft(patch: Partial<Plan>): void;
  /** End: the settings and endTurn, each rival in turn, the year's end, the next year opened, the report open. */
  playYear(): Promise<void>;
  /** Load the save and play on, finishing a year the rivals were in the middle of. false: no save it can play. */
  resume(): Promise<boolean>;
  closeReport(): void;
  /** Show last year's report again. */
  openReport(): void;
  saved(): Promise<void>;
  /** The save kept, the flag cleared, phase "off". */
  leave(): Promise<void>;
  /** The save removed, the flag cleared, phase "off". While choosing, as leave: the save on disk is an earlier career's. */
  abandon(): Promise<void>;
}

export interface MapStoreDeps {
  readonly saves: MapSaveStore | null;
  readonly rivals: RivalRunner;
  readonly flag: Pick<StorageLike, "setItem" | "removeItem"> | null;
  readonly config?: MapCareerConfig;
}

/** No career in play. */
const NO_CAREER = {
  phase: "off",
  seed: null,
  setup: null,
  choice: null,
  state: null,
  home: null,
  actions: [],
  draft: null,
  lastLog: null,
  reportOpen: false,
  beats: [],
  milestones: [],
  over: false,
  failure: null,
} as const;

const isOver = (state: MapCareerState): boolean => state.outcome !== null || state.companies[PLAYER_ID]?.out !== null;

/** A year with nothing recorded yet: one empty list per company. */
const emptyYear = (state: MapCareerState): readonly (readonly MapAction[])[] => state.companies.map(() => []);

/** The record with `added` appended to the open year's list for one company. */
const recorded = (actions: MapSave["actions"], id: CompanyId, added: readonly MapAction[]): MapSave["actions"] =>
  actions.map((year, index) => (index === actions.length - 1 ? year.map((list, company) => (company === id ? [...list, ...added] : list)) : year));

export const createMapStore = ({ saves, rivals, flag, config = MAP_CAREER }: MapStoreDeps): StoreApi<MapGame> =>
  createStore<MapGame>()((set, get) => {
    // With no IndexedDB the career is played unsaved from the start.
    const saver = saves === null ? null : createMapSaver(saves, () => set({ unsaved: true }));

    const setFlag = (): void => {
      try {
        flag?.setItem(MAP_PLAYING_KEY, "1");
      } catch {
        // Storage is blocked: a reload will land on the first screen.
      }
    };
    const clearFlag = (): void => {
      try {
        flag?.removeItem(MAP_PLAYING_KEY);
      } catch {
        // Storage is blocked: there is nothing more to do.
      }
    };
    /** A new career's save replaces the one the crash screen marked: the mark, left by a remove that failed, must not delete it on the next load. */
    const clearForgetMark = (): void => {
      try {
        flag?.removeItem(MAP_FORGET_KEY);
      } catch {
        // Storage is blocked: there is nothing more to do.
      }
    };
    const fail = (error: unknown): void => set({ failure: error instanceof Error ? error : new Error(String(error)) });

    /** Queue the career as it stands. */
    const persist = (): void => {
      const { phase, setup, seed, home, actions, state, draft, lastLog, reportOpen, milestones } = get();
      if ((phase !== "planning" && phase !== "rivals") || setup === null || seed === null || home === null || state === null || draft === null) return;
      saver?.save({ version: MAP_SAVE_VERSION, setup, seed, home, actions, state, draft, lastLog, reportOpen, milestones });
    };

    /**
     * Play on from where the year stands: each rival still to move, one request each, saved after every one; then the
     * year's end, and the next year opened unless the career is over. Used by End and by a resume alike. Every reply
     * is dropped when the career is no longer the one that asked.
     */
    const finishYear = async (career: number): Promise<void> => {
      set({ phase: "rivals" });
      try {
        for (;;) {
          const { state, seed } = get();
          if (state === null || seed === null) return;
          const mover = state.map.turnOrder[state.map.mover];
          if (mover === undefined || mover === PLAYER_ID) break;
          const turn = await rivals.play(state, mover, seed);
          if (get().career !== career) return;
          const { actions, beats } = get();
          set({
            state: turn.state,
            actions: recorded(actions, mover, turn.actions),
            beats: [...beats, { companyId: mover, actions: turn.actions, events: turn.events, state: turn.state }],
          });
          persist();
        }
        const { state: before, seed, milestones, actions, draft } = get();
        if (before === null || seed === null) return;
        const { state: after, log } = endYear(before, seed, config);
        const over = isOver(after);
        const next = over ? after : startYear(after, seed, config).state;
        set({
          state: next,
          actions: over ? actions : [...actions, emptyYear(next)],
          // A career that is over keeps the plan it had: there is no year left to plan.
          draft: over ? draft : draftFor(next, config),
          milestones: [...milestones, ...mapMilestonesOf(before, log, after)],
          over,
          lastLog: log,
          reportOpen: true,
          phase: "planning",
        });
        persist();
      } catch (error) {
        if (get().career === career) fail(error);
      }
    };

    /** The state that plays a save. */
    const playing = (save: MapSave) => ({
      ...NO_CAREER,
      seed: save.seed,
      setup: save.setup,
      state: save.state,
      home: save.home,
      actions: save.actions,
      draft: save.draft,
      lastLog: save.lastLog,
      reportOpen: save.reportOpen,
      milestones: save.milestones,
      over: isOver(save.state),
      unsaved: saves === null,
    });

    /** Everything cleared, late replies dropped; what was queued to save still goes out. */
    const clear = (): void => set({ ...NO_CAREER, unsaved: saves === null, career: get().career + 1 });

    return {
      ...NO_CAREER,
      career: 0,
      unsaved: saves === null,

      start: (name, seed) => {
        try {
          const setup = newGameSetup(seed, name, "human", CAREER_PITCHES);
          const { state, choice } = homePreview(setup, seed, config);
          set({ ...NO_CAREER, phase: "choosing", career: get().career + 1, seed, setup, choice, state, unsaved: saves === null });
        } catch (error) {
          fail(error);
        }
      },

      chooseHome: (cityId) => {
        const { phase, setup, seed } = get();
        if (phase !== "choosing" || setup === null || seed === null) return;
        try {
          const state = startYear(createMapCareer(setup, seed, config, cityId), seed, config).state;
          set({ phase: "planning", choice: null, state, home: cityId, actions: [emptyYear(state)], draft: draftFor(state, config) });
        } catch (error) {
          fail(error);
          return;
        }
        persist();
        setFlag();
        clearForgetMark();
        rivals.warm();
      },

      act: (action) => {
        const { phase, state, seed, draft, actions } = get();
        if (phase !== "planning" || state === null || seed === null || draft === null) return "There is no year to give orders in.";
        if (action.kind === "settings" || action.kind === "endTurn") return "Use End to end the year.";
        const reason = actionBlocker(state, PLAYER_ID, action, config);
        if (reason !== null) return reason;
        try {
          const next = applyAction(state, PLAYER_ID, action, seed, config).state;
          set({ state: next, actions: recorded(actions, PLAYER_ID, [action]), draft: refitDraft(draft, next, config) });
        } catch (error) {
          fail(error);
          return null;
        }
        persist();
        return null;
      },

      setDraft: (patch) => {
        const { phase, draft } = get();
        if (phase !== "planning" || draft === null) return;
        set({ draft: { ...draft, ...patch } });
        persist();
      },

      playYear: async () => {
        const { phase, state, seed, draft, actions, career, over } = get();
        if (phase !== "planning" || state === null || seed === null || draft === null || over) return;
        const player: MapAction[] = [settingsOf(draft), { kind: "endTurn" }];
        try {
          const next = player.reduce((now, action) => applyAction(now, PLAYER_ID, action, seed, config).state, state);
          set({ state: next, actions: recorded(actions, PLAYER_ID, player), beats: [], phase: "rivals" });
        } catch (error) {
          fail(error);
          return;
        }
        persist();
        await finishYear(career);
      },

      resume: async () => {
        const asked = get().career;
        let save: MapSave | null = null;
        try {
          save = saves === null ? null : parseMapSave(await saves.read(), config);
        } catch {
          save = null;
        }
        // The player left, abandoned or started again while the save was being read: this reply is late.
        if (get().career !== asked) return false;
        if (save === null) {
          clearFlag();
          set({ phase: "off" });
          return false;
        }
        rivals.warm();
        const career = asked + 1;
        // The year is open with a rival to move, or every mover is done: the rest of it is played here.
        const mover = save.state.map.turnOrder[save.state.map.mover];
        const midYear = save.state.map.open && mover !== PLAYER_ID;
        set({ ...playing(save), career, phase: midYear ? "rivals" : "planning" });
        setFlag();
        if (midYear) await finishYear(career);
        return true;
      },

      closeReport: () => {
        set({ reportOpen: false });
        persist();
      },

      openReport: () => {
        if (get().lastLog === null) return;
        set({ reportOpen: true });
        persist();
      },

      saved: () => (saver === null ? Promise.resolve() : saver.saved()),

      leave: async () => {
        clear();
        const left = get().career;
        await saver?.saved();
        // A career started meanwhile has set the flag for itself.
        if (get().career === left) clearFlag();
      },

      abandon: async () => {
        // While choosing, nothing of this career is saved yet: the save on disk is an earlier career's, and stays.
        if (get().phase === "choosing") {
          await get().leave();
          return;
        }
        clear();
        const left = get().career;
        try {
          await saver?.remove();
        } catch {
          // The save could not be removed: the first screen will meet it again and refuse or offer it.
        }
        if (get().career === left) clearFlag();
      },
    };
  });
