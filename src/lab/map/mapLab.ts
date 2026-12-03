/**
 * The map lab page's own small store, as ../lab.ts is the office lab's: the map being shown and the options it was
 * made from, the page's switches, and what the 3D view last said of itself and of the pointer. It is also the view's
 * map source and what the browser check reaches through `window.__mapLab`.
 *
 * Nothing of the game's store is in here, and no three.js: from the world this file takes types and the map's layout
 * maths only, so the page can be on screen before the world's code has loaded.
 */
import type { MapSceneSource, MapViewState } from "../../world/map/mountMapWorld";
import { CITY_TOP, mapLayout, tileCentre, TILE_TOP } from "../../world/map/mapLayout";
import type { InteractableHit, MapScene, MapWorldHandle, MapWorldStats, ScreenPoint } from "../../world/types";
import type { StageStatus } from "../../world/ui/stage";
import { framesSince, type FrameSample } from "../lab";
import { hoverTiles, labMapScene, mapLabOptionsFromQuery, type MapLabOptions } from "./labMaps";
import { MAP_LAB_WORDS } from "./mapLabWords";

/**
 * How the view stands: what the view itself reports, and two things only the page knows: "off" while the page does
 * not show the view at all, and "failed" when the view's code could not load or broke while drawing.
 */
export type MapLabStatus = StageStatus | "off" | "failed";

export interface MapLabState {
  /** What the map shown was made from. */
  readonly options: MapLabOptions;
  readonly scene: MapScene;
  /** Why the last map asked for is not the one shown; null when it is. */
  readonly error: string | null;
  /** The controls are on the page. */
  readonly panelOpen: boolean;
  /** The page shows the 3D view. */
  readonly shown: boolean;
  readonly status: MapLabStatus;
  /** What the view last said the pointer is over. */
  readonly hovered: InteractableHit | null;
}

/** The map renderer's figures, with the two the page adds. Every number is 0 before a world has existed. */
export interface MapLabStats extends MapWorldStats {
  readonly status: MapLabStatus;
  /** Frames drawn in the last second, as far as the page's samples go back. */
  readonly framesLastSecond: number;
}

/** What `window.__mapLab` gives the browser check. */
export interface MapLabApi {
  /** Resolves when the view first runs, or first says that it cannot ("unsupported", "failed"). */
  readonly ready: Promise<void>;
  /** Show the map these options make, the rest kept; the view has it, framed whole, when this returns. */
  load(options: Partial<MapLabOptions>): void;
  options(): MapLabOptions;
  scene(): MapScene;
  /** Where the live world draws a tile (the centre of its footing), in canvas CSS px; null without one. */
  project(tile: number): ScreenPoint | null;
  /** Where the middle of city `id`'s piece is drawn: (c.x, TILE_TOP + CITY_TOP[type] / 2, c.z); null without one. */
  cityPoint(id: number): ScreenPoint | null;
  /** The tile the view last said the pointer is over; null when it is over none. */
  hovered(): number | null;
  /** The map shown's open land clear of its cities by `hexes` (see hoverTiles). */
  hoverTiles(hexes: number): number[];
  /** The figures of the live world; once it is taken down, those of the last world there was. */
  stats(): MapLabStats;
  /** The live world's camera back on the whole map. */
  resetCamera(): void;
  /** Take the live world's graphics context away, and give it back. Nothing happens without a live world. */
  loseContext(): void;
  restoreContext(): void;
  /** Put the view on the page. Resolves once it runs or says that it cannot. */
  mount(): Promise<void>;
  /** Take the view off the page. Resolves once its world is torn down. */
  unmount(): Promise<void>;
}

export interface MapLab {
  /** The view's map source: one object for as long as the lab lives. */
  readonly source: MapSceneSource;
  readonly api: MapLabApi;
  getState(): MapLabState;
  /** Told after every change of the state. Returns its undoing. */
  subscribe(listener: () => void): () => void;
  load(options: Partial<MapLabOptions>): void;
  setPanelOpen(open: boolean): void;
  setShown(shown: boolean): void;
  /** What the view reports through its `onState`. */
  viewState(view: MapViewState): void;
  /** The view's code did not load, or broke while drawing. */
  viewFailed(): void;
  /** What the view reports through its `onHover`. */
  hover(hit: InteractableHit | null): void;
  /** The live world, for the labels over it. */
  handle(): MapWorldHandle | null;
  /** Note how many frames the world has drawn by now. The page calls it a few times a second. */
  sample(): void;
  stats(): MapLabStats;
}

/** Samples older than this are dropped. */
const KEPT = 2000;
const NO_STATS: MapWorldStats = { quality: "low", shadows: false, drawCalls: 0, triangles: 0, geometries: 0, textures: 0, framesDrawn: 0, tiles: 0 };
const LISTENER_FAILED = "[lab] A listener of the map lab failed; the others were still told.";
const BUILD_FAILED = "[lab] No map could be drawn for these options; the one shown stays:";

/** The view has said something final for now: it runs, or it cannot. */
const settled = (status: MapLabStatus): boolean => status !== "starting" && status !== "off";

const sameOptions = (a: MapLabOptions, b: MapLabOptions): boolean => a.seed === b.seed && a.size === b.size && a.years === b.years && a.reveal === b.reveal;

/**
 * A map lab for the page opened at `query`. `now` is the page's clock in milliseconds, used only to count the frames
 * of the last second; `build` makes the map for a set of options (labMapScene; the tests hand in their own).
 */
export const createMapLab = (query: string, now: () => number, build: (options: MapLabOptions) => MapScene = labMapScene): MapLab => {
  const { panelOpen, ...options } = mapLabOptionsFromQuery(query);

  let state: MapLabState = { options, scene: build(options), error: null, panelOpen, shown: true, status: "starting", hovered: null };
  const listeners = new Set<() => void>();
  /** The live world, and the last one there was: its figures can still be read once it is torn down. */
  let handle: MapWorldHandle | null = null;
  let lastHandle: MapWorldHandle | null = null;
  let samples: FrameSample[] = [];

  const set = (patch: Partial<MapLabState>): void => {
    const next = { ...state, ...patch };
    if ((Object.keys(next) as (keyof MapLabState)[]).every((key) => next[key] === state[key])) return;
    state = next;
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        console.error(LISTENER_FAILED, error);
      }
    }
  };

  const subscribe = (listener: () => void): (() => void) => {
    // Each subscription is its own entry, so the same function given twice is told twice and undone one at a time.
    const entry = (): void => listener();
    listeners.add(entry);
    return () => void listeners.delete(entry);
  };

  /** Resolves as soon as the state passes `test`: now, or after some change. */
  const when = (test: (state: MapLabState) => boolean): Promise<void> =>
    new Promise((resolve) => {
      if (test(state)) return resolve();
      const stop = subscribe(() => {
        if (!test(state)) return;
        stop();
        resolve();
      });
    });

  const stats = (): MapLabStats => {
    const world = (handle ?? lastHandle)?.stats() ?? NO_STATS;
    // Samples are dropped whenever the world goes or changes, so a world that is gone counts no frames.
    return { ...world, status: state.status, framesLastSecond: framesSince(samples, now(), world.framesDrawn) };
  };

  const load = (partial: Partial<MapLabOptions>): void => {
    const next: MapLabOptions = { ...state.options, ...partial };
    if (sameOptions(next, state.options)) return;
    let scene: MapScene;
    try {
      scene = build(next);
    } catch (error) {
      // The map shown stays, and the page says why the one asked for is not there. The cause goes to the console,
      // stack and all: the lab is where a broken map is looked into.
      console.error(`${BUILD_FAILED} ${JSON.stringify(next)}`, error);
      set({ error: MAP_LAB_WORDS.cannotDraw(next.seed) });
      return;
    }
    // The source's listeners are the lab's: the view has the new map before this returns.
    set({ options: next, scene, error: null });
  };

  const setShown = (shown: boolean): void => {
    if (shown === state.shown) return;
    // Taken down with a world still up, the view says so itself in a moment (see viewState). With none, nobody will.
    set(shown ? { shown, status: "starting" } : { shown, status: handle ? state.status : "off" });
  };

  const cityPoint = (id: number): ScreenPoint | null => {
    const { scene } = state;
    const city = scene.cities.find((each) => each.id === id);
    if (handle === null || city === undefined) return null;
    const centre = tileCentre(mapLayout(scene.width, scene.height), city.tile);
    return handle.projectPoint({ x: centre.x, y: TILE_TOP + CITY_TOP[city.type] / 2, z: centre.z });
  };

  // Asked from the first moment, so that a view which is up before anyone looks is not missed.
  const ready = when((current) => settled(current.status));

  return {
    source: { get: () => state.scene, subscribe },
    getState: () => state,
    subscribe,
    load,
    setPanelOpen: (open) => set({ panelOpen: open }),
    setShown,
    viewState: (view) => {
      if (view.handle !== handle) {
        handle = view.handle;
        // A new world counts its frames from nothing.
        samples = [];
        if (handle) lastHandle = handle;
      }
      // A view that is being taken down goes back to "starting, no world": for the page that is "off", and for a
      // view that failed it is still "failed" (its error boundary may say so before or after the view goes).
      if (!view.handle && !state.shown) set({ status: "off" });
      else if (!view.handle && state.status === "failed") return;
      else set({ status: view.status });
    },
    viewFailed: () => {
      handle = null;
      samples = [];
      set({ status: "failed" });
    },
    hover: (hit) => set({ hovered: hit }),
    handle: () => handle,
    sample: () => {
      if (!handle) return;
      const at = now();
      samples = [...samples.filter((sample) => sample.at > at - KEPT), { at, frames: handle.stats().framesDrawn }];
    },
    stats,
    api: {
      ready,
      load,
      options: () => state.options,
      scene: () => state.scene,
      project: (tile) => handle?.project({ kind: "tile", tile }) ?? null,
      cityPoint,
      hovered: () => (state.hovered?.target.kind === "tile" ? state.hovered.target.tile : null),
      hoverTiles: (hexes) => hoverTiles(state.scene, hexes),
      stats,
      resetCamera: () => handle?.resetCamera(),
      loseContext: () => handle?.loseContext(),
      restoreContext: () => handle?.restoreContext(),
      mount: () => {
        setShown(true);
        return when((current) => current.shown && settled(current.status));
      },
      unmount: () => {
        setShown(false);
        return when((current) => !current.shown && current.status === "off");
      },
    },
  };
};
