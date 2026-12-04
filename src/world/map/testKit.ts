/** A MapScene made by hand, for tests only: what the scene builder would make, without the rules. */
import type { MapCityType, MapScene, MapUnitMark } from "../types";
import { UNIT_SLOTS } from "./mapLayout";

export interface HandSceneSpec {
  readonly width: number;
  readonly height: number;
  /** Default land. */
  readonly ground?: (tile: number) => 0 | 1 | 2;
  /** Default 2; the ground is 3 wherever the fog is 0. */
  readonly fog?: (tile: number) => 0 | 1 | 2;
  /** Default -1; forced to -1 where the fog is not 2. */
  readonly owner?: (tile: number) => number;
  readonly cities?: readonly { readonly type: MapCityType; readonly col: number; readonly row: number }[];
  readonly offices?: readonly { readonly seat: number; readonly cityId: number; readonly hq: boolean }[];
  /** Dev teams. Default none. On each tile they take slots 0 to 3 in the order given; a fifth gets no mark. */
  readonly units?: readonly { readonly seat: number; readonly tile: number }[];
  /** The tiles drawn as reached. Default none, as an empty list is: a null reach. */
  readonly reach?: readonly number[];
  /** Default `hand:${width}x${height}`. */
  readonly runId?: string;
}

/**
 * Cities named `City <id>`; four companies, the player and three rivals; the offices' slots by seat, as the scene
 * builder gives; the teams' marks by tile, as it lists them.
 */
export const handScene = (spec: HandSceneSpec): MapScene => {
  const { width, height } = spec;
  const count = width * height;
  const ground = new Uint8Array(count);
  const fog = new Uint8Array(count);
  const owner = new Int8Array(count);
  for (let tile = 0; tile < count; tile++) {
    fog[tile] = spec.fog ? spec.fog(tile) : 2;
    ground[tile] = fog[tile] === 0 ? 3 : spec.ground ? spec.ground(tile) : 1;
    owner[tile] = fog[tile] === 2 && spec.owner ? spec.owner(tile) : -1;
  }
  const cities = (spec.cities ?? []).map((city, id) => ({
    id,
    name: `City ${id}`,
    type: city.type,
    tile: city.row * width + city.col,
  }));
  const sorted = [...(spec.offices ?? [])].sort((a, b) => a.cityId - b.cityId || a.seat - b.seat);
  const taken = new Map<number, number>();
  const offices = sorted.map((office) => {
    const slot = taken.get(office.cityId) ?? 0;
    taken.set(office.cityId, slot + 1);
    return { seat: office.seat, cityId: office.cityId, tile: cities[office.cityId]?.tile ?? -1, hq: office.hq, slot };
  });
  const onTile = new Map<number, number>();
  const units: MapUnitMark[] = [];
  for (const { seat, tile } of [...(spec.units ?? [])].sort((a, b) => a.tile - b.tile)) {
    const slot = onTile.get(tile) ?? 0;
    onTile.set(tile, slot + 1);
    if (slot < UNIT_SLOTS.length) units.push({ seat, tile, slot });
  }
  let reach: Uint8Array | null = null;
  if (spec.reach !== undefined && spec.reach.length > 0) {
    reach = new Uint8Array(count);
    for (const tile of spec.reach) reach[tile] = 1;
  }
  const companies = [0, 1, 2, 3].map((seat) => ({
    seat,
    name: `Seat ${seat}`,
    state: seat === 0 ? ("player" as const) : ("rival" as const),
  }));
  const runId = spec.runId ?? `hand:${width}x${height}`;
  return { runId, width, height, ground, fog, owner, cities, offices, units, reach, companies };
};
