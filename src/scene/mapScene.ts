/**
 * A map career's state as a map scene: each tile's ground, fog and owner tint, the cities and the offices in them,
 * the dev teams, and the four companies, for the 3D map.
 *
 * Like the market scene, this reads the rules engine and takes only types from the world. It sees only what
 * `mapViewFor` shows the player, and each company through `publicCompany`: a tile the player has not explored keeps
 * its ground to itself, a rival's users off view tint nothing, a rival's office shows only in a city the player
 * has seen, and a rival's dev team only on a tile the player has in view. It is pure: the same input gives an equal
 * scene, and no array of the state is handed out.
 */

import { publicCompany } from "../engine/index";
import { cityOf, mapViewFor } from "../map/index";
import type { MapCareerState } from "../map/index";
import type { MapCity, MapCompany, MapGround, MapOffice, MapScene, MapUnitMark } from "../world/types/map";

export interface MapSceneInput {
  readonly state: MapCareerState;
  /** The game's seed. The store has it; the state does not. */
  readonly seed: number;
  /** The career's identity, minted by the store per career started or resumed: another one is another run. */
  readonly career?: number;
  /** The tiles to draw as reached: the focused team's reach this year. None given, or an empty list, draws none. */
  readonly reach?: readonly number[];
}

/** The player's seat. */
const PLAYER = 0;

/** The ground of a tile the player has not explored: one code for all, so water, land and hills look alike. */
const UNEXPLORED: MapGround = 3;

/** The vans a tile shows at most: its first teams by seat, then number. The City panel counts any more. */
const VANS_A_TILE = 4;

export const mapSceneFor = ({ state, seed, career, reach }: MapSceneInput): MapScene => {
  const { map } = state;
  const { width, height, terrain } = map.grid;
  const view = mapViewFor(state, PLAYER);
  const { fog, tileUsers } = view;

  const ground = new Uint8Array(width * height);
  const owner = new Int8Array(width * height).fill(-1);
  for (let tile = 0; tile < ground.length; tile++) {
    ground[tile] = fog[tile] === 0 ? UNEXPLORED : terrain[tile];
    if (fog[tile] !== 2) continue;
    // The seat with the most users here. Seats are met in order and a tie does not displace, so the lower seat wins.
    let most = 0;
    for (let seat = 0; seat < tileUsers.length; seat++) {
      const users = tileUsers[seat][tile];
      if (users > most) {
        most = users;
        owner[tile] = seat;
      }
    }
  }

  // The player's own offices show wherever they stand, so the cities they stand in show too.
  const shown = new Set(view.cities.map((city) => city.id));
  for (const office of view.offices) if (office.companyId === PLAYER) shown.add(office.cityId);
  const cities = [...shown]
    .sort((a, b) => a - b)
    .map((id): MapCity => {
      const { name, type, tile } = cityOf(map, id);
      return { id, name, type, tile };
    });

  const offices: MapOffice[] = [];
  const byCity = view.offices.slice().sort((a, b) => a.cityId - b.cityId || a.companyId - b.companyId);
  for (const office of byCity) {
    const before = offices.at(-1);
    offices.push({
      seat: office.companyId,
      cityId: office.cityId,
      tile: cityOf(map, office.cityId).tile,
      hq: office.hq,
      slot: before !== undefined && before.cityId === office.cityId ? before.slot + 1 : 0,
    });
  }

  // A van for each team the view holds: the player's own wherever they stand, a rival's only on a tile in view.
  const units: MapUnitMark[] = [];
  const byTile = view.units.slice().sort((a, b) => a.tile - b.tile || a.companyId - b.companyId || a.number - b.number);
  let tile = -1;
  let slot = 0;
  for (const team of byTile) {
    slot = team.tile === tile ? slot + 1 : 0;
    tile = team.tile;
    if (slot < VANS_A_TILE) units.push({ seat: team.companyId, tile, slot });
  }

  // The reach as the tiles are drawn, one flag a tile; with no tile to draw as reached, none at all.
  let reached: Uint8Array | null = null;
  if (reach !== undefined && reach.length > 0) {
    reached = new Uint8Array(width * height);
    for (const at of reach) reached[at] = 1;
  }

  const companies = state.companies.map(publicCompany).map(
    (company, seat): MapCompany => ({
      seat,
      name: company.name,
      state: company.out !== null ? "out" : seat === PLAYER ? "player" : "rival",
    }),
  );

  const runId = career === undefined ? `${seed}:${width}x${height}` : `${seed}:${width}x${height}:${career}`;
  return { runId, width, height, ground, fog, owner, cities, offices, units, reach: reached, companies };
};

/** Whether two lists of numbers hold the same numbers in the same order. */
const sameNumbers = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index++) {
    if (a[index] !== b[index]) return false;
  }
  return true;
};

/** Whether two lists are the same length and the same item by item. */
const sameList = <T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): boolean =>
  a.length === b.length && a.every((item, index) => same(item, b[index]));

const sameCity = (a: MapCity, b: MapCity): boolean =>
  a.id === b.id && a.name === b.name && a.type === b.type && a.tile === b.tile;

const sameOffice = (a: MapOffice, b: MapOffice): boolean =>
  a.seat === b.seat && a.cityId === b.cityId && a.tile === b.tile && a.hq === b.hq && a.slot === b.slot;

const sameMark = (a: MapUnitMark, b: MapUnitMark): boolean => a.seat === b.seat && a.tile === b.tile && a.slot === b.slot;

/** Both draw no reach, or both the same one. */
const sameReach = (a: Uint8Array | null, b: Uint8Array | null): boolean =>
  a === null || b === null ? a === b : sameNumbers(a, b);

const sameCompany = (a: MapCompany, b: MapCompany): boolean =>
  a.seat === b.seat && a.name === b.name && a.state === b.state;

/** Two scenes are the same when every field is: the tiles one by one, and the lists item by item, field by field. */
export const sameMapScene = (a: MapScene, b: MapScene): boolean =>
  a === b ||
  (a.runId === b.runId &&
    a.width === b.width &&
    a.height === b.height &&
    sameNumbers(a.ground, b.ground) &&
    sameNumbers(a.fog, b.fog) &&
    sameNumbers(a.owner, b.owner) &&
    sameList(a.cities, b.cities, sameCity) &&
    sameList(a.offices, b.offices, sameOffice) &&
    sameList(a.units, b.units, sameMark) &&
    sameReach(a.reach, b.reach) &&
    sameList(a.companies, b.companies, sameCompany));
