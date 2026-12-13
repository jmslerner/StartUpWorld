/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore, type StoreApi } from "zustand/vanilla";
import { setSharedAudioEngine, type AudioEngine } from "../../audio/engine";
import type { PlayOptions, SoundName } from "../../audio/sounds";
import { makeHarness, type Harness } from "../../audio/testing/fakeAudio";
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import type { CompanyId } from "../../engine/types";
import { actionBlocker, reachable, unitOf, walkCost } from "../../map";
import type { MapAction, MapCareerState, MapUnit } from "../../map";
import { MAP_TEST, withMap, withMapCompany } from "../../map/testKit";
import { mainThreadRunner } from "../../state/mapRivals";
import { memorySaveStore } from "../../state/mapSave";
import { createMapStore } from "../../state/mapStore";
import type { MapGame } from "../../state/mapStore";
import { playCareerSound, soundsHeard, yearSoundFor } from "../careerSound";
import { createMapSound, FIXED_CUES } from "./mapSound";
import type { MapCue } from "./mapSound";
import { board } from "./testBoard";

type Store = StoreApi<MapGame>;

const game = (store: Store): MapGame => store.getState();
const open = (store: Store): MapCareerState => game(store).state as MapCareerState;

/** The sounds the player asked for, and a `play` that records them. */
const spy = () => {
  const calls: { readonly name: SoundName; readonly options: PlayOptions | undefined }[] = [];
  return {
    calls,
    play: (name: SoundName, options?: PlayOptions): void => {
      calls.push({ name, options });
    },
    names: (): SoundName[] => calls.map((call) => call.name),
  };
};

const throwing = (): void => {
  throw new Error("the speakers are on fire");
};

const fresh = (config: MapCareerConfig = MAP_CAREER): Store => createMapStore({ saves: memorySaveStore(), rivals: mainThreadRunner(config), flag: null, config });

/** "Check Co" on seed 1, its first offered city chosen. */
const chosen = (store: Store): Store => {
  store.getState().start("Check Co", 1);
  store.getState().chooseHome(game(store).choice?.candidates[0] as number);
  return store;
};

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const bid = (targetId: CompanyId): MapAction => ({ kind: "buyout", targetId });

describe("the map career's sound, through the store", () => {
  it("each of the player's orders sounds once, as the rules take it: a home, a hire, a walk, and nothing for the plan's own edits", () => {
    const store = fresh();
    const heard = spy();
    const sound = createMapSound({ store, play: heard.play, silenced: () => false });
    sound.watch((tile) => (tile % 2 === 0 ? -0.2 : 0.2));
    store.getState().start("Check Co", 1);
    expect(heard.names()).toEqual([]);
    store.getState().chooseHome(game(store).choice?.candidates[0] as number);
    expect(heard.names()).toEqual(["setup-complete"]);

    expect(game(store).act(hire(game(store).home as number))).toBeNull();
    expect(heard.names()).toEqual(["setup-complete", "hire-arrival"]);

    const team = unitOf(open(store).map, 0, 1) as MapUnit;
    const step = reachable(open(store).map, team, MAP_CAREER).find((tile) => walkCost(open(store).map, 0, team.tile, tile, MAP_CAREER) === 1);
    expect(game(store).act({ kind: "moveUnit", unit: 1, tile: step as number })).toBeNull();
    expect(heard.names()).toEqual(["setup-complete", "hire-arrival", "footsteps"]);
    expect(heard.calls[2]?.options).toEqual({ steps: 1, approach: 0, pan: expect.any(Number), panTo: expect.any(Number) });

    // The plan's settings are not an order that sounds.
    game(store).setDraft({ marketing: 0 });
    expect(heard.names()).toHaveLength(3);
  });

  // The reason is handed back as it came, and an order taken plays none.
  it("a refused order plays the refusal", () => {
    const store = chosen(fresh());
    const heard = spy();
    const sound = createMapSound({ store, play: heard.play, silenced: () => false });
    sound.watch();
    const nobody: MapAction = { kind: "moveUnit", unit: 99, tile: 0 };
    expect(actionBlocker(open(store), 0, nobody, MAP_CAREER)).not.toBeNull();
    const before = open(store);
    const reason = sound.answer(game(store).act(nobody));
    expect(reason).toBe(actionBlocker(before, 0, nobody, MAP_CAREER));
    expect(heard.names()).toEqual(["ui-denied"]);
    expect(open(store)).toBe(before);
    // The end of a year is not an order; the rules refuse it too.
    expect(sound.answer(game(store).act({ kind: "endTurn" }))).not.toBeNull();
    expect(heard.names()).toEqual(["ui-denied", "ui-denied"]);
    // An order taken: the answer is null and says nothing.
    expect(sound.answer(null)).toBeNull();
    expect(heard.names()).toHaveLength(2);
  });

  // End ticks at once; the year's cue waits for its report, and whatever is asked again plays nothing more.
  it("a year's cue is played once", async () => {
    const store = chosen(fresh());
    const heard = spy();
    const sound = createMapSound({ store, play: heard.play, silenced: () => false });
    sound.watch();
    heard.calls.length = 0;
    for (let year = 1; year <= 3; year++) {
      const beforeState = game(store);
      const done = game(store).playYear();
      // End is taken at once: the tick is the player's, ahead of every rival.
      expect(heard.names().at(-1), `year ${year}`).toBe("tick");
      await done;
      const afterState = game(store);
      expect(afterState.reportOpen).toBe(true);
      // The rivals' moves, the store's own, make no sound before the strip shows them.
      expect(heard.names().filter((name) => name !== "tick"), `year ${year}`).toEqual([]);
      const expected = yearSoundFor({
        config: MAP_CAREER,
        before: { turn: (beforeState.state as MapCareerState).turn, record: beforeState.milestones },
        after: { turn: (afterState.state as MapCareerState).turn, record: afterState.milestones, over: afterState.over },
      });
      if (year === 3) expect(expected, "the year of the first platform shift").not.toBeNull();
      heard.calls.length = 0;
      sound.reportOpened();
      expect(heard.calls.map((call) => call.name), `year ${year}`).toEqual(expected === null ? [] : [expected]);
      // The report asked for again, or opened again from "Last report": nothing more.
      sound.reportOpened();
      game(store).closeReport();
      game(store).openReport();
      sound.reportOpened();
      expect(heard.calls, `year ${year}`).toHaveLength(expected === null ? 0 : 1);
      game(store).closeReport();
      heard.calls.length = 0;
    }
  }, 120_000);

  it("the rivals' moves sound with the strip, not the store, and a jump makes one cue at the most", async () => {
    const store = chosen(fresh());
    const heard = spy();
    const sound = createMapSound({ store, play: heard.play, silenced: () => false });
    sound.watch();
    await game(store).playYear();
    const { beats } = game(store);
    expect(beats).toHaveLength(3);
    heard.calls.length = 0;
    // One at a time, as the strip shows them: each one's cue, or none.
    for (let shown = 1; shown <= beats.length; shown++) sound.shown(beats, shown - 1, shown);
    expect(heard.calls.length).toBeLessThanOrEqual(beats.length);
    const oneByOne = heard.names();
    // Every one at once: a single cue at the most, and the strongest of those.
    heard.calls.length = 0;
    sound.shown(beats, 0, beats.length);
    expect(heard.calls.length).toBeLessThanOrEqual(1);
    if (oneByOne.length > 0) expect(heard.calls).toHaveLength(1);
    // Nothing newly on show, nothing to hear.
    heard.calls.length = 0;
    sound.shown(beats, 3, 3);
    sound.shown(beats, 3, 0);
    expect(heard.calls).toEqual([]);
  }, 60_000);

  it("a bid answered is the board's answer: yes, or no", async () => {
    for (const [answer, chance, sound] of [["yes", 1, "pitch-ok"], ["no", 0, "pitch-fail"]] as const) {
      const config = withMap({ buyout: { ...MAP_CAREER.map.buyout, weakRunway: 99, floorSalaryYears: 0, base: chance, min: chance, max: chance } }, MAP_CAREER);
      const store = chosen(fresh(config));
      await game(store).playYear();
      game(store).closeReport();
      const target = open(store).companies.find((each) => each.id !== 0 && actionBlocker(open(store), 0, bid(each.id), config) === null)?.id;
      expect(target, answer).toBeDefined();
      const heard = spy();
      createMapSound({ store, play: heard.play, silenced: () => false, config }).watch();
      expect(game(store).act(bid(target as CompanyId)), answer).toBeNull();
      expect(heard.names(), answer).toEqual([sound]);
    }
  }, 120_000);

  it("a year played with the sound on gives the state, the log, the record and the save a year without it gives", async () => {
    // (Review Focus 3) The sound watches and never writes: equal states, with it heard, muted, throwing, and absent.
    const played = async (watching: "off" | "heard" | "muted" | "throwing") => {
      const saves = memorySaveStore();
      const store = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
      if (watching !== "off") {
        const heard = spy();
        const play = watching === "throwing" ? throwing : heard.play;
        const sound = createMapSound({ store, play, silenced: () => watching === "muted" });
        sound.watch(() => 0);
      }
      chosen(store);
      expect(game(store).act(hire(game(store).home as number))).toBeNull();
      await game(store).playYear();
      await game(store).saved();
      const { state, lastLog, actions, milestones, draft, beats, over } = game(store);
      return { state, lastLog, actions, milestones, draft, beats, over, save: await saves.read() };
    };
    const off = await played("off");
    expect(await played("heard")).toEqual(off);
    expect(await played("muted")).toEqual(off);
    expect(await played("throwing")).toEqual(off);
  }, 60_000);

  it("a resume, or a reload with the report open, plays nothing for what was already shown", async () => {
    const saves = memorySaveStore();
    const first = chosen(createMapStore({ saves, rivals: mainThreadRunner(), flag: null }));
    await game(first).playYear();
    expect(game(first).reportOpen).toBe(true);
    await game(first).saved();

    const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    const heard = spy();
    const sound = createMapSound({ store: second, play: heard.play, silenced: () => false });
    sound.watch();
    expect(await game(second).resume()).toBe(true);
    expect(game(second).reportOpen).toBe(true);
    // The screen shows the report at once, and asks what the strip shows.
    sound.reportOpened();
    sound.shown(game(second).beats, 0, game(second).beats.length);
    expect(heard.calls).toEqual([]);
  }, 60_000);

  it("a year closed in the career that was left is not heard in the next one", async () => {
    const store = chosen(fresh());
    const heard = spy();
    const sound = createMapSound({ store, play: heard.play, silenced: () => false });
    sound.watch();
    for (let year = 1; year <= 3; year++) {
      await game(store).playYear();
      game(store).closeReport();
    }
    // Year 3's close is held for the report: a new career comes first.
    heard.calls.length = 0;
    await game(store).leave();
    store.getState().start("Other Co", 2);
    sound.reportOpened();
    expect(heard.calls).toEqual([]);
  }, 120_000);
});

describe("the ending", () => {
  const ended = (state: MapCareerState | null, over: boolean): Store =>
    createStore<MapGame>(() => ({ phase: "planning", career: 1, state, over, milestones: [] }) as unknown as MapGame);

  it("is played when the report that reveals it is closed, once for the career", () => {
    const store = ended(withMapCompany(board(), 0, { out: { turn: 5, reason: "bankrupt", users: 0, headcount: 0 } }), true);
    const heard = spy();
    const sound = createMapSound({ store, play: heard.play, silenced: () => false, config: MAP_TEST });
    sound.watch();
    sound.reportClosed();
    expect(heard.names()).toEqual(["gameover-bankruptcy"]);
    // "Last report" from the ending's screen, closed again: not a second sting.
    sound.reportClosed();
    expect(heard.names()).toEqual(["gameover-bankruptcy"]);
    // Another career at the same screen is another ending.
    store.setState({ career: 2 });
    sound.reportClosed();
    expect(heard.names()).toEqual(["gameover-bankruptcy", "gameover-bankruptcy"]);
  });

  it("is not played while the career goes on", () => {
    const heard = spy();
    createMapSound({ store: ended(board(), false), play: heard.play, silenced: () => false, config: MAP_TEST }).reportClosed();
    createMapSound({ store: ended(null, true), play: heard.play, silenced: () => false, config: MAP_TEST }).reportClosed();
    expect(heard.calls).toEqual([]);
  });
});

describe("a sound that goes wrong", () => {
  // The store takes the order and plays on; the failure stays where it happened.
  it("a throwing player does not propagate", async () => {
    const store = fresh();
    const asked: SoundName[] = [];
    const sound = createMapSound({
      store,
      play: (name) => {
        asked.push(name);
        throw new Error("the speakers are on fire");
      },
      silenced: () => false,
    });
    sound.watch(() => {
      throw new Error("the map is gone");
    });
    store.getState().start("Check Co", 1);
    store.getState().chooseHome(game(store).choice?.candidates[0] as number);
    expect(game(store).act(hire(game(store).home as number))).toBeNull();
    expect(sound.answer("no")).toBe("no");
    await game(store).playYear();
    sound.shown(game(store).beats, 0, game(store).beats.length);
    sound.reportOpened();
    sound.reportClosed();
    expect(game(store).failure).toBeNull();
    expect(game(store).phase).toBe("planning");
    expect(open(store).turn).toBe(2);
    // It was asked, and the failure stayed where it happened.
    expect(asked.length).toBeGreaterThan(2);
  }, 60_000);

  it("a pan that throws leaves the walk heard, and unplaced", () => {
    const store = chosen(fresh());
    const heard = spy();
    createMapSound({ store, play: heard.play, silenced: () => false }).watch(() => {
      throw new Error("the map is gone");
    });
    expect(game(store).act(hire(game(store).home as number))).toBeNull();
    const team = unitOf(open(store).map, 0, 1) as MapUnit;
    const step = reachable(open(store).map, team, MAP_CAREER).find((tile) => walkCost(open(store).map, 0, team.tile, tile, MAP_CAREER) === 1);
    expect(game(store).act({ kind: "moveUnit", unit: 1, tile: step as number })).toBeNull();
    expect(heard.names()).toEqual(["hire-arrival", "footsteps"]);
    expect(heard.calls[1]?.options).toEqual({ steps: 1, approach: 0 });
  });

  it("a muted game asks for nothing", async () => {
    const store = fresh();
    const heard = spy();
    const sound = createMapSound({ store, play: heard.play, silenced: () => true });
    sound.watch();
    chosen(store);
    expect(game(store).act(hire(game(store).home as number))).toBeNull();
    expect(sound.answer(game(store).act({ kind: "moveUnit", unit: 99, tile: 0 }))).not.toBeNull();
    await game(store).playYear();
    sound.shown(game(store).beats, 0, game(store).beats.length);
    sound.reportOpened();
    sound.reportClosed();
    expect(heard.calls).toEqual([]);
  }, 60_000);

  it("a watcher that is stopped hears nothing more", () => {
    const store = fresh();
    const heard = spy();
    const stop = createMapSound({ store, play: heard.play, silenced: () => false }).watch();
    store.getState().start("Check Co", 1);
    store.getState().chooseHome(game(store).choice?.candidates[0] as number);
    expect(heard.names()).toEqual(["setup-complete"]);
    stop();
    game(store).act(hire(game(store).home as number));
    expect(heard.names()).toEqual(["setup-complete"]);
  });
});

describe("through the audio engine", () => {
  let h: Harness;
  let engine: AudioEngine;
  beforeEach(async () => {
    vi.useFakeTimers();
    h = makeHarness();
    engine = h.engine;
    setSharedAudioEngine(engine);
    await h.unlock();
  });
  afterEach(() => {
    engine.dispose();
    setSharedAudioEngine(null);
    vi.useRealTimers();
  });

  /** Every cue the map career can ask for, with the options it asks with. */
  const everyCue = (): readonly MapCue[] => {
    const cues: MapCue[] = [...Object.values(FIXED_CUES)];
    const sounds: readonly SoundName[] = [
      "hire-arrival",
      "departure",
      "door-open",
      "door-close",
      "coins-out",
      "bubble-pop",
      "cash-in",
      "positive-small",
      "negative-small",
      "pitch-ok",
      "pitch-fail",
      "crowd-cheer",
      "neutral",
      "phone-ring",
      "asset-acquired",
      "power-down",
      "launch-ok",
      "phase-change",
      "event-beacon",
      "asset-office-upgrade",
      "negative-big",
      "gameover-ipo",
      "gameover-zombie-saas",
      "gameover-bankruptcy",
      "gameover-founder-removal",
    ];
    for (const name of sounds) cues.push({ sound: name }, { sound: name, options: { gain: 0.6 } });
    for (const intensity of [0, 1 / 3, 1]) cues.push({ sound: "raise-ok", options: { intensity } }, { sound: "raise-ok", options: { intensity, gain: 0.6 } });
    for (const steps of [1, 3, 6]) cues.push({ sound: "footsteps", options: { steps, approach: 0, pan: -0.36, panTo: 0.36 } }, { sound: "footsteps", options: { steps, approach: 0, gain: 0.6 } });
    return cues;
  };

  it("every cue renders on a context as strict as Chrome's, with the options it is asked with", () => {
    for (const cue of everyCue()) {
      const started = h.ctx.started.length;
      playCareerSound(cue.sound, cue.options);
      expect(h.engine.error, cue.sound).toBeNull();
      expect(h.ctx.started.length, `${cue.sound} ${JSON.stringify(cue.options ?? {})}`).toBeGreaterThan(started);
      // The same sound again right away is thinned by the engine itself, never an error; a moment later it is free.
      h.ctx.advance(2);
    }
  });

  it("a muted game asks for nothing of the engine, and makes no voice", () => {
    h.settings.setMuted(true);
    const store = fresh();
    const sound = createMapSound({ store });
    sound.watch();
    const heardBefore = soundsHeard().length;
    const startedBefore = h.ctx.started.length;
    chosen(store);
    expect(game(store).act(hire(game(store).home as number))).toBeNull();
    expect(sound.answer("no")).toBe("no");
    expect(soundsHeard()).toHaveLength(heardBefore);
    expect(h.ctx.started).toHaveLength(startedBefore);
    expect(h.engine.voiceCount()).toBe(0);
  });

  it("a game that is not muted is asked, and the engine voices it", () => {
    const store = fresh();
    const sound = createMapSound({ store });
    sound.watch();
    chosen(store);
    expect(soundsHeard().at(-1)).toBe("setup-complete");
    expect(game(store).act(hire(game(store).home as number))).toBeNull();
    expect(soundsHeard().slice(-2)).toEqual(["setup-complete", "hire-arrival"]);
    expect(h.engine.voiceCount("world")).toBe(2);
    expect(sound.answer("no")).toBe("no");
    expect(soundsHeard().at(-1)).toBe("ui-denied");
    expect(h.engine.voiceCount("ui")).toBe(1);
    expect(h.engine.error).toBeNull();
  });
});

describe("where the sound module is loaded", () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url));

  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sources(path);
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
    });

  it("only the map career's screen imports it: the race and the Classic career load nothing new", () => {
    const importers = sources(join(root, "src"))
      .filter((path) => /from\s+["'][^"']*\/mapSound["']|import\s*\(\s*["'][^"']*\/mapSound["']/.test(readFileSync(path, "utf8")))
      .map((path) => relative(root, path).split(sep).join("/"));
    expect(importers).toEqual(["src/ui/map/MapCareerScreen.tsx"]);
  });

  it("is made of no React and no three.js: pure cues and a thin player", () => {
    const text = readFileSync(join(root, "src/ui/map/mapSound.ts"), "utf8");
    expect(text).not.toMatch(/from\s+["'](react|react-dom|three)["']/);
    expect(text).not.toMatch(/from\s+["']three/);
  });
});
