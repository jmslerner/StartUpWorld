// The plan the player edits for the map's year. The map takes people off work before the year is played (a branch's
// staff, and the person who raises), so the plan splits the people who work, not the whole head count.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { refitAllocation } from "../engine/formulas";
import { defaultPlan } from "../engine/plan";
import type { Company, Plan } from "../engine/types";
import { offWork } from "../map";
import type { MapAction, MapCareerState } from "../map";
import { PLAYER_ID } from "./player";

/** The player as the plan sees it this year: its head count less the people off work (offWork). */
export const workingCompany = (state: MapCareerState, config: MapCareerConfig = MAP_CAREER): Company => {
  const company = state.companies[PLAYER_ID] as Company;
  return { ...company, headcount: company.headcount - offWork(state, PLAYER_ID, config) };
};

/** Last year's split refitted to the people who work, with last year's marketing, price and hire limit. */
export const draftFor = (state: MapCareerState, config: MapCareerConfig = MAP_CAREER): Plan => defaultPlan(workingCompany(state, config));

/** The draft with its split refitted to the people left to work once the layoffs it asks for are made. */
export const refitDraft = (draft: Plan, state: MapCareerState, config: MapCareerConfig = MAP_CAREER): Plan => ({
  ...draft,
  allocation: refitAllocation(draft.allocation, workingCompany(state, config).headcount - draft.layoffs),
});

/** The draft's five settings as the order the rules take. */
export const settingsOf = (draft: Plan): Extract<MapAction, { readonly kind: "settings" }> => ({
  kind: "settings",
  allocation: draft.allocation,
  marketing: draft.marketing,
  price: draft.price,
  layoffs: draft.layoffs,
  hireLimit: draft.hireLimit,
});
