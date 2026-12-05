// Dev teams (docs/map-career-rules.md, B20 and rulings 31 to 35): what a team costs, how many a company may hold,
// where a team can walk and what the walk costs, what it sees, and the Product work it adds where it stands. Everything
// here is pure: it reads a map and changes nothing. A walk's costs are whole steps, only ever added and compared, so
// a replay is the same in every runtime.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { rulesForTurn } from "../engine/career";
import type { CompanyId } from "../engine/types";
import { neighbourTiles, tilesWithin } from "./hex";
import { branchesOf, cityOf } from "./reach";
import type { MapCareerState, MapState, MapUnit, TileIndex, YearBook } from "./types";

// ── What a team costs, and how many a company may hold ──

/** A team's price, paid at once: `devTeam.priceSalaryYears` of the year's salary, in whole dollars. */
export const unitPrice = (state: MapCareerState, config: MapCareerConfig = MAP_CAREER): number =>
  Math.round(config.map.units.devTeam.priceSalaryYears * rulesForTurn(config, state.turn).salary);

/** A year's upkeep of one team: `devTeam.upkeepSalaryYears` of the year's salary, in whole dollars. */
export const unitUpkeep = (state: MapCareerState, config: MapCareerConfig = MAP_CAREER): number =>
  Math.round(config.map.units.devTeam.upkeepSalaryYears * rulesForTurn(config, state.turn).salary);

/**
 * What a company has paid this year for the teams it hired: the costs of its year book's `unitHired` events. The price
 * has no line in the book's `paid` (ruling 34), so the year's end and the projection read it here.
 */
export const hiresPaid = (book: YearBook): number =>
  book.events.reduce((sum, event) => (event.kind === "unitHired" ? sum + (event.cost as number) : sum), 0);

/**
 * The most teams a company may hold: `units.cap.base` plus `units.cap.perBranch` for each branch open now, at most
 * `units.cap.max`. With `max` at 0 it is 0: dev teams are switched off.
 */
export const unitCap = (map: MapState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number => {
  const { base, perBranch, max } = config.map.units.cap;
  return Math.min(max, base + perBranch * branchesOf(map, companyId).length);
};

/** A company's teams, by number. */
export const unitsOf = (map: MapState, companyId: CompanyId): MapUnit[] =>
  map.units.filter((unit) => unit.companyId === companyId).sort((a, b) => a.number - b.number);

/** A company's team by its number, or null when it has none with that number. */
export const unitOf = (map: MapState, companyId: CompanyId, number: number): MapUnit | null =>
  map.units.find((unit) => unit.companyId === companyId && unit.number === number) ?? null;

/** The number a company's next team takes: the lowest whole number from 1 that none of its teams has. */
export const nextUnitNumber = (map: MapState, companyId: CompanyId): number => {
  const taken = new Set(unitsOf(map, companyId).map((unit) => unit.number));
  let number = 1;
  while (taken.has(number)) number += 1;
  return number;
};

// ── Walking ──

/** Whether the number is a whole tile of the map's grid: a whole number from 0 to one less than the tiles. */
const onGrid = (map: MapState, tile: TileIndex): boolean =>
  Number.isInteger(tile) && tile >= 0 && tile < map.grid.width * map.grid.height;

/**
 * What entering a tile costs a company's team, in moves: 1 on land and `units.hillsCost` on hills. Null where no team
 * of the company may step: on ground it has not explored, whatever that ground is, on water, and off the grid.
 */
export const stepCost = (map: MapState, companyId: CompanyId, tile: TileIndex, config: MapCareerConfig = MAP_CAREER): number | null => {
  if (!onGrid(map, tile)) return null;
  if ((map.fog[companyId] as Uint8Array)[tile] === 0) return null;
  const ground = map.grid.terrain[tile];
  if (ground === 0) return null;
  return ground === 2 ? config.map.units.hillsCost : 1;
};

/** A walk from one tile, per tile: the cheapest cost to reach it, and the tile stepped from; -1 for not reached, and for none. */
export interface WalkCosts {
  readonly cost: Int32Array;
  readonly prev: Int32Array;
}

/**
 * The cheapest walk from `from` to every tile a company's team can reach for `budget` moves or fewer; `Infinity`
 * for however far. The start costs 0 and has no `prev`.
 *
 * It is a bucket queue: `buckets[c]` holds the tiles found at cost c. The costs are taken in rising order, a cost's
 * tiles by rising index, and a tile's neighbours in `neighbourTiles`'s order. A step costs 1 or more, so a bucket is
 * whole when its turn comes. A tile found again more cheaply would move to the cheaper bucket and be passed over in
 * the dearer one; but entering a tile costs the same from every side, so the first way found to a tile is already a
 * cheapest one, and `prev` is the lowest-index neighbour that is one step cheaper.
 */
export const walkCosts = (
  map: MapState,
  companyId: CompanyId,
  from: TileIndex,
  budget: number,
  config: MapCareerConfig = MAP_CAREER,
): WalkCosts => {
  const { width, height } = map.grid;
  const cost = new Int32Array(width * height).fill(-1);
  const prev = new Int32Array(width * height).fill(-1);
  cost[from] = 0;
  const buckets: TileIndex[][] = [[from]];
  for (let c = 0; c <= budget && c < buckets.length; c++) {
    const bucket = (buckets[c] as TileIndex[]).sort((a, b) => a - b);
    for (const tile of bucket) {
      if (cost[tile] !== c) continue; // it has moved to a cheaper bucket
      for (const neighbour of neighbourTiles(tile, width, height)) {
        const step = stepCost(map, companyId, neighbour, config);
        if (step === null) continue;
        const next = c + step;
        if (next > budget) continue;
        const known = cost[neighbour] as number;
        if (known === -1 || next < known) {
          cost[neighbour] = next;
          prev[neighbour] = tile;
          while (buckets.length <= next) buckets.push([]);
          (buckets[next] as TileIndex[]).push(neighbour);
        }
      }
    }
  }
  return { cost, prev };
};

/**
 * The cost of the cheapest walk from one tile to another, however far, or null when the company's teams have no way,
 * and when either tile is not a tile of the grid.
 */
export const walkCost = (
  map: MapState,
  companyId: CompanyId,
  from: TileIndex,
  to: TileIndex,
  config: MapCareerConfig = MAP_CAREER,
): number | null => {
  if (!onGrid(map, from) || !onGrid(map, to)) return null;
  const cost = walkCosts(map, companyId, from, Infinity, config).cost[to] as number;
  return cost === -1 ? null : cost;
};

/** The tiles a team can walk to with the moves it has left, ascending; the tile it stands on is not one. */
export const reachable = (map: MapState, unit: MapUnit, config: MapCareerConfig = MAP_CAREER): TileIndex[] => {
  const { cost } = walkCosts(map, unit.companyId, unit.tile, unit.movesLeft, config);
  const found: TileIndex[] = [];
  for (let tile = 0; tile < cost.length; tile++) if ((cost[tile] as number) >= 1) found.push(tile);
  return found;
};

// ── Sight ──

/** Per tile, 1 where the tile is within `units.sight` of one of the company's teams, else 0. */
export const unitSight = (map: MapState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): Uint8Array => {
  const { width, height } = map.grid;
  const sight = new Uint8Array(width * height);
  for (const unit of map.units) {
    if (unit.companyId !== companyId) continue;
    for (const tile of tilesWithin(unit.tile, config.map.units.sight, width, height)) sight[tile] = 1;
  }
  return sight;
};

// ── Work ──

/** What a tile multiplies a team's work by: its city's type's `devTeam.talent`, or `devTeam.openGround` with no city. */
export const talentAt = (map: MapState, tile: TileIndex, config: MapCareerConfig = MAP_CAREER): number => {
  const { talent, openGround } = config.map.units.devTeam;
  const cityId = map.grid.cityAt[tile] as number;
  return cityId < 0 ? openGround : talent[cityOf(map, cityId).type];
};

/** What sharing a tile multiplies each team's work by: `devTeam.crowding` for 1, 2, 3 … teams, its last entry for more. */
export const crowdingOf = (crowd: number, config: MapCareerConfig = MAP_CAREER): number => {
  const { crowding } = config.map.units.devTeam;
  return crowding[Math.min(crowd, crowding.length) - 1] as number;
};

/**
 * How many teams stand on a tile, of every company. With a viewer, what that company can count there: its own teams,
 * and the others' only while it has the tile in view.
 */
export const teamsOn = (
  map: MapState,
  tile: TileIndex,
  viewer?: { readonly companyId: CompanyId; readonly fog: Uint8Array },
): number => {
  const others = viewer === undefined || viewer.fog[tile] === 2;
  let count = 0;
  for (const unit of map.units) {
    if (unit.tile === tile && (others || unit.companyId === viewer.companyId)) count += 1;
  }
  return count;
};

/**
 * The Product work one team adds in a year on a tile where `crowd` teams stand, itself among them: `devTeam.work` ×
 * the tile's talent × the crowding.
 */
export const teamWorkAt = (map: MapState, tile: TileIndex, crowd: number, config: MapCareerConfig = MAP_CAREER): number =>
  config.map.units.devTeam.work * talentAt(map, tile, config) * crowdingOf(crowd, config);

/**
 * The Product work a company's teams add in a year where they stand now, summed by number, each tile's crowd
 * counting every company's teams. Given the company's fog, the crowd is what the company can count (`teamsOn`): its
 * own teams, and the rivals' only on tiles in its view.
 */
export const unitWork = (map: MapState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER, fog?: Uint8Array): number => {
  const viewer = fog === undefined ? undefined : { companyId, fog };
  return unitsOf(map, companyId).reduce((sum, unit) => sum + teamWorkAt(map, unit.tile, teamsOn(map, unit.tile, viewer), config), 0);
};
