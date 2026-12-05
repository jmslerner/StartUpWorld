import { describe, expect, it } from "vitest";
import { MAP_CAREER_DESIGN } from "../config.design";
import type { MapCareerConfig } from "../config";
import { rulesForTurn } from "../engine/career";
import { actionBlocker } from "./actions";
import { branchRent, campaignCost, climateFor, computeOf, offWork, openingCost, orderBudget, rentOf } from "./money";
import { act, handMap, MAP_TEST, opened, withMap, withMapCompany } from "./testKit";
import type { HandMapSpec } from "./testKit";
import type { MapAction, MapCareerState } from "./types";

const ROW = 12;
const SALARY = MAP_TEST.salary;

const CITIES: HandMapSpec["cities"] = [
  { type: "consumerMetro", col: 2, row: ROW }, // 0: company 0's home
  { type: "techValley", col: 8, row: ROW }, // 1: rent factor 1.5
  { type: "financeHub", col: 14, row: ROW }, // 2: valuation × 1.1
  { type: "powerTown", col: 20, row: ROW }, // 3: rent factor 0.5, compute × 0.6
  { type: "consumerMetro", col: 30, row: ROW }, // 4: the Incumbent's home
];

/** Company 0 with its HQ in city 0 and a branch in each of `branches`; the Incumbent at home in city 4. */
const board = (branches: readonly number[] = [], config: MapCareerConfig = MAP_TEST): MapCareerState =>
  handMap(
    {
      width: 36,
      height: 25,
      cities: CITIES,
      offices: [
        { companyId: 0, cityId: 0, hq: true },
        { companyId: 3, cityId: 4, hq: true },
        ...branches.map((cityId) => ({ companyId: 0, cityId, hq: false })),
      ],
    },
    config,
  );

/** The career's year as a turn of MAP_CAREER_DESIGN, whose first year is 1990. */
const turnOfYear = (year: number): number => year - MAP_CAREER_DESIGN.career.firstYear + 1;

describe("money", () => {
  it("opening costs grow with each branch: a salary × 1, then 1.5, then 2", () => {
    const costs = [board(), board([1]), board([1, 3])].map((state) => openingCost(state, 0, MAP_TEST));
    expect(costs).toEqual([SALARY, SALARY * 1.5, SALARY * 2]);
    expect(costs.every(Number.isInteger)).toBe(true);
  });

  it("a campaign costs half a salary", () => {
    expect(campaignCost(board(), MAP_TEST)).toBe(SALARY / 2);
  });

  it("a branch's rent is half a salary × its city's rent factor, and the HQ pays none", () => {
    const state = board([1, 3]);
    expect(branchRent(state, 1, MAP_TEST)).toBe(SALARY * 0.5 * 1.5);
    expect(branchRent(state, 3, MAP_TEST)).toBe(SALARY * 0.5 * 0.5);
    expect(rentOf(state, 0, MAP_TEST)).toBe(SALARY * 0.5 * 1.5 + SALARY * 0.5 * 0.5);
    expect(rentOf(board(), 0, MAP_TEST)).toBe(0);
    expect(rentOf(state, 3, MAP_TEST)).toBe(0);
    expect(Number.isInteger(rentOf(state, 0, MAP_TEST))).toBe(true);
  });

  it("compute is 0 before 2022", () => {
    const state = board([], MAP_CAREER_DESIGN);
    expect(computeOf({ ...state, turn: turnOfYear(2021) }, 0, 1_000_000, MAP_CAREER_DESIGN)).toBe(0);
    expect(computeOf({ ...state, turn: turnOfYear(2022) }, 0, 1_000_000, MAP_CAREER_DESIGN)).toBeGreaterThan(0);
    // The test numbers' one era starts in 1990: no compute at all.
    expect(computeOf(board(), 0, 1_000_000, MAP_TEST)).toBe(0);
  });

  it("compute is users × the standard price × the era's share, and × 0.6 with a power town office", () => {
    const in2027 = (branches: readonly number[]): MapCareerState => ({
      ...board(branches, MAP_CAREER_DESIGN),
      turn: turnOfYear(2027),
    });
    // The agent economy: a standard price of $1.80 and a share of 0.35.
    expect(computeOf(in2027([]), 0, 1_000_000, MAP_CAREER_DESIGN)).toBe(630_000);
    expect(computeOf(in2027([3]), 0, 1_000_000, MAP_CAREER_DESIGN)).toBe(378_000);
    expect(computeOf(in2027([]), 0, 1_001, MAP_CAREER_DESIGN)).toBe(631);
    expect(computeOf(in2027([]), 0, 0, MAP_CAREER_DESIGN)).toBe(0);
  });

  it("climateFor is the climate × 1.1 with a finance hub office", () => {
    const climate = { multiplier: 0.8, turnsLeft: 2 };
    expect(climateFor({ ...board(), climate }, 0, MAP_TEST)).toBe(0.8);
    expect(climateFor({ ...board([2]), climate }, 0, MAP_TEST)).toBe(0.8 * 1.1);
    expect(climateFor({ ...board([2]), climate }, 3, MAP_TEST)).toBe(0.8);
  });

  it("orderBudget is 3 plus a branch each, at most 8", () => {
    expect(orderBudget(board().map, 0, MAP_TEST)).toBe(3);
    expect(orderBudget(board([1, 3]).map, 0, MAP_TEST)).toBe(5);
  });

  it("offWork counts branches, branches closed this year and the person raising", () => {
    const state = opened(withMapCompany(board([1, 3]), 0, { users: 1_000 }));
    expect(offWork(state, 0, MAP_TEST)).toBe(2);
    const closed = act(state, 0, { kind: "closeOffice", cityId: 1 });
    expect(offWork(closed, 0, MAP_TEST)).toBe(2);
    const raised = act(closed, 0, { kind: "raise", percent: 10 });
    expect(offWork(raised, 0, MAP_TEST)).toBe(3);
    expect(offWork(raised, 3, MAP_TEST)).toBe(0);
  });

  it("with offices.staff at 2 a branch takes two people off work, and an office that would leave nobody at work is blocked", () => {
    const staffTwo = withMap({ offices: { staff: 2 } });
    /** The year opened with company 0 at this head count, a branch in city 1, and every tile seen. */
    const year = (headcount: number): MapCareerState => {
      const state = opened(withMapCompany(board([1], staffTwo), 0, { headcount }), 1, staffTwo);
      const fog = state.map.fog.map((tiles, owner) => (owner === 0 ? tiles.map((level) => Math.max(level, 1)) : tiles));
      return { ...state, map: { ...state.map, fog } };
    };
    expect(offWork(year(5), 0, staffTwo)).toBe(2);
    expect(offWork(year(5), 0, MAP_TEST)).toBe(1);
    const open: MapAction = { kind: "openOffice", cityId: 2 };
    // 4 people, 2 off work for the branch and 2 for the new one: nobody left.
    expect(actionBlocker(year(4), 0, open, staffTwo)).toBe("Nobody would be left to work: a branch takes one person.");
    expect(actionBlocker(year(4), 0, open, MAP_TEST)).toBeNull();
    expect(actionBlocker(year(5), 0, open, staffTwo)).toBeNull();
  });

  it("costs are at the year's salary: in 2007 on the design numbers, $100,000", () => {
    const in2007 = (branches: readonly number[]): MapCareerState => ({
      ...board(branches, MAP_CAREER_DESIGN),
      turn: turnOfYear(2007),
    });
    const salary = rulesForTurn(MAP_CAREER_DESIGN, turnOfYear(2007)).salary;
    expect(salary).toBe(100_000);
    expect(salary).not.toBe(MAP_CAREER_DESIGN.salary);
    expect(openingCost(in2007([]), 0, MAP_CAREER_DESIGN)).toBe(100_000);
    expect(openingCost(in2007([1]), 0, MAP_CAREER_DESIGN)).toBe(150_000);
    expect(campaignCost(in2007([]), MAP_CAREER_DESIGN)).toBe(50_000);
    expect(branchRent(in2007([1]), 1, MAP_CAREER_DESIGN)).toBe(75_000);
  });
});
