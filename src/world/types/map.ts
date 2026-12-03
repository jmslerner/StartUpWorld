/**
 * The map view's input: plain data built outside the world (src/scene/mapScene.ts) from a map career's state, as the
 * player sees it through its fog, like the office and market scenes. Types only, and one type taken from ./market.
 * Re-exported by ../types.
 */

import type { MarketSeatState } from "./market";

/** The six kinds of city, as the world draws them: the rules' CityType, word for word. */
export type MapCityType = "consumerMetro" | "techValley" | "financeHub" | "universityTown" | "powerTown" | "offshoreHub";

/** What the player knows of a tile's ground: 0 water, 1 land, 2 hills, 3 not explored yet (its ground withheld). */
export type MapGround = 0 | 1 | 2 | 3;

export interface MapCity {
  readonly id: number;
  readonly name: string;
  readonly type: MapCityType;
  readonly tile: number;
}

export interface MapOffice {
  /** 0 is the player. */
  readonly seat: number;
  readonly cityId: number;
  /** Its city's tile. */
  readonly tile: number;
  readonly hq: boolean;
  /** 0 to 3: its rank by seat among the offices in its city. */
  readonly slot: number;
}

export interface MapCompany {
  readonly seat: number;
  readonly name: string;
  readonly state: MarketSeatState;
}

export interface MapScene {
  /** `${seed}:${width}x${height}`: another one is another map. */
  readonly runId: string;
  readonly width: number;
  readonly height: number;
  /** Per tile, row by row: a MapGround; 3 exactly where fog is 0. */
  readonly ground: Uint8Array;
  /** Per tile: 0 unexplored, 1 seen, 2 in view. */
  readonly fog: Uint8Array;
  /** Per tile in view: the seat with the most users, the lower on a tie; else -1. */
  readonly owner: Int8Array;
  /** The cities the player has seen and any it has an office in, by id. */
  readonly cities: readonly MapCity[];
  /** The offices in those cities, by city id, then seat. */
  readonly offices: readonly MapOffice[];
  /** In seat order. */
  readonly companies: readonly MapCompany[];
}
