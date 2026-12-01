// A year on the map (docs/map-career-rules.md, B2 and B7): who moves and in what order, and the year's opening, which
// hands out the orders and starts every company's year book afresh.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { isCpuKind } from "../engine/career";
import { byHypeOrder } from "../engine/hiring";
import { firstFloat, STREAM } from "../engine/rng";
import type { CompanyId } from "../engine/types";
import { orderBudget } from "./money";
import { emptyBook } from "./setup";
import type { MapCareerState, MapStep } from "./types";

/**
 * The year's movers: first every player still in the game, in seat order (ruling 13); then the computer seats still
 * in the game, by hype, highest first, equal hype by the turn-order stream's draw, lowest first.
 */
export const turnOrderOf = (state: MapCareerState, seed: number): CompanyId[] => {
  const inGame = state.companies.filter((company) => company.out === null);
  const players = inGame.filter((company) => !isCpuKind(company.controller)).map((company) => company.id);
  const rivals = inGame
    .filter((company) => isCpuKind(company.controller))
    .map((company) => ({
      id: company.id,
      hype: company.hype,
      tieKey: firstFloat(seed, state.turn, STREAM.mapTurnOrder, company.id),
    }))
    .sort(byHypeOrder)
    .map((rival) => rival.id);
  return [...players, ...rivals];
};

/**
 * The year opened: the movers in order, the first to move, each company's orders (none for one that is out), no
 * action taken, no campaign or poach yet, and every year book empty with the company as it stands. Throws for a game
 * that is over or a year already open.
 */
export const startYear = (state: MapCareerState, seed: number, config: MapCareerConfig = MAP_CAREER): MapStep => {
  if (state.outcome !== null) throw new Error("The game is over.");
  const { map } = state;
  if (map.open) throw new Error("The year is already open.");
  return {
    state: {
      ...state,
      map: {
        ...map,
        open: true,
        turnOrder: turnOrderOf(state, seed),
        mover: 0,
        ordersLeft: state.companies.map((company) => (company.out === null ? orderBudget(map, company.id, config) : 0)),
        actionsTaken: state.companies.map(() => 0),
        campaigns: [],
        poached: [],
        books: state.companies.map(emptyBook),
      },
    },
    events: [],
  };
};
