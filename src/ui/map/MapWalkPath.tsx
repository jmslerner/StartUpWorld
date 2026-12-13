import { useEffect, useRef } from "react";
import type { MapWorldHandle } from "../../world/types/map";
import type { HoverStore } from "./hoverStore";
import { teamFocus, type TeamFocus } from "./teamFocus";
import { watchWalkPath, type WalkPathWatch } from "./walkPath";

interface MapWalkPathProps {
  /** What the pointer is over: the tile whose walk is drawn. */
  store: HoverStore;
  /** The team in focus, with the walk it would take; none draws nothing. */
  focus: TeamFocus;
  /** The live world to draw on; null before there is one and while it cannot draw. */
  handle: MapWorldHandle | null;
  /** Whether a path may show now: the hover cards' own gate (a fine pointer, the player planning, nothing over the map). */
  enabled: boolean;
  /** Told the path shown whenever that changes, and null when there is none: for the browser checks' probe. */
  onPath?: (path: readonly number[] | null) => void;
}

/**
 * The path of the walk the focused dev team would take to the tile under the pointer, drawn on the map (walkPath.ts):
 * it paints tiles' colours in the world through `handle.setPath`, once for each tile that changes it, and draws nothing
 * of its own. It renders nothing, and the pointer moving from tile to tile re-renders nothing: the watch listens to the
 * hover store itself, so the screen is not drawn again for it. The path is taken off when the cards go off, the world
 * goes, or this unmounts.
 */
export const MapWalkPath = ({ store, focus, handle, enabled, onPath }: MapWalkPathProps): null => {
  const watch = useRef<WalkPathWatch | null>(null);

  useEffect(() => {
    const made = watchWalkPath(store, { focus: teamFocus(null, null), sink: null, on: false }, onPath);
    watch.current = made;
    return () => {
      watch.current = null;
      made.dispose();
    };
  }, [store, onPath]);

  // What the screen stands on now, told to the watch after it exists (and again whenever it is made anew).
  useEffect(() => {
    watch.current?.update({ focus, sink: handle, on: enabled });
  }, [store, onPath, focus, handle, enabled]);

  return null;
};
