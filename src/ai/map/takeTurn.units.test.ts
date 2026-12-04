// The bots' unit step in whole turns and careers (docs/map-career-rules.md, ruling 37): where the step stands in a
// turn, who hires, that every hire, walk and disband was the rules' and the policy's to take, that a turn is a pure
// function of its state, that the careers replay, and that with no team allowed a career is the one it was before
// dev teams. The careers are played on TEAMS_DESIGN, the design's numbers with dev teams switched on: never on
// MAP_CAREER, whose numbers the tuning moves.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { isCpuKind, yearOf } from "../../engine/career";
import { FOUR_SEATS } from "../../engine/testKit";
import type { Company, CompanyId } from "../../engine/types";
import { applyAction } from "../../map/actions";
import { replayMapCareer } from "../../map/replay";
import { boardTile, endTurns, MAP_TEST, newMapCareer, teamBoard, TEAMS, TEAMS_DESIGN, withMap, withMapCompany, withTeams } from "../../map/testKit";
import type { MapAction, MapCareerRecord, MapCareerState, MapYearLog } from "../../map/types";
import { unitCap, unitPrice, unitsOf, unitUpkeep } from "../../map/units";
import { endYear, startYear } from "../../map/year";
import { leavesRunway, orderRunway } from "./mapLayer";
import { botTurn, takeBaselineTurn, takeRivalTurn } from "./takeTurn";
import type { MapTurn } from "./takeTurn";
import { unitPolicyOf } from "./unitLayer";
import type { UnitPolicy } from "./unitLayer";

const YEARS = 10;
const SEEDS = 20;
const INCUMBENT = 3;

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

let sweepCache: Year[][] | null = null;

/** 20 careers of 10 years on the generator's maps, with dev teams; worked out once for the tests. */
const sweep = (): Year[][] => {
  sweepCache ??= Array.from({ length: SEEDS }, (_, at) => playCareer(at + 1, YEARS, TEAMS_DESIGN));
  return sweepCache;
};

const allTurns = (): Turn[] => sweep().flatMap((career) => career.flatMap((year) => year.turns));

/** Each action of a turn with the state it was taken in. */
const replayed = (turn: Turn, config: MapCareerConfig = TEAMS_DESIGN): { action: MapAction; before: MapCareerState }[] => {
  let now = turn.before;
  return turn.actions.map((action) => {
    const before = now;
    now = applyAction(now, turn.id, action, turn.seed, config).state;
    return { action, before };
  });
};

const UNIT_KINDS: readonly MapAction["kind"][] = ["disbandUnit", "hireUnit", "moveUnit"];
const count = (actions: readonly MapAction[], kind: MapAction["kind"]): number => actions.filter((action) => action.kind === kind).length;
const controllerOf = (turn: Turn): Company["controller"] => company(turn.before, turn.id).controller;

describe("a bot's turn with dev teams", () => {
  it(
    "the unit step comes after the funding and the poach and before the map's orders: disbands, hires, then walks by number",
    () => {
      // Where each kind of action may stand in a turn: 0 the funding, 1 the poach, 2 to 4 the unit step, 5 the map
      // layer's orders, 6 the settings, 7 the end.
      const place: Record<MapAction["kind"], number> = {
        raise: 0,
        goPublic: 0,
        poach: 1,
        disbandUnit: 2,
        hireUnit: 3,
        moveUnit: 4,
        scout: 5,
        openOffice: 5,
        campaign: 5,
        closeOffice: 5,
        settings: 6,
        endTurn: 7,
      };
      const taken = new Set<string>();
      for (const turn of allTurns()) {
        const places = turn.actions.map((action) => place[action.kind]);
        expect(places, `seed ${turn.seed}, company ${turn.id}`).toEqual([...places].sort((a, b) => a - b));
        const walkers = turn.actions.flatMap((action) => (action.kind === "moveUnit" ? [action.unit] : []));
        expect(walkers, `seed ${turn.seed}, company ${turn.id}`).toEqual([...new Set(walkers)].sort((a, b) => a - b));
        for (const action of turn.actions) taken.add(action.kind);
      }
      // The sweep holds what the order is about: unit actions with a poach or a raise before them and orders after.
      for (const kind of ["poach", "hireUnit", "moveUnit", "scout", "openOffice"]) expect(taken.has(kind), kind).toBe(true);
    },
    120_000,
  );

  it("the three passes on one board: every team shed, the hires where a team works best, then each team's walk", () => {
    // The Incumbent to move on teamBoard, holding two teams from an earlier year: one at its HQ in city 2, on column
    // 30, and one at its branch in city 3, the finance hub on column 9. A policy whose line is far above its runway
    // and that asks none for a hire: it sheds both, hires two again (its cap with one branch), and walks them.
    const board = endTurns(teamBoard(), [0]);
    const state = withTeams(board, [
      { companyId: INCUMBENT, number: 1, tile: boardTile(30), hiredTurn: 0 },
      { companyId: INCUMBENT, number: 2, tile: boardTile(9), hiredTurn: 0 },
    ]);
    expect(unitCap(state.map, INCUMBENT, TEAMS)).toBe(2);
    const policy: UnitPolicy = { most: 5, runway: null, disbandBelow: 1_000 };
    const turn = botTurn(state, INCUMBENT, 1, TEAMS, () => null, policy);
    const step = turn.actions.filter((action) => UNIT_KINDS.includes(action.kind));
    expect(step).toEqual([
      { kind: "disbandUnit", unit: 2 },
      { kind: "disbandUnit", unit: 1 },
      // A tie between its two cities goes to the lower id; then the HQ's city holds a team, and the hub is better.
      { kind: "hireUnit", unitKind: "devTeam", cityId: 2 },
      { kind: "hireUnit", unitKind: "devTeam", cityId: 3 },
      // Team 1, at the HQ, has no seen way to a better city. Team 2 walks from the hub on column 9 toward the tech
      // valley on column 13, which the Incumbent has seen: 3 of the 4 moves.
      { kind: "moveUnit", unit: 2, tile: boardTile(12) },
    ]);
    // The step is one run of actions, with the settings and the end after it.
    const first = turn.actions.indexOf(step[0] as MapAction);
    expect(turn.actions.slice(first, first + step.length)).toEqual(step);
    expect(turn.actions.slice(first + step.length).map((action) => action.kind)).toEqual(["settings", "endTurn"]);
    expect(unitsOf(turn.state.map, INCUMBENT).map((unit) => [unit.number, unit.tile, unit.movesLeft])).toEqual([
      [1, boardTile(30), 3],
      [2, boardTile(12), 0],
    ]);

    // The policy is the sixth argument's. Left out, it is the seat's own: the Incumbent keeps one team at most and
    // sheds none with years of runway, so it holds its two and hires none; the team at the hub walks.
    const own = botTurn(state, INCUMBENT, 1, TEAMS, () => null);
    expect(own).toEqual(botTurn(state, INCUMBENT, 1, TEAMS, () => null, unitPolicyOf(state, INCUMBENT, TEAMS)));
    expect(own.actions.filter((action) => UNIT_KINDS.includes(action.kind))).toEqual([{ kind: "moveUnit", unit: 2, tile: boardTile(12) }]);
    // A team walks in the year it is hired: from no team at all, two hires, and the one at the hub sets off.
    const fresh = botTurn(board, INCUMBENT, 1, TEAMS, () => null, { most: 5, runway: null, disbandBelow: null });
    expect(fresh.actions.filter((action) => UNIT_KINDS.includes(action.kind))).toEqual(step.slice(2));
    // A policy that keeps none hires none, and one that never disbands keeps what it holds.
    const none = botTurn(board, INCUMBENT, 1, TEAMS, () => null, { most: 0, runway: null, disbandBelow: null });
    expect(none.actions.filter((action) => UNIT_KINDS.includes(action.kind))).toEqual([]);
    expect(unitsOf(botTurn(state, INCUMBENT, 1, TEAMS, () => null, { most: 0, runway: null, disbandBelow: null }).state.map, INCUMBENT)).toHaveLength(2);
  });

  it("a bot short of runway sheds every team before its orders, and hires none back", () => {
    // The baseline bot in the player's seat, two teams held from an earlier year, $50,000 against a payroll of
    // $120,000: under half a year.
    const state = withMapCompany(
      withTeams(teamBoard(), [
        { companyId: 0, number: 1, tile: boardTile(6), hiredTurn: 0 },
        { companyId: 0, number: 2, tile: boardTile(7), hiredTurn: 0 },
      ]),
      0,
      { cash: 50_000 },
    );
    const turn = takeBaselineTurn(state, 0, 1, TEAMS);
    expect(turn.actions.slice(0, 2)).toEqual([
      { kind: "disbandUnit", unit: 2 },
      { kind: "disbandUnit", unit: 1 },
    ]);
    expect(turn.actions.filter((action) => UNIT_KINDS.includes(action.kind))).toHaveLength(2);
    expect(turn.state.map.units).toEqual([]);
    expect(turn.events.filter((event) => event.kind === "unitDisbanded")).toHaveLength(2);
  });

  it(
    "who hires in 1990: the Blitzscaler, the Incumbent and the baseline bot; not the Bootstrapper",
    () => {
      // A startup opens with $400,000 and three people at $50,000: a hire leaves (400,000 − 25,000) ÷ (150,000 +
      // 50,000) = 1.875 years. That is above the Blitzscaler's 1 and the baseline's 1.5, and under the Bootstrapper's 3.
      const opening = startYear(newMapCareer(1, TEAMS_DESIGN), 1, TEAMS_DESIGN).state;
      expect([unitPrice(opening, TEAMS_DESIGN), unitUpkeep(opening, TEAMS_DESIGN)]).toEqual([25_000, 50_000]);
      for (const id of [0, 1, 2]) expect(orderRunway(opening, id, 25_000, 50_000, TEAMS_DESIGN)).toBe(1.875);

      let unraised = 0;
      for (const career of sweep()) {
        const first = career[0] as Year;
        expect(first.turns).toHaveLength(4);
        for (const turn of first.turns) {
          expect(yearOf(turn.before.turn, TEAMS_DESIGN.career)).toBe(1990);
          const kind = controllerOf(turn);
          const hires = count(turn.actions, "hireUnit");
          if (kind !== "bootstrapper") expect(hires, `seed ${turn.seed}, ${kind}`).toBe(1);
          else if (count(turn.actions, "raise") === 0) {
            unraised += 1;
            expect(hires, `seed ${turn.seed}, ${kind}`).toBe(0);
          }
        }
      }
      // The Bootstrapper's 1990s without a raise are most of them, so the line above is not an empty one.
      expect(unraised).toBeGreaterThan(SEEDS / 2);
    },
    120_000,
  );

  it(
    "no hire leaves a bot under its policy's runway",
    () => {
      const hired = new Set<string>();
      for (const turn of allTurns()) {
        const { runway: least } = unitPolicyOf(turn.before, turn.id, TEAMS_DESIGN);
        for (const { action, before } of replayed(turn)) {
          if (action.kind !== "hireUnit") continue;
          hired.add(controllerOf(turn));
          // Ruling 24's runway on the state the hire was taken in, the price as its cost and the upkeep as its rent.
          const runway = orderRunway(before, turn.id, unitPrice(before, TEAMS_DESIGN), unitUpkeep(before, TEAMS_DESIGN), TEAMS_DESIGN);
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
    "no bot holds more teams than its policy keeps, and none is hired past the cap",
    () => {
      let most = 0;
      for (const turn of allTurns()) {
        const policy = unitPolicyOf(turn.before, turn.id, TEAMS_DESIGN);
        for (const { action, before } of replayed(turn)) {
          if (action.kind !== "hireUnit") continue;
          const room = Math.min(policy.most, unitCap(before.map, turn.id, TEAMS_DESIGN));
          expect(unitsOf(before.map, turn.id).length, `seed ${turn.seed}, company ${turn.id}`).toBeLessThan(room);
        }
        const held = unitsOf(turn.state.map, turn.id).length;
        expect(held, `seed ${turn.seed}, company ${turn.id}`).toBeLessThanOrEqual(policy.most);
        most = Math.max(most, held);
      }
      // Some bot came to hold two, the most any policy keeps: a branch had made the room.
      expect(most).toBe(2);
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
          expect(unitsOf(before.map, turn.id).find((unit) => unit.number === action.unit)?.movesLeft).toBe(TEAMS_DESIGN.map.units.moves);
        }
      }
      expect(walks).toBeGreaterThan(SEEDS);
    },
    120_000,
  );

  it(
    "every disband in the sweep was taken under the line",
    () => {
      let disbands = 0;
      for (const turn of allTurns()) {
        const { disbandBelow } = unitPolicyOf(turn.before, turn.id, TEAMS_DESIGN);
        for (const { action, before } of replayed(turn)) {
          if (action.kind !== "disbandUnit") continue;
          disbands += 1;
          const runway = orderRunway(before, turn.id, 0, 0, TEAMS_DESIGN);
          expect(runway, `seed ${turn.seed}, company ${turn.id}`).not.toBeNull();
          expect(runway as number, `seed ${turn.seed}, company ${turn.id}`).toBeLessThan(disbandBelow as number);
        }
      }
      expect(disbands).toBeGreaterThan(0);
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
          const again = seatTurn(copy, turn.id, turn.seed, TEAMS_DESIGN);
          expect(again.actions).toEqual(turn.actions);
          expect(again.state).toEqual(turn.state);
          expect(seatTurn(copy, turn.id, turn.seed, TEAMS_DESIGN)).toEqual(again);
          // And the state it was given is as it was.
          expect(copy).toEqual(turn.before);
        }
      }
      expect(withTeamsHeld).toBeGreaterThan(0);
    },
    120_000,
  );

  it(
    "careers with teams replay from their records",
    () => {
      let unitActions = 0;
      sweep().forEach((career, at) => {
        const seed = at + 1;
        const record: MapCareerRecord = { setup: FOUR_SEATS, seed, years: career.map((year) => year.actions) };
        unitActions += career.reduce((sum, year) => sum + year.turns.reduce((n, turn) => n + turn.actions.filter((action) => UNIT_KINDS.includes(action.kind)).length, 0), 0);
        const replay = replayMapCareer(record, TEAMS_DESIGN);
        expect(replay.state, `seed ${seed}`).toEqual((career[career.length - 1] as Year).state);
        expect(replay.logs, `seed ${seed}`).toEqual(career.map((year) => year.log));
      });
      expect(unitActions).toBeGreaterThan(SEEDS);
    },
    120_000,
  );

  it(
    "no team allowed, careers are today's, state for state and log for log",
    () => {
      // TEAMS with no bot allowed a team, against MAP_TEST, where the rules allow none: the step takes nothing and
      // draws nothing, so every year's state and log are the same.
      const { personalities } = TEAMS.map.cpu;
      const none = withMap(
        {
          cpu: {
            personalities: {
              blitzscaler: { ...personalities.blitzscaler, maxTeams: 0 },
              bootstrapper: { ...personalities.bootstrapper, maxTeams: 0 },
              incumbent: { ...personalities.incumbent, maxTeams: 0 },
            },
          },
          baseline: { maxTeams: 0 },
        },
        TEAMS,
      );
      for (let seed = 1; seed <= 10; seed++) {
        const with0 = playCareer(seed, 15, none);
        const today = playCareer(seed, 15, MAP_TEST);
        expect(with0.length, `seed ${seed}`).toBe(today.length);
        with0.forEach((year, at) => {
          const same = today[at] as Year;
          expect(year.state, `seed ${seed}, year ${at + 1}`).toEqual(same.state);
          expect(year.log, `seed ${seed}, year ${at + 1}`).toEqual(same.log);
          expect(year.actions, `seed ${seed}, year ${at + 1}`).toEqual(same.actions);
        });
      }
      // And with teams allowed the same careers do differ, so the comparison is not of two copies of one thing.
      const allowed = playCareer(1, 3, TEAMS);
      expect(allowed.some((year) => year.state.map.units.length > 0)).toBe(true);
    },
    120_000,
  );
});
