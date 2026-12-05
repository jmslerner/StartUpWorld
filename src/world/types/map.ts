/**
 * The map view's input: plain data built outside the world (src/scene/mapScene.ts) from a map career's state, as the
 * player sees it through its fog, like the office and market scenes; and the handle the map's own world is driven
 * through. Types only, taken from the world's other type files. Re-exported by ../types.
 */

import type { Vec3Like } from "./geometry";
import type { ScreenPoint } from "./handle";
import type { InteractableTarget } from "./interaction";
import type { MarketSeatState } from "./market";
import type { QualityLevel } from "./system";

/** The six kinds of city, as the world draws them: the rules' CityType, word for word. */
export type MapCityType = "consumerMetro" | "techValley" | "financeHub" | "universityTown" | "powerTown" | "offshoreHub";

/** What the player knows of a tile's ground: 0 water, 1 land, 2 hills, 3 not explored yet (its ground withheld). */
export type MapGround = 0 | 1 | 2 | 3;

export interface MapCity {
  readonly id: number;
  readonly name: string;
  readonly type: MapCityType;
  readonly tile: number;
}

export interface MapOffice {
  /** 0 is the player. */
  readonly seat: number;
  readonly cityId: number;
  /** Its city's tile. */
  readonly tile: number;
  readonly hq: boolean;
  /** 0 to 3: its rank by seat among the offices in its city. */
  readonly slot: number;
}

/** A dev team as the map draws it: a van. */
export interface MapUnitMark {
  /** Its company's seat; 0 is the player. */
  readonly seat: number;
  readonly tile: number;
  /** 0 to 3: its rank on its tile, by seat and then by the team's number. */
  readonly slot: number;
}

export interface MapCompany {
  readonly seat: number;
  readonly name: string;
  readonly state: MarketSeatState;
}

export interface MapScene {
  /** `${seed}:${width}x${height}`: another one is another map. */
  readonly runId: string;
  readonly width: number;
  readonly height: number;
  /** Per tile, row by row: a MapGround; 3 exactly where fog is 0. */
  readonly ground: Uint8Array;
  /** Per tile: 0 unexplored, 1 seen, 2 in view. */
  readonly fog: Uint8Array;
  /** Per tile in view: the seat with the most users, the lower on a tie; else -1. */
  readonly owner: Int8Array;
  /** The cities the player has seen and any it has an office in, by id. */
  readonly cities: readonly MapCity[];
  /** The offices in those cities, by city id, then seat. */
  readonly offices: readonly MapOffice[];
  /** The player's dev teams, and a rival's on a tile in view: four to a tile at most, by tile, then slot. */
  readonly units: readonly MapUnitMark[];
  /** Per tile: 1 where the map draws the focused team's reach; null while it draws none. */
  readonly reach: Uint8Array | null;
  /** In seat order. */
  readonly companies: readonly MapCompany[];
}

/** Where each city shown is drawn on the canvas, for the labels over them: the point over its piece, in CSS px. */
export interface MapScreenMarks {
  readonly cities: readonly { readonly id: number; readonly at: ScreenPoint }[];
}

/** Figures read from the map's renderer: what the lab page shows and the browser check measures. */
export interface MapWorldStats {
  /** What the world was made at. */
  readonly quality: QualityLevel;
  /** The sun casts: true on "high" until the quality governor sheds the shadows. */
  readonly shadows: boolean;
  /** Of the last frame drawn, the shadow pass included while `shadows`. */
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly framesDrawn: number;
  /** Width × height of the map shown; 0 before one and once disposed. */
  readonly tiles: number;
}

/** The map's own world, as the view drives it. */
export interface MapWorldHandle {
  /** Draw this map. The same object again changes nothing; another run or size is framed whole, at once. */
  setMap(scene: MapScene): void;
  /** Canvas CSS size changed. */
  resize(width: number, height: number): void;
  /** Highlight a target as selected (null clears). */
  setSelected(target: InteractableTarget | null): void;
  /** Where a target is drawn, in canvas CSS px (a tile: the centre of its footing); null when it is not on the map. */
  project(target: InteractableTarget): ScreenPoint | null;
  /** Where a world point is drawn, in canvas CSS px, with the camera as it stands; null once disposed. */
  projectPoint(point: Vec3Like): ScreenPoint | null;
  /**
   * The tile the map draws at a canvas point (CSS px from its corner), as hovering would name it; null off the canvas,
   * with no map, and once disposed. Reads the picture only: it moves no camera and asks for no frame.
   */
  tileAt(screen: ScreenPoint): number | null;
  /** Where each city shown is drawn, those on the canvas only; null before a map. */
  mapMarks(): MapScreenMarks | null;
  /** Back to the whole map. */
  resetCamera(): void;
  /**
   * Bring a tile into view: where its footing is drawn off the canvas, or within 48 CSS px of its edge, the camera
   * glides to it at the zoom it has; otherwise nothing moves. A tile the map lacks, or no map: nothing.
   */
  showTile(tile: number): void;
  /**
   * Draw these tiles as a walk's path, in the path's colour through the tiles' own colours (no mesh, no draw call); the
   * last path's tiles go back to their own. Null or none clears it. It is kept as the map changes within a run and ends
   * with another map; a tile not explored yet stays as the fog draws it. Asks for a frame only when the path changed.
   */
  setPath(tiles: readonly number[] | null): void;
  /** Pause/resume the render loop (tab hidden, canvas off-screen). */
  setPaused(paused: boolean): void;
  stats(): MapWorldStats;
  /** Take the graphics context away, as a browser may at any time, and give it back: for checking the view. */
  loseContext(): void;
  restoreContext(): void;
  /** Calls `listener` right after every frame drawn, until the function returned is called (or the world goes). */
  onFrame(listener: () => void): () => void;
  dispose(): void;
}
