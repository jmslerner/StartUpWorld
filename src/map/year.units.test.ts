// Dev teams as the year ends (docs/map-career-rules.md, B20 and rulings 33, 34, 36 and 40): their work where they
// stand, their upkeep and price in the year's costs, what becomes of them when their company goes out, and the map
// log's `units` block. Played on TEAMS, the test numbers with dev teams switched on.

import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../config";
import { rulesForTurn } from "../engine/career";
import { qualityGain } from "../engine/formulas";
import { defaultPlan } from "../engine/plan";
import type { Company, CompanyCareer, CompanyId, CompanyReport } from "../engine/types";
import { freshFog } from "./fog";
import { bonusFactor, cityOf, officesOf } from "./reach";
import { act, boardTile, endTurns, opened, playYear, teamMap, TEAMS, withMapCompany, withTeams } from "./testKit";
import type { MapAction, MapCareerState, MapYearLog, Office, TileIndex, YearBook } from "./types";
import { hiresPaid, unitPrice, unitsOf, unitUpkeep, unitWork } from "./units";

const INCUMBENT = 3;
/** The seat that goes out in the tests of a company's end: a rival with no office on the board. */
const RIVAL = 1;
const HQ = boardTile(6);
/** The tech valley, where a team works at × 2. The player has not seen it. */
const VALLEY = boardTile(13);
/** The Incumbent's HQ, a consumer metro. */
const INCUMBENT_HQ = boardTile(30);
/** Open land far from every city and every office. */
const FAR = boardTile(20, 2);

type Settings = Extract<MapAction, { readonly kind: "settings" }>;

/** A company's settings for the year: its default plan, patched. */
const settingsAction = (state: MapCareerState, patch: Partial<Settings> = {}, id: CompanyId = 0): MapAction => {
  const { allocation, marketing, price, layoffs, hireLimit } = defaultPlan(state.companies[id] as Company);
  return { kind: "settings", allocation, marketing, price, layoffs, hireLimit, ...patch };
};
const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });
const disband = (unit: number): MapAction => ({ kind: "disbandUnit", unit });

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

/** A company's report in a year's log; throws for a company that had no desk. */
const reportOf = (log: MapYearLog, id: CompanyId): CompanyReport => {
  const report = log.career.companies[id];
  if (report === null || report === undefined) throw new Error(`company ${id} has no report`);
  return report;
};

/** The career's cost lines of a report, summed: everything in its total that the map did not add. */
const careerLines = ({ costs }: CompanyReport): number =>
  costs.salaries + costs.marketing + costs.hiring + costs.poaching + costs.severance + (costs.moving ?? 0);

/** The state with one more office, put there by hand. */
const withOffice = (state: MapCareerState, office: Office): MapCareerState => ({
  ...state,
  map: { ...state.map, offices: [...state.map.offices, office] },
});

/** The player's first year twice, with the same settings: with no team, and with Dev team 1 standing on the tech valley. */
const firstYears = () => {
  const plan = settingsAction(teamMap(), { marketing: 0 });
  const without = playYear(teamMap(), { 0: [plan] }, 1, TEAMS);
  const placed = withTeams(teamMap(), [{ companyId: 0, number: 1, tile: VALLEY }]);
  const withTeam = playYear(placed, { 0: [plan] }, 1, TEAMS);
  return { plan, without, placed, withTeam };
};

/**
 * teamMap with a rival's Dev team 1 on `tile` and its cash far below $0, so that it fails this year: with its one
 * rescue spent it goes bankrupt (as year.parity.test.ts's `doomed`), and with the rescue still to come it is rescued.
 */
const sinking = (tile: TileIndex, rescueSpent: boolean, config: MapCareerConfig = TEAMS): MapCareerState => {
  const placed = withTeams(teamMap(config), [{ companyId: RIVAL, number: 1, tile }], config);
  const career = company(placed, RIVAL).career as CompanyCareer;
  return withMapCompany(placed, RIVAL, {
    cash: -1_000_000_000,
    career: { ...career, rescue: rescueSpent ? { turn: 0, reason: "bankrupt" } : null },
  });
};

describe("dev teams in the year's work", () => {
  it("a team's work is added to Product work where it stands as the year ends, after the tech valley's factor", () => {
    const { plan, without, placed, withTeam } = firstYears();
    const work = unitWork(placed.map, 0, TEAMS);
    expect(work).toBe(2);
    expect(withTeam.log.career.companies[0]?.work.product).toBe((without.log.career.companies[0]?.work.product as number) + work);
    expect(withTeam.log.map.units?.work[0]).toBe(work);

    // With a branch of its own in the tech valley the company's people work at × 1.1 there, and the team's work is
    // added after that factor: it is not multiplied by it.
    const branch: Office = { companyId: 0, cityId: 1, hq: false, openedTurn: 1 };
    expect(bonusFactor(withOffice(teamMap(), branch).map, 0, "productWork", TEAMS)).toBe(1.1);
    const people = reportOf(playYear(withOffice(teamMap(), branch), { 0: [plan] }, 1, TEAMS).log, 0).work.product;
    const both = playYear(withOffice(placed, branch), { 0: [plan] }, 1, TEAMS);
    expect(people).toBeGreaterThan(0);
    expect(reportOf(both.log, 0).work.product).toBe(people + work);
    expect(both.log.map.units?.work[0]).toBe(work);
  });

  it("a team's work builds the product", () => {
    const { without, withTeam } = firstYears();
    const rules = rulesForTurn(TEAMS, 1);
    // The gain is worked out apart from the work the report shows, so it is pinned apart.
    for (const year of [without, withTeam]) {
      const report = reportOf(year.log, 0);
      expect(report.quality.catchUp).toBe(false);
      expect(report.quality.gain).toBe(qualityGain(report.quality.start, report.work.product, 1, rules));
    }
    expect(reportOf(withTeam.log, 0).quality.gain).toBeGreaterThan(reportOf(without.log, 0).quality.gain);
    expect(reportOf(withTeam.log, 0).quality.end).toBeGreaterThan(reportOf(without.log, 0).quality.end);
  });

  it("the catch-up multiplier applies to a team's work", () => {
    // A startup's multiplier is 1, so this is the Incumbent's year, behind a player set ahead by hand.
    const ahead = withMapCompany(teamMap(), 0, { quality: 60, launched: true });
    const placed = withTeams(ahead, [{ companyId: INCUMBENT, number: 1, tile: INCUMBENT_HQ }]);
    const without = reportOf(playYear(ahead, {}, 1, TEAMS).log, INCUMBENT);
    const report = reportOf(playYear(placed, {}, 1, TEAMS).log, INCUMBENT);
    const rules = rulesForTurn(TEAMS, 1);
    const { catchUpMultiplier } = rules.archetypes.incumbent;
    expect(catchUpMultiplier).toBeGreaterThan(1);

    const work = unitWork(placed.map, INCUMBENT, TEAMS);
    expect(work).toBe(1);
    expect(report.quality.catchUp).toBe(true);
    expect(report.work.product).toBe(without.work.product + work);
    expect(report.quality.gain).toBe(qualityGain(report.quality.start, report.work.product, catchUpMultiplier, rules));
    // The team's part of the gain is the multiplied one: more than the same work gains with no catching up.
    expect(report.quality.gain).toBeGreaterThan(qualityGain(report.quality.start, report.work.product, 1, rules));
    expect(report.quality.gain).toBeGreaterThan(without.quality.gain);
  });

  it("a team is not a person", () => {
    const { without, withTeam } = firstYears();
    const plain = reportOf(without.log, 0);
    const report = reportOf(withTeam.log, 0);
    expect(report.headcount).toEqual(plain.headcount);
    expect(report.costs.salaries).toBe(plain.costs.salaries);
    expect(report.costs.hiring).toBe(plain.costs.hiring);
    expect(report.costs.moving).toBe(plain.costs.moving);
    expect(company(withTeam.state, 0).headcount).toBe(company(without.state, 0).headcount);
    expect(company(withTeam.state, 0).career?.office).toBe(company(without.state, 0).career?.office);

    // The same where one more person would tell: four people fill the garage. Four teams beside them take no room
    // and draw no salary, so the company stays in the garage.
    const full = withMapCompany(teamMap(), 0, { headcount: 4, headcountAtLastClose: 4 });
    const teams = [1, 2, 3, 4].map((number) => ({ companyId: 0, number, tile: HQ }));
    const building = settingsAction(full, { allocation: { product: 4, growth: 0, recruiting: 0 }, marketing: 0 });
    const stayed = playYear(withTeams(full, teams), { 0: [building] }, 1, TEAMS);
    expect(unitsOf(stayed.state.map, 0)).toHaveLength(4);
    expect(reportOf(stayed.log, 0).headcount.end).toBe(4);
    expect(reportOf(stayed.log, 0).costs.salaries).toBe(4 * rulesForTurn(TEAMS, 1).salary);
    expect(reportOf(stayed.log, 0).costs.moving).toBe(0);
    expect(company(stayed.state, 0).career?.office).toBe(0);

    // And with one of the four recruiting, the company hires and moves exactly as it does with no team.
    const recruiting = settingsAction(full, { allocation: { product: 3, growth: 0, recruiting: 1 }, marketing: 0 });
    const alone = playYear(full, { 0: [recruiting] }, 1, TEAMS);
    const crowded = playYear(withTeams(full, teams), { 0: [recruiting] }, 1, TEAMS);
    expect(reportOf(alone.log, 0).headcount.hired).toBeGreaterThan(0);
    expect(reportOf(alone.log, 0).costs.moving).toBeGreaterThan(0);
    expect(reportOf(crowded.log, 0).headcount).toEqual(reportOf(alone.log, 0).headcount);
    expect(reportOf(crowded.log, 0).hiring).toEqual(reportOf(alone.log, 0).hiring);
    expect(reportOf(crowded.log, 0).work.recruiting).toBe(reportOf(alone.log, 0).work.recruiting);
    expect(reportOf(crowded.log, 0).costs.salaries).toBe(reportOf(alone.log, 0).costs.salaries);
    expect(reportOf(crowded.log, 0).costs.hiring).toBe(reportOf(alone.log, 0).costs.hiring);
    expect(reportOf(crowded.log, 0).costs.moving).toBe(reportOf(alone.log, 0).costs.moving);
    expect(company(crowded.state, 0).headcount).toBe(company(alone.state, 0).headcount);
    expect(company(crowded.state, 0).career?.office).toBe(company(alone.state, 0).career?.office);
  });

  it("crowding counts every company's teams on the tile as the year ends", () => {
    const crowd = [
      { companyId: 0, number: 1, tile: VALLEY },
      { companyId: 0, number: 2, tile: VALLEY },
    ];
    const standing = withTeams(teamMap(), [...crowd, { companyId: INCUMBENT, number: 1, tile: VALLEY }]);
    expect(playYear(standing, {}, 1, TEAMS).log.map.units?.work).toEqual([2.4, 0, 0, 1.2]);

    // As the year ends, not as it opens: the Incumbent's team walks onto the tile during the year, and one of the
    // player's is disbanded there.
    const beside = withTeams(teamMap(), [...crowd, { companyId: INCUMBENT, number: 1, tile: boardTile(12) }]);
    expect(playYear(beside, { [INCUMBENT]: [move(1, VALLEY)] }, 1, TEAMS).log.map.units?.work).toEqual([2.4, 0, 0, 1.2]);
    expect(playYear(beside, {}, 1, TEAMS).log.map.units?.work).toEqual([3, 0, 0, 0.5]);
    expect(playYear(standing, { 0: [disband(2)] }, 1, TEAMS).log.map.units?.work).toEqual([1.5, 0, 0, 1.5]);
  });
});

describe("dev teams in the year's money", () => {
  it("upkeep for every team held as the year ends, none for one disbanded during it", () => {
    const two = withTeams(teamMap(), [
      { companyId: 0, number: 1, tile: HQ },
      { companyId: 0, number: 2, tile: HQ },
    ]);
    const upkeep = unitUpkeep(two, TEAMS);
    expect(upkeep).toBeGreaterThan(0);

    const { log } = playYear(two, { 0: [disband(2)] }, 1, TEAMS);
    expect(log.map.units?.upkeep).toEqual([upkeep, 0, 0, 0]);
    expect(log.map.units?.hired).toEqual([0, 0, 0, 0]);
    // The total is the career's lines plus rent, compute, orders, upkeep and price, as the map's log gives them.
    const report = reportOf(log, 0);
    const added = (log.map.rent[0] as number) + (log.map.compute[0] as number) + (log.map.orders[0] as number);
    expect(report.costs.total).toBe(careerLines(report) + added + (log.map.units?.upkeep[0] as number) + (log.map.units?.hired[0] as number));
    expect(report.costs.total).toBe(careerLines(report) + upkeep);
    // Nothing was paid when it was ordered, so the cash pays the whole total, the upkeep in it.
    expect(report.cash.end).toBe(report.cash.start + report.revenue - report.costs.total);

    // Both kept: twice the upkeep.
    const kept = playYear(two, {}, 1, TEAMS).log;
    expect(kept.map.units?.upkeep).toEqual([2 * upkeep, 0, 0, 0]);
    expect(reportOf(kept, 0).costs.total).toBe(careerLines(reportOf(kept, 0)) + 2 * upkeep);
  });

  it("the price is paid once: from the cash at the hire, in the year's costs, and not in last year's", () => {
    const start = teamMap();
    const price = unitPrice(start, TEAMS);
    const upkeep = unitUpkeep(start, TEAMS);
    expect(price).toBeGreaterThan(0);

    const { state: after, log } = playYear(start, { 0: [hire(0)] }, 1, TEAMS);
    const report = reportOf(log, 0);
    const orders = log.map.orders[0] as number;
    expect(log.map.units?.hired).toEqual([price, 0, 0, 0]);
    expect(log.map.units?.upkeep).toEqual([upkeep, 0, 0, 0]);
    // The price is no office's or campaign's cost: the orders line holds none of it.
    expect(orders).toBe(0);
    expect(report.costs.total).toBe(careerLines(report) + (log.map.rent[0] as number) + (log.map.compute[0] as number) + orders + upkeep + price);

    const afterHire = company(start, 0).cash - price;
    expect(report.cash.start).toBe(company(start, 0).cash);
    expect(report.cash.end).toBe(afterHire + report.revenue - (report.costs.total - orders - report.costs.poaching - price));
    expect(company(after, 0).cash).toBe(report.cash.end);

    // Next year's "last year's costs" leave the price out, as every one-off cost, and keep the upkeep, as rent.
    expect(company(after, 0).lastCosts).toBe(report.costs.total - (report.costs.moving ?? 0) - orders - report.costs.poaching - price);
    const plain = playYear(start, {}, 1, TEAMS);
    expect(company(after, 0).lastCosts).toBe((company(plain.state, 0).lastCosts as number) + upkeep);
  });

  it("the price is the hire's alone: an office and a campaign ordered in the same year are orders, as before", () => {
    const rich = withMapCompany(teamMap(), 0, { headcount: 6, cash: 5_000_000 });
    const price = unitPrice(rich, TEAMS);
    const upkeep = unitUpkeep(rich, TEAMS);
    // The year's three orders: a team, a branch in the finance hub three hexes away, and a campaign at home.
    const ordered = [hire(0), { kind: "openOffice", cityId: 3 }, { kind: "campaign", cityId: 0 }] as const;
    const turn = ordered.reduce((now, action) => act(now, 0, action, 1, TEAMS), opened(rich, 1, TEAMS));
    const book = turn.map.books[0] as YearBook;
    const orders = book.paid.offices + book.paid.campaigns;
    expect(Math.min(book.paid.offices, book.paid.campaigns)).toBeGreaterThan(0);
    expect(hiresPaid(book)).toBe(price);
    expect(hiresPaid(turn.map.books[INCUMBENT] as YearBook)).toBe(0);

    const { log } = playYear(rich, { 0: ordered }, 1, TEAMS);
    const report = reportOf(log, 0);
    const rent = log.map.rent[0] as number;
    expect(rent).toBeGreaterThan(0);
    expect(log.map.orders[0]).toBe(orders);
    expect(log.map.units).toEqual({ work: [1, 0, 0, 0], upkeep: [upkeep, 0, 0, 0], hired: [price, 0, 0, 0] });
    expect(report.costs.total).toBe(careerLines(report) + rent + (log.map.compute[0] as number) + orders + upkeep + price);
    // The cash paid the orders and the price when they were ordered, and pays the rest as the year ends.
    expect(report.cash.end).toBe(company(rich, 0).cash - orders - price + report.revenue - (report.costs.total - orders - price));
  });

  it("a team hired and disbanded in one year costs its price, and no upkeep", () => {
    const start = teamMap();
    const price = unitPrice(start, TEAMS);
    const { state: after, log } = playYear(start, { 0: [hire(0), disband(1)] }, 1, TEAMS);
    expect(after.map.units).toEqual([]);
    expect(log.map.units).toEqual({ work: [0, 0, 0, 0], upkeep: [0, 0, 0, 0], hired: [price, 0, 0, 0] });
    const report = reportOf(log, 0);
    expect(report.costs.total).toBe(careerLines(report) + price);
    expect(report.cash.end).toBe(company(start, 0).cash - price + report.revenue - careerLines(report));
  });
});

describe("dev teams in the year's log", () => {
  it("no team, no units block", () => {
    expect("units" in playYear(teamMap(), {}, 1, TEAMS).log.map).toBe(false);
  });

  it("the block lists every company by id, and a company with no desk has zeros", () => {
    // Seat 1 is out as the year opens, and a team of its is still on the map, by hand: it has no desk this year.
    const out = withMapCompany(teamMap(), RIVAL, { headcount: 0, out: { turn: 1, reason: "bankrupt", users: 0, headcount: 0 } });
    const stray = withTeams(out, [
      { companyId: 0, number: 1, tile: VALLEY },
      { companyId: RIVAL, number: 1, tile: FAR },
    ]);
    const { state: after, log } = playYear(stray, {}, 1, TEAMS);
    expect(log.career.companies[RIVAL]).toBeNull();
    expect(log.map.units).toEqual({ work: [2, 0, 0, 0], upkeep: [unitUpkeep(stray, TEAMS), 0, 0, 0], hired: [0, 0, 0, 0] });
    // No team of a company that is out is left on the map.
    expect(after.map.units.map((unit) => [unit.companyId, unit.number])).toEqual([[0, 1]]);
  });

  it("two companies may each have a Dev team 1", () => {
    const start = teamMap();
    const price = unitPrice(start, TEAMS);
    const upkeep = unitUpkeep(start, TEAMS);
    const { state: after, log } = playYear(start, { 0: [hire(0)], [INCUMBENT]: [hire(2)] }, 1, TEAMS);
    expect(after.map.units).toEqual([
      { kind: "devTeam", companyId: 0, number: 1, tile: HQ, hiredTurn: 1, movesLeft: 3 },
      { kind: "devTeam", companyId: INCUMBENT, number: 1, tile: INCUMBENT_HQ, hiredTurn: 1, movesLeft: 3 },
    ]);
    // Each on its own consumer metro, alone on its tile.
    expect(log.map.units).toEqual({ work: [1, 0, 0, 1], upkeep: [upkeep, 0, 0, upkeep], hired: [price, 0, 0, price] });
  });
});

describe("dev teams when their company fails", () => {
  it("a company that goes out pays the year's upkeep and loses its teams; a newcomer in its seat starts with none", () => {
    const start = sinking(FAR, true);
    const upkeep = unitUpkeep(start, TEAMS);
    const first = playYear(start, {}, 1, TEAMS);
    const report = reportOf(first.log, RIVAL);
    expect(report.out).toBe("bankrupt");
    expect(company(first.state, RIVAL).out).not.toBeNull();
    // Its upkeep is in the log and in its costs for the year it goes out in.
    expect(first.log.map.units).toEqual({ work: [0, 0.5, 0, 0], upkeep: [0, upkeep, 0, 0], hired: [0, 0, 0, 0] });
    expect(report.costs.total).toBe(careerLines(report) + upkeep);
    // Its team is gone as the year closes, though nobody has taken its seat yet.
    expect(first.log.career.entrants).toEqual([]);
    expect(first.state.map.units).toEqual([]);

    // The year after, a newcomer takes the seat: no team, and no block in a year with none.
    const second = playYear(first.state, {}, 1, TEAMS);
    expect(second.log.career.entrants).toEqual([RIVAL]);
    expect(company(second.state, RIVAL).out).toBeNull();
    expect(unitsOf(second.state.map, RIVAL)).toEqual([]);
    expect("units" in second.log.map).toBe(false);

    // Its first hire is Dev team 1.
    const third = opened(second.state, 1, TEAMS);
    const turn = endTurns(third, third.map.turnOrder.slice(0, third.map.turnOrder.indexOf(RIVAL)));
    const home = (officesOf(turn.map, RIVAL)[0] as Office).cityId;
    const hired = act(turn, RIVAL, hire(home), 1, TEAMS);
    expect(hired.map.units).toEqual([
      { kind: "devTeam", companyId: RIVAL, number: 1, tile: cityOf(hired.map, home).tile, hiredTurn: 3, movesLeft: 3 },
    ]);

    // The same on a config whose newcomers come one year after a seat empties: the newcomer takes the seat as the
    // year its company went out in closes.
    const quick: MapCareerConfig = { ...TEAMS, career: { ...TEAMS.career, replacement: { ...TEAMS.career.replacement, afterYears: 1 } } };
    const sunk = sinking(FAR, true, quick);
    const { state: after, log } = playYear(sunk, {}, 1, quick);
    expect(reportOf(log, RIVAL).out).toBe("bankrupt");
    expect(log.map.units?.upkeep).toEqual([0, unitUpkeep(sunk, quick), 0, 0]);
    expect(log.career.entrants).toEqual([RIVAL]);
    expect(company(after, RIVAL).out).toBeNull();
    expect(after.map.units).toEqual([]);
    // Its fog is a fresh one, from its own HQ alone: the tile the lost team stood on, far from every city, is not in
    // its view, nor has it been seen.
    const fog = after.map.fog[RIVAL] as Uint8Array;
    expect(officesOf(after.map, RIVAL)).toHaveLength(1);
    expect(fog).toEqual(freshFog(after.map, RIVAL, quick));
    expect(fog[FAR]).toBe(0);
    expect(fog.some((level) => level === 2)).toBe(true);
  });

  it("a company rescued keeps its teams", () => {
    const start = sinking(FAR, false);
    const upkeep = unitUpkeep(start, TEAMS);
    const { state: after, log } = playYear(start, {}, 1, TEAMS);
    const report = reportOf(log, RIVAL);
    expect(report.out).toBeNull();
    expect(company(after, RIVAL).out).toBeNull();
    expect(company(after, RIVAL).career?.rescue).toEqual({ turn: 1, reason: "bankrupt" });
    expect(unitsOf(after.map, RIVAL)).toEqual(unitsOf(start.map, RIVAL));
    expect(unitsOf(after.map, RIVAL)).toHaveLength(1);
    expect(log.map.units).toEqual({ work: [0, 0.5, 0, 0], upkeep: [0, upkeep, 0, 0], hired: [0, 0, 0, 0] });
    expect(report.costs.total).toBe(careerLines(report) + upkeep);

    // The upkeep alone can bring the rescue: a rival whose cash pays exactly its people for the year is safe with no
    // team, and with one it ends the year below $0, is rescued, and keeps the team.
    const salaries = company(teamMap(), RIVAL).headcount * rulesForTurn(TEAMS, 1).salary;
    const tight = withMapCompany(teamMap(), RIVAL, { cash: salaries });
    const safe = playYear(tight, {}, 1, TEAMS);
    expect(reportOf(safe.log, RIVAL).cash.end).toBeGreaterThanOrEqual(0);
    expect(company(safe.state, RIVAL).career?.rescue).toBeNull();
    const pressed = playYear(withTeams(tight, [{ companyId: RIVAL, number: 1, tile: FAR }]), {}, 1, TEAMS);
    expect(reportOf(pressed.log, RIVAL).out).toBeNull();
    expect(company(pressed.state, RIVAL).career?.rescue).toEqual({ turn: 1, reason: "bankrupt" });
    expect(unitsOf(pressed.state.map, RIVAL)).toHaveLength(1);
  });
});
