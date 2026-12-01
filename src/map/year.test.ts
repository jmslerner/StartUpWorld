import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { rulesForTurn } from "../engine/career";
import { departmentWork, effectiveWork, poachChance, raiseAmount, round6, splitByWeights, valuationOf } from "../engine/formulas";
import { nextFloat01 } from "../engine/rng";
import { BLITZ, BOOT, HUMAN, INCUMBENT, seedWhere } from "../engine/testKit";
import type { Company, CompanyCareer, CompanyId, CompanyReport, DatedCard, Plan } from "../engine/types";
import { actionSeed } from "./actions";
import { freshFog } from "./fog";
import { tilesWithin } from "./hex";
import { spreadByWeights } from "./market";
import { officesOf, presenceOf } from "./reach";
import { emptyBook } from "./setup";
import { act, endTurns, handMap, MAP_TEST, newMapCareer, opened, playYear, withMap, withMapCompany } from "./testKit";
import type { HandMapSpec } from "./testKit";
import type { MapAction, MapCareerState, MapYearLog } from "./types";
import { mapViewFor } from "./view";
import { endYear, resolveYear } from "./year";

const ROW = 12;
const WIDTH = 36;
const HEIGHT = 25;
const tileAt = (col: number, row = ROW): number => row * WIDTH + col;
const RULES = rulesForTurn(MAP_TEST, 1);
const SALARY = RULES.salary;

// All on one row, so the distance between two cities is the difference of their columns.
const CITIES: HandMapSpec["cities"] = [
  { type: "consumerMetro", col: 2, row: ROW }, // 0: company 0's home
  { type: "powerTown", col: 5, row: ROW }, // 1: 3 hexes from company 0's home, in view from the start
  { type: "consumerMetro", col: 9, row: ROW }, // 2: nobody's
  { type: "techValley", col: 13, row: ROW }, // 3
  { type: "financeHub", col: 17, row: ROW }, // 4: company 1's home
  { type: "universityTown", col: 21, row: ROW }, // 5: company 2's home
  { type: "offshoreHub", col: 25, row: ROW }, // 6
  { type: "consumerMetro", col: 32, row: ROW }, // 7: the Incumbent's home
];
const HOME = 0;
const POWER = 1;
const METRO = 2;
const TECH = 3;
const FINANCE = 4;
const OFFSHORE = 6;
const INCUMBENT_HOME = 7;

const HOMES: HandMapSpec["offices"] = [
  { companyId: HUMAN, cityId: HOME, hq: true },
  { companyId: BLITZ, cityId: FINANCE, hq: true },
  { companyId: BOOT, cityId: 5, hq: true },
  { companyId: INCUMBENT, cityId: INCUMBENT_HOME, hq: true },
];
const branch = (companyId: CompanyId, cityId: number): HandMapSpec["offices"][number] => ({ companyId, cityId, hq: false });

/** Every company at home, with any branches given. */
const board = (branches: HandMapSpec["offices"] = [], config: MapCareerConfig = MAP_TEST): MapCareerState =>
  handMap({ width: WIDTH, height: HEIGHT, cities: CITIES, offices: [...HOMES, ...branches] }, config);

interface Played {
  readonly state: MapCareerState;
  readonly log: MapYearLog;
}

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;
const careerOf = (state: MapCareerState, id: CompanyId): CompanyCareer => company(state, id).career as CompanyCareer;
const total = (counts: ArrayLike<number>): number => Array.from(counts).reduce((sum, count) => sum + count, 0);
const tileUsersOf = (state: MapCareerState, id: CompanyId): Uint32Array => state.map.tileUsers[id] as Uint32Array;
const people = (plan: Plan): number => plan.allocation.product + plan.allocation.growth + plan.allocation.recruiting;

/** A company's report for the year; throws if it was already out. */
const reportOf = (played: Played, id: CompanyId): CompanyReport => {
  const report = played.log.career.companies[id];
  if (!report) throw new Error(`company ${id} has no report`);
  return report;
};

/** The state at another turn: in MAP_TEST's one flat era, turn 32 is 2021 and turn 33 is 2022. */
const atTurn = (state: MapCareerState, turn: number): MapCareerState => ({ ...state, turn });

/** The company launched with these users, spread over the tiles it reaches as the game's start spreads them. */
const withUsers = (state: MapCareerState, id: CompanyId, users: number, patch: Partial<Company> = {}): MapCareerState => {
  const weights = Array.from(presenceOf(state.map, id, MAP_TEST), (here, tile) => here * (state.map.grid.demand[tile] as number));
  const next = withMapCompany(state, id, { launched: true, quality: 50, users, usersAtLastClose: users, ...patch });
  return {
    ...next,
    map: { ...next.map, tileUsers: next.map.tileUsers.map((row, owner) => (owner === id ? spreadByWeights(users, weights) : row)) },
  };
};

/** The company with a team of this size, in an office that holds it. */
const withTeam = (state: MapCareerState, id: CompanyId, headcount: number, office: number): MapCareerState =>
  withMapCompany(state, id, { headcount, headcountAtLastClose: headcount, career: { ...careerOf(state, id), office } });

/** The company with its one rescue spent and cash far below $0: it goes bankrupt as this year ends. */
const doomed = (state: MapCareerState, id: CompanyId): MapCareerState =>
  withMapCompany(state, id, { cash: -50_000_000, career: { ...careerOf(state, id), rescue: { turn: 0, reason: "bankrupt" } } });

const settings = (patch: Partial<Extract<MapAction, { kind: "settings" }>>): MapAction => ({
  kind: "settings",
  allocation: { product: 3, growth: 0, recruiting: 0 },
  marketing: 0,
  price: "standard",
  layoffs: 0,
  hireLimit: null,
  ...patch,
});

/** Every number anywhere in a value, typed arrays included. */
const numbersIn = (value: unknown): number[] => {
  if (typeof value === "number") return [value];
  if (ArrayBuffer.isView(value)) return Array.from(value as Uint32Array);
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(numbersIn);
  return [];
};

/** Ruling 9, for a state between years: tile users sum to each company's users, and the carry to the state's. */
const expectUsersOnTiles = (state: MapCareerState): void => {
  for (const { id, users } of state.companies) expect(total(tileUsersOf(state, id))).toBe(users);
  expect(total(state.map.tileCarry)).toBe(state.carryOverUsers);
};

/** MAP_TEST with compute charged in its one flat era, from 2022 as the design has it. */
const COMPUTE = withMap({ compute: { shareByEra: { flat: 0.2 } } });
const PRICE = RULES.priceTiers.standard.price;

describe("a turn before the year ends", () => {
  it("a rival's view includes the office the player opened this year", () => {
    // The Incumbent's branch in city 2 has let it see the power town, 4 hexes away; company 1 has never seen it.
    const year = opened(board([branch(INCUMBENT, METRO)]));
    const built = endTurns(act(year, HUMAN, { kind: "openOffice", cityId: POWER }), [HUMAN]);
    const office = { companyId: HUMAN, cityId: POWER, hq: false, openedTurn: 1 };
    expect(mapViewFor(year, INCUMBENT).offices).not.toContainEqual(office);
    expect(mapViewFor(built, INCUMBENT).offices).toContainEqual(office);
    expect(mapViewFor(built, BLITZ).offices).not.toContainEqual(office);

    const next = endYear(endTurns(built, built.map.turnOrder.slice(1)), 1, MAP_TEST).state;
    expect(mapViewFor(next, INCUMBENT).offices).toContainEqual(office);
  });
});

describe("the year's work", () => {
  it("branch staff do no work", () => {
    const plain = reportOf(playYear(board()), HUMAN);
    const branched = reportOf(playYear(board([branch(HUMAN, POWER)])), HUMAN);
    // The split sums to the head count less the branches; the person in the branch is still paid.
    expect(people(plain.plan)).toBe(3);
    expect(people(branched.plan)).toBe(2);
    expect(branched.plan.allocation).toEqual({ product: 2, growth: 0, recruiting: 0 });
    expect(branched.costs.salaries).toBe(3 * SALARY);
    expect(branched.costs.salaries).toBe(plain.costs.salaries);
    // The work is that of the same team with one person fewer in the split, as in a year the career's company raises.
    const effective = effectiveWork(3, RULES.archetypes.startup.workExponent);
    expect(branched.work.effective).toBe(effective);
    expect(plain.work.product).toBe(departmentWork(effective, 3, 3));
    expect(branched.work.product).toBe(departmentWork(effective, 2, 3));
    expect(branched.work.product + branched.work.growth + branched.work.recruiting).toBeLessThan(plain.work.product);
  });

  it("a tech valley office makes Product work × 1.1", () => {
    const effective = effectiveWork(3, RULES.archetypes.startup.workExponent);
    const elsewhere = reportOf(playYear(board([branch(HUMAN, POWER)])), HUMAN);
    const valley = reportOf(playYear(board([branch(HUMAN, TECH)])), HUMAN);
    expect(elsewhere.work.product).toBe(departmentWork(effective, 2, 3));
    expect(valley.work.product).toBe(departmentWork(effective, 2, 3) * 1.1);
    expect(valley.quality.gain).toBeGreaterThan(elsewhere.quality.gain);
  });

  it("a raise taken this turn takes one person off work, adds its hype and shows in the report", () => {
    const state = withUsers(board(), HUMAN, 5_000);
    const before = company(state, HUMAN);
    const valuation = valuationOf(5_000, before.hype, 1, RULES);
    const amount = raiseAmount(valuation, 20);
    const played = playYear(state, { [HUMAN]: [{ kind: "raise", percent: 20 }] });
    const report = reportOf(played, HUMAN);

    expect(report.raise).toEqual({ percent: 20, valuation, amount });
    expect(report.plan.raisePercent).toBe(20);
    expect(people(report.plan)).toBe(2);
    expect(report.work.product).toBe(departmentWork(effectiveWork(3, RULES.archetypes.startup.workExponent), 2, 3));
    expect(report.costs.salaries).toBe(3 * SALARY);
    expect(report.hype.raise).toBe(RULES.hype.raise);
    expect(report.hype.end).toBeGreaterThan(reportOf(playYear(state), HUMAN).hype.end);
    // The cash came in when the raise was taken, once: the year closes as the career's year would.
    expect(report.cash).toEqual({ start: before.cash, end: before.cash + amount + report.revenue - report.costs.total });
    const after = company(played.state, HUMAN);
    expect(after.lastRaise).toEqual({ turn: 1, percent: 20, amount });
    expect(after.founderEquity).toBe(round6(before.founderEquity * 0.8));
    expect(after.investorSeats).toBe(before.investorSeats + 1);
  });

  it("a team smaller than its branches need works nobody and throws nothing", () => {
    // One person and two branches: each branch takes a person off work, and there are none left to take.
    const state = withTeam(board([branch(HUMAN, POWER), branch(HUMAN, METRO)]), HUMAN, 1, 0);
    const played = playYear(state, { [HUMAN]: [settings({ allocation: { product: 1, growth: 0, recruiting: 0 } })] });
    const report = reportOf(played, HUMAN);
    expect(report.notes).toContain("Team split refitted to 0 people.");
    expect(report.plan.allocation).toEqual({ product: 0, growth: 0, recruiting: 0 });
    expect(report.work).toMatchObject({ product: 0, growth: 0, recruiting: 0 });
    expect(report.quality.gain).toBe(0);
    expect(report.costs.salaries).toBe(SALARY);
    expect(report.headcount.end).toBe(1);
    // No branch closes by itself.
    expect(officesOf(played.state.map, HUMAN)).toHaveLength(3);
    expect(numbersIn(played.log).every(Number.isFinite)).toBe(true);
  });

  it("a branch closed this year pays no rent and its person does no work", () => {
    const state = board([branch(HUMAN, POWER)]);
    const kept = playYear(state);
    const closed = playYear(state, { [HUMAN]: [{ kind: "closeOffice", cityId: POWER }] });
    expect(kept.log.map.rent[HUMAN]).toBe(0.5 * SALARY * 0.5);
    expect(closed.log.map.rent[HUMAN]).toBe(0);
    expect(people(reportOf(closed, HUMAN).plan)).toBe(2);
    expect(reportOf(closed, HUMAN).costs.salaries).toBe(3 * SALARY);
    expect(officesOf(closed.state.map, HUMAN)).toHaveLength(1);
    // The person is back at work the year after.
    expect(people(reportOf(playYear(closed.state), HUMAN).plan)).toBe(3);
  });
});

describe("the year's settings", () => {
  it("marketing is cut to the cash in hand at End Turn, rounded down to the step", () => {
    // $130,000 as the year opens would allow $125,000; the office costs a year's salary first, leaving $90,000.
    const state = withMapCompany(board(), HUMAN, { cash: 130_000 });
    const played = playYear(state, {
      [HUMAN]: [{ kind: "openOffice", cityId: POWER }, settings({ marketing: 200_000 })],
    });
    const report = reportOf(played, HUMAN);
    expect(report.plan.marketing).toBe(75_000);
    expect(report.costs.marketing).toBe(75_000);
    expect(report.notes).toContain("Marketing set to $75,000: it cannot exceed the cash in hand.");
    expect(report.notes.filter((note) => note.startsWith("Marketing"))).toHaveLength(1);
  });

  it("a player poached after setting the split ends the year with the split refitted and the career's note", () => {
    // The player has six people, one of them in a branch, and splits the other five. The Incumbent, with a branch in
    // the player's home, then poaches one of them.
    const state = withTeam(board([branch(HUMAN, POWER), branch(INCUMBENT, HOME)]), HUMAN, 6, 1);
    const chance = poachChance(company(state, INCUMBENT).hype, company(state, HUMAN).hype, RULES);
    const seed = seedWhere((candidate) => nextFloat01(actionSeed(candidate, 1, INCUMBENT, 0)).value < chance);
    const played = playYear(
      state,
      {
        [HUMAN]: [settings({ allocation: { product: 3, growth: 2, recruiting: 0 }, hireLimit: 0 })],
        [INCUMBENT]: [{ kind: "poach", targetId: HUMAN }],
      },
      seed,
    );
    const player = reportOf(played, HUMAN);
    const poacher = reportOf(played, INCUMBENT);
    expect(played.log.map.events[INCUMBENT]?.[0]).toMatchObject({ kind: "poachWon", targetId: HUMAN });

    expect(player.notes).toContain("Team split refitted to 4 people.");
    expect(people(player.plan)).toBe(4);
    // Four at work and one in the branch are paid; the person who left is not.
    expect(player.costs.salaries).toBe(5 * SALARY);
    expect(player.headcount).toMatchObject({ start: 6, poachedOut: 1, end: 5 });
    expect(company(played.state, HUMAN).headcount).toBe(5);

    expect(poacher.poach).toEqual({ targetId: HUMAN, chance, success: true });
    expect(poacher.plan.poachTarget).toBe(HUMAN);
    expect(poacher.costs.poaching).toBe(RULES.poach.cost);
    expect(poacher.headcount.poachedIn).toBe(1);
    // The person did no work for the poacher this year and is on its team the next.
    expect(poacher.costs.salaries).toBe(8 * SALARY);
    expect(poacher.headcount.end).toBe(8 + poacher.headcount.hired + 1);
    expect(company(played.state, INCUMBENT).headcount).toBe(poacher.headcount.end);
    // The fee was paid when the poach was ordered, and once.
    const before = company(state, INCUMBENT);
    expect(poacher.cash.end).toBe(before.cash + poacher.revenue - poacher.costs.total);
    // Ten people outgrow the Incumbent's office: last year's costs leave out the move and the poach's fee.
    expect(poacher.costs.moving).toBe(0.5 * 10 * SALARY);
    expect(company(played.state, INCUMBENT).lastCosts).toBe(poacher.costs.total - 0.5 * 10 * SALARY - RULES.poach.cost);
  });
});

describe("the year's money", () => {
  it("rent, compute from 2022 and the turn's one-off costs are in the year's costs", () => {
    const start = withMapCompany(withUsers(atTurn(board([branch(HUMAN, TECH)], COMPUTE), 33), HUMAN, 20_000), HUMAN, { cash: 2_000_000 });
    const played = playYear(
      start,
      { [HUMAN]: [{ kind: "openOffice", cityId: POWER }, { kind: "campaign", cityId: HOME }, settings({ marketing: 50_000 })] },
      1,
      COMPUTE,
    );
    const report = reportOf(played, HUMAN);
    const { rent, compute, orders } = played.log.map;
    // A second branch costs 1.5 years' salary and a campaign half a year's.
    expect(orders[HUMAN]).toBe(1.5 * SALARY + 0.5 * SALARY);
    // Half a year's salary for each branch: × 1.5 in the tech valley, × 0.5 in the power town.
    expect(rent[HUMAN]).toBe(0.5 * SALARY * 1.5 + 0.5 * SALARY * 0.5);
    expect(compute[HUMAN]).toBeGreaterThan(0);

    const { costs } = report;
    const career = costs.salaries + costs.marketing + costs.hiring + costs.poaching + costs.severance + (costs.moving ?? 0);
    expect(costs.total).toBe(career + (rent[HUMAN] as number) + (compute[HUMAN] as number) + (orders[HUMAN] as number));
    expect(report.profitable).toBe(report.revenue >= costs.total);

    // The orders were paid as they were given: the year's end takes the rest of the total, and nothing twice.
    expect(report.career?.rescue).toBeNull();
    const opening = company(start, HUMAN).cash;
    const atEndTurn = opening - (orders[HUMAN] as number);
    expect(report.cash).toEqual({ start: opening, end: opening + report.revenue - costs.total });
    expect(company(played.state, HUMAN).cash).toBe(atEndTurn + report.revenue - (costs.total - (orders[HUMAN] as number)));
    // A rival that gave no orders has none in its costs.
    expect(orders[INCUMBENT]).toBe(0);
    expect(rent[INCUMBENT]).toBe(0);
  });

  it("a power town office makes compute × 0.6", () => {
    const year = (cityId: number): Played =>
      playYear(withUsers(atTurn(board([branch(HUMAN, cityId)], COMPUTE), 33), HUMAN, 20_000), {}, 1, COMPUTE);
    const plain = year(METRO);
    const powered = year(POWER);
    expect(plain.log.map.compute[HUMAN]).toBe(Math.round(reportOf(plain, HUMAN).users.end * PRICE * 0.2));
    expect(powered.log.map.compute[HUMAN]).toBe(Math.round(reportOf(powered, HUMAN).users.end * PRICE * 0.2 * 0.6));
  });

  it("compute is 0 in 2021", () => {
    const year = (turn: number): Played => playYear(withUsers(atTurn(board([], COMPUTE), turn), HUMAN, 20_000), {}, 1, COMPUTE);
    expect(year(32).log.map.compute).toEqual([0, 0, 0, 0]);
    expect(year(33).log.map.compute[HUMAN]).toBeGreaterThan(0);
    // The Incumbent has users too, and pays for them.
    expect(year(33).log.map.compute[INCUMBENT]).toBeGreaterThan(0);
  });

  it("a finance hub office makes the closing valuation × 1.1", () => {
    const plain = reportOf(playYear(withUsers(board([branch(HUMAN, POWER)]), HUMAN, 5_000)), HUMAN);
    const hub = reportOf(playYear(withUsers(board([branch(HUMAN, FINANCE)]), HUMAN, 5_000)), HUMAN);
    expect(plain.valuation).toBe(valuationOf(plain.users.end, plain.hype.end, 1, RULES));
    expect(hub.valuation).toBe(valuationOf(hub.users.end, hub.hype.end, 1.1, RULES));
    expect(hub.valuation).toBeGreaterThan(valuationOf(hub.users.end, hub.hype.end, 1, RULES));
  });

  it("a finance hub branch opened this year lifts the valuation from the next year's close, not this one's", () => {
    // A tech valley branch puts the finance hub in range, and the player sees it.
    const start = withUsers(withTeam(board([branch(HUMAN, TECH)]), HUMAN, 5, 1), HUMAN, 5_000);
    const fog = (start.map.fog[HUMAN] as Uint8Array).map((level) => Math.max(level, 1));
    const state: MapCareerState = { ...start, map: { ...start.map, fog: start.map.fog.map((own, id) => (id === HUMAN ? fog : own)) } };

    const first = playYear(state, { [HUMAN]: [{ kind: "openOffice", cityId: FINANCE }] });
    expect(officesOf(first.state.map, HUMAN).map((office) => office.cityId)).toContain(FINANCE);
    const opening = reportOf(first, HUMAN);
    expect(opening.valuation).toBe(valuationOf(opening.users.end, opening.hype.end, 1, RULES));

    const next = reportOf(playYear(first.state), HUMAN);
    expect(next.valuation).toBe(valuationOf(next.users.end, next.hype.end, 1.1, RULES));
    expect(next.valuation).toBeGreaterThan(valuationOf(next.users.end, next.hype.end, 1, RULES));
  });

  it("last year's costs leave out the moving bill and the one-off costs", () => {
    // Five people in a garage for four: the year ends with a move. The new branch is paid for at once.
    const state = withTeam(board(), HUMAN, 5, 0);
    const played = playYear(state, { [HUMAN]: [{ kind: "openOffice", cityId: POWER }] });
    const { costs } = reportOf(played, HUMAN);
    const { rent, compute, orders } = played.log.map;
    expect(costs.moving).toBe(0.5 * 5 * SALARY);
    expect(orders[HUMAN]).toBe(SALARY);
    expect(rent[HUMAN]).toBe(0.5 * SALARY * 0.5);
    expect(company(played.state, HUMAN).lastCosts).toBe(costs.total - (costs.moving as number) - (orders[HUMAN] as number));
    // Rent and compute stay in.
    expect(company(played.state, HUMAN).lastCosts).toBe(
      costs.salaries + costs.marketing + costs.hiring + costs.severance + (rent[HUMAN] as number) + (compute[HUMAN] as number),
    );
  });
});

describe("the year's market", () => {
  it("a campaign's tiles are won at 1.5 times the pull", () => {
    // Companies 0 and 1 are alike in everything: the same home, the same branch 11 hexes away, the same product.
    const offices: HandMapSpec["offices"] = [
      { companyId: HUMAN, cityId: HOME, hq: true },
      { companyId: BLITZ, cityId: HOME, hq: true },
      branch(HUMAN, TECH),
      branch(BLITZ, TECH),
      { companyId: INCUMBENT, cityId: INCUMBENT_HOME, hq: true },
    ];
    const start = [HUMAN, BLITZ].reduce(
      (state, id) => withMapCompany(state, id, { launched: true, quality: 50 }),
      handMap({ width: WIDTH, height: HEIGHT, cities: CITIES, offices }),
    );
    const played = playYear(start, { [HUMAN]: [{ kind: "campaign", cityId: TECH }] });
    expect(reportOf(played, HUMAN).users.pull).toBe(reportOf(played, BLITZ).users.pull);

    const { grid, cities } = played.state.map;
    const mine = tileUsersOf(played.state, HUMAN);
    const theirs = tileUsersOf(played.state, BLITZ);
    const split = (tile: number, boost: number): void => {
      const pool = (mine[tile] as number) + (theirs[tile] as number);
      expect([mine[tile], theirs[tile]]).toEqual(splitByWeights(pool, [boost, 1]));
    };
    // The campaign covers the branch's reach, 2 hexes, and nothing of the home's.
    const campaignTiles = tilesWithin((cities[TECH] as { tile: number }).tile, 2, grid.width, grid.height);
    const homeTiles = tilesWithin((cities[HOME] as { tile: number }).tile, 3, grid.width, grid.height);
    for (const tile of campaignTiles) split(tile, 1.5);
    for (const tile of homeTiles) split(tile, 1);
    const won = played.log.map.wonByCity;
    expect(won[HUMAN]?.[TECH]).toBeGreaterThan((won[BLITZ]?.[TECH] as number) * 1.4);
    expect(Math.abs((won[HUMAN]?.[HOME] as number) - (won[BLITZ]?.[HOME] as number))).toBeLessThanOrEqual(homeTiles.length);
  });

  it("with no company launched anywhere every pool is unserved, and nothing is NaN", () => {
    // Nobody has a product, and nobody builds one this year.
    const idle = withMapCompany(board(), INCUMBENT, { launched: false, quality: 0, users: 0, usersAtLastClose: 0 });
    const start: MapCareerState = {
      ...idle,
      map: { ...idle.map, tileUsers: idle.map.tileUsers.map((row) => new Uint32Array(row.length)) },
    };
    const noProduct = (headcount: number): MapAction[] => [settings({ allocation: { product: 0, growth: headcount, recruiting: 0 } })];
    const played = playYear(start, { [HUMAN]: noProduct(3), [BLITZ]: noProduct(3), [BOOT]: noProduct(3), [INCUMBENT]: noProduct(8) });
    const { market } = played.log.career;
    expect(market.newUsers).toBeGreaterThan(0);
    expect(market.pool).toBe(market.newUsers);
    expect(played.log.map.unserved).toBe(market.newUsers);
    // Unserved users leave the market: they are not carried.
    expect(market.carriedOut).toBe(0);
    expect(played.state.carryOverUsers).toBe(0);
    for (const id of [HUMAN, BLITZ, BOOT, INCUMBENT]) {
      expect(reportOf(played, id).users).toMatchObject({ won: 0, churned: 0, end: 0, pull: 0, share: 0 });
    }
    expect(numbersIn(played.log).every(Number.isFinite)).toBe(true);
    expect(numbersIn(played.state).every(Number.isFinite)).toBe(true);
    expectUsersOnTiles(played.state);

    // The other empty market: a launched company, and nobody at all to sign up. Its share of no pool is 0.
    const EMPTY = withMap({ market: { newUsersScale: 0 } });
    const launched = withMapCompany(start, INCUMBENT, { launched: true, quality: 30 });
    const quiet = playYear(launched, {}, 1, EMPTY);
    expect(quiet.log.career.market).toEqual({ newUsers: 0, carriedIn: 0, churned: 0, pool: 0, carriedOut: 0 });
    expect(quiet.log.map.unserved).toBe(0);
    expect(reportOf(quiet, INCUMBENT).users).toMatchObject({ won: 0, end: 0, share: 0 });
    expect(reportOf(quiet, INCUMBENT).users.pull).toBeGreaterThan(0);
    expect(numbersIn(quiet.log).every(Number.isFinite)).toBe(true);
  });

  it("users are conserved across a year", () => {
    // A drawn map, where most tiles are out of everyone's reach; the Incumbent goes out in the first year, so its
    // users wait on their tiles in the second.
    let state = doomed(newMapCareer(3), INCUMBENT);
    const inSystem = (now: MapCareerState): number =>
      now.companies.reduce((sum, { users }) => sum + users, 0) + total(now.map.tileCarry);
    const carried: number[] = [];
    const unserved: number[] = [];
    for (let year = 0; year < 4; year++) {
      const played = playYear(state);
      const { newUsers, carriedIn } = played.log.career.market;
      expect(inSystem(state) + newUsers).toBe(inSystem(played.state) + played.log.map.unserved);
      expectUsersOnTiles(played.state);
      carried.push(carriedIn);
      unserved.push(played.log.map.unserved);
      state = played.state;
    }
    expect(carried[0]).toBe(0);
    expect(carried[1]).toBeGreaterThan(0);
    expect(unserved.every((users) => users > 0)).toBe(true);
  });

  it("users a card takes come off the company's tiles and wait there", () => {
    const breach: DatedCard = {
      id: "test-breach",
      name: "Breach",
      text: "A tenth of one company's users leave it.",
      year: 1991,
      target: { pick: "random", minUsers: 1 },
      effects: [{ kind: "targetUsers", fraction: 0.1 }],
    };
    const CARD: MapCareerConfig = { ...MAP_TEST, career: { ...MAP_TEST.career, dated: [breach] } };
    const spared = playYear(board(), {}, 1, MAP_TEST).state;
    const struck = playYear(board([], CARD), {}, 1, CARD);
    const hit = struck.log.career.nextEvent?.targetId as CompanyId;
    expect(struck.log.career.nextEvent?.cardId).toBe("test-breach");

    const had = company(spared, hit).users;
    const lost = Math.round(had * 0.1);
    expect(lost).toBeGreaterThan(0);
    expect(company(struck.state, hit).users).toBe(had - lost);
    expect(total(struck.state.map.tileCarry)).toBe(lost);
    expect(struck.state.carryOverUsers).toBe(lost);
    expectUsersOnTiles(struck.state);
    // Tile by tile, what the company kept and what waits there make up what it had; nobody else is touched.
    const before = tileUsersOf(spared, hit);
    const after = tileUsersOf(struck.state, hit);
    expect(Array.from(after, (users, tile) => users + (struck.state.map.tileCarry[tile] as number))).toEqual(Array.from(before));
    for (const { id } of struck.state.companies) {
      if (id !== hit) expect(tileUsersOf(struck.state, id)).toEqual(tileUsersOf(spared, id));
    }
  });
});

describe("the year's hiring", () => {
  it("private candidates go to their company first, and spare ones join the shared pool", () => {
    // Six candidates a year. The player's branch in the offshore hub (0.5) gives it 3 of its own; company 2, at home
    // in a university town (0.25), has round(1.5) = 2 and wants nobody.
    const state = withTeam(board([branch(HUMAN, OFFSHORE)]), HUMAN, 6, 1);
    const played = playYear(state, {
      [HUMAN]: [settings({ allocation: { product: 2, growth: 0, recruiting: 3 }, hireLimit: 2 })],
    });
    const { privateHires } = played.log.map;
    const player = reportOf(played, HUMAN);
    expect(player.hiring).toMatchObject({ wanted: 2, hired: 2 });
    expect(privateHires).toEqual([2, 0, 0, 0]);
    expect(player.costs.hiring).toBe(2 * RULES.hiring.fee);
    expect(player.headcount.end).toBe(8);
    // The shared pool: the year's 6, the player's spare 1 and company 2's spare 2. Only the Incumbent draws on it.
    const incumbent = reportOf(played, INCUMBENT);
    expect(incumbent.hiring.wanted).toBe(1);
    expect(played.log.career.hiring).toEqual({ candidates: 9, picks: [INCUMBENT] });
    expect(incumbent.hiring.hired).toBe(1);
  });
});

describe("leaving and joining the game", () => {
  it("a company that goes out leaves the map", () => {
    const state = doomed(board([branch(INCUMBENT, OFFSHORE)]), INCUMBENT);
    const reached = presenceOf(state.map, INCUMBENT, MAP_TEST);
    const played = playYear(state);
    const report = reportOf(played, INCUMBENT);
    expect(report.out).toBe("bankrupt");
    expect(report.users.end).toBeGreaterThan(0);

    const { map } = played.state;
    expect(officesOf(map, INCUMBENT)).toEqual([]);
    expect(total(tileUsersOf(played.state, INCUMBENT))).toBe(0);
    expect(company(played.state, INCUMBENT).users).toBe(0);
    // Its users wait on the tiles they were on.
    expect(total(map.tileCarry)).toBe(report.users.end);
    expect(Array.from(map.tileCarry).every((users, tile) => users === 0 || (reached[tile] as number) > 0)).toBe(true);
    expect(played.state.carryOverUsers).toBe(total(map.tileCarry));
    expect(played.log.career.market.carriedOut).toBe(played.state.carryOverUsers);
    expect(played.state.freedPeople).toBe(report.headcount.end);
    // The others keep their offices.
    expect(officesOf(map, HUMAN)).toHaveLength(1);
  });

  it("a newcomer starts with only its HQ, no tile users, fresh fog and an empty book", () => {
    // Company 1, at home in the finance hub with a branch in the tech valley, goes out in the first year. Its seat
    // is taken two years on: the newcomer is seated as the second year ends, for the third.
    const start = doomed(board([branch(BLITZ, TECH), branch(HUMAN, POWER)]), BLITZ);
    const first = playYear(start);
    expect(company(first.state, BLITZ).out?.turn).toBe(1);
    expect(officesOf(first.state.map, BLITZ)).toEqual([]);
    expect(first.log.career.entrants).toEqual([]);

    const second = playYear(first.state);
    expect(second.log.career.entrants).toEqual([BLITZ]);
    const { map } = second.state;
    const newcomer = company(second.state, BLITZ);
    expect(newcomer.out).toBeNull();
    expect(newcomer.name).not.toBe(company(start, BLITZ).name);
    expect(newcomer.career?.founded).toBe(3);
    // Of the cities that are not metros, the tech valley (3), the finance hub (4) and the offshore hub (6) have no
    // office; the power town (1) and the university town (5) have one. City 2 has none either, but is a metro.
    expect(officesOf(map, BLITZ)).toEqual([{ companyId: BLITZ, cityId: TECH, hq: true, openedTurn: 3 }]);
    expect(total(tileUsersOf(second.state, BLITZ))).toBe(0);
    expect(map.fog[BLITZ]).toEqual(freshFog(map, BLITZ, MAP_TEST));
    // The old company had seen 4 hexes round its home in column 17; the newcomer, in column 13, has not seen column 21.
    expect(first.state.map.fog[BLITZ]?.[tileAt(21)]).toBeGreaterThan(0);
    expect(map.fog[BLITZ]?.[tileAt(21)]).toBe(0);
    expect(map.books[BLITZ]).toEqual(emptyBook(newcomer));
    expect(map.ordersLeft[BLITZ]).toBe(0);
    expectUsersOnTiles(second.state);

    // It plays the third year like anyone else.
    const third = playYear(second.state);
    expect(reportOf(third, BLITZ).headcount.start).toBe(newcomer.headcount);
  });

  it("a newcomer takes nothing from a seat whose company is still on the map", () => {
    // A state built by hand: the rival out since two years, with its offices and its fog still there.
    const built = atTurn(board([branch(BLITZ, TECH), branch(HUMAN, POWER)]), 3);
    const start = withMapCompany(built, BLITZ, { users: 0, headcount: 0, out: { turn: 1, reason: "bankrupt", users: 0, headcount: 0 } });
    expect(officesOf(start.map, BLITZ)).toHaveLength(2);
    const { state, log } = playYear(start);
    expect(log.career.entrants).toEqual([BLITZ]);
    expect(officesOf(state.map, BLITZ)).toEqual([{ companyId: BLITZ, cityId: TECH, hq: true, openedTurn: 4 }]);
    expect(state.map.fog[BLITZ]).toEqual(freshFog(state.map, BLITZ, MAP_TEST));
    expect(state.map.fog[BLITZ]?.[tileAt(21)]).toBe(0);
    expect(total(tileUsersOf(state, BLITZ))).toBe(0);
    expect(state.map.books[BLITZ]).toEqual(emptyBook(company(state, BLITZ)));
  });
});

describe("endYear and resolveYear", () => {
  it("endYear refuses a year that is not open, or with a mover still to move", () => {
    const state = board();
    expect(() => endYear(state, 1, MAP_TEST)).toThrow("The year has not been opened.");
    const year = opened(state);
    const order = year.map.turnOrder;
    expect(() => endYear(year, 1, MAP_TEST)).toThrow("Acme has yet to end its turn.");
    const last = company(year, order[3] as CompanyId).name;
    expect(() => endYear(endTurns(year, order.slice(0, 3)), 1, MAP_TEST)).toThrow(`${last} has yet to end its turn.`);
    const ended = endYear(endTurns(year, order), 1, MAP_TEST);
    expect(ended.state.turn).toBe(2);
    expect(ended.state.map.open).toBe(false);
  });

  it("resolveYear ends each turn itself, and plays a null list as last year's settings", () => {
    const chosen = settings({ allocation: { product: 1, growth: 2, recruiting: 0 }, marketing: 25_000, price: "premium", hireLimit: 1 });
    const closing: MapAction[] = [chosen, { kind: "endTurn" }];
    const { state, log } = resolveYear(board(), [null, [], [chosen], closing], 1, MAP_TEST);
    const endTurn: MapAction = { kind: "endTurn" };
    expect(log.map.actions).toEqual([[endTurn], [endTurn], [chosen, endTurn], [chosen, endTurn]]);
    for (const events of log.map.events) {
      expect(events.filter((event) => event.kind === "turnEnded")).toHaveLength(1);
      expect(events[events.length - 1]?.kind).toBe("turnEnded");
    }
    // Null and an empty list both keep last year's settings: the plan a new company starts with.
    const kept: Plan = {
      allocation: { product: 3, growth: 0, recruiting: 0 },
      marketing: 0,
      price: "standard",
      raisePercent: 0,
      poachTarget: null,
      layoffs: 0,
      hireLimit: null,
      goPublic: false,
    };
    expect(log.career.companies[HUMAN]?.plan).toEqual(kept);
    expect(log.career.companies[BLITZ]?.plan).toEqual(kept);
    expect(log.career.companies[BOOT]?.plan).toMatchObject({ allocation: { product: 1, growth: 2, recruiting: 0 }, marketing: 25_000, price: "premium", hireLimit: 1 });
    expect(company(state, BOOT).lastPlan).toEqual(log.career.companies[BOOT]?.plan);
    expect(state.turn).toBe(2);
    expect(state.map).toMatchObject({ open: false, turnOrder: [], mover: 0, ordersLeft: [0, 0, 0, 0], actionsTaken: [0, 0, 0, 0], campaigns: [], poached: [] });
    expect(state.map.books).toEqual(state.companies.map(emptyBook));
    // The next year opens on it.
    expect(opened(state).map.turnOrder).toHaveLength(4);
  });

  it("the last year gives the outcome, and the year after it nothing happens", () => {
    const last = playYear(atTurn(board(), 49));
    expect(last.state.outcome).toMatchObject({ kind: "turnLimit", turn: 49 });
    expect(last.state.companies[last.state.outcome?.winnerId as CompanyId]?.out).toBeNull();
    expect(last.log.career.outcome).toEqual(last.state.outcome);
    expect(last.log.career.nextEvent).toBeNull();
    expect(last.log.career.entrants).toEqual([]);
    // The state keeps its turn, as the career's does, and its year is closed.
    expect(last.state.turn).toBe(49);
    expect(last.state.map.open).toBe(false);
    expect(Object.keys(last.state).pop()).toBe("map");
    expectUsersOnTiles(last.state);

    const after = playYear(last.state, { [HUMAN]: [{ kind: "scout", tile: tileAt(8) }] });
    expect(after.state).toBe(last.state);
    expect(after.log.career).toMatchObject({ turn: 49, companies: [null, null, null, null], nextEvent: null, outcome: last.state.outcome });
    expect(after.log.career.market).toEqual({ newUsers: 0, carriedIn: 0, churned: 0, pool: 0, carriedOut: 0 });
    const none = [0, 0, 0, 0];
    const noCities = CITIES.map(() => 0);
    expect(after.log.map).toEqual({
      actions: [[], [], [], []],
      events: [[], [], [], []],
      wonByCity: [noCities, noCities, noCities, noCities],
      lostByCity: [noCities, noCities, noCities, noCities],
      unserved: 0,
      privateHires: none,
      rent: none,
      compute: none,
      orders: none,
    });
  });

  it("the log names each company's actions and events", () => {
    const scout: MapAction = { kind: "scout", tile: tileAt(8) };
    const chosen = settings({ marketing: 25_000 });
    const first = playYear(board(), { [HUMAN]: [scout, chosen] });
    const { map: log, career } = first.log;
    expect(log.actions[HUMAN]).toEqual([scout, chosen, { kind: "endTurn" }]);
    expect(log.events[HUMAN]?.map((event) => event.kind)).toEqual(["scouted", "settings", "turnEnded"]);
    expect(log.events[HUMAN]?.every((event) => event.companyId === HUMAN)).toBe(true);
    expect(log.actions[INCUMBENT]).toEqual([{ kind: "endTurn" }]);

    // Users by city: one row per company, one count per city. The Incumbent's reach is all its home city's.
    const incumbent = reportOf(first, INCUMBENT);
    expect(log.wonByCity).toHaveLength(4);
    expect(log.lostByCity.every((row) => row.length === CITIES.length)).toBe(true);
    expect(log.lostByCity[INCUMBENT]?.[INCUMBENT_HOME]).toBe(incumbent.users.churned);
    expect(total(log.lostByCity[INCUMBENT] as number[])).toBe(incumbent.users.churned);
    expect(log.wonByCity[INCUMBENT]?.[INCUMBENT_HOME]).toBe(incumbent.users.won);
    expect(total(log.wonByCity[HUMAN] as number[])).toBe(reportOf(first, HUMAN).users.won);
    expect(career.market.churned).toBe(incumbent.users.churned);

    // Turn 1's log says how the map was drawn; no later log has the key.
    expect(log.generated).toEqual(board().map.generated);
    const second = playYear(first.state);
    expect("generated" in second.log.map).toBe(false);
    expect(second.log.career.turn).toBe(2);
  });
});
