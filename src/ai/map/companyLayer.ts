// The company layer of a map bot (docs/map-career-rules.md, B14): the career's own planners set a company's settings,
// its raise and its listing. A computer seat asks `chooseCpuPlan` with its style, which weighs each plan by the map's
// projection, `projectYear` (ruling 23); any other seat asks the baseline's `baselinePlan`. Phase 1 does not use the
// plan's poach target.

import type { MapCareerConfig } from "../../config";
import { isCpuKind } from "../../engine/career";
import { refitAllocation } from "../../engine/formulas";
import type { Company, CompanyId, Plan } from "../../engine/types";
import { viewFor } from "../../engine/view";
import { offWork } from "../../map/money";
import { estimateMarket, projectYear } from "../../map/project";
import type { MapAction, MapCareerState, MapSettings } from "../../map/types";
import { baselinePlan } from "../baselineBot";
import { chooseCpuPlan } from "../cpu";

/**
 * The career's plan for the company, from what it may see as its move begins. A computer seat's planner projects each
 * candidate plan on the map, with the year's market estimated once for them all.
 */
const planFor = (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig): Plan => {
  const { controller } = state.companies[companyId] as Company;
  const view = viewFor(state, companyId);
  if (!isCpuKind(controller)) return baselinePlan(view, config);
  const market = estimateMarket(state, companyId, config);
  return chooseCpuPlan(view, controller, seed, config, { project: (plan) => projectYear(state, companyId, plan, config, market) });
};

/**
 * The plan as map actions: its listing or its raise, if it asks for one (the planners never ask for both), and the
 * settings it would send. The settings carry the plan's split as planned; `fittedSettings` fits it to the people left
 * once the turn's orders are in.
 */
export const companyActions = (
  state: MapCareerState,
  companyId: CompanyId,
  seed: number,
  config: MapCareerConfig,
): { funding: MapAction | null; settings: MapSettings } => {
  const plan = planFor(state, companyId, seed, config);
  const funding: MapAction | null =
    plan.goPublic === true ? { kind: "goPublic" } : plan.raisePercent > 0 ? { kind: "raise", percent: plan.raisePercent } : null;
  const { allocation, marketing, price, layoffs, hireLimit } = plan;
  return { funding, settings: { allocation, marketing, price, layoffs, hireLimit } };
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
