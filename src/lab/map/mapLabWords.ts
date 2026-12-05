/**
 * Every word the map lab page shows, in one place so that a test can read them. Plain words; nothing here names a
 * company, a product or a person. The 3D map's own words (its description, its notes) are the world's (mapWords.ts).
 */
import type { InteractableHit } from "../../world/types";
import type { MapLabSize } from "./labMaps";
import type { MapLabStats, MapLabStatus } from "./mapLab";

export const MAP_LAB_WORDS = {
  title: "Map lab",
  intro: "A map career's map, drawn from a seed. Nothing here is saved and nothing reaches the game.",
  showControls: "Controls",
  hideControls: "Hide controls",
  seed: "Seed",
  size: "Map size",
  years: "Years played",
  reveal: "Show the whole map",
  wholeMap: "Whole map",
  shown: "Show the 3D view",
  figures: "Figures",
  pointer: "Pointer",
  off: "The 3D view is switched off.",
  cannotDraw: (seed: number): string => `No map could be drawn for seed ${seed}.`,
} as const;

/** The two map sizes, as the list of sizes names them. */
export const MAP_SIZE_NAMES: Readonly<Record<MapLabSize, string>> = { "36x25": "36 × 25", "128x80": "128 × 80" };

/** How the view stands, in the office lab's words (src/lab/labWords.ts). */
const STATUS_WORDS: Readonly<Record<MapLabStatus, string>> = {
  starting: "opening",
  running: "running",
  unsupported: "cannot be shown on this device",
  "context-lost": "stopped drawing",
  off: "switched off",
  failed: "failed",
};

const number = (value: number): string => value.toLocaleString("en-US");

/** The figures read from the map's renderer, one to a line. */
export const mapFigureLines = (stats: MapLabStats): readonly string[] => [
  `View: ${STATUS_WORDS[stats.status]}`,
  `Quality: ${stats.quality}, shadows ${stats.shadows ? "on" : "off"}`,
  `Draw calls: ${number(stats.drawCalls)}`,
  `Triangles: ${number(stats.triangles)}`,
  `Tiles: ${number(stats.tiles)}`,
  `Frames in the last second: ${number(stats.framesLastSecond)}`,
];

/** What the pointer is over: "Pointer: Open land, tile 412", or "Pointer: none". A city is its tile, by its name. */
export const pointerLine = (hit: InteractableHit | null): string => {
  if (hit === null) return `${MAP_LAB_WORDS.pointer}: none`;
  const where = hit.target.kind === "tile" ? `, tile ${hit.target.tile}` : "";
  return `${MAP_LAB_WORDS.pointer}: ${hit.label}${where}`;
};
