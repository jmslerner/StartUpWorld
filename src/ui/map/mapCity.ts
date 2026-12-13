/**
 * What the panel for a tile says, and the rivals' offices the player can see. Everything the player is told comes
 * through `mapViewFor(state, 0)`: a city only when it is in the view or holds the player's own office, offices only
 * from the view's offices, users only from the view's tile users, dev teams only from the view's teams. A city never
 * seen is only unexplored ground.
 */
import type { MapCareerConfig } from "../../config";
import { MAP_CAREER } from "../../config";
import type { CompanyId } from "../../engine/types";
import { branchRent, mapViewFor, privateCandidatesIn, talentAt, teamPresenceOf, tilesWithin } from "../../map";
import type { City, MapCareerState, MapCompanyView, TileIndex } from "../../map";
import { PLAYER_ID } from "../../state/player";
import { bonusWords, cityTypeName, marketWords } from "./cityWords";

export interface CityView {
  readonly id: number;
  readonly name: string;
  readonly type: string;
  readonly bonus: string;
  readonly market: string;
  /** Private candidates a year for an office here. */
  readonly privateHires: number;
  /** A branch's rent a year here. */
  readonly rent: number;
  readonly offices: readonly { readonly name: string; readonly hq: boolean; readonly you: boolean }[];
  /** Your users ÷ all users in view within `demand.radius` of the city; null with none there. */
  readonly yourShare: number | null;
}

/** The dev teams on a tile, and what a team works at there. */
export interface TileTeams {
  /** The player's teams' numbers on the tile. */
  readonly yours: readonly number[];
  /** The rivals' teams on the tile, counted by seat; only while the player has the tile in view. */
  readonly rivals: readonly { readonly name: string; readonly count: number }[];
  /** "A dev team here works at × 2 (tech valley)."; null on water, on unexplored ground and with dev teams switched off. */
  readonly rate: string | null;
  /**
   * "Your dev team gives you presence here." on a tile where the player's teams give it presence above 0; absent
   * everywhere else, and always with a team's presence at 0. Nothing is said of a rival's presence, in view or out.
   */
  readonly ground?: string;
}

export interface TileView {
  readonly ground: string;
  readonly fog: 0 | 1 | 2;
  readonly city: CityView | null;
  readonly yourUsers: number;
  readonly teams: TileTeams;
}

const GROUND = ["Open water", "Open land", "Hills"] as const;

/** A tile's ground in words: "Open water", "Open land" or "Hills". */
export const groundName = (state: MapCareerState, tile: TileIndex): string => GROUND[state.map.grid.terrain[tile] ?? 1] ?? "Open land";

/** What the panel says of a tile where the player's dev teams give it presence. */
const GROUND_WORDS = "Your dev team gives you presence here.";

/** A tile that says nothing of dev teams: unexplored ground, and every tile while they are switched off. */
const NO_TEAMS: TileTeams = { yours: [], rivals: [], rate: null };

/** The city standing on the tile, if the player may be told of it: in its view, or with its own office in it. */
export const seenCityOn = (state: MapCareerState, view: MapCompanyView, tile: TileIndex): City | null => {
  const id = state.map.grid.cityAt[tile];
  if (id === undefined || id < 0) return null;
  const seen = view.cities.find((city) => city.id === id);
  if (seen !== undefined) return seen;
  const own = view.offices.some((office) => office.companyId === PLAYER_ID && office.cityId === id);
  return own ? (state.map.cities[id] ?? null) : null;
};

const cityView = (state: MapCareerState, view: MapCompanyView, city: City, config: MapCareerConfig): CityView => {
  const { grid } = state.map;
  let yours = 0;
  let all = 0;
  for (const tile of tilesWithin(city.tile, config.map.demand.radius, grid.width, grid.height)) {
    if (view.fog[tile] !== 2) continue;
    view.tileUsers.forEach((row, id) => {
      const users = row[tile] ?? 0;
      all += users;
      if (id === PLAYER_ID) yours += users;
    });
  }
  return {
    id: city.id,
    name: city.name,
    type: cityTypeName(city.type),
    bonus: bonusWords(city.type, config),
    market: marketWords(city.type, config),
    privateHires: privateCandidatesIn(city.type, state.turn, config),
    rent: branchRent(state, city.id, config),
    offices: view.offices
      .filter((office) => office.cityId === city.id)
      .map((office) => ({
        name: state.companies[office.companyId]?.name ?? "",
        hq: office.hq,
        you: office.companyId === PLAYER_ID,
      })),
    yourShare: all > 0 ? yours / all : null,
  };
};

/**
 * The teams on a tile the player has seen. The view holds a rival's team only on a tile the player has in view now, so
 * a city seen but out of view lists none. The rate is the place's talent alone, whoever stands there.
 */
const tileTeams = (
  state: MapCareerState,
  view: MapCompanyView,
  tile: TileIndex,
  city: City | null,
  config: MapCareerConfig,
): TileTeams => {
  if (config.map.units.cap.max === 0) return NO_TEAMS;
  const here = view.units.filter((unit) => unit.tile === tile);
  const rivals = state.companies.flatMap((company) => {
    const count = company.id === PLAYER_ID ? 0 : here.filter((unit) => unit.companyId === company.id).length;
    return count === 0 ? [] : [{ name: company.name, count }];
  });
  const place = city === null ? "open ground" : cityTypeName(city.type).toLowerCase();
  // The player's own presence only, as the rules count it (water included): the map handed over holds every team, but
  // the words are about what the player's teams give it, so a rival's team, seen or not, changes none of them.
  const held = config.map.reach.teamPresence > 0 && (teamPresenceOf(state.map, PLAYER_ID, config)[tile] as number) > 0;
  return {
    yours: here
      .filter((unit) => unit.companyId === PLAYER_ID)
      .map((unit) => unit.number)
      .sort((a, b) => a - b),
    rivals,
    rate: state.map.grid.terrain[tile] === 0 ? null : `A dev team here works at × ${talentAt(state.map, tile, config)} (${place}).`,
    ...(held ? { ground: GROUND_WORDS } : {}),
  };
};

/**
 * What the panel says of a tile. `view` is the player's view of this same state when the caller has one already (the
 * hover card makes it once for each state shown and reads many tiles from it); else it is made here.
 */
export const tileView = (
  state: MapCareerState,
  tile: TileIndex,
  config: MapCareerConfig = MAP_CAREER,
  view: MapCompanyView = mapViewFor(state, PLAYER_ID),
): TileView => {
  const fog = (view.fog[tile] ?? 0) as 0 | 1 | 2;
  if (fog === 0) return { ground: "Not explored yet", fog, city: null, yourUsers: 0, teams: NO_TEAMS };
  const city = seenCityOn(state, view, tile);
  return {
    ground: groundName(state, tile),
    fog,
    city: city === null ? null : cityView(state, view, city, config),
    yourUsers: view.tileUsers[PLAYER_ID]?.[tile] ?? 0,
    teams: tileTeams(state, view, tile, city, config),
  };
};

/** Each rival's offices in cities the player has seen; a rival with none in sight is left out. */
export interface RivalOfficesRow {
  readonly id: CompanyId;
  readonly name: string;
  readonly cities: readonly string[];
}

export const rivalOfficesView = (state: MapCareerState): readonly RivalOfficesRow[] => {
  const view = mapViewFor(state, PLAYER_ID);
  return state.companies
    .filter((company) => company.id !== PLAYER_ID)
    .map((company) => ({
      id: company.id,
      name: company.name,
      cities: view.offices
        .filter((office) => office.companyId === company.id)
        .map((office) => office.cityId)
        .sort((a, b) => a - b)
        .flatMap((id) => view.cities.find((city) => city.id === id)?.name ?? []),
    }))
    .filter((row) => row.cities.length > 0);
};
