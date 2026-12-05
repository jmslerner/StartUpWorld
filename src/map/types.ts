// The map career's shared shapes (docs/map-career-rules.md). Only types live here: the rules that use them are in the
// modules beside this file, and every number is in `MAP_CAREER.map` (src/config.ts).

import type { Allocation, Company, CompanyId, CompanyView, GameSetup, GameState, PriceTier, TurnLog } from "../engine/types";
import type { TileIndex } from "./hex";

export type { TileIndex } from "./hex";

export type Terrain = 0 | 1 | 2; // water, land, hills
export type FogLevel = 0 | 1 | 2; // unexplored, seen, in view
export type CityType = "consumerMetro" | "techValley" | "financeHub" | "universityTown" | "powerTown" | "offshoreHub";

export interface City {
  readonly id: number;
  readonly name: string;
  readonly type: CityType;
  readonly tile: TileIndex;
}

export interface MapGrid {
  readonly width: number;
  readonly height: number;
  readonly terrain: Uint8Array; // per tile
  readonly demand: Float64Array; // per tile; sums to 1
  readonly cityAt: Int16Array; // per tile: the city on it, -1 for none
}

export interface Office {
  readonly companyId: CompanyId;
  readonly cityId: number;
  readonly hq: boolean;
  readonly openedTurn: number;
}

export type UnitKind = "devTeam";

/** A unit that walks the map (rulings 31 to 36): a dev team, which adds Product work where it stands. */
export interface MapUnit {
  readonly kind: UnitKind;
  readonly companyId: CompanyId;
  readonly number: number; // the company's lowest free number from 1: "Dev team 2"
  readonly tile: TileIndex;
  readonly hiredTurn: number;
  readonly movesLeft: number; // this year's
}

/** What the generator measured when it drew the map: how uneven the homes' reach is, how many draws it took. */
export interface Generated {
  readonly spread: number;
  readonly tries: number;
  readonly fallback: boolean;
}

export interface MapState {
  readonly grid: MapGrid; // fixed for the game
  readonly cities: readonly City[];
  readonly offices: readonly Office[];
  readonly units: readonly MapUnit[]; // by company id, then number
  readonly tileUsers: readonly Uint32Array[]; // by company id
  readonly tileCarry: Uint32Array; // users waiting to join each tile's next pool
  readonly fog: readonly Uint8Array[]; // by company id
  readonly turnOrder: readonly CompanyId[]; // this year's movers
  readonly mover: number; // index into turnOrder; turnOrder.length once all have moved
  readonly ordersLeft: readonly number[]; // by company id
  readonly actionsTaken: readonly number[]; // by company id: the next action's index, for its rolls
  readonly campaigns: readonly { readonly companyId: CompanyId; readonly cityId: number }[];
  readonly poached: readonly CompanyId[]; // companies that have poached this year
  readonly open: boolean; // true from startYear until endYear
  readonly generated: Generated;
  readonly books: readonly YearBook[]; // by company id
  // By company id: the valuation each company closed last year at (after the exit step, so a rescue's new valuation
  // counts); 0 for a company that has closed no year, for one that went out, and for a newcomer. What a buyout's price
  // and its weakness are read from (docs/map-career-rules.md, B11).
  readonly lastValuation: readonly number[];
}
export interface MapCareerState extends GameState {
  readonly map: MapState;
}

export type MapAction =
  | {
      readonly kind: "settings";
      readonly allocation: Allocation;
      readonly marketing: number;
      readonly price: PriceTier;
      readonly layoffs: number;
      readonly hireLimit: number | null;
    }
  | { readonly kind: "raise"; readonly percent: number }
  | { readonly kind: "goPublic" }
  | { readonly kind: "scout"; readonly tile: TileIndex }
  | { readonly kind: "openOffice"; readonly cityId: number }
  | { readonly kind: "closeOffice"; readonly cityId: number }
  | { readonly kind: "campaign"; readonly cityId: number }
  | { readonly kind: "poach"; readonly targetId: CompanyId }
  | { readonly kind: "hireUnit"; readonly unitKind: UnitKind; readonly cityId: number }
  | { readonly kind: "moveUnit"; readonly unit: number; readonly tile: TileIndex }
  | { readonly kind: "disbandUnit"; readonly unit: number }
  | { readonly kind: "buyout"; readonly targetId: CompanyId } // a bid for a rival: an order (B11)
  | { readonly kind: "endTurn" }; // Phase 5 adds choose and research

/** A settings action without its kind: what a company keeps from one year to the next. */
export type MapSettings = Omit<Extract<MapAction, { readonly kind: "settings" }>, "kind">;

/** Why a board's chance to agree to a buyout moves (docs/map-career-rules.md, B11); each has its own change in `map.buyout.reasons`. */
export type BuyoutReason = "runway" | "rescued" | "hype" | "bootstrapper" | "public";

/** A deal agreed in the year: who buys whom, and the price in whole dollars. */
export interface BuyoutDeal {
  readonly buyerId: CompanyId;
  readonly targetId: CompanyId;
  readonly price: number;
}

/** A deal as the year closed it, in the log. */
export interface BuyoutClosed extends BuyoutDeal {
  readonly taken: boolean; // false: the buyer was out as the year closed, and took nothing
  readonly users: number; // moved to the buyer, tile by tile
  readonly people: number; // joined the buyer
  readonly freed: number; // found no room, and joined the shared pool
  readonly cash: number; // moved to the buyer; 0 when the target had none
  readonly offices: readonly number[]; // the cities where the buyer gained a branch, ascending
  readonly teams: number; // dev teams that joined the buyer
}

// One per thing that happened, for the screens and the log. Kinds: settings, raised, listed, scouted, officeOpened,
// officeClosed, campaign, poachWon, poachLost, unitHired, unitMoved, unitDisbanded, buyoutWon, buyoutLost, turnEnded
// (Phase 5 adds its own). Fields beside `kind` and `companyId`: raised: percent, valuation, amount · listed: valuation,
// amount · scouted: tile, revealed · officeOpened: cityId, cost · officeClosed: cityId · campaign: cityId, cost · poachWon
// and poachLost: targetId, chance, cost · unitHired: unit (the team's number), unitKind, cityId, cost · unitMoved: unit,
// from and to (tiles), moves (what the walk cost) · unitDisbanded: unit, tile (where it stood) · buyoutWon and
// buyoutLost: targetId, price (in whole dollars), chance (the board's, when it answered).
export type MapEvent = { readonly kind: string; readonly companyId: CompanyId } & Readonly<Record<string, unknown>>;
export interface MapStep {
  readonly state: MapCareerState;
  readonly events: readonly MapEvent[];
}

/** One company's year so far: written by applyAction, read by endYear, reset by startYear. */
export interface YearBook {
  readonly opened: Company; // the company as startYear found it
  readonly settings: MapSettings | null; // null = last year's settings
  readonly raise: { readonly percent: number; readonly valuation: number; readonly amount: number } | null;
  readonly listing: { readonly valuation: number; readonly amount: number } | null;
  readonly paid: { readonly offices: number; readonly campaigns: number; readonly poaching: number };
  readonly poach: { readonly targetId: CompanyId; readonly chance: number; readonly success: boolean } | null;
  readonly poachedOut: number; // people poached away from this company this year
  readonly closedBranches: number;
  readonly cashAtEndTurn: number | null;
  readonly actions: readonly MapAction[];
  readonly events: readonly MapEvent[];
}

// The map's part of the year's log: each company's actions and their events, users won and lost per city by company,
// unserved users, private hires, rent and compute by company, the generator's spread in year 1, and the dev teams'
// work and money in a year with teams (ruling 40), with the users their presence won when a team has presence (ruling 43).
// A tile's city, for `wonByCity` and `lostByCity`, is the nearest city within `demand.radius`, the lower id on a tie.
export interface MapLog {
  readonly actions: readonly (readonly MapAction[])[]; // by company id
  readonly events: readonly (readonly MapEvent[])[]; // by company id
  readonly wonByCity: readonly (readonly number[])[]; // [company id][city id]: users won on the city's tiles
  readonly lostByCity: readonly (readonly number[])[]; // [company id][city id]: users churned there
  readonly unserved: number;
  readonly privateHires: readonly number[]; // by company id
  readonly rent: readonly number[]; // by company id
  readonly compute: readonly number[]; // by company id
  readonly orders: readonly number[]; // by company id: office and campaign costs paid this turn
  readonly generated?: Generated; // in turn 1's log only
  // The deals the year closed, in the order accepted; only in a year with one.
  readonly buyouts?: readonly BuyoutClosed[];
  // The dev teams' year, each list by company id: the Product work a company's teams added, the upkeep of the teams it
  // held as the year ended, and the prices of those it hired. 0 for a company with no desk. Only in the log of a year
  // in which a company held a team as the year closed or hired one. `won`, only with `reach.teamPresence` above 0: the
  // users each company's teams won this year, on each tile the users it won there x its teams' part of its presence
  // there, summed and rounded once (ruling 43); 0 for a company with no team, or not launched.
  readonly units?: {
    readonly work: readonly number[];
    readonly upkeep: readonly number[];
    readonly hired: readonly number[];
    readonly won?: readonly number[];
  };
}
export interface MapYearLog {
  readonly career: TurnLog;
  readonly map: MapLog;
}

export interface MapCareerRecord {
  readonly setup: GameSetup;
  readonly seed: number;
  // The city the player chose for its HQ; absent: the generator's.
  readonly home?: number;
  // Per year, by company id. null = the company keeps last year's settings and ends its turn.
  readonly years: readonly (readonly (readonly MapAction[] | null)[])[];
}

// What one company may see: itself in full, rivals in public, the map through its fog.
export interface MapCompanyView {
  readonly career: CompanyView;
  readonly fog: Uint8Array;
  readonly cities: readonly City[]; // seen cities only
  readonly offices: readonly Office[]; // offices in seen cities only
  readonly units: readonly MapUnit[]; // its own, and others' on tiles in its view; by company id, then number
  readonly tileUsers: readonly Uint32Array[]; // by company id; zero on tiles out of view
  readonly ordersLeft: number;
}
