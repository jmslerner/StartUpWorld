// Money on the map (docs/map-career-rules.md, B6, B7 and B10): what an office and a campaign cost, a branch's rent,
// compute, the funding climate a company is valued at, the year's order budget and the people off work. Every amount
// is whole dollars (ruling 11), at the salary and prices of the state's year.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { eraIndexOf, rulesForTurn, yearOf } from "../engine/career";
import type { CompanyId } from "../engine/types";
import { bonusFactor, branchesOf, cityOf } from "./reach";
import type { MapCareerState, MapState, YearBook } from "./types";

/**
 * People off work this year: one for each branch open, one for each branch closed this year (ruling 5), and one in a
 * year the company raised.
 */
export const offWork = (state: MapCareerState, companyId: CompanyId): number => {
  const book = state.map.books[companyId] as YearBook;
  return branchesOf(state.map, companyId).length + book.closedBranches + (book.raise === null ? 0 : 1);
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

/** The funding climate a company is valued at: the state's, × the valuation bonus of a finance hub office (ruling 3). */
export const climateFor = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number =>
  state.climate.multiplier * bonusFactor(state.map, companyId, "valuation", config);

/** The orders a company has for a year: `orders.base` plus `orders.perBranch` for each branch, at most `orders.max`. */
export const orderBudget = (map: MapState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number => {
  const { base, perBranch, max } = config.map.orders;
  return Math.min(max, base + perBranch * branchesOf(map, companyId).length);
};
