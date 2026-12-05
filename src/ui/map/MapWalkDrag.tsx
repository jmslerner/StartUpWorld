import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { MapWorldHandle } from "../../world/types/map";
import type { HoverStore } from "./hoverStore";
import type { TeamFocus } from "./teamFocus";
import { canvasPoint, createWalkDrag, dragChipOf, type DragPoint, type MoveOrder, type WalkDrag } from "./walkDrag";

interface MapWalkDragProps {
  /** What the pointer is over: told the tile under the chip while it is carried, so the path and the card follow it. */
  store: HoverStore;
  /** The team in focus: only its chip can be dragged, and only onto a tile it can reach. */
  focus: TeamFocus;
  /** The live world, asked which tile is under the pointer; null before there is one and while it cannot draw. */
  handle: MapWorldHandle | null;
  /** Whether a team may be walked by hand now: the hover cards' own gate (a fine pointer, the player planning, nothing over the map). */
  enabled: boolean;
  /** The box that holds the map's canvas and the team chips. */
  boxRef: RefObject<HTMLDivElement | null>;
  /** A drop on a tile the team can reach: the order the Move button sends. */
  onWalk: (order: MoveOrder) => void;
  /** Told the number of the team being dragged, and null when none is: for the browser checks' probe. */
  onDrag?: (unit: number | null) => void;
}

/** The chip lifted and moved by the pointer's distance from the press. */
const carried = (by: { readonly dx: number; readonly dy: number }): string => `translate(${by.dx}px, ${by.dy}px) scale(1.15)`;

/**
 * Walk the focused dev team by dragging its number chip onto a tile (walkDrag.ts). It renders nothing and listens for
 * the press itself, on the map's box, so the screen is not drawn again for a pointer move: a press on the focused team's
 * chip takes the pointer (capture on the chip, so the canvas under it never sees the drag and the camera never pans),
 * and from then on the window's pointer events are the drag's. One animation frame at the most moves the chip and asks
 * the world which tile is under the pointer; the hover store is told that tile, so the path and the card of the walk
 * there show as they do for a hover. A drop on a tile in reach gives the order the Move button gives (`onWalk`); a drop
 * anywhere else, Escape, a cancelled pointer, a lost capture, the window losing focus, the wheel turning or the cards
 * going off sends nothing and the chip goes back. A press that never leaves 6 px stays the chip's click, and the click after a drag
 * is not let through. Nothing is drawn on the map and nothing waits the game.
 */
export const MapWalkDrag = ({ store, focus, handle, enabled, boxRef, onWalk, onDrag }: MapWalkDragProps): null => {
  // What the screen stands on now, read by the drag as each event comes: set after a render, never during one.
  const latest = useRef({ focus, handle, enabled, onWalk, onDrag });
  useLayoutEffect(() => {
    latest.current = { focus, handle, enabled, onWalk, onDrag };
  });
  const drag = useRef<WalkDrag | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (box === null) return;
    /** The chip the press began on, while it is held. */
    let chip: HTMLElement | null = null;
    let stopListening: (() => void) | null = null;

    const putBack = (): void => {
      if (chip === null) return;
      chip.style.transform = "";
      chip.style.zIndex = "";
      chip.style.cursor = "";
      chip.style.filter = "";
    };

    const listen = (): void => {
      if (stopListening !== null) return;
      let pending: number | null = null;
      let last: DragPoint | null = null;
      const flush = (): void => {
        pending = null;
        const at = last;
        last = null;
        if (at !== null) made.move(at);
      };
      const settle = (): void => {
        if (pending !== null) window.cancelAnimationFrame(pending);
        pending = null;
        last = null;
      };
      const onMove = (event: PointerEvent): void => {
        last = { id: event.pointerId, x: event.clientX, y: event.clientY };
        if (pending === null) pending = window.requestAnimationFrame(flush);
      };
      const onUp = (event: PointerEvent): void => {
        settle();
        made.release({ id: event.pointerId, x: event.clientX, y: event.clientY });
      };
      const onCancel = (event: PointerEvent): void => {
        settle();
        made.cancel(event.pointerId);
      };
      const onKey = (event: KeyboardEvent): void => {
        if (event.key !== "Escape") return;
        settle();
        made.key(event.key);
      };
      const onBlur = (): void => {
        settle();
        made.cancel();
      };
      // The wheel zooms the map under the chip, so the chip would no longer be under the pointer: the drag is over.
      const onWheel = (): void => {
        settle();
        made.cancel(undefined, true);
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      window.addEventListener("lostpointercapture", onCancel);
      window.addEventListener("keydown", onKey);
      window.addEventListener("blur", onBlur);
      window.addEventListener("wheel", onWheel, { passive: true });
      stopListening = () => {
        settle();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("lostpointercapture", onCancel);
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("blur", onBlur);
        window.removeEventListener("wheel", onWheel);
      };
    };

    const made = createWalkDrag({
      focus: () => latest.current.focus,
      allowed: () => latest.current.enabled && latest.current.handle !== null,
      tileAt: (x, y) => {
        const world = latest.current.handle;
        const canvas = box.querySelector("canvas");
        if (world === null || canvas === null) return null;
        const at = canvasPoint(canvas.getBoundingClientRect(), x, y);
        return at === null ? null : world.tileAt(at);
      },
      // The pointer is over this tile, and no chip: the card names the tile and the walk there, not the team.
      over: (tile) => store.set({ tile, label: null, chip: null }),
      carry: (by) => {
        if (chip === null) return;
        if (by === null) {
          putBack();
          return;
        }
        chip.style.transform = carried(by);
        chip.style.zIndex = "10";
        chip.style.cursor = "grabbing";
        chip.style.filter = "drop-shadow(0 3px 4px rgba(0, 0, 0, 0.55))";
      },
      send: (order) => latest.current.onWalk(order),
      held: (on) => {
        if (on) {
          listen();
          return;
        }
        putBack();
        chip = null;
        stopListening?.();
        stopListening = null;
      },
      dragged: (unit) => latest.current.onDrag?.(unit),
    });
    drag.current = made;

    const onDown = (event: PointerEvent): void => {
      const mark = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-team-mark]") : null;
      const claimed = made.press(mark === null ? null : dragChipOf(mark.dataset.teamUnit, mark.dataset.teamTile), {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        button: event.button,
        kind: event.pointerType,
      });
      if (!claimed || mark === null) return;
      chip = mark;
      try {
        // The chip keeps the pointer: nothing under it, the canvas least, sees the drag.
        mark.setPointerCapture(event.pointerId);
      } catch {
        made.cancel(event.pointerId);
        return;
      }
      event.preventDefault();
    };
    // The click that comes after a drag is not the chip's: it would select the tile the team has just left.
    const onClick = (event: MouseEvent): void => {
      if (!made.consumeClick()) return;
      event.stopPropagation();
      event.preventDefault();
    };
    box.addEventListener("pointerdown", onDown);
    box.addEventListener("click", onClick, true);
    return () => {
      box.removeEventListener("pointerdown", onDown);
      box.removeEventListener("click", onClick, true);
      made.cancel();
      stopListening?.();
      stopListening = null;
      drag.current = null;
    };
  }, [store, boxRef]);

  // The cards going off, or the world going, or another team coming into focus, ends a drag that is under way.
  const unit = focus.unit?.number ?? null;
  const tile = focus.unit?.tile ?? null;
  const usable = enabled && handle !== null;
  useEffect(() => {
    if (!usable || unit === null) drag.current?.cancel();
  }, [usable, unit, tile]);

  return null;
};
