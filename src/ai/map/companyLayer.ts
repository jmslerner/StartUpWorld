// The company layer of a map bot (docs/map-career-rules.md, B14): the career's own planners set a company's settings,
// its raise, its listing and its poach. A computer seat asks `chooseCpuPlan` with its style, which weighs each plan by
// the map's projection, `projectYear` (ruling 23), and may poach only from a rival it shares a city with by the offices
// it can see (ruling 28); any other seat asks the baseline's `baselinePlan`.

import type { MapCareerConfig } from "../../config";
import { isCpuKind } from "../../engine/career";
import { refitAllocation } from "../../engine/formulas";
import type { Company, CompanyId, Plan } from "../../engine/types";
import { viewFor } from "../../engine/view";
import { offWork } from "../../map/money";
import { estimateMarket, projectYear } from "../../map/project";
import { sharedCities } from "../../map/reach";
import type { MapAction, MapCareerState, MapSettings } from "../../map/types";
import { mapViewFor } from "../../map/view";
import { baselinePlan } from "../baselineBot";
import { chooseCpuPlan } from "../cpu";

/**
 * The career's plan for the company, from what it may see as its move begins. A computer seat's planner projects each
 * candidate plan on the map, with the year's market estimated once for them all, and may poach from a rival only if
 * that rival has an office in a city where the company has one, among the offices in its sight.
 */
const planFor = (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig): Plan => {
  const { controller } = state.companies[companyId] as Company;
  const view = viewFor(state, companyId);
  if (!isCpuKind(controller)) return baselinePlan(view, config);
  const market = estimateMarket(state, companyId, config);
  const inSight = { ...state.map, offices: mapViewFor(state, companyId).offices };
  return chooseCpuPlan(view, controller, seed, config, {
    project: (plan) => projectYear(state, companyId, plan, config, market),
    mayPoach: (rival) => sharedCities(inSight, companyId, rival.id).length > 0,
  });
};

/**
 * The plan as map actions: its listing or its raise, if it asks for one (the planners never ask for both), its poach,
 * if it has a target, and the settings it would send. The settings carry the plan's split as planned;
 * `fittedSettings` fits it to the people left once the turn's orders are in.
 */
export const companyActions = (
  state: MapCareerState,
  companyId: CompanyId,
  seed: number,
  config: MapCareerConfig,
): { funding: MapAction | null; poach: MapAction | null; settings: MapSettings } => {
  const plan = planFor(state, companyId, seed, config);
  const funding: MapAction | null =
    plan.goPublic === true ? { kind: "goPublic" } : plan.raisePercent > 0 ? { kind: "raise", percent: plan.raisePercent } : null;
  const poach: MapAction | null = plan.poachTarget === null ? null : { kind: "poach", targetId: plan.poachTarget };
  const { allocation, marketing, price, layoffs, hireLimit } = plan;
  return { funding, poach, settings: { allocation, marketing, price, layoffs, hireLimit } };
};

/**
 * The settings action a bot sends last: the settings with their split refitted to the people who will work this year,
 * the head count less the layoffs and everyone off work (the person raising and `offices.staff` for each branch, those
 * opened this turn included).
 */
export const fittedSettings = (
  state: MapCareerState,
  companyId: CompanyId,
  settings: MapSettings,
  config: MapCareerConfig,
): MapAction => {
  const { headcount } = state.companies[companyId] as Company;
  const available = Math.max(0, headcount - settings.layoffs - offWork(state, companyId, config));
  return { kind: "settings", ...settings, allocation: refitAllocation(settings.allocation, available) };
};
