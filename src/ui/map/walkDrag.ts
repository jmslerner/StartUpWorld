/**
 * Walking a dev team by dragging its chip onto a tile, as plain values and one small state machine. The chip is the
 * handle because a press on the canvas pans the camera (src/world/interaction), and the chip already hangs under the
 * team's van. The page (MapWalkDrag.tsx) feeds it the pointer's events and shows what it is told: the chip carried, the
 * tile under the pointer, the order of a drop. Nothing here touches the world's camera or the game's state.
 *
 *   idle -> pressed (a press on the focused team's chip) -> dragging (the pointer is 6 px away) -> dropped | cancelled
 *
 * A press that never gets 6 px away is a click on the chip, as it was. A drop on a tile the walk preview says the team
 * can reach this year sends `{ kind: "moveUnit", unit, tile }`, the very order the Orders panel's Move button sends, so
 * the rules stay the one authority on what a walk is. A drop anywhere else, Escape, a cancelled pointer or a lost
 * capture sends nothing and the chip goes back. Tested in node; the page's wiring is checked in the browser.
 */
import type { MapAction, TileIndex } from "../../map";
import { CLICK_THRESHOLD_PX } from "../../world/interaction/gestures";
import type { TeamFocus } from "./teamFocus";
import { walkPreview } from "./walkPath";

/** How far a press travels before it is a drag and not a click: the map's own threshold for a pan. */
export const DRAG_START_PX = CLICK_THRESHOLD_PX;

/** The sentence the Orders panel adds to its note on walking: after "the tiles it can still reach this year are drawn brighter." */
export const DRAG_HINT = "Drag its number chip onto one of them to walk there.";

/** What the Orders panel adds to that note, with its space: the sentence for a mouse or a trackpad, nothing for a finger, which has no drag. */
export const dragHintFor = (finePointer: boolean): string => (finePointer ? ` ${DRAG_HINT}` : "");

/** The order a drop sends: the one the Move button sends. */
export type MoveOrder = Extract<MapAction, { readonly kind: "moveUnit" }>;

/** The player's team a chip stands for. */
export interface DragChip {
  readonly unit: number;
  /** The tile its van stands on. */
  readonly tile: TileIndex;
}

/** A place of the page the pointer is at, in CSS px, and the pointer it is. */
export interface DragPoint {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export interface DragPress extends DragPoint {
  /** 0 is the main button. */
  readonly button: number;
  /** "mouse", "pen" or "touch": a finger has no drag, the Orders buttons are its way. */
  readonly kind: string;
}

/** What the drag stands on, and the effects it asks for. Every call into it is caught: a drag never throws into the page. */
export interface WalkDragLink {
  /** The team in focus now (teamFocus.ts). */
  focus(): TeamFocus;
  /** Whether a team may be walked by hand now: a fine pointer, the player planning, nothing over the map. */
  allowed(): boolean;
  /** The tile the map draws at a place of the page, or null off the map. Reads the world; changes nothing. */
  tileAt(x: number, y: number): TileIndex | null;
  /** The pointer is over this tile while the chip is carried (null over no tile): the hover store takes it, and the path and card follow. */
  over(tile: TileIndex | null): void;
  /** The chip is carried this far from where it was pressed; null puts it back. */
  carry(by: { readonly dx: number; readonly dy: number } | null): void;
  /** The walk a drop gives: through the same action the Move button uses. */
  send(order: MoveOrder): void;
  /** A chip is held (true) or let go (false): the page listens to the window's pointer events only while one is. */
  held?(on: boolean): void;
  /** The team being dragged, from the 6th px to the end of the drag; null when none is: for the browser checks' probe. */
  dragged?(unit: number | null): void;
}

export interface WalkDrag {
  /**
   * A press, on a chip (null when the press is on anything else: it still clears the last drag's click). True when the
   * drag takes it: the focused team's own chip, with the main button of a mouse or a pen, while walking is allowed.
   */
  press(chip: DragChip | null, at: DragPress): boolean;
  /** The pointer moved. */
  move(at: DragPoint): void;
  /** The pointer was let go: a drop if the press became a drag, else the chip's click. */
  release(at: DragPoint): void;
  /**
   * The pointer was cancelled, or the capture lost, or the page took the drag away: nothing is sent. No id: whichever is
   * held. `buttonDown`: the button is still down and its click will follow, as after Escape, and is to be ignored.
   */
  cancel(id?: number, buttonDown?: boolean): void;
  /** A key was pressed: Escape cancels. */
  key(key: string): void;
  /** True once after a drag the pointer's button is let go of, or Escape ended: the click that follows it is to be ignored. */
  consumeClick(): boolean;
  phase(): "idle" | "pressed" | "dragging";
}

interface Held {
  readonly id: number;
  readonly unit: number;
  readonly tile: TileIndex;
  /** Where the press was. */
  readonly x: number;
  readonly y: number;
  dragging: boolean;
  /** The tile last told as under the pointer; undefined before the first. */
  over: TileIndex | null | undefined;
}

const FAILED = "[map] A dev team's drag met a failure; the game is as it was.";

const guarded = <T>(call: () => T, otherwise: T): T => {
  try {
    return call();
  } catch (error) {
    console.error(FAILED, error);
    return otherwise;
  }
};

export const createWalkDrag = (link: WalkDragLink): WalkDrag => {
  let held: Held | null = null;
  let swallow = false;

  /** The hold ends: the chip goes back if it was carried, and a click may follow if the button is still to come up. */
  const finish = (hold: Held, clickFollows: boolean): void => {
    held = null;
    if (hold.dragging) {
      guarded(() => link.carry(null), undefined);
      guarded(() => link.dragged?.(null), undefined);
      if (clickFollows) swallow = true;
    }
    guarded(() => link.held?.(false), undefined);
  };

  /** Still the focused team's walk, and still allowed: else the drag is over. */
  const stillOn = (hold: Held): boolean => {
    if (!link.allowed()) return false;
    const { unit } = link.focus();
    return unit !== null && unit.number === hold.unit && unit.tile === hold.tile;
  };

  /** The pointer is at `at`: the drag starts at 6 px, then the chip is carried (unless it is about to go back) and the tile under the pointer told. */
  const follow = (hold: Held, at: DragPoint, carried: boolean): void => {
    if (!guarded(() => stillOn(hold), false)) {
      finish(hold, false);
      return;
    }
    if (!hold.dragging) {
      if (Math.hypot(at.x - hold.x, at.y - hold.y) < DRAG_START_PX) return;
      hold.dragging = true;
      guarded(() => link.dragged?.(hold.unit), undefined);
    }
    if (carried) guarded(() => link.carry({ dx: at.x - hold.x, dy: at.y - hold.y }), undefined);
    const tile = guarded(() => link.tileAt(at.x, at.y), null);
    if (tile === hold.over) return;
    hold.over = tile;
    guarded(() => link.over(tile), undefined);
  };

  const move = (at: DragPoint): void => {
    if (held !== null && at.id === held.id) follow(held, at, true);
  };

  /** The order of a drop: only on a tile the walk preview says the team reaches this year, which is the Move button's own price. */
  const drop = (hold: Held, at: DragPoint): void => {
    const tile = guarded(() => link.tileAt(at.x, at.y), null);
    if (tile === null) return;
    const preview = guarded(() => walkPreview(link.focus(), tile), null);
    // A tile beyond the moves left has a cost and no path; water, ground not explored and the team's own tile have no preview.
    if (preview === null || preview.path.length === 0) return;
    guarded(() => link.send({ kind: "moveUnit", unit: hold.unit, tile }), undefined);
  };

  return {
    press: (chip, at) => {
      swallow = false;
      // Another press while one is held: the one held was lost track of, or is another pointer's. It is let go, with nothing sent.
      if (held !== null) finish(held, false);
      if (chip === null || at.button !== 0 || at.kind === "touch") return false;
      if (!guarded(() => link.allowed(), false)) return false;
      const { unit } = guarded(() => link.focus(), null) ?? { unit: null };
      if (unit === null || chip.unit !== unit.number || chip.tile !== unit.tile) return false;
      held = { id: at.id, unit: unit.number, tile: unit.tile, x: at.x, y: at.y, dragging: false, over: undefined };
      guarded(() => link.held?.(true), undefined);
      return true;
    },
    move,
    release: (at) => {
      const hold = held;
      if (hold === null || at.id !== hold.id) return;
      // The pointer's last place counts, though no move was seen for it.
      follow(hold, at, false);
      if (held !== hold) return;
      finish(hold, true);
      if (hold.dragging) drop(hold, at);
    },
    cancel: (id, buttonDown = false) => {
      if (held === null || (id !== undefined && id !== held.id)) return;
      finish(held, buttonDown);
    },
    key: (key) => {
      if (key !== "Escape" || held === null) return;
      // The button is still down: it comes up over wherever it is, and the chip's click would follow.
      finish(held, true);
    },
    consumeClick: () => {
      const was = swallow;
      swallow = false;
      return was;
    },
    phase: () => (held === null ? "idle" : held.dragging ? "dragging" : "pressed"),
  };
};

/** A place of the page as a place of the canvas whose box is `rect`, in CSS px from its corner; null outside it. */
export const canvasPoint = (
  rect: { readonly left: number; readonly top: number; readonly width: number; readonly height: number },
  x: number,
  y: number,
): { readonly x: number; readonly y: number } | null => {
  const at = { x: x - rect.left, y: y - rect.top };
  const inside = at.x >= 0 && at.y >= 0 && at.x <= rect.width && at.y <= rect.height;
  return inside && rect.width > 0 && rect.height > 0 ? at : null;
};

const WHOLE = /^\d+$/;

/** The chip a mark's attributes name: the player's team's number and its tile; null for a rival's, and one the panels do not name. */
export const dragChipOf = (unit: string | null | undefined, tile: string | null | undefined): DragChip | null =>
  typeof unit === "string" && typeof tile === "string" && WHOLE.test(unit) && WHOLE.test(tile) ? { unit: Number(unit), tile: Number(tile) } : null;
