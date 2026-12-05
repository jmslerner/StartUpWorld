// Helpers for the map career's tests. Not used by the game itself.
//
// The map's rule tests run on MAP_TEST, never on MAP_CAREER: the career's frozen test numbers with the career's
// own rules switched on and the map's starting values, so tuning can never break one.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig, MapRules } from "../config";
import { CAREER_DESIGN, MAP_CAREER_DESIGN, MAP_DESIGN } from "../config.design";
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
import type { City, CityType, MapAction, MapCareerState, MapGrid, MapUnit, MapYearLog, Office, TileIndex } from "./types";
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

// ── Dev teams ──
// The design holds `units.cap.max` at 0, which switches dev teams off, so MAP_TEST plays without them. The tests of the
// teams' rules run on TEAMS, and the careers the bots play with teams on TEAMS_DESIGN: never on MAP_CAREER, whose
// numbers the tuning moves.

const TEAMS_ON: MapPatch = { units: { cap: { base: 1, perBranch: 1, max: 4 } } };

/** MAP_TEST with dev teams switched on, and nothing else changed. */
export const TEAMS: MapCareerConfig = withMap(TEAMS_ON);

/** MAP_CAREER_DESIGN with dev teams switched on, and nothing else changed. */
export const TEAMS_DESIGN: MapCareerConfig = withMap(TEAMS_ON, MAP_CAREER_DESIGN);

// ── The ground ──
// The design holds `reach.teamPresence` and `cpu.teamGround` at 0, so a team gives no presence and the bots weigh its
// work alone. The tests of the ground run on these, with the numbers as the plan starts them.

/** TEAMS with a dev team's presence on, and nothing else changed. */
export const GROUND: MapCareerConfig = withMap({ reach: { teamPresence: 0.5, teamRadius: 1 } }, TEAMS);

/** TEAMS_DESIGN with a dev team's presence on and the bots weighing the ground, and nothing else changed. */
export const GROUND_DESIGN: MapCareerConfig = withMap(
  { reach: { teamPresence: 0.5, teamRadius: 1 }, cpu: { teamGround: 25 } },
  TEAMS_DESIGN,
);

// ── Buyouts ──
// The design holds `buyout.perYear` at 0, so no bid is allowed and every test on the design's numbers plays without
// them. The tests of buyouts run on these, with the numbers as the plan starts them.

/** TEAMS with buyouts switched on, and nothing else changed. */
export const BUYOUTS: MapCareerConfig = withMap({ buyout: { perYear: 1 } }, TEAMS);

/** TEAMS_DESIGN with buyouts switched on, and nothing else changed. */
export const BUYOUTS_DESIGN: MapCareerConfig = withMap({ buyout: { perYear: 1 } }, TEAMS_DESIGN);

/** A dev team to stand on a map: whose it is, its number and its tile. */
export interface TeamSpec {
  readonly companyId: CompanyId;
  readonly number: number;
  readonly tile: TileIndex;
  /** Unless given: the `units.moves` of withTeams's config. */
  readonly movesLeft?: number;
  /** Unless given: the state's turn. */
  readonly hiredTurn?: number;
}

/** The teams added to map.units, kept sorted; the fog left as it is. For tests only. */
export const withTeams = (state: MapCareerState, teams: readonly TeamSpec[], config: MapCareerConfig = TEAMS): MapCareerState => {
  const added: MapUnit[] = teams.map(({ companyId, number, tile, movesLeft, hiredTurn }) => ({
    kind: "devTeam",
    companyId,
    number,
    tile,
    hiredTurn: hiredTurn ?? state.turn,
    movesLeft: movesLeft ?? config.map.units.moves,
  }));
  const units = [...state.map.units, ...added].sort((a, b) => a.companyId - b.companyId || a.number - b.number);
  return { ...state, map: { ...state.map, units } };
};

const BOARD_WIDTH = 36;
const BOARD_ROW = 12;

/** The tile of teamMap's board at this column, on its cities' row (12) unless another is given. */
export const boardTile = (col: number, row = BOARD_ROW): TileIndex => row * BOARD_WIDTH + col;

/**
 * A board like the panels' (src/ui/map/testBoard.ts), built here by handMap and not taken from there (nothing under
 * src/map may read src/ui): the same homes and finance hub, the tech valley moved to column 13, water at (4, 12) and
 * hills at (8, 12), by column and row; the year not opened yet (for playYear).
 *
 * On row 12 of a 36 × 25 map: city 0 is a consumer metro on column 6, the player's HQ; city 1 a tech valley on column
 * 13, which the player has not seen; city 2 a consumer metro on column 30, the Incumbent's HQ (seat 3); and city 3 a
 * finance hub on column 9, the Incumbent's branch unless `incumbentBranch` is false. The player sees columns 2 to 10
 * of the row and has 3 to 9 in view.
 */
export const teamMap = (config: MapCareerConfig = TEAMS, incumbentBranch = true): MapCareerState =>
  handMap(
    {
      width: BOARD_WIDTH,
      height: 25,
      cities: [
        { type: "consumerMetro", col: 6, row: BOARD_ROW },
        { type: "techValley", col: 13, row: BOARD_ROW },
        { type: "consumerMetro", col: 30, row: BOARD_ROW },
        { type: "financeHub", col: 9, row: BOARD_ROW },
      ],
      offices: [
        { companyId: 0, cityId: 0, hq: true },
        { companyId: 3, cityId: 2, hq: true },
        ...(incumbentBranch ? [{ companyId: 3, cityId: 3, hq: false }] : []),
      ],
      water: [boardTile(4)],
      hills: [boardTile(8)],
    },
    config,
  );

/** teamMap opened: the player to move. */
export const teamBoard = (config: MapCareerConfig = TEAMS, incumbentBranch = true): MapCareerState =>
  opened(teamMap(config, incumbentBranch), 1, config);

const STRIP_WIDTH = 10;

/**
 * A 10 × 1 map, opened: column 0 a consumer metro, the player's HQ; column 9 a tech valley, the Incumbent's HQ; the
 * columns in `water` are water and those in `hills` hills, the rest land. The player's fog is set by hand: 1 on every
 * tile, and 0 on those in `unexplored`. On one row a tile's neighbours are left and right only, and a tile's index
 * is its column.
 */
export const teamStrip = (
  spec: { readonly water?: readonly number[]; readonly hills?: readonly number[]; readonly unexplored?: readonly number[] } = {},
  config: MapCareerConfig = TEAMS,
): MapCareerState => {
  const state = opened(
    handMap(
      {
        width: STRIP_WIDTH,
        height: 1,
        cities: [
          { type: "consumerMetro", col: 0, row: 0 },
          { type: "techValley", col: STRIP_WIDTH - 1, row: 0 },
        ],
        offices: [
          { companyId: 0, cityId: 0, hq: true },
          { companyId: 3, cityId: 1, hq: true },
        ],
        water: spec.water,
        hills: spec.hills,
      },
      config,
    ),
    1,
    config,
  );
  const fog = new Uint8Array(STRIP_WIDTH).fill(1);
  for (const tile of spec.unexplored ?? []) fog[tile] = 0;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

/**
 * A board for the buyouts' tests, built here by handMap (teamMap's spec lists no office for seat 1): teamMap's cities,
 * water and hills with one more office, seat 1's HQ in city 1, the tech valley on column 13; played one year with no
 * order and opened. It is 1991 with the player to move, and every company has closed a year. Seats, as FOUR_SEATS has
 * them: 0 the player, 1 a Blitzscaler ("Zipp"), 2 a Bootstrapper ("Oakline", with no office and no user) and 3 the
 * Incumbent ("Nimbus"). As such a board plays, the 1991 runways are 3 years or more for every company, so none is
 * short of cash, and the valuations are the player's just over $1M, the Incumbent's about four times that, seat 2's $0
 * (no office, no user) and seat 1's about six tenths of the player's (its HQ reaches the valley's tiles from the first
 * year, so it wins users there): seat 2 is weakened by valuation, seat 1 and the Incumbent are not. A test that needs
 * another state sets it (`withValuations`, `withMapCompany`).
 */
export const buyoutBoard = (config: MapCareerConfig = BUYOUTS): MapCareerState => {
  const board = handMap(
    {
      width: BOARD_WIDTH,
      height: 25,
      cities: [
        { type: "consumerMetro", col: 6, row: BOARD_ROW },
        { type: "techValley", col: 13, row: BOARD_ROW },
        { type: "consumerMetro", col: 30, row: BOARD_ROW },
        { type: "financeHub", col: 9, row: BOARD_ROW },
      ],
      offices: [
        { companyId: 0, cityId: 0, hq: true },
        { companyId: 1, cityId: 1, hq: true },
        { companyId: 3, cityId: 2, hq: true },
        { companyId: 3, cityId: 3, hq: false },
      ],
      water: [boardTile(4)],
      hills: [boardTile(8)],
    },
    config,
  );
  return opened(playYear(board, {}, 1, config).state, 1, config);
};

/** The state with `map.lastValuation` replaced, by company id. For tests only. */
export const withValuations = (state: MapCareerState, values: readonly number[]): MapCareerState => ({
  ...state,
  map: { ...state.map, lastValuation: values },
});
