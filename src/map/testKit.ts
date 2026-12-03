// Helpers for the map career's tests. Not used by the game itself.
//
// The map's rule tests run on MAP_TEST, never on MAP_CAREER: the career's frozen test numbers with the career's
// own rules switched on and the map's starting values, so tuning can never break one.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig, MapRules } from "../config";
import { CAREER_DESIGN, MAP_DESIGN } from "../config.design";
import { CAREER_RULES, CAREER_TEST } from "../engine/careerKit";
import { newGameSetup } from "../ai/names";
import { CAREER_PITCHES } from "../engine/cast";
import { createGame } from "../engine/setup";
import { FOUR_SEATS } from "../engine/testKit";
import type { Company, CompanyId, GameSetup } from "../engine/types";
import { applyAction } from "./actions";
import { CITY_NAMES } from "./cityNames";
import { demandFor } from "./generate";
import { buildMapState, createMapCareer } from "./setup";
import type { City, CityType, MapAction, MapCareerState, MapGrid, MapYearLog, Office, TileIndex } from "./types";
import { resolveYear, startYear } from "./year";

/** The race's design numbers played as a career on the map, with the map's starting values and no random card. */
export const MAP_TEST: MapCareerConfig = { ...CAREER_TEST, career: CAREER_RULES, sim: CAREER_DESIGN.sim, map: MAP_DESIGN };

/** A patch to the map's numbers: some of the keys of some of its blocks. */
export type MapPatch = { readonly [Block in keyof MapRules]?: Partial<MapRules[Block]> };

/**
 * A config with some of the map's numbers replaced. A block is replaced key by key, one level deep, so
 * `withMap({ reach: { hqRadius: 1 } })` keeps the rest of `reach`.
 */
export const withMap = (patch: MapPatch, base: MapCareerConfig = MAP_TEST): MapCareerConfig => {
  const blocks = (Object.keys(patch) as (keyof MapRules)[]).map((block) => [block, { ...base.map[block], ...patch[block] }]);
  return { ...base, map: { ...base.map, ...Object.fromEntries(blocks) } };
};

/** A map career on FOUR_SEATS (the player in seat 0, the Incumbent in seat 3), on the seed's map. */
export const newMapCareer = (seed = 1, config: MapCareerConfig = MAP_TEST): MapCareerState =>
  createMapCareer(FOUR_SEATS, seed, config);

/** A map drawn by hand: a grid size, cities by column and row, the offices, and any water or hills tiles. */
export interface HandMapSpec {
  readonly width: number;
  readonly height: number;
  readonly cities: readonly { readonly type: CityType; readonly col: number; readonly row: number }[];
  readonly offices: readonly { readonly companyId: CompanyId; readonly cityId: number; readonly hq: boolean }[];
  readonly water?: readonly TileIndex[];
  readonly hills?: readonly TileIndex[];
}

/**
 * A map career on a map built as told, on FOUR_SEATS unless given other seats: all land unless told otherwise, demand
 * from `demandFor`, every office opened in turn 1. It assumes none of the generator's guarantees: cities may stand
 * side by side, several companies may share a city, and the grid may be a single tile.
 */
export const handMap = (spec: HandMapSpec, config: MapCareerConfig = MAP_TEST, setup: GameSetup = FOUR_SEATS): MapCareerState => {
  const { width, height } = spec;
  const terrain = new Uint8Array(width * height).fill(1);
  for (const tile of spec.water ?? []) terrain[tile] = 0;
  for (const tile of spec.hills ?? []) terrain[tile] = 2;

  const named: Partial<Record<CityType, number>> = {};
  const cities: City[] = spec.cities.map(({ type, col, row }, id) => {
    const nth = named[type] ?? 0;
    named[type] = nth + 1;
    return { id, name: CITY_NAMES[type][nth] ?? `City ${id}`, type, tile: row * width + col };
  });
  const cityAt = new Int16Array(width * height).fill(-1);
  for (const city of cities) cityAt[city.tile] = city.id;

  const grid: MapGrid = { width, height, terrain, demand: demandFor(width, height, terrain, cities, config), cityAt };
  const offices: Office[] = spec.offices.map((office) => ({ ...office, openedTurn: 1 }));
  const generated = { spread: 0, tries: 0, fallback: false };
  return buildMapState(createGame(setup, config), { grid, cities, offices, generated }, config);
};

/**
 * A map career with no map to speak of: one tile, one power town on it, and every company's HQ there, so each is
 * present at 1 on the whole market. With no compute charged it plays as the career does.
 */
export const oneTileCareer = (config: MapCareerConfig = MAP_TEST, setup: GameSetup = FOUR_SEATS): MapCareerState =>
  handMap(
    {
      width: 1,
      height: 1,
      cities: [{ type: "powerTown", col: 0, row: 0 }],
      offices: setup.seats.map((_, companyId) => ({ companyId, cityId: 0, hq: true })),
    },
    config,
    setup,
  );

/** The state with its year opened. */
export const opened = (state: MapCareerState, seed = 1, config: MapCareerConfig = MAP_TEST): MapCareerState =>
  startYear(state, seed, config).state;

/** The state after one company's action; throws the action's block reason when it is not allowed. */
export const act = (
  state: MapCareerState,
  id: CompanyId,
  action: MapAction,
  seed = 1,
  config: MapCareerConfig = MAP_TEST,
): MapCareerState => applyAction(state, id, action, seed, config).state;

/** The state after each of these companies, in this order, has ended its turn. */
export const endTurns = (state: MapCareerState, ids: readonly CompanyId[]): MapCareerState =>
  ids.reduce((next, id) => act(next, id, { kind: "endTurn" }), state);

/** A copy of the state with one company's fields replaced, its map kept. */
export const withMapCompany = (state: MapCareerState, id: CompanyId, patch: Partial<Company>): MapCareerState => ({
  ...state,
  companies: state.companies.map((company) => (company.id === id ? { ...company, ...patch } : company)),
});

/**
 * A whole year: each company's actions by id (none given: last year's settings), every turn ended and the year
 * resolved.
 */
export const playYear = (
  state: MapCareerState,
  actionsById: Readonly<Record<number, readonly MapAction[]>> = {},
  seed = 1,
  config: MapCareerConfig = MAP_TEST,
): { state: MapCareerState; log: MapYearLog } =>
  resolveYear(
    state,
    state.companies.map((company) => actionsById[company.id] ?? null),
    seed,
    config,
  );

/**
 * The first year of a map career on the game's own numbers (seed 1, "Check Co", the career's pitches), opened, with
 * the player's endTurn applied: the first rival is the mover. The rivals are `state.map.turnOrder.slice(1)`.
 */
export const opening = (): MapCareerState => {
  const state = startYear(createMapCareer(newGameSetup(1, "Check Co", "human", CAREER_PITCHES), 1, MAP_CAREER), 1, MAP_CAREER).state;
  return applyAction(state, state.map.turnOrder[0] as CompanyId, { kind: "endTurn" }, 1, MAP_CAREER).state;
};
