/**
 * What the panel for a tile says, and the rivals' offices the player can see. Everything the player is told comes
 * through `mapViewFor(state, 0)`: a city only when it is in the view or holds the player's own office, offices only
 * from the view's offices, users only from the view's tile users. A city never seen is only unexplored ground.
 */
import type { MapCareerConfig } from "../../config";
import { MAP_CAREER } from "../../config";
import { rulesForTurn } from "../../engine/career";
import type { CompanyId } from "../../engine/types";
import { branchRent, mapViewFor, tilesWithin } from "../../map";
import type { City, CityType, MapCareerState, MapCompanyView, TileIndex } from "../../map";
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

export interface TileView {
  readonly ground: string;
  readonly fog: 0 | 1 | 2;
  readonly city: CityView | null;
  readonly yourUsers: number;
}

const GROUND = ["Open water", "Open land", "Hills"] as const;

/** The city standing on the tile, if the player may be told of it: in its view, or with its own office in it. */
export const seenCityOn = (state: MapCareerState, view: MapCompanyView, tile: TileIndex): City | null => {
  const id = state.map.grid.cityAt[tile];
  if (id === undefined || id < 0) return null;
  const seen = view.cities.find((city) => city.id === id);
  if (seen !== undefined) return seen;
  const own = view.offices.some((office) => office.companyId === PLAYER_ID && office.cityId === id);
  return own ? (state.map.cities[id] ?? null) : null;
};

/** Private candidates a year for an office in a city of the type. */
export const privateHiresIn = (state: MapCareerState, type: CityType, config: MapCareerConfig): number =>
  Math.round(config.map.cityTypes[type].privateShare * rulesForTurn(config, state.turn).hiring.candidatesPerTurn);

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
    privateHires: privateHiresIn(state, city.type, config),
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

export const tileView = (state: MapCareerState, tile: TileIndex, config: MapCareerConfig = MAP_CAREER): TileView => {
  const view = mapViewFor(state, PLAYER_ID);
  const fog = (view.fog[tile] ?? 0) as 0 | 1 | 2;
  if (fog === 0) return { ground: "Not explored yet", fog, city: null, yourUsers: 0 };
  const city = seenCityOn(state, view, tile);
  return {
    ground: GROUND[state.map.grid.terrain[tile] ?? 1] ?? "Open land",
    fog,
    city: city === null ? null : cityView(state, view, city, config),
    yourUsers: view.tileUsers[PLAYER_ID]?.[tile] ?? 0,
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
