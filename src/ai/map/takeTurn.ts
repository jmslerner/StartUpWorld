// A map bot's whole turn (docs/map-career-rules.md, B14 and rulings 25, 37 and 44): the company layer asks the career's
// planner once, on the state as the move begins; the plan's raise or listing goes first, if the rules allow it; then,
// for a computer seat, the plan's poach, if the rules allow it and it leaves the style's runway (ruling 28); then the
// unit layer's step for its dev teams: its disbands, its hires, and a walk for each team, all weighing the ground
// from one estimate of the market made before the step; then the map layer's orders, one at a time until it has none;
// then the settings, their split fitted to the people left; then endTurn. Every action goes through `applyAction`, so
// a bot plays by the player's rules. A company that has agreed to be bought does none of it: its turn is endTurn alone.

import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { isCpuKind, rulesForTurn } from "../../engine/career";
import type { Company, CompanyId } from "../../engine/types";
import { actionBlocker, applyAction } from "../../map/actions";
import { buyerOf } from "../../map/buyout";
import type { MapAction, MapCareerState, MapEvent } from "../../map/types";
import { unitsOf } from "../../map/units";
import { companyActions, fittedSettings } from "./companyLayer";
import { expandChoice, leavesRunway, orderRunway, rivalOrder, scoutChoice } from "./mapLayer";
import { disbandChoice, groundMarket, hireChoice, unitPolicyOf, walkChoice } from "./unitLayer";
import type { UnitPolicy } from "./unitLayer";

/** A bot's turn: the state after its endTurn, and every action it took with their events, in order. */
export interface MapTurn {
  readonly state: MapCareerState;
  readonly actions: readonly MapAction[];
  readonly events: readonly MapEvent[];
}

const controllerOf = (state: MapCareerState, companyId: CompanyId): Company["controller"] =>
  (state.companies[companyId] as Company).controller;

/**
 * A bot's whole turn with the orders `nextOrder` gives: funding, the plan's poach for a computer seat, the unit step,
 * orders, settings, endTurn. The unit step keeps dev teams by `units`: the seat's own policy unless one is given.
 */
export const botTurn = (
  state: MapCareerState,
  companyId: CompanyId,
  seed: number,
  config: MapCareerConfig,
  nextOrder: (now: MapCareerState) => MapAction | null,
  units: UnitPolicy = unitPolicyOf(state, companyId, config),
): MapTurn => {
  // A company that has agreed to be bought gives no more orders this year (ruling 47): its turn is endTurn alone, with no
  // plan asked, no funding, no unit step, no order and no settings (it keeps last year's). Its year still plays.
  if (buyerOf(state.map, companyId) !== null) {
    const ended = applyAction(state, companyId, { kind: "endTurn" }, seed, config);
    return { state: ended.state, actions: [{ kind: "endTurn" }], events: ended.events };
  }
  const { funding, poach, settings } = companyActions(state, companyId, seed, config);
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
  const controller = controllerOf(now, companyId);
  if (poach !== null && isCpuKind(controller) && actionBlocker(now, companyId, poach, config) === null) {
    const runway = orderRunway(now, companyId, rulesForTurn(config, now.turn).poach.cost, 0, config);
    if (leavesRunway(runway, config.map.cpu.personalities[controller].minRunway)) take(poach);
  }
  // The unit step (ruling 37): every disband, then every hire, then a walk for each team it then holds, by number. The
  // market is estimated once (ruling 44), on the board as the step begins: a disband, a hire and a walk change none of
  // what the estimate reads, and an estimate for each choice would cost the simulator a third more time.
  const ground = groundMarket(now, companyId, config);
  for (let gone = disbandChoice(now, companyId, units, config); gone !== null; gone = disbandChoice(now, companyId, units, config)) take(gone);
  for (let hire = hireChoice(now, companyId, units, config, ground); hire !== null; hire = hireChoice(now, companyId, units, config, ground)) take(hire);
  for (const { number } of unitsOf(now.map, companyId)) {
    const walk = walkChoice(now, companyId, number, config, ground);
    if (walk !== null) take(walk);
  }
  for (let order = nextOrder(now); order !== null; order = nextOrder(now)) take(order);
  take(fittedSettings(now, companyId, settings, config));
  take({ kind: "endTurn" });
  return { state: now, actions, events };
};

/** A computer seat's whole turn: its orders are the best the map layer scores above 0, one at a time. Throws for a seat that is not a computer's. */
export const takeRivalTurn = (
  state: MapCareerState,
  companyId: CompanyId,
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
): MapTurn => {
  if (!isCpuKind(controllerOf(state, companyId))) throw new Error("takeRivalTurn plays a computer seat.");
  return botTurn(state, companyId, seed, config, (now) => rivalOrder(now, companyId, seed, config));
};

/** The baseline's whole turn in a player's seat: an office when one scores, else a scout. Throws for a computer seat. */
export const takeBaselineTurn: typeof takeRivalTurn = (state, companyId, seed, config = MAP_CAREER) => {
  if (isCpuKind(controllerOf(state, companyId))) throw new Error("takeBaselineTurn plays a player's seat.");
  return botTurn(state, companyId, seed, config, (now) => expandChoice(now, companyId, seed, config) ?? scoutChoice(now, companyId, config));
};
