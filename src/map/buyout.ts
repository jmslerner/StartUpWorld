// A buyout's numbers (docs/map-career-rules.md, B11 and rulings 45 to 52): who is weak enough to be bought, what a
// company costs, how likely its board is to agree, and the year's bids and deals as the books hold them. Everything
// here is pure: it reads a state and changes nothing. The order that makes a bid is actions.ts's, and the merger is
// year.ts's; this module is the arithmetic they share with the screens and the bots.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { rulesForTurn } from "../engine/career";
import { clamp, round6 } from "../engine/formulas";
import type { Company, CompanyId } from "../engine/types";
import { runwayAfter } from "./money";
import type { BuyoutDeal, BuyoutReason, MapCareerState, MapState, YearBook } from "./types";

/** Why a company is weak enough to be bought: worth little beside the buyer, short of cash, or already rescued once. */
export type Weakness = "valuation" | "runway" | "rescued";

/** Whether a company's runway, with no order, is under `buyout.weakRunway` years. A company that burns nothing has none. */
const shortOfCash = (state: MapCareerState, targetId: CompanyId, config: MapCareerConfig): boolean => {
  const runway = runwayAfter(state, targetId, 0, 0, config);
  return runway !== null && runway < config.map.buyout.weakRunway;
};

/** Whether the company has had its one rescue. */
const wasRescued = (company: Company): boolean => (company.career?.rescue ?? null) !== null;

/**
 * What makes the target weak for the buyer, in this order, each only when it holds: its closing valuation last year is
 * at most `buyout.weakRatio` times the buyer's, and the buyer's is above 0 (a buyer worth nothing weakens nobody);
 * its runway with no order is under `buyout.weakRunway` years; it has been rescued.
 */
export const weakenedBy = (
  state: MapCareerState,
  buyerId: CompanyId,
  targetId: CompanyId,
  config: MapCareerConfig = MAP_CAREER,
): readonly Weakness[] => {
  const { weakRatio } = config.map.buyout;
  const { lastValuation } = state.map;
  const buyer = lastValuation[buyerId] ?? 0;
  const reasons: Weakness[] = [];
  if (buyer > 0 && (lastValuation[targetId] ?? 0) <= weakRatio * buyer) reasons.push("valuation");
  if (shortOfCash(state, targetId, config)) reasons.push("runway");
  if (wasRescued(state.companies[targetId] as Company)) reasons.push("rescued");
  return reasons;
};

/**
 * The price, in whole dollars: the target's closing valuation last year times `buyout.premium`, and never less than
 * `buyout.floorSalaryYears` years of its payroll, its head count times the year's salary. The floor is there because
 * a company that has not launched has no users, so by the career's valuation it is worth $0.
 */
export const buyoutPrice = (state: MapCareerState, targetId: CompanyId, config: MapCareerConfig = MAP_CAREER): number => {
  const { premium, floorSalaryYears } = config.map.buyout;
  const target = state.companies[targetId] as Company;
  const valuation = Math.round((state.map.lastValuation[targetId] ?? 0) * premium);
  const payroll = Math.round(floorSalaryYears * target.headcount * rulesForTurn(config, state.turn).salary);
  return Math.max(valuation, payroll);
};

/**
 * The chance that the target's board agrees, and why: `buyout.base` plus the change of each reason that holds, in this
 * order, held between `buyout.min` and `buyout.max` and rounded to six places. Short of cash (its runway under
 * `buyout.weakRunway`); rescued; the buyer's hype above the target's; a Bootstrapper's founder holding out, unless it
 * is short of cash; listed on the exchange.
 */
export const buyoutOdds = (
  state: MapCareerState,
  buyerId: CompanyId,
  targetId: CompanyId,
  config: MapCareerConfig = MAP_CAREER,
): { readonly chance: number; readonly reasons: readonly { readonly reason: BuyoutReason; readonly change: number }[] } => {
  const { base, min, max, reasons: changes } = config.map.buyout;
  const buyer = state.companies[buyerId] as Company;
  const target = state.companies[targetId] as Company;
  const short = shortOfCash(state, targetId, config);
  const holds: BuyoutReason[] = [];
  if (short) holds.push("runway");
  if (wasRescued(target)) holds.push("rescued");
  if (buyer.hype > target.hype) holds.push("hype");
  if (target.controller === "bootstrapper" && !short) holds.push("bootstrapper");
  if ((target.career?.listed ?? null) !== null) holds.push("public");
  const reasons = holds.map((reason) => ({ reason, change: changes[reason] }));
  return { chance: round6(clamp(base + reasons.reduce((sum, each) => sum + each.change, 0), min, max)), reasons };
};

/** The events of one kind in a company's book this year, in the order written. */
const eventsOf = (map: MapState, companyId: CompanyId, kind: string): YearBook["events"] =>
  (map.books[companyId] as YearBook).events.filter((event) => event.kind === kind);

/** The bids a company has made this year, won or lost (read from its book: no key is added to the year book). */
export const bidsMade = (map: MapState, companyId: CompanyId): number =>
  eventsOf(map, companyId, "buyoutWon").length + eventsOf(map, companyId, "buyoutLost").length;

/**
 * The year's deals as the books hold them, in the order accepted: each mover's `buyoutWon` events, the movers in the
 * year's turn order and each book's events in the order they were written. A bid that lost is no deal.
 */
export const pendingBuyouts = (map: MapState): readonly BuyoutDeal[] =>
  map.turnOrder.flatMap((buyerId) =>
    eventsOf(map, buyerId, "buyoutWon").map((event) => ({ buyerId, targetId: event.targetId as CompanyId, price: event.price as number })),
  );

/** The buyer of the first deal that names the target, or null for a company nobody has agreed to sell to. */
export const buyerOf = (map: MapState, targetId: CompanyId): CompanyId | null =>
  pendingBuyouts(map).find((deal) => deal.targetId === targetId)?.buyerId ?? null;
