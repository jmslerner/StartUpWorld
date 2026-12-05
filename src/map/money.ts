// Money on the map (docs/map-career-rules.md, B6, B7 and B10): what an office and a campaign cost, a branch's rent,
// compute, the funding climate a company is valued at, the year's order budget, the people off work and the year's
// new users on the whole map. Every amount is whole dollars (ruling 11), at the salary and prices of the state's year.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { eraIndexOf, marketTurn, rulesForTurn, yearOf } from "../engine/career";
import { newUsersForTurn } from "../engine/formulas";
import type { Company, CompanyId } from "../engine/types";
import { bonusFactor, branchesOf, cityOf } from "./reach";
import type { MapCareerState, MapState, YearBook } from "./types";
import { unitsOf, unitUpkeep } from "./units";

/**
 * People off work this year: `offices.staff` for each branch open and for each branch closed this year (ruling 5),
 * and one in a year the company raised.
 */
export const offWork = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): number => {
  const book = state.map.books[companyId] as YearBook;
  const branches = branchesOf(state.map, companyId).length + book.closedBranches;
  return branches * config.map.offices.staff + (book.raise === null ? 0 : 1);
};

/**
 * The year's new users on the whole map (ruling 11): the career's new users for the year, rounded as the career
 * rounds them, then × `market.newUsersScale` and rounded again.
 */
export const yearNewUsers = (state: MapCareerState, config: MapCareerConfig): number => {
  const rules = rulesForTurn(config, state.turn);
  const multiplier = state.modifiers.newUsers * (state.wave?.multiplier ?? 1);
  return Math.round(newUsersForTurn(marketTurn(config, state.turn), multiplier, rules) * config.map.market.newUsersScale);
};

/** A new branch's cost: `offices.openSalaryYears` of the salary, growing by `offices.openGrowth` for each branch open. */
export const openingCost = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number => {
  const { openSalaryYears, openGrowth } = config.map.offices;
  const branches = branchesOf(state.map, companyId).length;
  return Math.round(openSalaryYears * rulesForTurn(config, state.turn).salary * (1 + openGrowth * branches));
};

/** A campaign's cost: `campaign.salaryYears` of the salary. */
export const campaignCost = (state: MapCareerState, config: MapCareerConfig = MAP_CAREER): number =>
  Math.round(config.map.campaign.salaryYears * rulesForTurn(config, state.turn).salary);

/** A year's rent for a branch in the city: `offices.rentSalaryYears` of the salary × the city type's rent factor. */
export const branchRent = (state: MapCareerState, cityId: number, config: MapCareerConfig = MAP_CAREER): number => {
  const { rentFactor } = config.map.cityTypes[cityOf(state.map, cityId).type];
  return Math.round(config.map.offices.rentSalaryYears * rulesForTurn(config, state.turn).salary * rentFactor);
};

/** A company's rent for the year: every branch's; the HQ pays none. */
export const rentOf = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number =>
  branchesOf(state.map, companyId).reduce((sum, office) => sum + branchRent(state, office.cityId, config), 0);

/**
 * Compute for the year, from `compute.firstYear` on: the users × the year's standard price × the era's share, × the
 * compute bonus of a power town office. 0 before then, and in an era with no share.
 */
export const computeOf = (
  state: MapCareerState,
  companyId: CompanyId,
  users: number,
  config: MapCareerConfig = MAP_CAREER,
): number => {
  const { career } = config;
  if (yearOf(state.turn, career) < config.map.compute.firstYear) return 0;
  const era = career.eras[eraIndexOf(state.turn, career)];
  const share = config.map.compute.shareByEra[era.id] ?? 0;
  const price = rulesForTurn(config, state.turn).priceTiers.standard.price;
  return Math.round(users * price * share * bonusFactor(state.map, companyId, "compute", config));
};

/**
 * The funding climate a company is valued at: the state's, × the valuation bonus of a finance hub office that was open
 * as the year opened (ruling 3). An office in a city the company has an `openOffice` order for in this year's book
 * counts from next year; offices from the game's start and a newcomer's HQ count at once.
 */
export const climateFor = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number => {
  const ordered = new Set<number>();
  for (const action of (state.map.books[companyId] as YearBook).actions) if (action.kind === "openOffice") ordered.add(action.cityId);
  const offices = state.map.offices.filter((office) => office.companyId !== companyId || !ordered.has(office.cityId));
  return state.climate.multiplier * bonusFactor({ ...state.map, offices }, companyId, "valuation", config);
};

/** The orders a company has for a year: `orders.base` plus `orders.perBranch` for each branch, at most `orders.max`. */
export const orderBudget = (map: MapState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number => {
  const { base, perBranch, max } = config.map.orders;
  return Math.min(max, base + perBranch * branchesOf(map, companyId).length);
};

/**
 * Years of runway after an order (ruling 24): the cash left after its cost, over last year's costs less last year's
 * revenue (the payroll and no revenue before a first year), plus the rent of every branch the company opened this year,
 * the rent the order adds, and the upkeep of every dev team it hired this year (ruling 37). The upkeep of a team from
 * an earlier year is in last year's costs already, and is not counted again. null, no limit, when that burn is 0 or
 * less. The bots read it for what an order leaves them, and a buyout's rules for who is short of cash.
 */
export const runwayAfter = (state: MapCareerState, companyId: CompanyId, cost: number, rent: number, config: MapCareerConfig): number | null => {
  const self = state.companies[companyId] as Company;
  const payroll = self.headcount * rulesForTurn(config, state.turn).salary;
  const openedNow = branchesOf(state.map, companyId)
    .filter((office) => office.openedTurn === state.turn)
    .reduce((sum, office) => sum + branchRent(state, office.cityId, config), 0);
  const hiredNow = unitsOf(state.map, companyId).filter((unit) => unit.hiredTurn === state.turn).length * unitUpkeep(state, config);
  const burn = (self.lastCosts ?? payroll) - (self.lastRevenue ?? 0) + openedNow + rent + hiredNow;
  return burn > 0 ? (self.cash - cost) / burn : null;
};
