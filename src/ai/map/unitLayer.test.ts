// The bots' unit step, choice by choice (docs/map-career-rules.md, ruling 37): which team a bot sheds, where it hires
// and where a team walks. The boards are testKit's: teamBoard, with the player's HQ in the consumer metro on column 6,
// the tech valley on column 13 and the Incumbent's branch in the finance hub on column 9; and teamStrip, one row of
// ten tiles with a consumer metro at one end and a tech valley at the other.

import { describe, expect, it } from "vitest";
import type { CompanyId } from "../../engine/types";
import { actionBlocker } from "../../map/actions";
import { refreshView } from "../../map/fog";
import { act, boardTile, endTurns, newMapCareer, teamBoard, TEAMS, teamStrip, withMap, withMapCompany, withTeams } from "../../map/testKit";
import type { TeamSpec } from "../../map/testKit";
import type { CityType, MapAction, MapCareerState, TileIndex } from "../../map/types";
import { unitOf, unitPrice, unitsOf, unitUpkeep, walkCosts } from "../../map/units";
import { orderRunway } from "./mapLayer";
import { takeBaselineTurn } from "./takeTurn";
import { disbandChoice, hireChoice, unitPolicyOf, walkChoice } from "./unitLayer";
import type { UnitPolicy } from "./unitLayer";

const PLAYER = 0;
const INCUMBENT = 3;
/** The player's HQ on teamBoard: city 0, a consumer metro. */
const HQ = boardTile(6);
/** City 1, the tech valley, which the player has not seen as the board opens. */
const VALLEY = boardTile(13);
/** City 3, the finance hub: the Incumbent's branch. */
const HUB = boardTile(9);
const LAST_YEAR = 49;

/** A policy that asks no runway and never disbands, so that only the count and the place decide. */
const FREE: UnitPolicy = { most: 2, runway: null, disbandBelow: null };

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });
const disband = (unit: number): MapAction => ({ kind: "disbandUnit", unit });
const scout = (tile: TileIndex): MapAction => ({ kind: "scout", tile });
const open = (cityId: number): MapAction => ({ kind: "openOffice", cityId });

/** The state after each of these actions of one company, in this order, on TEAMS. */
const after = (state: MapCareerState, id: CompanyId, ...actions: readonly MapAction[]): MapCareerState =>
  actions.reduce((next, action) => act(next, id, action, 1, TEAMS), state);

/** The state with every mover before this company done, so that it is the one to move. */
const toMove = (state: MapCareerState, id: CompanyId): MapCareerState =>
  endTurns(state, state.map.turnOrder.slice(0, state.map.turnOrder.indexOf(id)));

/** The state with one company's fog replaced by this value on every tile. */
const withFog = (state: MapCareerState, id: CompanyId, value: 0 | 1 | 2): MapCareerState => {
  const fog = new Uint8Array(state.map.grid.width * state.map.grid.height).fill(value);
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, owner) => (owner === id ? fog : own)) } };
};

/** The state with one company's fog replaced on one tile. */
const withFogAt = (state: MapCareerState, id: CompanyId, tile: TileIndex, value: 0 | 1 | 2): MapCareerState => {
  const fog = (state.map.fog[id] as Uint8Array).slice();
  fog[tile] = value;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, owner) => (owner === id ? fog : own)) } };
};

/** The state with one city's type replaced. */
const retyped = (state: MapCareerState, cityId: number, type: CityType): MapCareerState => ({
  ...state,
  map: { ...state.map, cities: state.map.cities.map((city) => (city.id === cityId ? { ...city, type } : city)) },
});

/** This many of a company's teams on one tile, numbered from 1. */
const crowd = (companyId: CompanyId, tile: TileIndex, count: number): TeamSpec[] =>
  Array.from({ length: count }, (_, at) => ({ companyId, number: at + 1, tile }));

/** One of the player's teams: team 1 unless another number is given. */
const team = (tile: TileIndex, number = 1, more: Partial<TeamSpec> = {}): TeamSpec => ({ companyId: PLAYER, number, tile, ...more });

/** teamBoard with every tile seen by the player and none in view, in this year, with these teams. */
const seenBoard = (turn: number, teams: readonly TeamSpec[]): MapCareerState => withTeams({ ...withFog(teamBoard(), PLAYER, 1), turn }, teams);

/** teamStrip, where the player has seen every tile and has none in view, in this year, with these teams. */
const strip = (turn: number, teams: readonly TeamSpec[], config = TEAMS): MapCareerState => withTeams({ ...teamStrip({}, config), turn }, teams, config);

/** The state a year on, as far as a walk reads it: the next year, with every team's moves set again. */
const aYearOn = (state: MapCareerState): MapCareerState => ({
  ...state,
  turn: state.turn + 1,
  map: { ...state.map, units: state.map.units.map((unit) => ({ ...unit, movesLeft: TEAMS.map.units.moves })) },
});

/**
 * Where the player's team 1 stands as each of these years ends, walking as walkChoice has it. The player's view is the
 * rules' own: in view where its offices reach and its teams see, worked out as the first year opens and again by each
 * walk, so a tile comes into view and drops out of it as the team passes.
 */
const yearsWalked = (state: MapCareerState, years: number): TileIndex[] => {
  let now: MapCareerState = { ...state, map: refreshView(state.map, PLAYER, TEAMS) };
  const stood: TileIndex[] = [];
  for (let year = 0; year < years; year++) {
    const walk = walkChoice(now, PLAYER, 1, TEAMS);
    if (walk !== null) now = after(now, PLAYER, walk);
    stood.push(unitOf(now.map, PLAYER, 1)?.tile as TileIndex);
    now = aYearOn(now);
  }
  return stood;
};

describe("a bot's policy for its dev teams", () => {
  it("a rival's policy is its style's, the player's seat the baseline's", () => {
    const state = newMapCareer(1, TEAMS);
    expect([0, 1, 2, 3].map((id) => unitPolicyOf(state, id, TEAMS))).toEqual([
      { most: 2, runway: 1.5, disbandBelow: 0.5 },
      { most: 2, runway: 1, disbandBelow: 0.5 },
      { most: 2, runway: 3, disbandBelow: 0.5 },
      { most: 1, runway: 1.5, disbandBelow: 0.5 },
    ]);
  });

  it("the policy reads the config it is given", () => {
    const { personalities } = TEAMS.map.cpu;
    const other = withMap(
      {
        cpu: { teamDisbandRunway: 0.25, personalities: { ...personalities, blitzscaler: { ...personalities.blitzscaler, maxTeams: 4, minRunway: 2 } } },
        baseline: { maxTeams: 3, teamRunway: 0.75 },
      },
      TEAMS,
    );
    const state = newMapCareer(1, other);
    expect(unitPolicyOf(state, 0, other)).toEqual({ most: 3, runway: 0.75, disbandBelow: 0.25 });
    expect(unitPolicyOf(state, 1, other)).toEqual({ most: 4, runway: 2, disbandBelow: 0.25 });
    // The baseline's own runway for an office (3 years) is not the one its teams ask.
    expect(other.map.baseline.minRunway).toBe(3);
  });
});

describe("where a bot hires a dev team", () => {
  it("a hire goes to the office city where a new team works best, the lower id on a tie", () => {
    // With its HQ alone, the HQ's city.
    expect(hireChoice(teamBoard(), PLAYER, FREE, TEAMS)).toEqual(hire(0));

    // The player scouts round the tech valley and opens a branch there: a new team works at × 2 there, × 1 at the HQ.
    const branched = after(teamBoard(), PLAYER, scout(VALLEY), open(1));
    expect(hireChoice(branched, PLAYER, FREE, TEAMS)).toEqual(hire(1));
    // Two of the Incumbent's teams on the tech valley, in the player's view: a crowd of 3 with the new team, 2 × 0.6.
    expect(hireChoice(withTeams(branched, crowd(INCUMBENT, VALLEY, 2)), PLAYER, FREE, TEAMS)).toEqual(hire(1));
    // Three of them: a crowd of 4, 2 × 0.5 = 1, as the consumer metro's 1 alone. The tie goes to city 0, the lower id.
    expect(hireChoice(withTeams(branched, crowd(INCUMBENT, VALLEY, 3)), PLAYER, FREE, TEAMS)).toEqual(hire(0));
    // Its own team at the HQ counts in the crowd there: 1 × 0.75 for a second team, against the tech valley's 1.
    const own = withTeams(branched, [...crowd(INCUMBENT, VALLEY, 3), { companyId: PLAYER, number: 1, tile: HQ }]);
    expect(hireChoice(own, PLAYER, FREE, TEAMS)).toEqual(hire(1));
  });

  it("the lower id on a tie, whatever the order its offices were opened in", () => {
    // The Incumbent's offices are its HQ in city 2, its branch in city 3 and, opened now, a branch in city 1: the
    // tech valley, where three of the player's teams stand in its view. A new team would work at 1 in all three.
    const branched = after(toMove(teamBoard(), INCUMBENT), INCUMBENT, open(1));
    const state = withTeams(branched, crowd(PLAYER, VALLEY, 3));
    expect(state.map.offices.filter((office) => office.companyId === INCUMBENT).map((office) => office.cityId)).toEqual([2, 3, 1]);
    expect((state.map.fog[INCUMBENT] as Uint8Array)[VALLEY]).toBe(2);
    expect(hireChoice(state, INCUMBENT, FREE, TEAMS)).toEqual(hire(1));
    // Were city 1 a power town it would be the worst of the three, 0.75 × 0.5, and the tie between cities 2 and 3
    // would go to city 2.
    expect(hireChoice(retyped(state, 1, "powerTown"), INCUMBENT, FREE, TEAMS)).toEqual(hire(2));
  });

  it("no hire past its most or its cap, nor one that leaves less than its runway; none asked, it hires anyway", () => {
    const state = teamBoard();
    // Its most.
    expect(hireChoice(state, PLAYER, { ...FREE, most: 0 }, TEAMS)).toBeNull();
    expect(hireChoice(state, PLAYER, { ...FREE, most: 1 }, TEAMS)).toEqual(hire(0));
    const one = withTeams(state, [{ companyId: PLAYER, number: 1, tile: HQ }]);
    expect(hireChoice(one, PLAYER, { ...FREE, most: 1 }, TEAMS)).toBeNull();
    // Its cap: 1 with no branch, however many its policy would keep.
    expect(hireChoice(one, PLAYER, { ...FREE, most: 4 }, TEAMS)).toBeNull();
    // A branch makes room for a second, and the policy's most still holds under the cap.
    const branched = withTeams(after(state, PLAYER, scout(VALLEY), open(1)), [{ companyId: PLAYER, number: 1, tile: HQ }]);
    expect(hireChoice(branched, PLAYER, { ...FREE, most: 4 }, TEAMS)).toEqual(hire(1));
    expect(hireChoice(branched, PLAYER, { ...FREE, most: 1 }, TEAMS)).toBeNull();
    const full = withTeams(branched, [{ companyId: PLAYER, number: 2, tile: VALLEY }]);
    expect(hireChoice(full, PLAYER, { ...FREE, most: 4 }, TEAMS)).toBeNull();
    // Another company's teams are not its own: the Incumbent's four leave the player's count at none.
    expect(hireChoice(withTeams(state, crowd(INCUMBENT, HUB, 4)), PLAYER, { ...FREE, most: 1 }, TEAMS)).toEqual(hire(0));

    // Its runway. On TEAMS a startup's first hire leaves exactly 3 years, (500,000 − 20,000) ÷ (120,000 + 40,000),
    // and a runway that is just met is enough.
    const price = unitPrice(state, TEAMS);
    const upkeep = unitUpkeep(state, TEAMS);
    expect([price, upkeep]).toEqual([20_000, 40_000]);
    expect(orderRunway(state, PLAYER, price, upkeep, TEAMS)).toBe(3);
    expect(hireChoice(state, PLAYER, { ...FREE, runway: 3 }, TEAMS)).toEqual(hire(0));
    expect(hireChoice(state, PLAYER, { ...FREE, runway: 3.01 }, TEAMS)).toBeNull();
    // With $200,000 a hire leaves 1.125 years: (200,000 − 20,000) ÷ 160,000.
    const short = withMapCompany(state, PLAYER, { cash: 200_000 });
    expect(orderRunway(short, PLAYER, price, upkeep, TEAMS)).toBe(1.125);
    expect(hireChoice(short, PLAYER, { ...FREE, runway: 1.5 }, TEAMS)).toBeNull();
    expect(hireChoice(short, PLAYER, { ...FREE, runway: 1 }, TEAMS)).toEqual(hire(0));
    expect(hireChoice(short, PLAYER, FREE, TEAMS)).toEqual(hire(0));
    // A company that burns nothing has no limit (ruling 24), whatever runway is asked.
    const earning = withMapCompany(short, PLAYER, { lastCosts: 100_000, lastRevenue: 300_000 });
    expect(orderRunway(earning, PLAYER, price, upkeep, TEAMS)).toBeNull();
    expect(hireChoice(earning, PLAYER, { ...FREE, runway: 1.5 }, TEAMS)).toEqual(hire(0));
  });

  it("no hire the rules refuse, even with no runway asked", () => {
    const state = teamBoard();
    // No cash for the price.
    const broke = withMapCompany(state, PLAYER, { cash: unitPrice(state, TEAMS) - 1 });
    expect(actionBlocker(broke, PLAYER, hire(0), TEAMS)).toBe("Not enough cash: it costs $20,000.");
    expect(hireChoice(broke, PLAYER, FREE, TEAMS)).toBeNull();
    // No order left: the player's three went on scouts.
    const spent = after(state, PLAYER, scout(boardTile(12)), scout(boardTile(6, 5)), scout(boardTile(6, 19)));
    expect(spent.map.ordersLeft[PLAYER]).toBe(0);
    expect(hireChoice(spent, PLAYER, FREE, TEAMS)).toBeNull();
    // Not its move: the Incumbent's hire waits for the Incumbent's turn.
    expect(hireChoice(state, INCUMBENT, FREE, TEAMS)).toBeNull();
    expect(hireChoice(toMove(state, INCUMBENT), INCUMBENT, FREE, TEAMS)).toEqual(hire(2));
  });
});

describe("which team a bot disbands", () => {
  /** Two of the player's teams at its HQ, held from an earlier year, beside one of the Incumbent's with a higher number. */
  const held = (cash: number): MapCareerState =>
    withMapCompany(
      withTeams(teamBoard(), [
        { companyId: PLAYER, number: 1, tile: HQ, hiredTurn: 0 },
        { companyId: PLAYER, number: 2, tile: HQ, hiredTurn: 0 },
        { companyId: INCUMBENT, number: 5, tile: HUB, hiredTurn: 0 },
      ]),
      PLAYER,
      { cash },
    );
  const LINE: UnitPolicy = { most: 2, runway: 1.5, disbandBelow: 0.5 };

  it("short of runway, every team goes, the highest number first", () => {
    // $50,000 over a payroll of $120,000: under half a year, before and after each disband, since the upkeep of a
    // team held from an earlier year is not in ruling 24's burn.
    const state = held(50_000);
    expect(unitPolicyOf(state, PLAYER, TEAMS)).toEqual(LINE);
    expect(orderRunway(state, PLAYER, 0, 0, TEAMS)).toBe(50_000 / 120_000);
    expect(disbandChoice(state, PLAYER, LINE, TEAMS)).toEqual(disband(2));
    const one = after(state, PLAYER, disband(2));
    expect(orderRunway(one, PLAYER, 0, 0, TEAMS)).toBe(50_000 / 120_000);
    expect(disbandChoice(one, PLAYER, LINE, TEAMS)).toEqual(disband(1));
    const none = after(one, PLAYER, disband(1));
    expect(unitsOf(none.map, PLAYER)).toEqual([]);
    expect(disbandChoice(none, PLAYER, LINE, TEAMS)).toBeNull();

    // The highest number it holds, wherever the teams stand in the list: teams 3 and 1.
    const gap = withMapCompany(
      withTeams(teamBoard(), [
        { companyId: PLAYER, number: 3, tile: HQ, hiredTurn: 0 },
        { companyId: PLAYER, number: 1, tile: boardTile(7), hiredTurn: 0 },
      ]),
      PLAYER,
      { cash: 50_000 },
    );
    expect(disbandChoice(gap, PLAYER, LINE, TEAMS)).toEqual(disband(3));
  });

  it("at the line or above it, with no limit to its runway, or with no line: none goes", () => {
    // $60,000 over $120,000 is half a year exactly: not under the line.
    const atLine = held(60_000);
    expect(orderRunway(atLine, PLAYER, 0, 0, TEAMS)).toBe(0.5);
    expect(disbandChoice(atLine, PLAYER, LINE, TEAMS)).toBeNull();
    expect(disbandChoice(held(59_999), PLAYER, LINE, TEAMS)).toEqual(disband(2));
    expect(disbandChoice(held(500_000), PLAYER, LINE, TEAMS)).toBeNull();
    // The line is the policy's.
    expect(disbandChoice(atLine, PLAYER, { ...LINE, disbandBelow: 0.51 }, TEAMS)).toEqual(disband(2));
    expect(disbandChoice(held(50_000), PLAYER, { ...LINE, disbandBelow: null }, TEAMS)).toBeNull();
    expect(disbandChoice(held(0), PLAYER, { ...LINE, disbandBelow: null }, TEAMS)).toBeNull();
    // A company that burns nothing has no limit to its runway (ruling 24), however little cash it holds.
    const earning = withMapCompany(held(1_000), PLAYER, { lastCosts: 100_000, lastRevenue: 300_000 });
    expect(orderRunway(earning, PLAYER, 0, 0, TEAMS)).toBeNull();
    expect(disbandChoice(earning, PLAYER, LINE, TEAMS)).toBeNull();
    // A company with no team has none to shed, however short it is.
    expect(disbandChoice(withMapCompany(teamBoard(), PLAYER, { cash: 0 }), PLAYER, LINE, TEAMS)).toBeNull();
  });

  it("teams hired this year are in the burn, so shedding one can be enough", () => {
    // Two teams hired this year: $90,000 over 120,000 + 2 × 40,000 is 0.45 years, and over 120,000 + 40,000, 0.5625.
    const state = withMapCompany(withTeams(teamBoard(), crowd(PLAYER, HQ, 2)), PLAYER, { cash: 90_000 });
    expect(orderRunway(state, PLAYER, 0, 0, TEAMS)).toBe(0.45);
    expect(disbandChoice(state, PLAYER, LINE, TEAMS)).toEqual(disband(2));
    const one = after(state, PLAYER, disband(2));
    expect(orderRunway(one, PLAYER, 0, 0, TEAMS)).toBe(0.5625);
    expect(disbandChoice(one, PLAYER, LINE, TEAMS)).toBeNull();
  });
});

describe("where a bot's dev team walks", () => {
  it("a walk toward the seen city with the most work over the years left, as far as this year's moves reach", () => {
    // 1990, 49 years left. Staying at the HQ is worth 49 × 1. The tech valley is 8 moves away, 2 years on the way:
    // 47 × 2 + 2 × 0.5 = 95. The finance hub, 4 moves away: 48 × 1 + 0.5. The far metro, 25 moves: 41 × 1 + 8 × 0.5.
    const state = seenBoard(1, [team(HQ)]);
    const { cost, prev } = walkCosts(state.map, PLAYER, HQ, Infinity, TEAMS);
    expect([cost[VALLEY], cost[HUB], cost[boardTile(30)]]).toEqual([8, 4, 25]);
    let step = VALLEY;
    while ((cost[step] as number) > 3) step = prev[step] as number;
    expect(cost[step]).toBe(3);
    const walk = walkChoice(state, PLAYER, 1, TEAMS);
    expect(walk).toEqual(move(1, step));
    expect(actionBlocker(state, PLAYER, walk as MapAction, TEAMS)).toBeNull();

    // Year after year it arrives: three walks for the 8 moves, each as far as its moves reach, and then it stays.
    let now = state;
    const left: number[] = [];
    for (let year = 0; year < 5; year++) {
      const next = walkChoice(now, PLAYER, 1, TEAMS);
      if (next === null) break;
      // The walk taken, and the team's moves set again as a new year would set them.
      const walked = withFog(after(now, PLAYER, next), PLAYER, 1);
      const tile = unitOf(walked.map, PLAYER, 1)?.tile as TileIndex;
      now = withTeams({ ...walked, map: { ...walked.map, units: [] } }, [team(tile)]);
      left.push(walkCosts(now.map, PLAYER, tile, Infinity, TEAMS).cost[VALLEY] as number);
    }
    expect(left).toEqual([5, 2, 0]);
    expect(walkChoice(now, PLAYER, 1, TEAMS)).toBeNull();
  });

  it("the worth of a walk: the years there at the city's work, the years on the way at open ground's", () => {
    // On the strip, a team on the consumer metro (× 1), the tech valley (× 2) 9 moves away: 2 years on the way.
    // With 4 years left: (4 − 2) × 2 + 2 × 0.5 = 5, against 4 for staying. It walks its 3 moves.
    expect(walkChoice(strip(LAST_YEAR - 3, [team(0)]), PLAYER, 1, TEAMS)).toEqual(move(1, 3));
    // With 3 years left: (3 − 2) × 2 + 2 × 0.5 = 3, against 3. Staying wins the tie.
    expect(walkChoice(strip(LAST_YEAR - 2, [team(0)]), PLAYER, 1, TEAMS)).toBeNull();
    // The same year from column 1, on open ground (× 0.5): the metro, 1 move away, is worth 3 × 1, and the tech
    // valley, 8 moves away, (3 − 2) × 2 + 2 × 0.5 = 3 as well. It takes the nearer, which is the lower id too.
    expect(walkChoice(strip(LAST_YEAR - 2, [team(1)]), PLAYER, 1, TEAMS)).toEqual(move(1, 0));
    // Its own teams count in the crowd it would join. Two already on the tech valley make it a crowd of 3: with 49
    // years left, 47 × 2 × 0.6 + 1 = 57.4, against 49 for staying. Three make it 4: 47 × 2 × 0.5 + 1 = 48, so it stays.
    const there = (count: number): TeamSpec[] => Array.from({ length: count }, (_, at) => team(9, at + 2, { movesLeft: 0 }));
    expect(walkChoice(strip(1, [team(0), ...there(2)]), PLAYER, 1, TEAMS)).toEqual(move(1, 3));
    expect(walkChoice(strip(1, [team(0), ...there(3)]), PLAYER, 1, TEAMS)).toBeNull();
    // Where it stands the crowd counts too, itself among them. With 3 years left, one team on the metro stays (the
    // tie above); two there each do 0.75, so staying is worth 2.25 against the tech valley's 3, and either walks.
    expect(walkChoice(strip(LAST_YEAR - 2, [team(0), team(0, 2)]), PLAYER, 1, TEAMS)).toEqual(move(1, 3));
    expect(walkChoice(strip(LAST_YEAR - 2, [team(0), team(0, 2)]), PLAYER, 2, TEAMS)).toEqual(move(2, 3));
  });

  it("staying wins a tie, then the shorter walk, then the lower city id", () => {
    // The last year, a team on open ground (× 0.5) in the middle of the strip: both cities are more than a year's
    // moves away, so each is worth the year on the way, 0.5, as staying is. It stays.
    expect(walkChoice(strip(LAST_YEAR, [team(5)]), PLAYER, 1, TEAMS)).toBeNull();
    expect(walkChoice(strip(LAST_YEAR, [team(4)]), PLAYER, 1, TEAMS)).toBeNull();
    // Two teams on column 5 crowd each other, 0.5 × 0.75, so either would rather be on its way. Both cities are worth
    // the same 0.5: it sets off for the tech valley, 4 moves away, and not the metro, 5 moves away with the lower id.
    expect(walkChoice(strip(LAST_YEAR, [team(5), team(5, 2)]), PLAYER, 1, TEAMS)).toEqual(move(1, 8));

    // The last year on the board, a team on the hills between the HQ (city 0, 2 moves) and the finance hub (city 3,
    // 1 move): each is worth its × 1 this year, and the hub is the shorter walk.
    const hills = seenBoard(LAST_YEAR, [team(boardTile(8))]);
    const fromHills = walkCosts(hills.map, PLAYER, boardTile(8), Infinity, TEAMS).cost;
    expect([fromHills[HQ], fromHills[HUB]]).toEqual([2, 1]);
    expect(walkChoice(hills, PLAYER, 1, TEAMS)).toEqual(move(1, HUB));

    // From the tile above and between them, both are 2 moves away: the lower city id, the HQ's.
    const between = boardTile(7, 11);
    const level = seenBoard(LAST_YEAR, [team(between)]);
    const fromBetween = walkCosts(level.map, PLAYER, between, Infinity, TEAMS).cost;
    expect([fromBetween[HQ], fromBetween[HUB]]).toEqual([2, 2]);
    expect(walkChoice(level, PLAYER, 1, TEAMS)).toEqual(move(1, HQ));
  });

  it("in the last year a team walks only to a city it reaches this year", () => {
    // A team on the consumer metro (× 1) stays: the tech valley, 9 moves away, is worth only open ground's × 0.5 for
    // the year left.
    expect(walkChoice(strip(LAST_YEAR, [team(0)]), PLAYER, 1, TEAMS)).toBeNull();
    // A team on column 6 (open ground, × 0.5) walks to column 9: the tech valley is 3 moves away, so it works there
    // this year, at × 2. Were a city reached this year counted from the next, it would stay: 0 × 2 + 1 × 0.5.
    expect(walkChoice(strip(LAST_YEAR, [team(6)]), PLAYER, 1, TEAMS)).toEqual(move(1, 9));
    // One column farther back it is a year away, and stays.
    expect(walkChoice(strip(LAST_YEAR, [team(5)]), PLAYER, 1, TEAMS)).toBeNull();

    // The years on the way are never more than the years left. Cities where a team does less than on open ground
    // (0.25 here): from column 1 the tech valley is 8 moves away, 2 years on the way with 1 left. It is worth that
    // one year on open ground, 0.5, which ties staying, and not (1 − 2) × 0.25 + 2 × 0.5 = 0.75.
    const { devTeam } = TEAMS.map.units;
    const poor = withMap({ units: { devTeam: { ...devTeam, talent: { ...devTeam.talent, consumerMetro: 0.25, techValley: 0.25 } } } }, TEAMS);
    expect(walkChoice(strip(LAST_YEAR, [team(1)], poor), PLAYER, 1, poor)).toBeNull();
  });

  it("a team that has walked this year does not walk again", () => {
    const state = seenBoard(1, [team(HQ)]);
    const walk = walkChoice(state, PLAYER, 1, TEAMS) as MapAction;
    expect(walk).not.toBeNull();
    const walked = withFog(after(state, PLAYER, walk), PLAYER, 1);
    expect(unitOf(walked.map, PLAYER, 1)?.movesLeft).toBe(0);
    expect(walkChoice(walked, PLAYER, 1, TEAMS)).toBeNull();
    // With any of its moves spent, not only all of them.
    expect(walkChoice(seenBoard(1, [team(HQ, 1, { movesLeft: 2 })]), PLAYER, 1, TEAMS)).toBeNull();
    expect(walkChoice(seenBoard(1, [team(HQ, 1, { movesLeft: 3 })]), PLAYER, 1, TEAMS)).toEqual(walk);
  });

  it("no walk for a team it does not have, nor where no seen ground leads to a better city", () => {
    const state = seenBoard(1, [team(HQ)]);
    expect(walkChoice(state, PLAYER, 2, TEAMS)).toBeNull();
    expect(walkChoice(state, INCUMBENT, 1, TEAMS)).toBeNull();
    // On the board as it opens the player has seen its HQ's city and the finance hub: the hub is worth less than
    // staying, and the tech valley is not seen. On the tech valley itself, the best place there is, it stays.
    expect(walkChoice(withTeams(teamBoard(), [team(HQ)]), PLAYER, 1, TEAMS)).toBeNull();
    expect(walkChoice(seenBoard(1, [team(VALLEY)]), PLAYER, 1, TEAMS)).toBeNull();
    // Water across the strip: the tech valley is seen, and no walk leads there.
    const cut = withTeams(teamStrip({ water: [4] }), [team(2)]);
    expect(walkCosts(cut.map, PLAYER, 2, Infinity, TEAMS).cost[9]).toBe(-1);
    expect(walkChoice(cut, PLAYER, 1, TEAMS)).toEqual(move(1, 0));
    expect(walkChoice(withTeams(teamStrip({ water: [4] }), [team(0)]), PLAYER, 1, TEAMS)).toBeNull();
  });
});

describe("a bot and the fog", () => {
  it("a crowd that comes into a team's own sight does not turn it round: it walks on, arrives and stays", () => {
    // The strip with the player's HQ in a university town (× 1.5) on column 0, which reaches to column 3, and three of
    // the Incumbent's teams on the tech valley (× 2) on column 9: out of the player's reach, so in its view only while
    // one of its teams stands within 2 hexes. Unseen, the tech valley is worth far more than home (in 1990, 47 × 2 +
    // 1 against 49 × 1.5); as a crowd of 4 it is worth less (2 × 0.5 a year).
    const crowded = (from: TileIndex): MapCareerState => retyped(strip(1, [team(from), ...crowd(INCUMBENT, 9, 3)]), 0, "universityTown");
    const view = (state: MapCareerState): number[] => Array.from(refreshView(state.map, PLAYER, TEAMS).fog[PLAYER] as Uint8Array);
    expect(view(crowded(0))).toEqual([2, 2, 2, 2, 1, 1, 1, 1, 1, 1]);
    expect(view(crowded(7))).toEqual([2, 2, 2, 2, 1, 2, 2, 2, 2, 2]);

    // From its HQ it is there in three years, and there it stays. A team that counted the crowd whenever it had the
    // tech valley in view would leave once it stood there, lose sight of it 3 tiles out, and come back: columns 9 and
    // 6 in turn, year after year.
    expect(yearsWalked(crowded(0), 10)).toEqual([3, 6, 9, 9, 9, 9, 9, 9, 9, 9]);
    // From column 1 its second walk ends on column 7, with the tech valley in sight. It walks on. Counting the crowd
    // it would turn back for home, lose sight of the tech valley on column 4 and turn again: columns 7 and 4 in turn.
    expect(yearsWalked(crowded(1), 10)).toEqual([4, 7, 9, 9, 9, 9, 9, 9, 9, 9]);
    // With no crowd there the walks are the same: what its own sight shows of rivals changes none of them.
    expect(yearsWalked(retyped(strip(1, [team(0)]), 0, "universityTown"), 10)).toEqual(yearsWalked(crowded(0), 10));
    expect(yearsWalked(retyped(strip(1, [team(1)]), 0, "universityTown"), 10)).toEqual(yearsWalked(crowded(1), 10));
  });

  it("what the company cannot see changes nothing", () => {
    // The player has scouted round the tech valley, which it has seen and does not have in view, and opened a branch
    // in the finance hub. It holds one team at its HQ, from an earlier year, and $250,000.
    const seen = withMapCompany(
      withTeams(after(teamBoard(), PLAYER, scout(VALLEY), open(3)), [{ companyId: PLAYER, number: 1, tile: HQ, hiredTurn: 0 }]),
      PLAYER,
      { cash: 250_000 },
    );
    expect((seen.map.fog[PLAYER] as Uint8Array)[VALLEY]).toBe(1);
    expect((seen.map.fog[PLAYER] as Uint8Array)[boardTile(30)]).toBe(0);
    // Hidden from it: three of the Incumbent's teams on the tech valley and a fourth at the Incumbent's HQ, all hired
    // this year; and that HQ's city, which it has never seen, a tech valley too.
    const rivals = [...crowd(INCUMBENT, VALLEY, 3), { companyId: INCUMBENT, number: 4, tile: boardTile(30) }];
    const hidden = retyped(withTeams(seen, rivals), 2, "techValley");

    // The walk: toward the tech valley, 47 × 2 + 2 × 0.5 against 49 for staying. Counting the teams there would make
    // it 47 × 1 + 1, and the team would stay.
    const walk = walkChoice(seen, PLAYER, 1, TEAMS);
    expect(walk).not.toBeNull();
    expect(walkChoice(hidden, PLAYER, 1, TEAMS)).toEqual(walk);
    // The hire and the disband, for a runway of 1 year and a line at 1 or at 2 years. The hire leaves (250,000 −
    // 20,000) ÷ (120,000 + 20,000 of rent + 40,000) = 1.28 years, and no order 250,000 ÷ 140,000 = 1.79. With the
    // upkeep of the four teams out of sight in the burn they would be 0.68 and 0.83.
    const careful: UnitPolicy = { most: 2, runway: 1, disbandBelow: 1 };
    expect(hireChoice(seen, PLAYER, careful, TEAMS)).toEqual(hire(3));
    expect(hireChoice(hidden, PLAYER, careful, TEAMS)).toEqual(hire(3));
    expect(disbandChoice(seen, PLAYER, careful, TEAMS)).toBeNull();
    expect(disbandChoice(hidden, PLAYER, careful, TEAMS)).toBeNull();
    expect(disbandChoice(seen, PLAYER, { ...careful, disbandBelow: 2 }, TEAMS)).toEqual(disband(1));
    expect(disbandChoice(hidden, PLAYER, { ...careful, disbandBelow: 2 }, TEAMS)).toEqual(disband(1));
    // So the baseline bot's whole turn is the same, action for action: its team's walk, then its orders.
    const turn = takeBaselineTurn(seen, PLAYER, 1, TEAMS);
    expect(turn.actions[0]).toEqual(walk);
    expect(takeBaselineTurn(hidden, PLAYER, 1, TEAMS).actions).toEqual(turn.actions);

    // The same teams where it can count them do change its choices, so the lines above could have failed. With a
    // branch of its own in the tech valley, which it then has in view, the team sets off as before; with the three
    // teams there it stays at its HQ (47 × 2 × 0.5 + 1 = 48 against 49). And with them on the finance hub the hire
    // goes to the HQ (1 × 0.75 against 1 × 0.5).
    const reached = withTeams(after(teamBoard(), PLAYER, scout(VALLEY), open(1)), [{ companyId: PLAYER, number: 1, tile: HQ, hiredTurn: 0 }]);
    expect((reached.map.fog[PLAYER] as Uint8Array)[VALLEY]).toBe(2);
    expect(walkChoice(reached, PLAYER, 1, TEAMS)).toEqual(walk);
    expect(walkChoice(withTeams(reached, crowd(INCUMBENT, VALLEY, 3)), PLAYER, 1, TEAMS)).toBeNull();
    expect(hireChoice(withTeams(seen, crowd(INCUMBENT, HUB, 3)), PLAYER, careful, TEAMS)).toEqual(hire(0));
  });

  it("a rival's team counts only on a tile in view, and in a walk only where the company's offices reach too", () => {
    // In play a company has its offices' reach in view, and its teams' sight. The fog is set by hand here: the
    // choices read the crowd through the fog, and a walk through the offices' reach as well.
    // A hire: the player's branch in the tech valley, three of the Incumbent's teams on it. In view they make it a
    // tie with the HQ, which the lower id wins; out of view the tech valley is worth its × 2.
    const branched = withTeams(after(teamBoard(), PLAYER, scout(VALLEY), open(1)), crowd(INCUMBENT, VALLEY, 3));
    expect((branched.map.fog[PLAYER] as Uint8Array)[VALLEY]).toBe(2);
    expect(hireChoice(branched, PLAYER, FREE, TEAMS)).toEqual(hire(0));
    expect(hireChoice(withFogAt(branched, PLAYER, VALLEY, 1), PLAYER, FREE, TEAMS)).toEqual(hire(1));

    // A walk to a city: the same board with the player's team at its HQ. The branch reaches the tech valley and has
    // it in view, so the three teams there count: 47 × 2 × 0.5 + 1 = 48, against 49 for staying. Out of view they do
    // not, and the team sets off: 47 × 2 + 1.
    const home = withTeams(branched, [team(HQ)]);
    expect(walkChoice(home, PLAYER, 1, TEAMS)).toBeNull();
    const toValley = walkChoice(withFogAt(home, PLAYER, VALLEY, 1), PLAYER, 1, TEAMS);
    expect(toValley).not.toBeNull();
    // Nor do they count where no office of the company reaches, in view or not: with no branch, the tech valley is
    // 7 hexes from the HQ, which reaches 3. In play only a team's own sight would have it in view.
    const noBranch = withTeams(after(teamBoard(), PLAYER, scout(VALLEY)), [team(HQ), ...crowd(INCUMBENT, VALLEY, 3)]);
    expect((noBranch.map.fog[PLAYER] as Uint8Array)[VALLEY]).toBe(1);
    expect(walkChoice(noBranch, PLAYER, 1, TEAMS)).toEqual(toValley);
    expect(walkChoice(withFogAt(noBranch, PLAYER, VALLEY, 2), PLAYER, 1, TEAMS)).toEqual(toValley);

    // Staying: the last year on the strip, a team on column 5 with one of the Incumbent's beside it. Alone, staying
    // is worth open ground's 0.5, as either city is, and it stays; counted, the two crowd each other, 0.5 × 0.75, and
    // it sets off for the nearer city. The player's HQ on column 0 reaches to column 3: the Incumbent's team is not
    // counted, out of view or in view as the team's own sight has it in play.
    const beside: TeamSpec[] = [team(5), { companyId: INCUMBENT, number: 1, tile: 5 }];
    const shared = strip(LAST_YEAR, beside);
    expect(walkChoice(shared, PLAYER, 1, TEAMS)).toBeNull();
    expect(walkChoice(withFogAt(shared, PLAYER, 5, 2), PLAYER, 1, TEAMS)).toBeNull();
    // An HQ that reaches 5 hexes has column 5 in its reach: in view the Incumbent's team counts, and out of view not.
    const far = withMap({ reach: { hqRadius: 5 } }, TEAMS);
    const within = strip(LAST_YEAR, beside, far);
    expect(walkChoice(withFogAt(within, PLAYER, 5, 2), PLAYER, 1, far)).toEqual(move(1, 8));
    expect(walkChoice(within, PLAYER, 1, far)).toBeNull();
    // One hex short of it, not.
    const short = withMap({ reach: { hqRadius: 4 } }, TEAMS);
    expect(walkChoice(withFogAt(strip(LAST_YEAR, beside, short), PLAYER, 5, 2), PLAYER, 1, short)).toBeNull();
  });
});
