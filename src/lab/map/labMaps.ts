/**
 * The map lab's maps: a map career made from a seed at one of two sizes, played by the bots for some years, and drawn
 * as the player would see it, or with everything in view. Also the options the page's address gives, and the tiles a
 * browser check can point at. Nothing here reaches the game: the lab makes its own careers and keeps them to itself.
 */
import { takeBaselineTurn, takeRivalTurn } from "../../ai/map/takeTurn";
import { newGameSetup } from "../../ai/names";
import { MAP_CAREER, type MapCareerConfig } from "../../config";
import { isCpuKind } from "../../engine/career";
import { CAREER_PITCHES } from "../../engine/index";
import type { Company } from "../../engine/types";
import { createMapCareer, endYear, neighbourTiles, startYear, tileDistance, type MapCareerState } from "../../map/index";
import { mapSceneFor } from "../../scene/mapScene";
import type { MapScene } from "../../world/types/map";

export type MapLabSize = "36x25" | "128x80";

export interface MapLabOptions {
  readonly seed: number;
  readonly size: MapLabSize;
  /** Years the bots play before the map is drawn. */
  readonly years: number;
  /** Everything in view: the cities, offices and tiles the player has not seen included. */
  readonly reveal: boolean;
}

export const MAP_LAB_DEFAULTS: MapLabOptions = Object.freeze({ seed: 1, size: "36x25", years: 0, reveal: false });

const PLAYER_NAME = "Your Startup";
const MAX_SEED = 0xffffffff;
/** The most years the lab plays; a career that ends sooner stops there. */
const MAX_YEARS = 48;
/** The largest seed and the most years the address and the page's fields take. */
export const MAP_LAB_LIMITS = Object.freeze({ seed: MAX_SEED, years: MAX_YEARS });
/** The large map's cities: eight of each type (the most the names can go to is ten). */
const LARGE_COUNT = 48;
const LARGE_EACH = 8;

/** The career's own numbers at 36 × 25; at 128 × 80, the grid and its cities made larger. */
export const labMapConfig = (size: MapLabSize): MapCareerConfig => {
  if (size === "36x25") return MAP_CAREER;
  const { grid, cities } = MAP_CAREER.map;
  const bag = { consumerMetro: LARGE_EACH, techValley: LARGE_EACH, financeHub: LARGE_EACH, universityTown: LARGE_EACH, powerTown: LARGE_EACH, offshoreHub: LARGE_EACH };
  return {
    ...MAP_CAREER,
    map: { ...MAP_CAREER.map, grid: { ...grid, width: 128, height: 80 }, cities: { ...cities, count: LARGE_COUNT, bag } },
  };
};

/**
 * A map career from the options' seed, played for their years as the simulator plays one (src/sim/runMap.ts): each
 * year opened, every mover's turn taken by the bot its seat calls for, the year ended; it stops early if the career
 * ends. With `reveal`, the player's fog is all in view, but only for the drawing: the bots played on their own fog.
 */
export const labMapCareer = (options: MapLabOptions): MapCareerState => {
  const { seed, years, reveal } = options;
  const config = labMapConfig(options.size);
  let state = createMapCareer(newGameSetup(seed, PLAYER_NAME, "human", CAREER_PITCHES), seed, config);
  for (let year = 0; year < years && state.outcome === null; year++) {
    let now = startYear(state, seed, config).state;
    for (const id of now.map.turnOrder) {
      const bot = isCpuKind((now.companies[id] as Company).controller) ? takeRivalTurn : takeBaselineTurn;
      now = bot(now, id, seed, config).state;
    }
    state = endYear(now, seed, config).state;
  }
  if (!reveal) return state;
  const fog = state.map.fog.map((seen, id) => (id === 0 ? new Uint8Array(seen.length).fill(2) : seen));
  return { ...state, map: { ...state.map, fog } };
};

export const labMapScene = (options: MapLabOptions): MapScene => mapSceneFor({ state: labMapCareer(options), seed: options.seed });

/**
 * Tiles for a check to point at, in tile order: open land at least `hexes` hexes from every city shown, whose six
 * neighbours are all on the grid and open land too, so nothing standing nearby can be what the pointer meets.
 */
export const hoverTiles = (scene: MapScene, hexes: number): number[] => {
  const { width, height, ground, cities } = scene;
  const land = (tile: number): boolean => ground[tile] === 1;
  const found: number[] = [];
  for (let tile = 0; tile < width * height; tile++) {
    if (!land(tile)) continue;
    const around = neighbourTiles(tile, width, height);
    if (around.length !== 6 || !around.every(land)) continue;
    if (cities.some((city) => tileDistance(tile, city.tile, width) < hexes)) continue;
    found.push(tile);
  }
  return found;
};

const params = (query: string): URLSearchParams => {
  try {
    return new URLSearchParams(query);
  } catch {
    return new URLSearchParams();
  }
};

/** A count as the office lab reads one (src/lab/labScene.ts): digits only, else 0; above `max`, `max`; missing, `missing`. */
const readCount = (given: string | null, missing: number, max: number): number => {
  if (given === null) return missing;
  if (!/^\d+$/.test(given)) return 0;
  // Hundreds of digits make Infinity, which is no number: past the largest, every count is the largest.
  const value = Number(given);
  return value > max ? max : Math.floor(value);
};

/** `?seed=9&size=128x80&years=3&reveal=1&panel=0`: whatever is left out has its usual value, and nonsense is read as nothing. */
export const mapLabOptionsFromQuery = (query: string): MapLabOptions & { readonly panelOpen: boolean } => {
  const given = params(query);
  const size = given.get("size");
  return {
    seed: readCount(given.get("seed"), MAP_LAB_DEFAULTS.seed, MAX_SEED),
    size: size === "36x25" || size === "128x80" ? size : MAP_LAB_DEFAULTS.size,
    years: readCount(given.get("years"), MAP_LAB_DEFAULTS.years, MAX_YEARS),
    reveal: given.get("reveal") === "1",
    panelOpen: given.get("panel") !== "0",
  };
};
