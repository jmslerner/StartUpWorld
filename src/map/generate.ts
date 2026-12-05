// The map generator (docs/map-career-rules.md, B3 and B4): terrain from seeded value noise, the cities from the bag,
// each tile's demand, the four homes, and the fairness check that redraws a map whose startups start too unevenly.
// Every roll comes from one stream per try, `streamSeed(seed, try, STREAM.mapGen)`, drawn in a fixed order: the
// noise lattice, the bag's shuffle, each city's tile and name, the Incumbent's home, then the three startups' homes.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { nextFloat01, nextIntInclusive, STREAM, streamSeed } from "../engine/rng";
import { CITY_NAMES } from "./cityNames";
import { tileDistance, tilesWithin } from "./hex";
import type { City, CityType, MapGrid, TileIndex } from "./types";

/** The startups that draw a home beside the Incumbent's: the player and two rivals. */
const STARTUPS = 3;

const WATER = 0;
const LAND = 1;
const HILLS = 2;

/** One kept try: the map, the homes (the Incumbent's first, then the startups' in seat order) and their spread. */
export interface DrawnMap {
  readonly grid: MapGrid;
  readonly cities: readonly City[];
  readonly homes: readonly number[];
  readonly spread: number;
}

export interface GeneratedMap extends DrawnMap {
  readonly tries: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Value noise ranked into terrain. A lattice of random values every `noiseCell` tiles is smoothed across each cell;
 * odd rows sit half a tile to the right, as they are drawn. The lowest `waterShare` of the tiles are water and the
 * highest `hillsShare` hills, ties broken by tile index.
 */
const drawTerrain = (rng: number, config: MapCareerConfig): { rng: number; terrain: Uint8Array } => {
  const { width, height, waterShare, hillsShare, noiseCell } = config.map.grid;
  const latticeWidth = Math.floor(width / noiseCell) + 2;
  const latticeHeight = Math.floor(height / noiseCell) + 2;
  const lattice = new Float64Array(latticeWidth * latticeHeight);
  let state = rng;
  for (let i = 0; i < lattice.length; i++) {
    const draw = nextFloat01(state);
    state = draw.rng;
    lattice[i] = draw.value;
  }
  const at = (column: number, row: number): number => lattice[row * latticeWidth + column] as number;

  const tiles = width * height;
  const noise = new Float64Array(tiles);
  for (let tile = 0; tile < tiles; tile++) {
    const row = Math.floor(tile / width);
    const x = (tile - row * width + (row & 1) / 2) / noiseCell;
    const y = row / noiseCell;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const sx = smooth(x - cx);
    const sy = smooth(y - cy);
    const top = at(cx, cy) + (at(cx + 1, cy) - at(cx, cy)) * sx;
    const bottom = at(cx, cy + 1) + (at(cx + 1, cy + 1) - at(cx, cy + 1)) * sx;
    noise[tile] = top + (bottom - top) * sy;
  }

  const terrain = new Uint8Array(tiles).fill(LAND);
  for (const tile of rankedEnd(noise, Math.round(waterShare * tiles), false)) terrain[tile] = WATER;
  for (const tile of rankedEnd(noise, Math.round(hillsShare * tiles), true)) terrain[tile] = HILLS;
  return { rng: state, terrain };
};

/** The value at `rank` (from 0) of `values` sorted ascending, found by quickselect on a copy. */
const valueAtRank = (values: Float64Array, rank: number): number => {
  const a = values.slice();
  let lo = 0;
  let hi = a.length - 1;
  while (lo < hi) {
    const pivot = a[(lo + hi) >> 1] as number;
    let i = lo;
    let j = hi;
    while (i <= j) {
      while ((a[i] as number) < pivot) i++;
      while ((a[j] as number) > pivot) j--;
      if (i <= j) {
        const swap = a[i] as number;
        a[i] = a[j] as number;
        a[j] = swap;
        i++;
        j--;
      }
    }
    if (rank <= j) hi = j;
    else if (rank >= i) lo = i;
    else break;
  }
  return a[rank] as number;
};

/**
 * The `count` tiles that a ranking by (value, tile index) puts lowest, or with `highest` highest, found without
 * sorting the tiles: every tile beyond the cut value, then the tiles at the cut value in rank order.
 */
const rankedEnd = (values: Float64Array, count: number, highest: boolean): TileIndex[] => {
  if (count <= 0) return [];
  const tiles = values.length;
  const cut = valueAtRank(values, highest ? tiles - count : count - 1);
  const found: TileIndex[] = [];
  for (let tile = 0; tile < tiles; tile++) {
    const value = values[tile] as number;
    if (highest ? value > cut : value < cut) found.push(tile);
  }
  for (let i = 0; i < tiles && found.length < count; i++) {
    const tile = highest ? tiles - 1 - i : i;
    if (values[tile] === cut) found.push(tile);
  }
  return found;
};

/**
 * The bag shuffled, then each city in turn on a tile drawn from those still allowed (land, inside the margin,
 * `minSpacing` from every city placed) with a name drawn from its type's list. Null when no tile is left.
 */
const drawCities = (rng: number, terrain: Uint8Array, config: MapCareerConfig): { rng: number; cities: City[] } | null => {
  const { width, height } = config.map.grid;
  const { minSpacing, edgeMargin, bag } = config.map.cities;
  let state = rng;

  const types: CityType[] = [];
  for (const type of Object.keys(bag) as CityType[]) {
    for (let i = 0; i < bag[type]; i++) types.push(type);
  }
  for (let i = types.length - 1; i > 0; i--) {
    const draw = nextIntInclusive(state, 0, i);
    state = draw.rng;
    const swap = types[i] as CityType;
    types[i] = types[draw.value] as CityType;
    types[draw.value] = swap;
  }

  // The tiles still allowed, in index order.
  let open: TileIndex[] = [];
  for (let row = edgeMargin; row < height - edgeMargin; row++) {
    for (let column = edgeMargin; column < width - edgeMargin; column++) {
      const tile = row * width + column;
      if (terrain[tile] === LAND) open.push(tile);
    }
  }
  const namesLeft = Object.fromEntries(
    (Object.keys(CITY_NAMES) as CityType[]).map((type) => [type, CITY_NAMES[type].slice()]),
  ) as Record<CityType, string[]>;

  const tooNear = new Uint8Array(width * height);
  const cities: City[] = [];
  for (const type of types) {
    if (open.length === 0) return null;
    const tileDraw = nextIntInclusive(state, 0, open.length - 1);
    state = tileDraw.rng;
    const tile = open[tileDraw.value] as TileIndex;
    for (const near of tilesWithin(tile, minSpacing - 1, width, height)) tooNear[near] = 1;
    open = open.filter((other) => tooNear[other] === 0);

    const names = namesLeft[type];
    if (names.length === 0) throw new Error(`The bag holds more ${type} cities than there are names for.`);
    const nameDraw = nextIntInclusive(state, 0, names.length - 1);
    state = nameDraw.rng;
    const [name] = names.splice(nameDraw.value, 1);
    cities.push({ id: cities.length, name: name as string, type, tile });
  }
  return { rng: state, cities };
};

/**
 * Each tile's demand: over the cities within `demand.radius` hexes, the city type's demand times `falloff` once per
 * hex of distance. Hills count `hillsDemand`, water nothing. Scaled so the whole map sums to 1.
 */
export const demandFor = (
  width: number,
  height: number,
  terrain: Uint8Array,
  cities: readonly City[],
  config: MapCareerConfig,
): Float64Array => {
  const { radius, falloff } = config.map.demand;
  const weightByDistance: number[] = [1];
  for (let d = 1; d <= radius; d++) weightByDistance.push((weightByDistance[d - 1] as number) * falloff);

  const demand = new Float64Array(width * height);
  for (const city of cities) {
    const cityDemand = config.map.cityTypes[city.type].demand;
    for (const tile of tilesWithin(city.tile, radius, width, height)) {
      const d = tileDistance(city.tile, tile, width);
      demand[tile] = (demand[tile] as number) + cityDemand * (weightByDistance[d] as number);
    }
  }
  let total = 0;
  for (let tile = 0; tile < demand.length; tile++) {
    if (terrain[tile] === WATER) demand[tile] = 0;
    else if (terrain[tile] === HILLS) demand[tile] = (demand[tile] as number) * config.map.grid.hillsDemand;
    total += demand[tile] as number;
  }
  if (total > 0) {
    for (let tile = 0; tile < demand.length; tile++) demand[tile] = (demand[tile] as number) / total;
  }
  return demand;
};

/** The Incumbent's branch cities: the `incumbentBranches` cities nearest its home, the lower id on a tie. */
export const incumbentBranchCities = (
  cities: readonly City[],
  homeCityId: number,
  width: number,
  config: MapCareerConfig,
): number[] => {
  const home = cities[homeCityId];
  if (home === undefined) throw new Error(`There is no city ${homeCityId}.`);
  return cities
    .filter((city) => city.id !== homeCityId)
    .map((city) => ({ id: city.id, distance: tileDistance(home.tile, city.tile, width) }))
    .sort((a, b) => a.distance - b.distance || a.id - b.id)
    .slice(0, config.map.homes.incumbentBranches)
    .map((city) => city.id);
};

/**
 * The Incumbent's home, one of the consumer metros, then the startups' homes in seat order, each drawn from the cities
 * that are not a consumer metro, not one of the Incumbent's branch cities and `minHomeSpacing` from every home chosen.
 * Null when a startup has nowhere to go.
 */
const drawHomes = (rng: number, cities: readonly City[], config: MapCareerConfig): number[] | null => {
  const { width } = config.map.grid;
  const { minHomeSpacing } = config.map.homes;
  const metros = cities.filter((city) => city.type === "consumerMetro");
  if (metros.length === 0) return null;
  let draw = nextIntInclusive(rng, 0, metros.length - 1);
  const incumbent = (metros[draw.value] as City).id;
  const branches = incumbentBranchCities(cities, incumbent, width, config);

  const homes = [incumbent];
  for (let seat = 0; seat < STARTUPS; seat++) {
    const open = cities.filter(
      (city) =>
        city.type !== "consumerMetro" &&
        !branches.includes(city.id) &&
        homes.every((home) => tileDistance((cities[home] as City).tile, city.tile, width) >= minHomeSpacing),
    );
    if (open.length === 0) return null;
    draw = nextIntInclusive(draw.rng, 0, open.length - 1);
    homes.push((open[draw.value] as City).id);
  }
  return homes;
};

/**
 * How unevenly the startups start: each one's score is the demand within `fairnessRange` hexes of its home, a tile
 * within `contestedRadius` of another company's home counting `contestedWeight`; the spread is (best − worst) ÷ best.
 */
const spreadOf = (grid: MapGrid, cities: readonly City[], homes: readonly number[], config: MapCareerConfig): number => {
  const { width, height, demand } = grid;
  const { fairnessRange, contestedRadius, contestedWeight } = config.map.homes;
  const homeTiles = homes.map((home) => (cities[home] as City).tile);
  const nearHome = homeTiles.map((home) => tilesWithin(home, contestedRadius, width, height));
  const scores = homeTiles.slice(1).map((own, startup) => {
    const contested = new Uint8Array(width * height);
    nearHome.forEach((near, seat) => {
      if (seat !== startup + 1) for (const tile of near) contested[tile] = 1;
    });
    let score = 0;
    for (const tile of tilesWithin(own, fairnessRange, width, height)) {
      score += (demand[tile] as number) * (contested[tile] === 1 ? contestedWeight : 1);
    }
    return score;
  });
  const best = Math.max(...scores);
  const worst = Math.min(...scores);
  return (best - worst) / best;
};

/**
 * Try `attempt` of a seed's map, from its own stream. Null when the cities or the homes could not all be placed.
 * Throws when the city bag does not hold `cities.count` cities.
 */
export const drawMap = (seed: number, attempt: number, config: MapCareerConfig): DrawnMap | null => {
  const { bag, count } = config.map.cities;
  const inBag = Object.values(bag).reduce((sum, n) => sum + n, 0);
  if (inBag !== count) throw new Error(`The city bag holds ${inBag} cities, not the ${count} of cities.count.`);
  const { width, height } = config.map.grid;
  const drawnTerrain = drawTerrain(streamSeed(seed, attempt, STREAM.mapGen), config);
  const { terrain } = drawnTerrain;
  const drawnCities = drawCities(drawnTerrain.rng, terrain, config);
  if (drawnCities === null) return null;
  const { cities } = drawnCities;
  const homes = drawHomes(drawnCities.rng, cities, config);
  if (homes === null) return null;

  const cityAt = new Int16Array(width * height).fill(-1);
  for (const city of cities) cityAt[city.tile] = city.id;
  const grid: MapGrid = { width, height, terrain, demand: demandFor(width, height, terrain, cities, config), cityAt };
  return { grid, cities, homes, spread: spreadOf(grid, cities, homes, config) };
};

/**
 * A seed's map: the first try whose spread is at most `maxSpread`, or else the fairest of `homes.tries` tries (the
 * earlier on a tie), with `tries` then equal to `homes.tries`. Throws only if no try could place everything.
 */
export const generateMap = (seed: number, config: MapCareerConfig = MAP_CAREER): GeneratedMap => {
  const { maxSpread, tries } = config.map.homes;
  let fairest: DrawnMap | null = null;
  for (let attempt = 1; attempt <= tries; attempt++) {
    const drawn = drawMap(seed, attempt, config);
    if (drawn === null) continue;
    if (drawn.spread <= maxSpread) return { ...drawn, tries: attempt };
    if (fairest === null || drawn.spread < fairest.spread) fairest = drawn;
  }
  if (fairest === null) throw new Error(`No map could be drawn for seed ${seed} in ${tries} tries.`);
  return { ...fairest, tries };
};
