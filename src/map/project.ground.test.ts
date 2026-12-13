// The ground in the projection (docs/map-career-rules.md, ruling 42): a company's own presence counts its teams, and a
// rival's counts its offices in sight and its teams on tiles the company has in view now, and no others. Played on
// GROUND, the test numbers with dev teams on and a team's presence at 0.5.

import { describe, expect, it } from "vitest";
import { defaultPlan } from "../engine/plan";
import type { Company, CompanyId, CompanyReport, Plan } from "../engine/types";
import { groundOf } from "./ground";
import { neighbourTiles } from "./hex";
import { estimateMarket, projectYear } from "./project";
import { act, boardTile, endTurns, GROUND, teamBoard, TEAMS, withMapCompany, withTeams } from "./testKit";
import type { TeamSpec } from "./testKit";
import type { MapCareerState, MapYearLog, TileIndex } from "./types";
import { endYear } from "./year";

const PLAYER = 0;
const INCUMBENT = 3;
/** The tech valley, which the player has not seen. */
const VALLEY = boardTile(13);
/** Four hexes from the player's HQ: seen, and not in its view. Its presence falls on the HQ's reach. */
const OUT_OF_VIEW = boardTile(10);
/** One hex nearer: in view. It is the Incumbent's branch's tile. */
const IN_VIEW = boardTile(9);

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;
const team = (companyId: CompanyId, tile: TileIndex, number = 1): TeamSpec => ({ companyId, number, tile });
const launched = (state: MapCareerState, id: CompanyId): MapCareerState => withMapCompany(state, id, { quality: 60, launched: true });

/** The player's plan for the year: last year's settings, hiring nobody, so the year's hires are not a guess. */
const planOf = (state: MapCareerState): Plan => ({ ...defaultPlan(company(state, PLAYER)), hireLimit: 0 });

/** The year as it closes once the player has sent the plan's settings and every mover has ended its turn. */
const closedWith = (state: MapCareerState, plan: Plan, config = GROUND): { report: CompanyReport; log: MapYearLog } => {
  const { allocation, marketing, price, layoffs, hireLimit } = plan;
  const sent = act(state, PLAYER, { kind: "settings", allocation, marketing, price, layoffs, hireLimit }, 1, config);
  const { log } = endYear(endTurns(sent, sent.map.turnOrder), 1, config);
  const report = log.career.companies[PLAYER];
  if (report === null || report === undefined) throw new Error("the player has no report");
  return { report, log };
};

describe("dev teams' ground in the projection", () => {
  it("a rival's team out of view changes nothing in the projection", () => {
    // Both launched. The Incumbent's team stands four hexes from the player's HQ, which the player has not in view, and
    // its presence falls on a tile the HQ reaches.
    const base = launched(launched(teamBoard(GROUND), PLAYER), INCUMBENT);
    const hidden = withTeams(base, [team(INCUMBENT, OUT_OF_VIEW)], GROUND);
    expect((hidden.map.fog[PLAYER] as Uint8Array)[OUT_OF_VIEW]).toBe(1);
    expect(groundOf(hidden.map, INCUMBENT, GROUND).team[IN_VIEW]).toBeGreaterThan(0);
    expect(groundOf(hidden.map, PLAYER, GROUND).office[IN_VIEW]).toBeGreaterThan(0);

    const plan = planOf(base);
    expect(estimateMarket(hidden, PLAYER, GROUND)).toEqual(estimateMarket(base, PLAYER, GROUND));
    expect(projectYear(hidden, PLAYER, plan, GROUND)).toEqual(projectYear(base, PLAYER, plan, GROUND));

    // One hex nearer, in view: the rival's weight on its tile is higher.
    const seen = withTeams(base, [team(INCUMBENT, IN_VIEW)], GROUND);
    expect((seen.map.fog[PLAYER] as Uint8Array)[IN_VIEW]).toBe(2);
    expect(estimateMarket(seen, PLAYER, GROUND).rivalWeight[IN_VIEW]).toBeGreaterThan(estimateMarket(base, PLAYER, GROUND).rivalWeight[IN_VIEW] as number);
    expect(projectYear(seen, PLAYER, plan, GROUND).usersWon).toBeLessThan(projectYear(base, PLAYER, plan, GROUND).usersWon);
  });

  it("the estimate counts the company's own team: its tiles are reached, its presence weighed", () => {
    const bare = launched(teamBoard(GROUND), PLAYER);
    const state = withTeams(bare, [team(PLAYER, VALLEY)], GROUND);
    const market = estimateMarket(state, PLAYER, GROUND);
    const seven = [VALLEY, ...neighbourTiles(VALLEY, 36, 25)];
    expect(seven).toHaveLength(7);
    for (const tile of seven) expect(market.reached, `tile ${tile}`).toContain(tile);
    expect(market.weight[VALLEY]).toBe(0.5);
    for (const tile of neighbourTiles(VALLEY, 36, 25)) expect(market.weight[tile]).toBe(0.5 * GROUND.map.reach.presenceFalloff);
    // No office reaches the valley, and none of its tiles was reached before.
    const before = estimateMarket(bare, PLAYER, GROUND);
    for (const tile of seven) expect(before.reached).not.toContain(tile);
    // Reached stays ascending, and the HQ's tiles are in it still.
    expect([...market.reached]).toEqual([...market.reached].sort((a, b) => a - b));
    for (const tile of before.reached) expect(market.reached).toContain(tile);
  });

  it("the projection is the year on a board all in view", () => {
    // The Incumbent far away, so the player is alone on its tiles and its market is no guess. Dev team 1 stands three
    // hexes from the HQ, at the edge of its reach, so some of what it wins is under an office's presence.
    const bare = launched(teamBoard(GROUND, false), PLAYER);
    const state = withTeams(bare, [team(PLAYER, boardTile(9))], GROUND);
    const market = estimateMarket(state, PLAYER, GROUND);
    expect(market.groups.every((group) => group.rivalWeight === 0 && group.rivalChurn === 0)).toBe(true);

    const plan = planOf(state);
    const projection = projectYear(state, PLAYER, plan, GROUND, market);
    const { report } = closedWith(state, plan);
    expect(report.users.won).toBeGreaterThan(0);
    expect(projection.usersWon).toBe(report.users.won);
    expect(projection.users).toBe(report.users.end);
    expect(projection.costs).toEqual(report.costs);
    expect(projection.cash).toBe(report.cash.end);
    // The team's ground is in it: with no team the player wins less.
    expect(projection.usersWon).toBeGreaterThan(projectYear(bare, PLAYER, planOf(bare), GROUND).usersWon);
  });

  it("with the ground off, a team changes nothing in the estimate", () => {
    const base = launched(launched(teamBoard(TEAMS), PLAYER), INCUMBENT);
    const placed = withTeams(base, [team(PLAYER, VALLEY), team(PLAYER, boardTile(7), 2), team(INCUMBENT, IN_VIEW)], TEAMS);
    expect((placed.map.fog[PLAYER] as Uint8Array)[IN_VIEW]).toBe(2);
    expect(estimateMarket(placed, PLAYER, TEAMS)).toEqual(estimateMarket(base, PLAYER, TEAMS));
    expect(estimateMarket(placed, INCUMBENT, TEAMS)).toEqual(estimateMarket(base, INCUMBENT, TEAMS));
  });
});
