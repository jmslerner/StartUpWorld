/**
 * The imperative half of MapWorldView, as ../mountWorld.ts is WorldView's: the map's stage (a tiny store of how the
 * view stands, what is hovered and selected), a map world made on a canvas, kept fed with maps and sized to its
 * viewport, and all of it taken down again. Kept out of MapWorldView.tsx so that file holds only components, and so
 * that all of this can be tested (tests run on `.ts` files only).
 *
 * The office's mount is left as it is. This one has no sound, no anchor for a card, no tap channel and no debug
 * global: the map lab reads the world through its own `window.__mapLab`.
 */
import { createStore, type StoreApi } from "zustand/vanilla";
import type { InteractableHit, InteractableTarget, MapScene, MapWorldHandle } from "../types";
import { targetKey } from "../targets";
import { detectQuality, hasFinePointer, prefersReducedMotion } from "../ui/environment";
import type { StageSize, StageStatus } from "../ui/stage";
import { createMapWorld, WorldUnsupportedError } from "./MapWorld";

/** Where the maps come from: the one being shown now, and word of each change. `subscribe` returns its undoing. */
export interface MapSceneSource {
  get(): MapScene;
  subscribe(listener: () => void): () => void;
}

/** What somebody outside the view may know of it: how it stands, and the world itself while there is one. */
export interface MapViewState {
  readonly status: StageStatus;
  /** The live world, or null before there is one, when there cannot be one, and once it is torn down. */
  readonly handle: MapWorldHandle | null;
}

export interface MapStageState {
  readonly status: StageStatus;
  readonly handle: MapWorldHandle | null;
  /** What the pointer is over: only with a fine pointer (a finger has no hover). */
  readonly hover: InteractableHit | null;
  readonly selected: InteractableTarget | null;
  /** CSS size of the viewport (and of the canvas, which fills it). */
  readonly size: StageSize;
}

export interface MapStage {
  readonly store: StoreApi<MapStageState>;
  /** Select a target (or clear the selection with null) from the page: the world's highlight and the store together. */
  select(target: InteractableTarget | null): void;
  /** Back to the starting state: what a mount does when its world is torn down. Listeners stay subscribed and are told. */
  reset(): void;
}

export const INITIAL_MAP_STAGE: MapStageState = Object.freeze({
  status: "starting",
  handle: null,
  hover: null,
  selected: null,
  size: Object.freeze({ width: 0, height: 0 }),
});

export const createMapStage = (): MapStage => {
  const store = createStore<MapStageState>(() => INITIAL_MAP_STAGE);
  return {
    store,
    select: (target) => {
      store.getState().handle?.setSelected(target);
      store.setState({ selected: target });
    },
    reset: () => store.setState(INITIAL_MAP_STAGE, true),
  };
};

const START_FAILED = "[world] Could not start the 3D map.";
const TEARDOWN_FAILED = "[world] A step of taking the 3D map down failed; the rest was still done.";
const SCENE_FAILED = "[world] The 3D map could not show a map; it keeps the one it has.";
/** mountWorld.ts's words, word for word. */
const SECOND_WORLD =
  "[world] A 3D view was mounted while another was still up. Only one can exist at a time, so the earlier one was taken down.";

/**
 * The teardown of the mount whose map world is alive, if one is. Only one world may exist at a time: the art kit's
 * caches belong to the module, and a world that is disposed empties them under any other. This guards map worlds
 * only, as mountWorld.ts guards office worlds: no page of this phase holds both.
 */
let liveTeardown: (() => void) | null = null;

/**
 * Create a map world on `canvas`, keep it showing `source`'s map and sized to `viewport`, and return the function that
 * tears all of it down again. The teardown may be called any number of times and never throws: every step of it runs
 * even when an earlier one fails (the failure is logged), and afterwards no listener or observer of this mount is
 * left, and `stage` is back to its starting state.
 *
 * It never throws either. A device that cannot draw the world (no WebGL 2) leaves the stage's status at
 * "unsupported"; so does any other failure to start, after a line for the console.
 *
 * Each new map reaches the world within the source's own call to its listeners, so whoever changed the map finds it
 * drawn, and framed whole, when that call returns. Mounting while an earlier map world is alive takes that one down
 * first, with a warning.
 */
export const mountMapWorld = (canvas: HTMLCanvasElement, viewport: HTMLElement, stage: MapStage, source: MapSceneSource): (() => void) => {
  if (liveTeardown) {
    console.warn(SECOND_WORLD);
    liveTeardown();
  }

  const { store } = stage;
  /** False once this mount is torn down: whatever its world still reports after that is dropped. */
  let mounted = true;

  let handle: MapWorldHandle;
  try {
    // The device is read here, when a world is about to be made, and never when this module loads.
    const quality = detectQuality();
    const reducedMotion = prefersReducedMotion();
    // A finger has no hover: on a touch screen the last thing touched would stay marked as pointed at.
    const hovers = hasFinePointer();
    handle = createMapWorld(
      canvas,
      {
        onHover: (hit) => {
          if (mounted && hovers) store.setState({ hover: hit });
        },
        // The world has already highlighted the target itself; mirror it for whatever is drawn over the view.
        onSelect: (hit) => {
          if (mounted) store.setState({ selected: hit?.target ?? null });
        },
        onContextLost: () => {
          if (mounted) store.setState({ status: "context-lost", hover: null });
        },
        onContextRestored: () => {
          if (mounted) store.setState({ status: "running" });
        },
      },
      { quality, reducedMotion },
    );
  } catch (error) {
    // No WebGL 2 is an expected situation. Anything else is a bug worth a line; either way the page carries on.
    if (!(error instanceof WorldUnsupportedError)) console.error(START_FAILED, error);
    store.setState({ status: "unsupported" });
    return () => stage.reset();
  }

  // ── Teardown ──────────────────────────────────────────────────────────────
  // Each thing the mount creates registers how to undo it, and `teardown` undoes them in reverse order: when the view
  // unmounts, or at once if a later step of the mount throws, so a failed mount never leaks the world or an observer.
  const undo: (() => void)[] = [];
  const teardown = (): void => {
    mounted = false;
    if (liveTeardown === teardown) liveTeardown = null;
    // Every step runs even if an earlier one throws. Popping makes a second call find nothing to do.
    for (let step = undo.pop(); step; step = undo.pop()) {
      try {
        step();
      } catch (error) {
        console.error(TEARDOWN_FAILED, error);
      }
    }
  };
  liveTeardown = teardown;
  // Registered first, so it runs last: the stage goes back to its starting state whatever else happened.
  undo.push(() => stage.reset());
  // Always a full dispose: it also frees the shared caches, so a world is never kept alive across unmounts.
  undo.push(() => handle.dispose());

  try {
    store.setState({ status: "running", handle });

    // ── Size ────────────────────────────────────────────────────────────────
    const applySize = (): void => {
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      const current = store.getState().size;
      // A view sized to nothing (hidden, collapsed) keeps the size it had; so does one told its size again.
      if (!(width > 0) || !(height > 0) || (width === current.width && height === current.height)) return;
      handle.resize(width, height);
      store.setState({ size: { width, height } });
    };
    applySize();
    const resizeObserver = new ResizeObserver(applySize);
    undo.push(() => resizeObserver.disconnect());
    resizeObserver.observe(viewport);

    // ── Maps → world ────────────────────────────────────────────────────────
    let shown: MapScene | null = null;
    const show = (): void => {
      const scene = source.get();
      // Word of a change with the very same map is no change.
      if (scene === shown) return;
      // Another map: whatever was selected belonged to the old one.
      if (shown !== null && shown.runId !== scene.runId) stage.select(null);
      shown = scene;
      handle.setMap(scene);
    };
    show();
    undo.push(
      source.subscribe(() => {
        if (!mounted) return;
        try {
          show();
        } catch (error) {
          // Whoever changed the map is not to be thrown at for what the view could not do with it.
          console.error(SCENE_FAILED, error);
        }
      }),
    );

    // ── Do not draw what nobody can see ─────────────────────────────────────
    let onScreen = true;
    const syncPaused = (): void => handle.setPaused(document.hidden || !onScreen);
    const intersectionObserver = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1]?.isIntersecting ?? true;
      syncPaused();
    });
    undo.push(() => intersectionObserver.disconnect());
    intersectionObserver.observe(viewport);
    document.addEventListener("visibilitychange", syncPaused);
    undo.push(() => document.removeEventListener("visibilitychange", syncPaused));
    syncPaused();
  } catch (error) {
    // Same outcome as a world that could not be created: logged, and the page carries on without the view.
    teardown();
    console.error(START_FAILED, error);
    store.setState({ status: "unsupported" });
    return () => stage.reset();
  }

  return teardown;
};

const sameState = (a: MapViewState, b: MapViewState): boolean => a.status === b.status && a.handle === b.handle;

/**
 * Tell `listener` how a map stage's view stands, each time its status or its world changes, as watchStage does for
 * the office's. A listener starts from "starting, no world" and is told at once only if the stage is already
 * somewhere else. The function returned stops the telling; a listener last told anything else is first told
 * "starting, no world", so nobody is left holding a world that may be gone.
 */
export const watchMapStage = (stage: MapStage, listener: (state: MapViewState) => void): (() => void) => {
  const nothing: MapViewState = { status: INITIAL_MAP_STAGE.status, handle: INITIAL_MAP_STAGE.handle };
  let told = nothing;
  let watching = true;
  const tell = (state: MapViewState): void => {
    if (sameState(state, told)) return;
    told = state;
    listener(state);
  };
  const read = (): MapViewState => {
    const { status, handle } = stage.store.getState();
    return { status, handle };
  };
  tell(read());
  const unsubscribe = stage.store.subscribe(() => {
    if (watching) tell(read());
  });
  return () => {
    if (!watching) return;
    watching = false;
    unsubscribe();
    tell(nothing);
  };
};

const keyOf = (target: InteractableTarget | null): string | null => (target === null ? null : targetKey(target));

/**
 * Tell `listener` what a map stage has selected, each time that changes, whoever changed it: a tap in the world, the
 * page through `stage.select`, a new map clearing it, the view going. The same target again (a city tapped twice) is
 * no change. A listener starts from nothing selected and is told at once only if the stage already holds a
 * selection; a listener that selects from inside its call is told that too, after. The function returned stops the
 * telling; a listener last told a target is first told null, so nobody is left holding a selection of a view that
 * is gone.
 */
export const watchMapSelection = (stage: MapStage, listener: (target: InteractableTarget | null) => void): (() => void) => {
  let told: InteractableTarget | null = null;
  let watching = true;
  const tell = (target: InteractableTarget | null): void => {
    if (keyOf(target) === keyOf(told)) return;
    told = target;
    listener(target);
  };
  tell(stage.store.getState().selected);
  const unsubscribe = stage.store.subscribe((state) => {
    if (watching) tell(state.selected);
  });
  return () => {
    if (!watching) return;
    watching = false;
    unsubscribe();
    tell(null);
  };
};
