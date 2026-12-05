/**
 * The walk a dev team would take to the tile under the pointer, as plain values: the tiles of its cheapest path, what it
 * costs, and the words for the hover card ("Dev team 2: 3 of 5 moves", "Too far: 7 moves, 5 left"). Pure: it reads the
 * walk the focus holds (teamFocus.ts), which is the rules' own (`walkCosts`), over ground the player has seen, so the
 * cost is the one the Orders panel's Move button prints and no path ever crosses what the fog hides.
 *
 * `watchWalkPath` is the thin half: it hands the map world the path as the pointer moves, one call for each change and
 * none for a pointer that moves over the same tile, and takes it off when there is none. It never touches the game.
 */
import type { TileIndex } from "../../map";
import type { HoverStore } from "./hoverStore";
import type { TeamFocus } from "./teamFocus";

export interface WalkPreview {
  /** The tile hovered. */
  readonly tile: TileIndex;
  /** What the cheapest walk there costs in moves, the moves left or not. */
  readonly cost: number;
  /** The moves the focused team has left this year. */
  readonly movesLeft: number;
  /**
   * The tiles of the walk, the first step first and the hovered tile last; the team's own tile is where it starts and
   * is not one. None when the team cannot walk there this year: a tile beyond the moves left has a cost and no path.
   */
  readonly path: readonly TileIndex[];
  /** For the card: "Dev team 2: 3 of 5 moves" within the moves left, else "Too far: 7 moves, 5 left". */
  readonly text: string;
}

const moves = (count: number): string => `${count} ${count === 1 ? "move" : "moves"}`;

/** The walk's tiles from `from`'s first step to `to`, by the tile each was reached from; null for a chain that does not end at `from`. */
const followed = (prev: Int32Array, from: TileIndex, to: TileIndex): TileIndex[] | null => {
  const path: TileIndex[] = [];
  let at = to;
  // A chain of the walk's own is as long as the map at the most; a longer one is not the walk's.
  for (let guard = prev.length; at !== from; guard--) {
    if (at < 0 || guard <= 0) return null;
    path.push(at);
    at = prev[at] as number;
  }
  return path.reverse();
};

/**
 * What the focused team's walk to `tile` is, or null where a walk says nothing: no team in focus, no tile, the team's own
 * tile, and every tile it has no way to (water, ground not explored, ground cut off from it), none of which the card
 * says a word of a walk about.
 */
export const walkPreview = (focus: TeamFocus, tile: TileIndex | null): WalkPreview | null => {
  if (focus.unit === null || tile === null) return null;
  const { unit, walk } = focus;
  if (!Number.isInteger(tile) || tile < 0 || tile >= walk.cost.length || tile === unit.tile) return null;
  const cost = walk.cost[tile] as number;
  if (cost < 0) return null;
  const movesLeft = unit.movesLeft;
  if (cost > movesLeft) return { tile, cost, movesLeft, path: [], text: `Too far: ${moves(cost)}, ${movesLeft} left` };
  const path = followed(walk.prev, unit.tile, tile);
  if (path === null) return null;
  return { tile, cost, movesLeft, path, text: `Dev team ${unit.number}: ${cost} of ${moves(movesLeft)}` };
};

/** Where a path is drawn: the map world's handle, or a stand-in. */
export interface PathSink {
  setPath(tiles: readonly TileIndex[] | null): void;
}

/** What the watch stands on: the team in focus, the world to draw on, and whether a path may show at all now. */
export interface WalkPathLink {
  readonly focus: TeamFocus;
  /** The live world; null before there is one and while it cannot draw. */
  readonly sink: PathSink | null;
  /** The cards' own gate: a fine pointer, the player planning, and nothing over the map. */
  readonly on: boolean;
}

export interface WalkPathWatch {
  /** The screen stands on something else now: read the pointer's tile again and draw what it gives. */
  update(link: WalkPathLink): void;
  /** The path the map was given and shows now; null for none. */
  shown(): readonly TileIndex[] | null;
  /** Stop listening, and take the path off the map. Safe to say twice. */
  dispose(): void;
}

const FAILED = "[map] The walk's path could not be drawn; the map keeps what it had.";

const sameTiles = (a: readonly TileIndex[] | null, b: readonly TileIndex[] | null): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((tile, at) => tile === b[at]));

/**
 * Keep the map world's path as the hover store's tile and the focus say. The map is asked once for each change of the
 * path (never for a pointer that moves within a tile, a word for the same tile, or a chip's enter and leave), and given
 * a copy. A world that throws is told of in the console, and neither the store that moved the pointer nor the next
 * path is stopped by it. A new world is given the path again; the one it replaces is left alone.
 *
 * `told` is called with the path shown whenever that changes, and with null when it goes: for the browser checks' probe.
 */
export const watchWalkPath = (hovers: HoverStore, first: WalkPathLink, told?: (path: readonly TileIndex[] | null) => void): WalkPathWatch => {
  let link = first;
  let live = true;
  /** The path the world `drawnOn` was last given, null for none. */
  let shown: readonly TileIndex[] | null = null;
  let drawnOn: PathSink | null = null;

  const wanted = (): readonly TileIndex[] | null => {
    if (!link.on || link.sink === null) return null;
    const { path } = walkPreview(link.focus, hovers.get().tile) ?? { path: null };
    return path === null || path.length === 0 ? null : path;
  };

  /** `again`: the world may have lost the path (another map), so a path to show is given it even if it is the one shown. */
  const settle = (again: boolean): void => {
    if (!live) return;
    try {
      const before = shown;
      const sink = link.sink;
      const next = wanted();
      // Another world shows none of ours, and none shows nothing.
      if (sink !== drawnOn) {
        drawnOn = sink;
        shown = null;
      }
      if (sink !== null && (!sameTiles(next, shown) || (again && next !== null))) {
        try {
          sink.setPath(next === null ? null : [...next]);
          shown = next;
        } catch (error) {
          console.error(FAILED, error);
        }
      }
      if (!sameTiles(shown, before)) told?.(shown);
    } catch (error) {
      console.error(FAILED, error);
    }
  };

  const off = hovers.subscribe(() => settle(false));
  settle(false);

  return {
    update: (next) => {
      if (!live) return;
      link = next;
      settle(true);
    },
    shown: () => shown,
    dispose: () => {
      if (!live) return;
      live = false;
      off();
      const sink = drawnOn;
      const was = shown;
      shown = null;
      drawnOn = null;
      try {
        if (sink !== null && was !== null) sink.setPath(null);
      } catch (error) {
        console.error(FAILED, error);
      }
      if (was !== null) told?.(null);
    },
  };
};
