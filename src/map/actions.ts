// The actions of a turn (docs/map-career-rules.md, B2, B7 and B20): why one is blocked, and what it does at once. A
// poach rolls from a stream keyed by the seed, the year and the company (ruling 21), so the same poach always rolls the
// same, whatever the company did before it. An action is written into its mover's year book with its events; the
// year's end (endYear) reads the book.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { isCpuKind, listingBlocker, listingEffects, listingOf, peopleCap, rulesForTurn } from "../engine/career";
import { poachChance, poachFloor, raiseAmount, round6, valuationOf } from "../engine/formulas";
import { raiseBlocker } from "../engine/plan";
import { nextFloat01, STREAM, streamSeed } from "../engine/rng";
import type { Company, CompanyId } from "../engine/types";
import { bidsMade, buyerOf, buyoutOdds, buyoutPrice, weakenedBy } from "./buyout";
import { citySeen, refreshView, scoutBlocker, scouted } from "./fog";
import { campaignCost, climateFor, offWork, openingCost } from "./money";
import { branchesOf, citiesInRange, cityOf, officesOf, sharedCities } from "./reach";
import type { MapAction, MapCareerState, MapEvent, MapState, MapStep, MapUnit, TileIndex, YearBook } from "./types";
import { nextUnitNumber, unitCap, unitOf, unitPrice, unitsOf, walkCost } from "./units";

/**
 * The seed of a company's action in a year: its own stream, then the action's index among the company's that year
 * (B2). Kept for the rolls later phases add; the poach no longer uses it, since a free settings action before a poach
 * would change its index (ruling 21).
 */
export const actionSeed = (seed: number, turn: number, companyId: CompanyId, actionIndex: number): number =>
  streamSeed(streamSeed(seed, turn, STREAM.mapAction, companyId), actionIndex, STREAM.mapAction);

/** The actions that take one of the year's orders. */
type Order = Extract<MapAction, { readonly kind: "scout" | "openOffice" | "campaign" | "poach" | "hireUnit" | "buyout" }>;
const ORDER_KINDS: readonly MapAction["kind"][] = ["scout", "openOffice", "campaign", "poach", "hireUnit", "buyout"];

const dollars = (n: number): string => `$${n.toLocaleString("en-US")}`;

/** Whether the city exists and the company has seen it. */
const seenCity = (map: MapState, companyId: CompanyId, cityId: number): boolean =>
  map.cities[cityId] !== undefined && citySeen(map, companyId, cityId);

const hasOfficeIn = (map: MapState, companyId: CompanyId, cityId: number): boolean =>
  officesOf(map, companyId).some((office) => office.cityId === cityId);

const raiseReason = (company: Company, percent: number, turn: number, config: MapCareerConfig): string | null => {
  const rules = rulesForTurn(config, turn);
  if (!rules.raise.options.includes(percent)) return `A raise of ${percent}% is not on offer.`;
  switch (raiseBlocker(company, turn, rules)) {
    case "public":
      return "A public company cannot raise privately.";
    case "users":
      return `A raise needs ${rules.raise.minUsers.toLocaleString("en-US")} users.`;
    case "cooldown":
      return "The last raise was too recent.";
    case null:
      return null;
  }
};

const listingReason = (state: MapCareerState, company: Company, config: MapCareerConfig): string | null => {
  if ((state.map.books[company.id] as YearBook).raise !== null) return "A company cannot go public in the year it raised.";
  const rules = rulesForTurn(config, state.turn);
  switch (listingBlocker(company, state.turn, rules)) {
    case "listed":
      return "The company is already public.";
    case "users":
      return `Going public takes a year that closes with ${rules.ipo.users.toLocaleString("en-US")} users and a profit.`;
    case "profit":
      return "No year has yet closed at the bar with a profit.";
    case "unavailable":
      // Every company in a map career has a career: this is never reached in a game.
      return "Only a company in a career can go public.";
    case null:
      return null;
  }
};

const closeReason = (map: MapState, companyId: CompanyId, cityId: number): string | null => {
  if (!seenCity(map, companyId, cityId)) return "That city has not been seen.";
  const office = officesOf(map, companyId).find((own) => own.cityId === cityId);
  if (office === undefined) return "The company has no office there.";
  return office.hq ? "The headquarters cannot close." : null;
};

/**
 * Why a team cannot walk to a tile (ruling 32). A tile the company has not seen is refused as not seen before its
 * ground is looked at, so the reason never tells what the fog hides.
 */
const walkReason = (
  map: MapState,
  companyId: CompanyId,
  number: number,
  tile: TileIndex,
  config: MapCareerConfig,
): string | null => {
  const unit = unitOf(map, companyId, number);
  if (unit === null) return "No such dev team.";
  if (!Number.isInteger(tile) || tile < 0 || tile >= map.grid.width * map.grid.height) return "No such tile.";
  if (unit.tile === tile) return `Dev team ${number} is already there.`;
  if ((map.fog[companyId] as Uint8Array)[tile] === 0) return "That ground has not been seen.";
  if (map.grid.terrain[tile] === 0) return "A dev team cannot walk on water.";
  const cost = walkCost(map, companyId, unit.tile, tile, config);
  if (cost === null) return "No way there over ground the company has seen.";
  if (cost > unit.movesLeft) {
    const moves = cost === 1 ? "move" : "moves";
    return `Too far this year: it takes ${cost} ${moves} and Dev team ${number} has ${unit.movesLeft} left.`;
  }
  return null;
};

const disbandReason = (map: MapState, companyId: CompanyId, number: number): string | null =>
  unitOf(map, companyId, number) === null ? "No such dev team." : null;

const orderReason = (state: MapCareerState, company: Company, action: Order, config: MapCareerConfig): string | null => {
  const { map } = state;
  const id = company.id;
  if ((map.ordersLeft[id] as number) <= 0) return "No orders left this year.";
  switch (action.kind) {
    case "scout":
      return scoutBlocker(map, id, action.tile, config);
    case "openOffice": {
      if (!seenCity(map, id, action.cityId)) return "That city has not been seen.";
      if (hasOfficeIn(map, id, action.cityId)) return "The company already has an office there.";
      const { expansionRange } = config.map.offices;
      if (!citiesInRange(map, id, expansionRange).includes(action.cityId)) {
        return `Too far: a branch opens within ${expansionRange} hexes of an office.`;
      }
      if (company.headcount - offWork(state, id, config) - config.map.offices.staff < 1) {
        return "Nobody would be left to work: a branch takes one person.";
      }
      return null;
    }
    case "campaign":
      if (!seenCity(map, id, action.cityId)) return "That city has not been seen.";
      if (!hasOfficeIn(map, id, action.cityId)) return "The company has no office there.";
      if (map.campaigns.some((campaign) => campaign.companyId === id && campaign.cityId === action.cityId)) {
        return "That city already has a campaign this year.";
      }
      return null;
    case "poach": {
      const target = state.companies[action.targetId];
      if (target === undefined || target.id === id || target.out !== null) return "That company cannot be poached from.";
      if (sharedCities(map, id, target.id).length === 0) return "No city where both companies have an office.";
      if (map.poached.includes(id)) return "One poach a year.";
      const rules = rulesForTurn(config, state.turn);
      const { career } = rules;
      if (company.headcount >= peopleCap(career)) {
        return `The ${career.offices[career.offices.length - 1].name.toLowerCase()} is full.`;
      }
      if (target.headcount < poachFloor(rules)) return `${target.name} is too small to lose anyone.`;
      return null;
    }
    case "hireUnit": {
      if (config.map.units.cap.max === 0) return "Dev teams are not part of this game.";
      // The one kind of unit there is (no typed caller sends another, a hand-made action can).
      if (action.unitKind !== "devTeam") return "No such unit.";
      if (!seenCity(map, id, action.cityId)) return "That city has not been seen.";
      if (!hasOfficeIn(map, id, action.cityId)) return "A dev team is hired at one of the company's own offices.";
      // A company that closed branches may hold more than its cap (ruling 31): it hires no more until it is under it.
      const cap = unitCap(map, id, config);
      if (unitsOf(map, id).length >= cap) {
        const branches = branchesOf(map, id).length;
        return `No room for another dev team: ${cap} at most with ${branches} ${branches === 1 ? "branch" : "branches"}.`;
      }
      return null;
    }
    case "buyout": {
      // Ruling 46's reasons, in its order. The last, the cost, is the usual last check of actionBlocker.
      const { perYear, weakRatio } = config.map.buyout;
      if (perYear <= 0) return "Buyouts are not part of this game.";
      const target = state.companies[action.targetId];
      if (target === undefined || target.id === id || target.out !== null) return "That company cannot be bought.";
      // Only a seat a computer plays is for sale: the player's company is never a target (spec A2 #8).
      if (!isCpuKind(target.controller)) return "That company is not for sale.";
      if (state.turn >= rulesForTurn(config, state.turn).game.maxTurns) return "No bids in the last year.";
      if (bidsMade(map, id) >= perYear) return perYear === 1 ? "One bid a year." : `No more bids this year: ${perYear} at most.`;
      if (buyerOf(map, target.id) !== null) return `${target.name} has already agreed to be bought.`;
      if (target.lastQuarter === null) return `${target.name} has not closed a year yet.`;
      if (weakenedBy(state, id, target.id, config).length === 0) {
        return `${target.name} is not for sale yet: a rival can be bought once it is short of cash, has been rescued, or, when your company is worth something, is worth ${Math.round(weakRatio * 100)}% of it or less.`;
      }
      return null;
    }
  }
};

/**
 * What an action costs from cash in hand at once: an office, a campaign, a poach, a dev team or a buyout. Every other
 * kind is listed as free, so a new kind does not compile until it is given a cost.
 */
const costOf = (state: MapCareerState, companyId: CompanyId, action: MapAction, config: MapCareerConfig): number => {
  switch (action.kind) {
    case "openOffice":
      return openingCost(state, companyId, config);
    case "campaign":
      return campaignCost(state, config);
    case "poach":
      return rulesForTurn(config, state.turn).poach.cost;
    case "hireUnit":
      return unitPrice(state, config);
    case "buyout":
      return buyoutPrice(state, action.targetId, config);
    case "settings":
    case "raise":
    case "goPublic":
    case "scout":
    case "closeOffice":
    case "moveUnit":
    case "disbandUnit":
    case "endTurn":
      return 0;
  }
};

/**
 * Why the company cannot take this action now, in a sentence a player can read, or null when it can. The first
 * reason that applies, in a fixed order: the game, the year, the company, the move, then the action's own rules, and
 * last its cost against the cash in hand.
 */
export const actionBlocker = (
  state: MapCareerState,
  companyId: CompanyId,
  action: MapAction,
  config: MapCareerConfig = MAP_CAREER,
): string | null => {
  const { map } = state;
  if (state.outcome !== null) return "The game is over.";
  if (!map.open) return "The year has not been opened.";
  const company = state.companies[companyId];
  if (company !== undefined && company.out !== null) return "This company is out of the game.";
  if (company === undefined || map.turnOrder[map.mover] !== companyId) return "It is not this company's move.";

  let reason: string | null;
  switch (action.kind) {
    case "settings":
    case "endTurn":
      reason = null;
      break;
    case "raise":
      reason = raiseReason(company, action.percent, state.turn, config);
      break;
    case "goPublic":
      reason = listingReason(state, company, config);
      break;
    case "closeOffice":
      reason = closeReason(map, companyId, action.cityId);
      break;
    case "moveUnit":
      reason = walkReason(map, companyId, action.unit, action.tile, config);
      break;
    case "disbandUnit":
      reason = disbandReason(map, companyId, action.unit);
      break;
    default:
      reason = orderReason(state, company, action, config);
  }
  if (reason !== null) return reason;
  const cost = costOf(state, companyId, action, config);
  return cost > 0 && cost > company.cash ? `Not enough cash: it costs ${dollars(cost)}.` : null;
};

/** The state with one company's fields replaced. */
const withCompany = (state: MapCareerState, companyId: CompanyId, patch: Partial<Company>): MapCareerState => ({
  ...state,
  companies: state.companies.map((company) => (company.id === companyId ? { ...company, ...patch } : company)),
});

/** The map with one company's year book replaced by what `change` makes of it. */
const withBook = (map: MapState, companyId: CompanyId, change: (book: YearBook) => YearBook): MapState => ({
  ...map,
  books: map.books.map((book, id) => (id === companyId ? change(book) : book)),
});

/** The state with a cost paid from the company's cash and written into its book under that line. */
const pay = (state: MapCareerState, companyId: CompanyId, cost: number, line: keyof YearBook["paid"]): MapCareerState => {
  const paid = withCompany(state, companyId, { cash: (state.companies[companyId] as Company).cash - cost });
  return {
    ...paid,
    map: withBook(paid.map, companyId, (book) => ({ ...book, paid: { ...book.paid, [line]: book.paid[line] + cost } })),
  };
};

/** What the action does, before it is counted and written into the book. The action has been checked. */
const effectOf = (
  state: MapCareerState,
  companyId: CompanyId,
  action: MapAction,
  seed: number,
  config: MapCareerConfig,
): MapStep => {
  const { map, turn } = state;
  const company = state.companies[companyId] as Company;
  const rules = rulesForTurn(config, turn);
  switch (action.kind) {
    case "settings": {
      const { allocation, marketing, price, layoffs, hireLimit } = action;
      const settings = { allocation, marketing, price, layoffs, hireLimit };
      return {
        state: { ...state, map: withBook(map, companyId, (book) => ({ ...book, settings })) },
        events: [{ kind: "settings", companyId }],
      };
    }
    case "raise": {
      const { percent } = action;
      const valuation = valuationOf(company.users, company.hype, climateFor(state, companyId, config), rules);
      const amount = raiseAmount(valuation, percent);
      const raised = withCompany(state, companyId, {
        cash: company.cash + amount,
        founderEquity: round6(company.founderEquity * (1 - percent / 100)),
        investorSeats: company.investorSeats + 1,
        lastRaise: { turn, percent, amount },
      });
      return {
        state: { ...raised, map: withBook(map, companyId, (book) => ({ ...book, raise: { percent, valuation, amount } })) },
        events: [{ kind: "raised", companyId, percent, valuation, amount }],
      };
    }
    case "goPublic": {
      const { valuation, amount } = listingOf(company, climateFor(state, companyId, config), rules);
      const effects = listingEffects(company, rules);
      const listed = withCompany(state, companyId, {
        cash: company.cash + amount,
        founderEquity: effects.equity,
        investorSeats: effects.investorSeats,
        ...(company.career === undefined ? {} : { career: { ...company.career, listed: { turn, valuation, amount } } }),
      });
      return {
        state: { ...listed, map: withBook(map, companyId, (book) => ({ ...book, listing: { valuation, amount } })) },
        events: [{ kind: "listed", companyId, valuation, amount }],
      };
    }
    case "scout": {
      const next = scouted(map, companyId, action.tile, config);
      const before = map.fog[companyId] as Uint8Array;
      const after = next.fog[companyId] as Uint8Array;
      let revealed = 0;
      for (let tile = 0; tile < after.length; tile++) if (before[tile] === 0 && after[tile] !== 0) revealed += 1;
      return { state: { ...state, map: next }, events: [{ kind: "scouted", companyId, tile: action.tile, revealed }] };
    }
    case "openOffice": {
      const { cityId } = action;
      const cost = costOf(state, companyId, action, config);
      const paid = pay(state, companyId, cost, "offices");
      const offices = [...paid.map.offices, { companyId, cityId, hq: false, openedTurn: turn }];
      return {
        state: { ...paid, map: refreshView({ ...paid.map, offices }, companyId, config) },
        events: [{ kind: "officeOpened", companyId, cityId, cost }],
      };
    }
    case "closeOffice": {
      const { cityId } = action;
      const here = (place: { readonly companyId: CompanyId; readonly cityId: number }): boolean =>
        place.companyId === companyId && place.cityId === cityId;
      const closed = withBook(
        { ...map, offices: map.offices.filter((office) => !here(office)), campaigns: map.campaigns.filter((c) => !here(c)) },
        companyId,
        (book) => ({ ...book, closedBranches: book.closedBranches + 1 }),
      );
      return {
        state: { ...state, map: refreshView(closed, companyId, config) },
        events: [{ kind: "officeClosed", companyId, cityId }],
      };
    }
    case "campaign": {
      const { cityId } = action;
      const cost = costOf(state, companyId, action, config);
      const paid = pay(state, companyId, cost, "campaigns");
      return {
        state: { ...paid, map: { ...paid.map, campaigns: [...paid.map.campaigns, { companyId, cityId }] } },
        events: [{ kind: "campaign", companyId, cityId, cost }],
      };
    }
    case "poach": {
      const { targetId } = action;
      const target = state.companies[targetId] as Company;
      const cost = costOf(state, companyId, action, config);
      const chance = poachChance(company.hype, target.hype, rules);
      // One poach a year, so the seed, the year and the company key it alone (ruling 21).
      const roll = nextFloat01(streamSeed(seed, turn, STREAM.mapAction, companyId)).value;
      const success = roll < chance;
      const paid = pay(state, companyId, cost, "poaching");
      const booked = withBook(paid.map, companyId, (book) => ({ ...book, poach: { targetId, chance, success } }));
      const next: MapCareerState = { ...paid, map: { ...booked, poached: [...booked.poached, companyId] } };
      const event: MapEvent = { kind: success ? "poachWon" : "poachLost", companyId, targetId, chance, cost };
      if (!success) return { state: next, events: [event] };
      const lost = withCompany(next, targetId, { headcount: target.headcount - 1 });
      return {
        state: { ...lost, map: withBook(lost.map, targetId, (book) => ({ ...book, poachedOut: book.poachedOut + 1 })) },
        events: [event],
      };
    }
    case "hireUnit": {
      const { cityId } = action;
      const cost = costOf(state, companyId, action, config);
      // The price has no line in the book's `paid`: the year's end reads it from this event (ruling 34).
      const paid = withCompany(state, companyId, { cash: company.cash - cost });
      const unit: MapUnit = {
        kind: action.unitKind,
        companyId,
        number: nextUnitNumber(map, companyId),
        tile: cityOf(map, cityId).tile,
        hiredTurn: turn,
        movesLeft: config.map.units.moves,
      };
      const units = [...map.units, unit].sort((a, b) => a.companyId - b.companyId || a.number - b.number);
      return {
        state: { ...paid, map: refreshView({ ...paid.map, units }, companyId, config) },
        events: [{ kind: "unitHired", companyId, unit: unit.number, unitKind: unit.kind, cityId, cost }],
      };
    }
    case "buyout": {
      const { targetId } = action;
      const price = buyoutPrice(state, targetId, config);
      const { chance } = buyoutOdds(state, companyId, targetId, config);
      // The roll is keyed by the buyer and the target, not by the poach's key: the two would share a number. A free
      // action or a reload before the bid cannot move it (rulings 21 and 47).
      const roll = nextFloat01(actionSeed(seed, turn, companyId, targetId)).value;
      const accepted = roll < chance;
      const event: MapEvent = { kind: accepted ? "buyoutWon" : "buyoutLost", companyId, targetId, price, chance };
      // A refusal costs the order and nothing else. A yes takes the price from the buyer's cash now, with no line in the
      // book's `paid` (as a dev team's price has none); the merger itself waits for the year's end.
      return accepted ? { state: withCompany(state, companyId, { cash: company.cash - price }), events: [event] } : { state, events: [event] };
    }
    case "moveUnit": {
      const unit = unitOf(map, companyId, action.unit) as MapUnit;
      const moves = walkCost(map, companyId, unit.tile, action.tile, config) as number;
      const walked: MapUnit = { ...unit, tile: action.tile, movesLeft: unit.movesLeft - moves };
      const units = map.units.map((other) => (other === unit ? walked : other));
      return {
        state: { ...state, map: refreshView({ ...map, units }, companyId, config) },
        events: [{ kind: "unitMoved", companyId, unit: unit.number, from: unit.tile, to: action.tile, moves }],
      };
    }
    case "disbandUnit": {
      const unit = unitOf(map, companyId, action.unit) as MapUnit;
      const units = map.units.filter((other) => other !== unit);
      return {
        state: { ...state, map: refreshView({ ...map, units }, companyId, config) },
        events: [{ kind: "unitDisbanded", companyId, unit: unit.number, tile: unit.tile }],
      };
    }
    case "endTurn":
      return {
        state: {
          ...state,
          map: { ...withBook(map, companyId, (book) => ({ ...book, cashAtEndTurn: company.cash })), mover: map.mover + 1 },
        },
        events: [{ kind: "turnEnded", companyId }],
      };
  }
};

/**
 * The action taken: its effects at once, one order used if it is an order, the company's action count up by one,
 * and the action and its events written into the company's year book. Throws the block reason for an action that
 * `actionBlocker` refuses.
 */
export const applyAction = (
  state: MapCareerState,
  companyId: CompanyId,
  action: MapAction,
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
): MapStep => {
  const reason = actionBlocker(state, companyId, action, config);
  if (reason !== null) throw new Error(reason);
  const { state: done, events } = effectOf(state, companyId, action, seed, config);
  const order = ORDER_KINDS.includes(action.kind);
  const map = withBook(done.map, companyId, (book) => ({
    ...book,
    actions: [...book.actions, action],
    events: [...book.events, ...events],
  }));
  return {
    state: {
      ...done,
      map: {
        ...map,
        ordersLeft: map.ordersLeft.map((left, id) => (order && id === companyId ? left - 1 : left)),
        actionsTaken: map.actionsTaken.map((taken, id) => (id === companyId ? taken + 1 : taken)),
      },
    },
    events,
  };
};
