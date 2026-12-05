// Dev teams in the projection (docs/map-career-rules.md, rulings 23, 34 and 35): a company's year as a plan would
// close it counts its teams' work, their upkeep and the prices paid this year, as the year's end does.

import { describe, expect, it } from "vitest";
import { defaultPlan } from "../engine/plan";
import type { Company, CompanyId, CompanyReport, Plan } from "../engine/types";
import { estimateMarket, projectYear } from "./project";
import { act, boardTile, endTurns, MAP_TEST, teamBoard, TEAMS, withTeams } from "./testKit";
import type { MapAction, MapCareerState, MapYearLog, TileIndex } from "./types";
import { unitPrice, unitUpkeep } from "./units";
import { endYear } from "./year";

const INCUMBENT = 3;
/** Open land two steps from the player's HQ. */
const NEAR = boardTile(7, 11);
/** The tech valley, which the player has not seen. */
const VALLEY = boardTile(13);

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });
const disband = (unit: number): MapAction => ({ kind: "disbandUnit", unit });

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

/** The player's plan for the year: last year's settings, hiring nobody, so the year's hires are not a guess. */
const planOf = (state: MapCareerState): Plan => ({ ...defaultPlan(company(state, 0)), hireLimit: 0 });

/** The year as it closes once the player has sent the plan's settings and every mover has ended its turn. */
const closedWith = (state: MapCareerState, plan: Plan): { report: CompanyReport; log: MapYearLog } => {
  const { allocation, marketing, price, layoffs, hireLimit } = plan;
  const sent = act(state, 0, { kind: "settings", allocation, marketing, price, layoffs, hireLimit }, 1, TEAMS);
  const { log } = endYear(endTurns(sent, sent.map.turnOrder), 1, TEAMS);
  const report = log.career.companies[0];
  if (report === null || report === undefined) throw new Error("the player has no report");
  return { report, log };
};

describe("dev teams in the projection", () => {
  it("the projection's team work, upkeep and price are the year's", () => {
    // The Incumbent far away, so the player is alone on its tiles and its market is no guess.
    const bare = teamBoard(TEAMS, false);
    const hired = act(bare, 0, hire(0), 1, TEAMS);
    const state = act(hired, 0, move(1, NEAR), 1, TEAMS);
    const market = estimateMarket(state, 0, TEAMS);
    expect(market.groups.every((group) => group.rivalWeight === 0 && group.rivalChurn === 0)).toBe(true);

    const plan = planOf(state);
    const projection = projectYear(state, 0, plan, TEAMS, market);
    const { report, log } = closedWith(state, plan);
    expect(projection.units).toEqual({ work: log.map.units?.work[0], upkeep: log.map.units?.upkeep[0], hired: log.map.units?.hired[0] });
    // One team on open land, hired this year.
    expect(projection.units).toEqual({ work: 0.5, upkeep: unitUpkeep(bare, TEAMS), hired: unitPrice(bare, TEAMS) });
    expect(projection.work.product).toBe(report.work.product);
    expect(projection.costs).toEqual(report.costs);
    expect(projection.cash).toBe(report.cash.end);
    expect(projection.quality).toBe(report.quality.end);
    // What the map adds keeps its three keys: the teams' money is in `units`.
    expect(projection.map).toEqual({ rent: log.map.rent[0], compute: log.map.compute[0], orders: log.map.orders[0] });

    // The floor on the cash, with no user won, pays the same bills: everything in the costs but the price, which was
    // paid at the hire. The player opens with no users, so no revenue is in it.
    expect(company(state, 0).users).toBe(0);
    expect(projection.cashFloor).toBe(company(state, 0).cash - (projection.costs.total - unitPrice(bare, TEAMS)));
  });

  it("a team hired and disbanded this year is still in the projection, for its price", () => {
    const bare = teamBoard(TEAMS, false);
    const price = unitPrice(bare, TEAMS);
    const state = act(act(bare, 0, hire(0), 1, TEAMS), 0, disband(1), 1, TEAMS);
    const plan = planOf(state);
    const projection = projectYear(state, 0, plan, TEAMS);
    const { report, log } = closedWith(state, plan);
    expect(projection.units).toEqual({ work: 0, upkeep: 0, hired: price });
    expect(log.map.units?.hired[0]).toBe(price);
    expect(projection.costs).toEqual(report.costs);
    expect(projection.cash).toBe(report.cash.end);

    // The price is in the year's costs and was paid at the hire: against a year with no hire, the costs are up by it
    // and the cash down by it once.
    const plain = projectYear(bare, 0, planOf(bare), TEAMS);
    expect(projection.costs.total).toBe(plain.costs.total + price);
    expect(projection.cash).toBe(plain.cash - price);
  });

  it("the projection counts a rival's team only on a tile the company has in view", () => {
    // By hand: the player's team stands on the tech valley, which the player has not in view, beside the Incumbent's.
    const bare = teamBoard(TEAMS, false);
    const alone = withTeams(bare, [{ companyId: 0, number: 1, tile: VALLEY }]);
    const shared = withTeams(alone, [{ companyId: INCUMBENT, number: 1, tile: VALLEY }]);
    expect((shared.map.fog[0] as Uint8Array)[VALLEY]).toBe(0);
    const plan = planOf(bare);
    expect(projectYear(shared, 0, plan, TEAMS).units?.work).toBe(2);
    expect(projectYear(shared, 0, plan, TEAMS)).toEqual(projectYear(alone, 0, plan, TEAMS));
    // The year's end counts both teams: each works at × 0.75.
    expect(closedWith(shared, plan).log.map.units?.work).toEqual([1.5, 0, 0, 1.5]);

    // With the tile in view the projection counts the crowd as the year's end does.
    const fog = (shared.map.fog[0] as Uint8Array).slice();
    fog[VALLEY] = 2;
    const inView: MapCareerState = { ...shared, map: { ...shared.map, fog: shared.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
    expect(projectYear(inView, 0, plan, TEAMS).units?.work).toBe(1.5);
  });

  it("with no team the projection is as it was", () => {
    const state = teamBoard(TEAMS, false);
    const plan = planOf(state);
    const projection = projectYear(state, 0, plan, TEAMS);
    expect(projection).toEqual(projectYear(state, 0, plan, MAP_TEST));
    expect("units" in projection).toBe(false);
    expect(Object.keys(projection.map)).toEqual(["rent", "compute", "orders"]);
  });
});
