// The bots' unit step with the ground, in whole turns and careers (docs/map-career-rules.md, ruling 44): that a team
// that walks toward a rival's team where no office of its company reaches does not turn round when the rival's team
// comes into its sight, that no team paces, that every walk and hire was the rules' and the policy's to take, that a
// turn is a pure function of its state, that the careers replay, and that with the weight at 0 a bot chooses as it
// does with no ground in the game. The careers are played on GROUND_DESIGN, the design's numbers with dev teams on, a
// team's presence on and the bots weighing the ground: never on MAP_CAREER, whose numbers the tuning moves.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { isCpuKind, yearOf } from "../../engine/career";
import { FOUR_SEATS } from "../../engine/testKit";
import type { Company, CompanyId } from "../../engine/types";
import { applyAction } from "../../map/actions";
import { tileDistance } from "../../map/hex";
import { estimateMarket } from "../../map/project";
import type { MarketEstimate } from "../../map/project";
import { replayMapCareer } from "../../map/replay";
import { boardTile, endTurns, GROUND, GROUND_DESIGN, newMapCareer, teamBoard, TEAMS_DESIGN, withMap, withMapCompany, withTeams } from "../../map/testKit";
import type { TeamSpec } from "../../map/testKit";
import type { MapAction, MapCareerRecord, MapCareerState, MapYearLog, TileIndex } from "../../map/types";
import { unitOf, unitsOf, unitPrice, unitUpkeep } from "../../map/units";
import { endYear, startYear } from "../../map/year";
import { leavesRunway, orderRunway } from "./mapLayer";
import { takeBaselineTurn, takeRivalTurn } from "./takeTurn";
import type { MapTurn } from "./takeTurn";
import { disbandChoice, groundMarket, hireChoice, unitPolicyOf, walkChoice } from "./unitLayer";

const YEARS = 10;
const SEEDS = 20;
const PLAYER = 0;
const INCUMBENT = 3;
const WIDTH = 36;
const HQ = boardTile(6);
const VALLEY = boardTile(13);

/** The bots weigh the ground, 25 to a whole year's new users won. */
const G = withMap({ cpu: { teamGround: 25 } }, GROUND);
/** The sweep's config with the weight at 0: the ground is in the year, and the bots do not weigh it. */
const NO_WEIGHT = withMap({ cpu: { teamGround: 0 } }, GROUND_DESIGN);

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

/** The turn of the company whose move it is, by the bot its seat calls for. */
const seatTurn = (state: MapCareerState, id: CompanyId, seed: number, config: MapCareerConfig): MapTurn =>
  isCpuKind(company(state, id).controller) ? takeRivalTurn(state, id, seed, config) : takeBaselineTurn(state, id, seed, config);

/** One company's turn in a career: the state as its move began, and what its bot did. */
interface Turn {
  readonly seed: number;
  readonly id: CompanyId;
  readonly before: MapCareerState;
  readonly state: MapCareerState;
  readonly actions: readonly MapAction[];
}

/** One year the bots played: every turn in the order of the moves, each company's actions by id, the year's log and the state it left. */
interface Year {
  readonly turns: readonly Turn[];
  readonly actions: readonly (readonly MapAction[] | null)[];
  readonly log: MapYearLog;
  readonly state: MapCareerState;
}

/** A career of up to `years` years on FOUR_SEATS, on the seed's map: the baseline bot in the player's seat, a rival's bot in each other. */
const playCareer = (seed: number, years: number, config: MapCareerConfig): Year[] => {
  const played: Year[] = [];
  let state = newMapCareer(seed, config);
  for (let year = 0; year < years && state.outcome === null; year++) {
    let now = startYear(state, seed, config).state;
    const turns: Turn[] = [];
    const actions: (readonly MapAction[] | null)[] = now.companies.map(() => null);
    for (const id of now.map.turnOrder) {
      const turn = seatTurn(now, id, seed, config);
      turns.push({ seed, id, before: now, state: turn.state, actions: turn.actions });
      actions[id] = turn.actions;
      now = turn.state;
    }
    const closed = endYear(now, seed, config);
    played.push({ turns, actions, log: closed.log, state: closed.state });
    state = closed.state;
  }
  return played;
};

const sweeps = new Map<MapCareerConfig, Year[][]>();

/** 20 careers of 10 years on the generator's maps, played with the config; worked out once for the tests. */
const sweep = (config: MapCareerConfig = GROUND_DESIGN): Year[][] => {
  let played = sweeps.get(config);
  if (played === undefined) {
    played = Array.from({ length: SEEDS }, (_, at) => playCareer(at + 1, YEARS, config));
    sweeps.set(config, played);
  }
  return played;
};

const allTurns = (config: MapCareerConfig = GROUND_DESIGN): Turn[] => sweep(config).flatMap((career) => career.flatMap((year) => year.turns));

/** Each action of a turn of these careers with the state it was taken in. */
const replayed = (turn: Turn, config: MapCareerConfig = GROUND_DESIGN): { action: MapAction; before: MapCareerState }[] => {
  let now = turn.before;
  return turn.actions.map((action) => {
    const before = now;
    now = applyAction(now, turn.id, action, turn.seed, config).state;
    return { action, before };
  });
};

const controllerOf = (turn: Turn): Company["controller"] => company(turn.before, turn.id).controller;

/** A team of the player's: team 1 unless another number is given. */
const team = (tile: TileIndex, number = 1, more: Partial<TeamSpec> = {}): TeamSpec => ({ companyId: PLAYER, number, tile, ...more });

/** The player's fog set by hand to 1 on every tile: seen, and in view nowhere. */
const seen = (state: MapCareerState): MapCareerState => ({
  ...state,
  map: { ...state.map, fog: state.map.fog.map((own, id) => (id === PLAYER ? new Uint8Array(own.length).fill(1) : own)) },
});

const marketOf = (state: MapCareerState): MarketEstimate => groundMarket(state, PLAYER, G) as MarketEstimate;

/** The company has launched and sold last year: it has a product and a pull. */
const selling = (state: MapCareerState, id: CompanyId, pull: number): MapCareerState =>
  withMapCompany(state, id, { quality: 60, launched: true, lastPull: pull });

describe("a team does not pace", () => {
  it("a team does not pace: the sight of a rival's team where no office reaches turns it neither there nor back", () => {
    // The player selling, its team on its HQ's tile and every tile seen; the Incumbent's team on the tech valley, 7
    // hexes off and out of the reach of the player's offices. It is out of the player's view as the year opens, and
    // comes into its sight as the team walks nearer: a team sees 2 hexes.
    const start = withTeams(
      selling(selling(seen(teamBoard(G)), PLAYER, 10), INCUMBENT, 10),
      [team(HQ, 1, { hiredTurn: 0 }), { companyId: INCUMBENT, number: 1, tile: VALLEY }],
      G,
    );
    const away = (state: MapCareerState): number => tileDistance(unitOf(state.map, PLAYER, 1)?.tile as TileIndex, VALLEY, WIDTH);
    expect(away(start)).toBe(7);
    expect((start.map.fog[PLAYER] as Uint8Array)[VALLEY]).toBe(1);

    // Year after year the team walks: each year the step it takes, the turns ended, the year closed and the next opened.
    let now = start;
    const distances: number[] = [away(now)];
    const inSight: number[] = [];
    for (let year = 0; year < 4; year++) {
      const walk = walkChoice(now, PLAYER, 1, G);
      if ((now.map.fog[PLAYER] as Uint8Array)[VALLEY] === 2) {
        // The rival's team is in the player's view, and the estimate the walk read leaves it out: where no office of
        // the player's reaches, what its team's own sight shows is not read. The estimate with it counted would weigh it.
        inSight.push(year + 1990);
        expect(estimateMarket(now, PLAYER, G).rivalWeight[VALLEY], `year ${year + 1990}`).toBeGreaterThan(0);
        expect(marketOf(now).rivalWeight[VALLEY], `year ${year + 1990}`).toBe(0);
      }
      if (walk === null) break;
      const moved = applyAction(now, PLAYER, walk, 1, G).state;
      expect(away(moved), `year ${year + 1990}`).toBeLessThan(away(now));
      const ended = endTurns(moved, moved.map.turnOrder);
      now = startYear(endYear(ended, 1, G).state, 1, G).state;
      expect(yearOf(now.turn, G.career), `year ${year + 1990}`).toBe(1991 + year);
      expect(unitOf(now.map, PLAYER, 1), `year ${year + 1990}`).not.toBeNull();
      distances.push(away(now));
    }
    // It walked nearer each year until it stood on the tech valley, and the rival's team, in its sight for the last of
    // those years but one, did not turn it.
    expect(distances).toHaveLength(4);
    expect(distances[distances.length - 1]).toBe(0);
    for (let at = 1; at < distances.length; at++) expect(distances[at] as number, `year ${1990 + at}`).toBeLessThan(distances[at - 1] as number);
    expect(inSight).toEqual([1992, 1993]);
    // And standing there, with the rival's team in view, it stays.
    expect(walkChoice(now, PLAYER, 1, G)).toBeNull();
  });
});

describe("the careers with the ground", () => {
  it(
    "in twenty careers no team walks back and forth four years running",
    () => {
      let teams = 0;
      let walked = 0;
      sweep().forEach((career, at) => {
        // The tile each team stood on as each year's moves ended; a team is its company's, by its number and the year
        // it was hired in.
        const stood = new Map<string, TileIndex[]>();
        for (const year of career) {
          const moved = (year.turns[year.turns.length - 1] as Turn).state;
          for (const unit of moved.map.units) {
            const key = `company ${unit.companyId}, team ${unit.number} hired in ${yearOf(unit.hiredTurn, GROUND_DESIGN.career)}`;
            stood.set(key, [...(stood.get(key) ?? []), unit.tile]);
          }
        }
        for (const [key, tiles] of stood) {
          teams += 1;
          if (new Set(tiles).size > 1) walked += 1;
          // Four year-ends running that go between two tiles: A, B, A, B.
          for (let year = 3; year < tiles.length; year++) {
            const [a, b, c, d] = tiles.slice(year - 3, year + 1);
            expect(a === c && b === d && a !== b, `seed ${at + 1}, ${key}: ${tiles.join(" ")}`).toBe(false);
          }
        }
      });
      expect(teams).toBeGreaterThan(SEEDS);
      expect(walked).toBeGreaterThan(SEEDS / 2);
    },
    120_000,
  );

  it(
    "every walk ends on ground its company had seen, never on water",
    () => {
      let walks = 0;
      for (const turn of allTurns()) {
        for (const { action, before } of replayed(turn)) {
          if (action.kind !== "moveUnit") continue;
          walks += 1;
          expect((before.map.fog[turn.id] as Uint8Array)[action.tile], `seed ${turn.seed}, company ${turn.id}`).toBeGreaterThan(0);
          expect(before.map.grid.terrain[action.tile], `seed ${turn.seed}, company ${turn.id}`).not.toBe(0);
          // It was the team's first walk of the year.
          expect(unitsOf(before.map, turn.id).find((unit) => unit.number === action.unit)?.movesLeft).toBe(GROUND_DESIGN.map.units.moves);
        }
      }
      expect(walks).toBeGreaterThan(SEEDS);
    },
    120_000,
  );

  it(
    "no hire leaves a bot under its policy's runway",
    () => {
      const hired = new Set<string>();
      for (const turn of allTurns()) {
        const { runway: least } = unitPolicyOf(turn.before, turn.id, GROUND_DESIGN);
        for (const { action, before } of replayed(turn)) {
          if (action.kind !== "hireUnit") continue;
          hired.add(controllerOf(turn));
          // Ruling 24's runway on the state the hire was taken in, the price as its cost and the upkeep as its rent.
          const runway = orderRunway(before, turn.id, unitPrice(before, GROUND_DESIGN), unitUpkeep(before, GROUND_DESIGN), GROUND_DESIGN);
          expect(least, `seed ${turn.seed}, company ${turn.id}`).not.toBeNull();
          expect(leavesRunway(runway, least as number), `seed ${turn.seed}, company ${turn.id}`).toBe(true);
        }
      }
      // Every seat's bot hired somewhere in the sweep, the Bootstrapper too once it had the runway.
      expect([...hired].sort()).toEqual(["blitzscaler", "bootstrapper", "human", "incumbent"]);
    },
    120_000,
  );

  it(
    "a turn is the same twice",
    () => {
      // Every turn of three careers, played again from a copy of the state it began in.
      let withTeamsHeld = 0;
      for (const career of sweep().slice(0, 3)) {
        for (const turn of career.flatMap((year) => year.turns)) {
          if (unitsOf(turn.before.map, turn.id).length > 0) withTeamsHeld += 1;
          const copy = structuredClone(turn.before);
          const again = seatTurn(copy, turn.id, turn.seed, GROUND_DESIGN);
          expect(again.actions).toEqual(turn.actions);
          expect(again.state).toEqual(turn.state);
          expect(seatTurn(copy, turn.id, turn.seed, GROUND_DESIGN)).toEqual(again);
          // And the state it was given is as it was.
          expect(copy).toEqual(turn.before);
        }
      }
      expect(withTeamsHeld).toBeGreaterThan(0);
    },
    120_000,
  );

  it(
    "careers with the ground on replay from their records",
    () => {
      let won = 0;
      sweep().forEach((career, at) => {
        const seed = at + 1;
        const record: MapCareerRecord = { setup: FOUR_SEATS, seed, years: career.map((year) => year.actions) };
        won += career.reduce((sum, year) => sum + (year.log.map.units?.won ?? []).reduce((n, users) => n + users, 0), 0);
        const replay = replayMapCareer(record, GROUND_DESIGN);
        expect(replay.state, `seed ${seed}`).toEqual((career[career.length - 1] as Year).state);
        expect(replay.logs, `seed ${seed}`).toEqual(career.map((year) => year.log));
      });
      // The teams won users in them, so the replay was of careers the ground had a part in.
      expect(won).toBeGreaterThan(0);
    },
    120_000,
  );

  it(
    "one estimate a step is the one each choice would make alone: the step's actions are the same",
    () => {
      // The unit step of every turn of the sweep, made again with each choice reading an estimate of its own on the
      // state it is made in. A disband, a hire and a walk change none of what the estimate reads, so the actions are
      // the same ones, and so is each stop.
      let steps = 0;
      let moved = 0;
      let hired = 0;
      for (const turn of allTurns()) {
        const policy = unitPolicyOf(turn.before, turn.id, GROUND_DESIGN);
        // The step begins after the plan's raise or listing and its poach.
        let now = turn.before;
        let at = 0;
        while (at < turn.actions.length && ["raise", "goPublic", "poach"].includes((turn.actions[at] as MapAction).kind)) {
          now = applyAction(now, turn.id, turn.actions[at] as MapAction, turn.seed, GROUND_DESIGN).state;
          at += 1;
        }
        const alone: MapAction[] = [];
        const take = (action: MapAction): void => {
          now = applyAction(now, turn.id, action, turn.seed, GROUND_DESIGN).state;
          alone.push(action);
        };
        for (let gone = disbandChoice(now, turn.id, policy, GROUND_DESIGN); gone !== null; gone = disbandChoice(now, turn.id, policy, GROUND_DESIGN)) take(gone);
        for (let hire = hireChoice(now, turn.id, policy, GROUND_DESIGN); hire !== null; hire = hireChoice(now, turn.id, policy, GROUND_DESIGN)) take(hire);
        for (const { number } of unitsOf(now.map, turn.id)) {
          const walk = walkChoice(now, turn.id, number, GROUND_DESIGN);
          if (walk !== null) take(walk);
        }
        const step = turn.actions.filter((action) => ["disbandUnit", "hireUnit", "moveUnit"].includes(action.kind));
        expect(alone, `seed ${turn.seed}, company ${turn.id}, ${yearOf(turn.before.turn, GROUND_DESIGN.career)}`).toEqual(step);
        steps += 1;
        moved += step.filter((action) => action.kind === "moveUnit").length;
        hired += step.filter((action) => action.kind === "hireUnit").length;
      }
      expect(steps).toBeGreaterThan(SEEDS * 20);
      expect(moved).toBeGreaterThan(SEEDS);
      expect(hired).toBeGreaterThan(SEEDS);
    },
    240_000,
  );

  it(
    "with the weight at 0 a bot chooses as it does with no ground in the game",
    () => {
      // Every mover's state of careers played with a team's presence on and the weight at 0: its hire and each team's
      // walk are those of the same state with no presence and no weight.
      let hires = 0;
      let walks = 0;
      let checked = 0;
      for (const turn of allTurns(NO_WEIGHT)) {
        const policy = unitPolicyOf(turn.before, turn.id, NO_WEIGHT);
        const where = `seed ${turn.seed}, company ${turn.id}, ${yearOf(turn.before.turn, NO_WEIGHT.career)}`;
        const hire = hireChoice(turn.before, turn.id, policy, NO_WEIGHT);
        expect(hire, where).toEqual(hireChoice(turn.before, turn.id, policy, TEAMS_DESIGN));
        if (hire !== null) hires += 1;
        for (const { number } of unitsOf(turn.before.map, turn.id)) {
          const walk = walkChoice(turn.before, turn.id, number, NO_WEIGHT);
          expect(walk, `${where}, team ${number}`).toEqual(walkChoice(turn.before, turn.id, number, TEAMS_DESIGN));
          if (walk !== null) walks += 1;
          checked += 1;
        }
      }
      expect(hires).toBeGreaterThan(SEEDS);
      expect(walks).toBeGreaterThan(SEEDS);
      expect(checked).toBeGreaterThan(SEEDS * 5);
    },
    240_000,
  );
});
