// The map career's milestones: the career's own (careerRecord.ts), with the buyer named on a rival that went out as
// bought. The career's log knows only that a company was acquired; the deal that bought it is in the map's log.

import type { MapCareerState, MapYearLog } from "../map";
import { milestonesOf } from "./careerRecord";
import type { Milestone } from "./careerRecord";
import { PLAYER_ID } from "./player";

/**
 * `milestonesOf` for a year of the map career: every milestone is the career's own, but a `rivalOut` whose reason is
 * "acquired" also says who bought the company: "you" when the deal's buyer is the player, else the buyer's name as the
 * board held it before the year closed. The deal is the entry of the log's `buyouts` that names the seat as its target,
 * and a deal the buyer did not live to take (it went out itself) still names it.
 */
export const mapMilestonesOf = (before: MapCareerState, log: MapYearLog, after: MapCareerState): Milestone[] => {
  const milestones = milestonesOf(before, log.career, after);
  const deals = log.map.buyouts;
  if (deals === undefined) return milestones;
  return milestones.map((milestone) => {
    if (milestone.kind !== "rivalOut" || milestone.reason !== "acquired") return milestone;
    const deal = deals.find((each) => each.targetId === milestone.seat);
    if (deal === undefined) return milestone;
    const buyer = deal.buyerId === PLAYER_ID ? "you" : before.companies[deal.buyerId]?.name;
    return buyer === undefined ? milestone : { ...milestone, buyer };
  });
};
