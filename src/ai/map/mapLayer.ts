// The map layer of a map bot (docs/map-career-rules.md, B14, and rulings 15 and 22): which order it takes next. In
// Phase 1 a rival only expands; the baseline expands, and scouts when it will not. A bot reads its own company in full, its
// rivals and their offices only through `mapViewFor`, and demand only on tiles its fog has seen.
//
// A rival's choice rolls from the `mapCpu` stream, keyed by the company and advanced by the actions it has taken this
// year, so a turn is a pure function of the state and the seed.

import type { MapCareerConfig, MapCpuPersonality } from "../../config";
import { isCpuKind, rulesForTurn } from "../../engine/career";
import { nextFloat01, STREAM, streamSeed } from "../../engine/rng";
import type { Company, CompanyId } from "../../engine/types";
import { actionBlocker } from "../../map/actions";
import { tileDistance, tilesWithin } from "../../map/hex";
import { branchRent, offWork, openingCost, yearNewUsers } from "../../map/money";
import { branchesOf, cityOf, officesOf, presenceOf } from "../../map/reach";
import type { City, MapAction, MapCareerState, MapCompanyView, TileIndex } from "../../map/types";
import { mapViewFor } from "../../map/view";

/** The seen cities, in id order, where the company may open an office now. */
const candidatesOf = (state: MapCareerState, companyId: CompanyId, view: MapCompanyView, config: MapCareerConfig): City[] =>
  view.cities
    .filter((city) => actionBlocker(state, companyId, { kind: "openOffice", cityId: city.id }, config) === null)
    .sort((a, b) => a.id - b.id);

/** The seen tiles a branch in the city would reach that the company does not reach now. */
const newlyReached = (state: MapCareerState, companyId: CompanyId, city: City, presence: Float64Array, config: MapCareerConfig): TileIndex[] => {
  const { width, height } = state.map.grid;
  const fog = state.map.fog[companyId] as Uint8Array;
  return tilesWithin(city.tile, config.map.reach.branchRadius, width, height).filter(
    (tile) => presence[tile] === 0 && (fog[tile] as number) > 0,
  );
};

/**
 * Years of runway once a branch opens in the city: the cash left after the opening cost, over last year's costs less
 * last year's revenue (the payroll and no revenue before a first year) plus the branch's rent. null, no limit, when
 * that burn is 0 or less.
 */
const runwayAfterOpening = (state: MapCareerState, companyId: CompanyId, cityId: number, config: MapCareerConfig): number | null => {
  const self = state.companies[companyId] as Company;
  const payroll = self.headcount * rulesForTurn(config, state.turn).salary;
  const burn = (self.lastCosts ?? payroll) - (self.lastRevenue ?? 0) + branchRent(state, cityId, config);
  return burn > 0 ? (self.cash - openingCost(state, companyId, config)) / burn : null;
};

const leavesRunway = (runway: number | null, least: number): boolean => runway === null || runway >= least;

/**
 * A rival's expand score for each seen city in range where it may open an office, in id order (ruling 15). A city
 * scores (the demand newly reached × the company's expected share there) × the users in the market × its tier's price
 * × `cpu.rentYears` × its expand weight × (1 + `cpu.favour` for a favoured city type), less the opening cost and
 * `cpu.rentYears` of the branch's rent; then × (1 + noise × (draw − 0.5)). The users in the market are the year's new
 * users plus the users of every company still in the game, its own and its rivals' public counts. Its expected share
 * on a tile is its presence there after opening over that plus the presence of every launched rival still in the game
 * from the offices it can see. Each city draws its noise in turn, so a score is the same whichever cities the runway
 * then rules out.
 */
export const rivalScores = (
  state: MapCareerState,
  companyId: CompanyId,
  personality: MapCpuPersonality,
  seed: number,
  config: MapCareerConfig,
): { readonly cityId: number; readonly score: number }[] => {
  const { map, turn } = state;
  const view = mapViewFor(state, companyId);
  const candidates = candidatesOf(state, companyId, view, config);
  if (candidates.length === 0) return [];

  const rules = rulesForTurn(config, turn);
  const { self } = view.career;
  const { rentYears, favour } = config.map.cpu;
  const presence = presenceOf(map, companyId, config);
  const inSight = { ...map, offices: view.offices };
  const rivals = state.companies
    .filter((rival) => rival.id !== companyId && rival.launched && rival.out === null)
    .map((rival) => presenceOf(inSight, rival.id, config));
  const held = view.career.rivals.filter((rival) => rival.out === null).reduce((sum, rival) => sum + rival.users, self.users);
  const usersValue = (held + yearNewUsers(state, config)) * rules.priceTiers[self.price].price * rentYears * personality.expandWeight;
  const cost = openingCost(state, companyId, config);

  let rng = streamSeed(streamSeed(seed, turn, STREAM.mapCpu, companyId), map.actionsTaken[companyId] as number, STREAM.mapCpu);
  return candidates.map((city) => {
    const draw = nextFloat01(rng);
    rng = draw.rng;
    const opened = { ...map, offices: [...map.offices, { companyId, cityId: city.id, hq: false, openedTurn: turn }] };
    const after = presenceOf(opened, companyId, config);
    let reached = 0;
    for (const tile of newlyReached(state, companyId, city, presence, config)) {
      const own = after[tile] as number;
      const theirs = rivals.reduce((sum, rival) => sum + (rival[tile] as number), 0);
      reached += ((map.grid.demand[tile] as number) * own) / (own + theirs);
    }
    const favoured = personality.favours.includes(city.type) ? 1 + favour : 1;
    const value = reached * usersValue * favoured - (cost + rentYears * branchRent(state, city.id, config));
    return { cityId: city.id, score: value * (1 + rules.cpu.noise * (draw.value - 0.5)) };
  });
};

/** A rival's expansion: the best score above 0 that leaves it its style's runway, under its style's most branches. */
const rivalExpansion = (
  state: MapCareerState,
  companyId: CompanyId,
  personality: MapCpuPersonality,
  seed: number,
  config: MapCareerConfig,
): MapAction | null => {
  if (branchesOf(state.map, companyId).length >= personality.maxBranches) return null;
  let best: number | null = null;
  let bestScore = 0;
  for (const { cityId, score } of rivalScores(state, companyId, personality, seed, config)) {
    if (score > bestScore && leavesRunway(runwayAfterOpening(state, companyId, cityId, config), personality.minRunway)) {
      best = cityId;
      bestScore = score;
    }
  }
  return best === null ? null : { kind: "openOffice", cityId: best };
};

/**
 * The baseline's expansion: the city whose branch reaches the most demand it does not reach yet, lowest id on a tie.
 * None while a branch would leave fewer than `baseline.minWorkers` people at work (ruling 22): the head count less
 * everyone off work now and the new branch's `offices.staff`.
 */
const baselineExpansion = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): MapAction | null => {
  const { headcount } = state.companies[companyId] as Company;
  if (headcount - offWork(state, companyId, config) - config.map.offices.staff < config.map.baseline.minWorkers) return null;
  const { demand } = state.map.grid;
  const presence = presenceOf(state.map, companyId, config);
  let best: number | null = null;
  let bestScore = 0;
  for (const city of candidatesOf(state, companyId, mapViewFor(state, companyId), config)) {
    const score = newlyReached(state, companyId, city, presence, config).reduce((sum, tile) => sum + (demand[tile] as number), 0);
    if (score > bestScore && leavesRunway(runwayAfterOpening(state, companyId, city.id, config), config.map.baseline.minRunway)) {
      best = city.id;
      bestScore = score;
    }
  }
  return best === null ? null : { kind: "openOffice", cityId: best };
};

/**
 * The office the company opens next, or null: among the seen cities in range where it may open one, the best score
 * above 0 that leaves it the runway it needs. A computer seat scores as a rival, with its style's weights, and never
 * passes its style's most branches; any other seat scores as the baseline, and keeps its people at work.
 */
export const expandChoice = (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig): MapAction | null => {
  const { controller } = state.companies[companyId] as Company;
  return isCpuKind(controller)
    ? rivalExpansion(state, companyId, config.map.cpu.personalities[controller], seed, config)
    : baselineExpansion(state, companyId, config);
};

/**
 * The baseline's scout, when `baseline.scouts`: of the tiles within `fog.scoutRange` of an office, the one nearest to
 * the unexplored tile nearest its offices (lowest index on a tie, both times), if the scout would reveal at least one
 * tile and may be ordered; else null.
 */
export const scoutChoice = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): MapAction | null => {
  if (!config.map.baseline.scouts) return null;
  const { map } = state;
  const { width, height } = map.grid;
  const fog = map.fog[companyId] as Uint8Array;
  const centres = officesOf(map, companyId).map((office) => cityOf(map, office.cityId).tile);
  if (centres.length === 0) return null;

  let target: TileIndex | null = null;
  let targetDistance = Infinity;
  for (let tile = 0; tile < fog.length; tile++) {
    if (fog[tile] !== 0) continue;
    const distance = Math.min(...centres.map((centre) => tileDistance(centre, tile, width)));
    if (distance < targetDistance) {
      target = tile;
      targetDistance = distance;
    }
  }
  if (target === null) return null;

  const { scoutRange, scoutRadius } = config.map.fog;
  const inRange = [...new Set(centres.flatMap((centre) => tilesWithin(centre, scoutRange, width, height)))].sort((a, b) => a - b);
  let tile: TileIndex | null = null;
  let tileDistanceToTarget = Infinity;
  for (const option of inRange) {
    const distance = tileDistance(option, target, width);
    if (distance < tileDistanceToTarget) {
      tile = option;
      tileDistanceToTarget = distance;
    }
  }
  if (tile === null || !tilesWithin(tile, scoutRadius, width, height).some((near) => fog[near] === 0)) return null;
  const scout: MapAction = { kind: "scout", tile };
  return actionBlocker(state, companyId, scout, config) === null ? scout : null;
};
