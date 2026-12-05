// Map pilots (docs/map-career-rules.md, rulings 29 and 38): the baseline bot in the player's seat with one habit
// changed, to look for loopholes in the map's rules and to measure what one kind of play is worth. On the map a pilot
// is a whole turn, because what it changes is its orders or how it keeps its dev teams. Each is `botTurn` with its own
// order and its own policy for its teams, so it plays the baseline's plan (its funding and its settings), the
// baseline's orders where its own habit has nothing to do, and the baseline's teams unless its habit is the teams.

import { expandChoice, scoutChoice } from "../ai/map/mapLayer";
import { botTurn } from "../ai/map/takeTurn";
import type { MapTurn } from "../ai/map/takeTurn";
import { unitPolicyOf } from "../ai/map/unitLayer";
import type { UnitPolicy } from "../ai/map/unitLayer";
import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { isCpuKind } from "../engine/career";
import type { Company, CompanyId } from "../engine/types";
import { actionBlocker } from "../map/actions";
import { officesOf } from "../map/reach";
import type { MapAction, MapCareerState } from "../map/types";
import { mapViewFor } from "../map/view";

/** A player's whole turn: the state after its endTurn, and every action it took. Throws for a computer seat. */
export type MapPilot = (state: MapCareerState, companyId: CompanyId, seed: number, config?: MapCareerConfig) => MapTurn;

/** The names the report gives the pilots. The script and the tests both take them from here. */
export const MAP_PILOT_NAMES: {
  readonly neverExpands: "Never expands";
  readonly alwaysExpands: "Expands whenever it can";
  readonly campaigner: "Campaigns with every order";
  readonly poacher: "Poaches every year";
  readonly neverHires: "Never hires dev teams";
  readonly alwaysHires: "Hires dev teams whenever it can";
  readonly buyer: "Buys out whenever it can";
} = {
  neverExpands: "Never expands",
  alwaysExpands: "Expands whenever it can",
  campaigner: "Campaigns with every order",
  poacher: "Poaches every year",
  neverHires: "Never hires dev teams",
  alwaysHires: "Hires dev teams whenever it can",
  buyer: "Buys out whenever it can",
};

/**
 * A pilot: the baseline's turn with the orders `orderOf` gives, which is null once it has nothing left to do, and
 * with its dev teams kept as `policyOf` says: as the baseline keeps them, unless told otherwise.
 */
const pilotOf =
  (
    orderOf: (now: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig) => MapAction | null,
    policyOf: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => UnitPolicy = unitPolicyOf,
  ): MapPilot =>
  (state, companyId, seed, config = MAP_CAREER) => {
    if (isCpuKind((state.companies[companyId] as Company).controller)) throw new Error("A pilot plays a player's seat.");
    return botTurn(state, companyId, seed, config, (now) => orderOf(now, companyId, seed, config), policyOf(state, companyId, config));
  };

/** The baseline's orders: an office when one scores, else a scout. */
const baselineOrder = (now: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig): MapAction | null =>
  expandChoice(now, companyId, seed, config) ?? scoutChoice(now, companyId, config);

/**
 * Never expands: no office and no scout: its only orders are its dev teams' hires. The baseline's plan and its dev
 * teams, and nothing else.
 */
export const neverExpandsPilot: MapPilot = pilotOf(() => null);

/**
 * Expands whenever it can: the baseline's expansion with no runway or team asked for (the rules still refuse an office
 * that nobody could staff or pay for), else its scout.
 */
export const alwaysExpandsPilot: MapPilot = pilotOf((now, companyId, seed, config) => {
  const relaxed: MapCareerConfig = { ...config, map: { ...config.map, baseline: { ...config.map.baseline, minRunway: 0, minWorkers: 0 } } };
  return expandChoice(now, companyId, seed, relaxed) ?? scoutChoice(now, companyId, config);
});

/** Campaigns with every order: a campaign in each city where it has an office, lowest id first, then the baseline's orders. */
export const campaignPilot: MapPilot = pilotOf((now, companyId, seed, config) => {
  const cities = officesOf(now.map, companyId)
    .map((office) => office.cityId)
    .sort((a, b) => a - b);
  for (const cityId of cities) {
    const campaign: MapAction = { kind: "campaign", cityId };
    if (actionBlocker(now, companyId, campaign, config) === null) return campaign;
  }
  return baselineOrder(now, companyId, seed, config);
});

/**
 * Poaches every year: the rival with the most users among those the rules let it poach (ties: higher quality, lower
 * seat), then the baseline's orders. Once it has poached the rules allow no second, so the baseline's orders follow.
 */
export const poachPilot: MapPilot = pilotOf((now, companyId, seed, config) => {
  const targets = mapViewFor(now, companyId)
    .career.rivals.filter((rival) => actionBlocker(now, companyId, { kind: "poach", targetId: rival.id }, config) === null)
    .sort((a, b) => b.users - a.users || b.quality - a.quality || a.id - b.id);
  const target = targets[0];
  return target === undefined ? baselineOrder(now, companyId, seed, config) : { kind: "poach", targetId: target.id };
});

/** Never hires dev teams: the baseline's orders, and the baseline's policy for its teams with none to keep. */
export const neverHiresPilot: MapPilot = pilotOf(baselineOrder, (state, companyId, config) => ({ ...unitPolicyOf(state, companyId, config), most: 0 }));

/**
 * Hires dev teams whenever it can: the baseline's orders, with as many teams as the rules' cap allows, no runway asked
 * of a hire and no team ever disbanded (the rules still refuse a hire it cannot pay for).
 */
export const alwaysHiresPilot: MapPilot = pilotOf(baselineOrder, (_state, _companyId, config) => ({ most: config.map.units.cap.max, runway: null, disbandBelow: null }));

/**
 * Buys out whenever it can (ruling 50): a bid for the rival with the most users among those the rules let it bid for
 * (ties: higher quality, lower seat), with no runway asked; once it has bid the rules allow no second, so the
 * baseline's orders follow. Played only in a run where `buyout.perYear` is above 0: with the switch off the rules let
 * no bid be made, and it plays the baseline's turn.
 */
export const buyPilot: MapPilot = pilotOf((now, companyId, seed, config) => {
  const targets = mapViewFor(now, companyId)
    .career.rivals.filter((rival) => actionBlocker(now, companyId, { kind: "buyout", targetId: rival.id }, config) === null)
    .sort((a, b) => b.users - a.users || b.quality - a.quality || a.id - b.id);
  const target = targets[0];
  return target === undefined ? baselineOrder(now, companyId, seed, config) : { kind: "buyout", targetId: target.id };
});
