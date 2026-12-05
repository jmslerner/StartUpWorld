import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { InteractableHit, InteractableTarget } from "../types";
import "../world.css";
import { MAP_WORDS } from "./mapWords";
import { createMapStage, mountMapWorld, watchMapSelection, watchMapStage, type MapSceneSource, type MapViewState } from "./mountMapWorld";

export interface MapWorldViewProps {
  /**
   * Where the map to show comes from. The view shows `source.get()` and follows every change it is told of. Keep it
   * the same object from one render to the next: another source is another world.
   */
  source: MapSceneSource;
  /**
   * Told how the view stands whenever that changes, and the live world while there is one. A listener starts from
   * "starting" with no world and is never left holding a world that is gone. Optional.
   */
  onState?: (state: MapViewState) => void;
  /** Told of every change of what the pointer is over (a fine pointer only); null once it is over nothing. Optional. */
  onHover?: (hit: InteractableHit | null) => void;
  /**
   * Told each change of what is selected, whoever made it (a tap in the world, the page, a new map clearing it), with
   * the stage's select, which sets the world's highlight and the stage together: what the office's `onTap` hands its
   * page. Call it to set or clear the selection from the page, then or later; the page is told that change too. The
   * same city tapped again is no change. Told null when the view goes holding a selection. Optional.
   */
  onSelect?: (target: InteractableTarget | null, select: (target: InteractableTarget | null) => void) => void;
}

interface MapStageProps extends MapWorldViewProps {
  /** Throw this stage away and build a new one (new canvas, new GL context). */
  onReload: () => void;
}

const MapStageView = ({ source, onState, onHover, onSelect, onReload }: MapStageProps) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stage] = useState(createMapStage);
  const status = useStore(stage.store, (state) => state.status);

  // The listeners of the moment, so that a new function on every render of the parent is not a new subscription.
  const onStateRef = useRef(onState);
  const onHoverRef = useRef(onHover);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onStateRef.current = onState;
    onHoverRef.current = onHover;
    onSelectRef.current = onSelect;
  });
  useEffect(() => watchMapStage(stage, (state) => onStateRef.current?.(state)), [stage]);
  useEffect(() => watchMapSelection(stage, (target) => onSelectRef.current?.(target, stage.select)), [stage]);
  useEffect(() => {
    let told: InteractableHit | null = null;
    const unsubscribe = stage.store.subscribe((state) => {
      if (state.hover === told) return;
      told = state.hover;
      onHoverRef.current?.(told);
    });
    return () => {
      unsubscribe();
      // Nobody is left holding a hover of a view that is gone.
      if (told !== null) onHoverRef.current?.(null);
    };
  }, [stage]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;
    return mountMapWorld(canvas, viewport, stage, source);
  }, [stage, source]);

  return (
    <div ref={viewportRef} data-world className="world-viewport world-stage">
      {status === "unsupported" ? (
        <div className="world-stage-note">
          <div role="status" className="world-note">
            {MAP_WORDS.unavailable}
          </div>
        </div>
      ) : (
        // The world never takes keyboard focus: no tabIndex, and the interaction layer keeps mouse presses from moving
        // focus off whatever on the page has it.
        <canvas ref={canvasRef} role="img" aria-label={MAP_WORDS.view} className="world-canvas" />
      )}

      {status === "context-lost" ? (
        <div className="world-lost" role="status">
          <div className="world-lost-card">
            <span>{MAP_WORDS.lost}</span>
            <button type="button" data-world-ui onClick={onReload} className="world-reload">
              {MAP_WORDS.reload}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

/**
 * The 3D map. Default-exported so that whoever shows it can load it, and three.js with it, lazily.
 *
 * It fills its parent; the page decides how big that is. The stage is keyed so that "Reload 3D view" replaces the
 * canvas element itself: a canvas whose WebGL context was lost for good cannot be given a new one. Everything that
 * could be tested is in ./mountMapWorld.ts; nothing here decides anything.
 */
const MapWorldView = ({ source, onState, onHover, onSelect }: MapWorldViewProps) => {
  const [generation, setGeneration] = useState(0);
  return (
    <MapStageView
      key={generation}
      source={source}
      onState={onState}
      onHover={onHover}
      onSelect={onSelect}
      onReload={() => setGeneration((value) => value + 1)}
    />
  );
};

export default MapWorldView;
