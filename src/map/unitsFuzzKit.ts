// The driver of the dev teams' fuzz. Not used by the game itself: a test helper, as testKit.ts is, read by
// units.fuzz.test.ts, units.replay.test.ts and the tests of the ground and the buyouts. It lives here and not in a test
// file because a test file that imports another runs that file's tests again.
//
// A fuzzed career is played on a config with dev teams switched on. Every company, before its bot plays its turn,
// tries a few actions picked from a seeded stream (hires, walks and disbands among them, with the poaches, closures and
// campaigns the bots never take) and takes those the rules allow. The stream is the fuzz's own, so a career is the same
// every time it is played. With `bids` each company also tries a bid for every other company (the buyouts' fuzz).

import { takeBaselineTurn, takeRivalTurn } from "../ai/map/takeTurn";
import { newGameSetup } from "../ai/names";
import type { MapCareerConfig } from "../config";
import { isCpuKind } from "../engine/career";
import { nextFloat01, streamSeed } from "../engine/rng";
import type { Company, CompanyId, GameSetup } from "../engine/types";
import { actionBlocker, applyAction } from "./actions";
import { tilesWithin } from "./hex";
import { officesOf } from "./reach";
import { createMapCareer } from "./setup";
import { TEAMS_DESIGN } from "./testKit";
import type { MapAction, MapCareerState, MapYearLog, Office, TileIndex } from "./types";
import { unitsOf } from "./units";
import { endYear, startYear } from "./year";

/** The fuzz's own stream id, far from the game's, so its draws never share a stream with a roll of the game. */
const FUZZ_STREAM = 201;
/** At most this many actions tried by each company each year. */
const MOST_TRIES = 6;
/** A walk is tried to a tile within this many hexes of the team: one more than a year's moves, so some are too far. */
const WALK_RADIUS = 4;

/** One year of a fuzzed career. */
export interface FuzzedYear {
  /** The state the year opened from, before `startYear`. */
  readonly opening: MapCareerState;
  /** Each company's actions in the year, by company id: those it tried and was allowed, then its bot's. null for a company that did not move. */
  readonly actions: readonly (readonly MapAction[] | null)[];
  /** The state once every mover had ended its turn, before the year was resolved. */
  readonly played: MapCareerState;
  /** The state the year's end gave. */
  readonly state: MapCareerState;
  /** The year's log. */
  readonly log: MapYearLog;
}

/** A fuzzed career, year by year, to its outcome. */
export interface FuzzedCareer {
  readonly seed: number;
  readonly setup: GameSetup;
  readonly years: readonly FuzzedYear[];
  /** How many of the tried actions were allowed and taken, by the action's kind. The bots' own actions are not counted. */
  readonly taken: Readonly<Record<string, number>>;
}

/** Whole numbers below `n` drawn one after another from a seeded stream. */
const drawer = (seed: number): ((n: number) => number) => {
  let rng = streamSeed(seed, 0, FUZZ_STREAM);
  return (n) => {
    const draw = nextFloat01(rng);
    rng = draw.rng;
    return Math.floor(draw.value * n);
  };
};

/** An action for the company to try: it may well be blocked. */
const drawnAction = (state: MapCareerState, id: CompanyId, draw: (n: number) => number): MapAction => {
  const { width, height } = state.map.grid;
  const own = officesOf(state.map, id);
  const ownCity = (): number => (own[draw(own.length)] as Office).cityId;
  const teams = unitsOf(state.map, id);
  switch (draw(9)) {
    case 0:
      return { kind: "campaign", cityId: ownCity() };
    case 1:
      return { kind: "closeOffice", cityId: ownCity() };
    case 2:
      return { kind: "poach", targetId: draw(state.companies.length) };
    case 3:
      return { kind: "openOffice", cityId: draw(state.map.cities.length) };
    case 4:
      return { kind: "scout", tile: draw(width * height) };
    case 5:
      return { kind: "raise", percent: [10, 20, 30][draw(3)] as number };
    case 6:
      return { kind: "hireUnit", unitKind: "devTeam", cityId: ownCity() };
    case 7: {
      // A walk by one of its teams to a tile near it, the team's own among them. With no team: a walk the rules refuse.
      const team = teams[draw(Math.max(1, teams.length))];
      if (team === undefined) return { kind: "moveUnit", unit: 1, tile: draw(width * height) };
      const near = tilesWithin(team.tile, WALK_RADIUS, width, height);
      return { kind: "moveUnit", unit: team.number, tile: near[draw(near.length)] as TileIndex };
    }
    default:
      // One of its teams, by its number. With no team: a disband the rules refuse.
      return { kind: "disbandUnit", unit: teams[draw(Math.max(1, teams.length))]?.number ?? 1 };
  }
};

/**
 * A whole career on the seed's map, the baseline bot in the player's seat: each year opened, each mover's tried
 * actions and then its bot's turn, and the year resolved, until the game's outcome. With `bids`, each mover, after its
 * random actions and before its bot's turn, tries a bid for every other company, by id, and takes each one the rules
 * allow; it draws nothing for this, so the random actions are the same with and without.
 */
export const fuzzedCareer = (seed: number, config: MapCareerConfig = TEAMS_DESIGN, bids = false): FuzzedCareer => {
  const draw = drawer(seed);
  const setup = newGameSetup(seed, "Baseline", "baseline");
  const taken: Record<string, number> = {};
  const years: FuzzedYear[] = [];
  let state = createMapCareer(setup, seed, config);
  while (state.outcome === null) {
    const opening = state;
    let now = startYear(opening, seed, config).state;
    const actions: (readonly MapAction[] | null)[] = now.companies.map(() => null);
    for (const id of now.map.turnOrder) {
      const mine: MapAction[] = [];
      for (let tries = draw(MOST_TRIES + 1); tries > 0; tries--) {
        const action = drawnAction(now, id, draw);
        if (actionBlocker(now, id, action, config) !== null) continue;
        now = applyAction(now, id, action, seed, config).state;
        mine.push(action);
        taken[action.kind] = (taken[action.kind] ?? 0) + 1;
      }
      if (bids) {
        for (const target of now.companies) {
          const bid: MapAction = { kind: "buyout", targetId: target.id };
          if (target.id === id || actionBlocker(now, id, bid, config) !== null) continue;
          now = applyAction(now, id, bid, seed, config).state;
          mine.push(bid);
          taken.buyout = (taken.buyout ?? 0) + 1;
        }
      }
      const bot = isCpuKind((now.companies[id] as Company).controller) ? takeRivalTurn : takeBaselineTurn;
      const turn = bot(now, id, seed, config);
      actions[id] = [...mine, ...turn.actions];
      now = turn.state;
    }
    const closed = endYear(now, seed, config);
    years.push({ opening, actions, played: now, state: closed.state, log: closed.log });
    state = closed.state;
  }
  return { seed, setup, years, taken };
};
