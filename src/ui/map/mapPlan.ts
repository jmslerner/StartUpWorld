/** The plan panel's view on the map: the career's, read from the people who work this year and the map's projection. */
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import type { Plan } from "../../engine/types";
import { projectYear } from "../../map";
import type { MapCareerState } from "../../map";
import { workingCompany } from "../../state/mapDraft";
import { PLAYER_ID } from "../../state/player";
import { planningView } from "../viewModel";
import type { PlanningView } from "../viewModel";

export const mapPlanningView = (state: MapCareerState, draft: Plan, config: MapCareerConfig = MAP_CAREER): PlanningView => {
  const working: MapCareerState = {
    ...state,
    companies: state.companies.map((company) => (company.id === PLAYER_ID ? workingCompany(state, config) : company)),
  };
  return planningView(working, draft, config, projectYear(state, PLAYER_ID, draft, config));
};
