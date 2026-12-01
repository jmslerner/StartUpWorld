// A map bot's whole turn (docs/map-career-rules.md, B14): the company layer asks the career's planner once, on the
// state as the move begins; the plan's raise or listing goes first, if the rules allow it; then the map layer's
// orders, one at a time until it has none; then the settings, their split fitted to the people left; then endTurn.
// Every action goes through `applyAction`, so a bot plays by the player's rules.

import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { isCpuKind } from "../../engine/career";
import type { Company, CompanyId } from "../../engine/types";
import { actionBlocker, applyAction } from "../../map/actions";
import type { MapAction, MapCareerState, MapEvent } from "../../map/types";
import { companyActions, fittedSettings } from "./companyLayer";
import { expandChoice, scoutChoice } from "./mapLayer";

/** A bot's turn: the state after its endTurn, and every action it took with their events, in order. */
export interface MapTurn {
  readonly state: MapCareerState;
  readonly actions: readonly MapAction[];
  readonly events: readonly MapEvent[];
}

const playTurn = (
  state: MapCareerState,
  companyId: CompanyId,
  seed: number,
  config: MapCareerConfig,
  nextOrder: (now: MapCareerState) => MapAction | null,
): MapTurn => {
  const { funding, settings } = companyActions(state, companyId, seed, config);
  let now = state;
  const actions: MapAction[] = [];
  const events: MapEvent[] = [];
  const take = (action: MapAction): void => {
    const step = applyAction(now, companyId, action, seed, config);
    now = step.state;
    actions.push(action);
    events.push(...step.events);
  };

  if (funding !== null && actionBlocker(now, companyId, funding, config) === null) take(funding);
  for (let order = nextOrder(now); order !== null; order = nextOrder(now)) take(order);
  take(fittedSettings(now, companyId, settings, config));
  take({ kind: "endTurn" });
  return { state: now, actions, events };
};

const controllerOf = (state: MapCareerState, companyId: CompanyId): Company["controller"] =>
  (state.companies[companyId] as Company).controller;

/** A computer seat's whole turn. In Phase 1 its orders are offices only. Throws for a seat that is not a computer's. */
export const takeRivalTurn = (
  state: MapCareerState,
  companyId: CompanyId,
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
): MapTurn => {
  if (!isCpuKind(controllerOf(state, companyId))) throw new Error("takeRivalTurn plays a computer seat.");
  return playTurn(state, companyId, seed, config, (now) => expandChoice(now, companyId, seed, config));
};

/** The baseline's whole turn in a player's seat: an office when one scores, else a scout. Throws for a computer seat. */
export const takeBaselineTurn: typeof takeRivalTurn = (state, companyId, seed, config = MAP_CAREER) => {
  if (isCpuKind(controllerOf(state, companyId))) throw new Error("takeBaselineTurn plays a player's seat.");
  return playTurn(state, companyId, seed, config, (now) => expandChoice(now, companyId, seed, config) ?? scoutChoice(now, companyId, config));
};
