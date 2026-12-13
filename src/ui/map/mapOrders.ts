/**
 * The orders panel's view (docs/map-career-rules.md, B2, B7 and B20): what the selected tile offers, the funding
 * orders, the poaches, the dev teams, what this year has taken so far and where the plan leaves the cash. Each order is
 * the rules' own action with its reason when blocked (`actionBlocker`, word for word) and the question to ask first.
 * Only what the player has seen is named.
 */
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { listingOf, rulesForTurn } from "../../engine/career";
import { poachChance, raiseAmount, valuationOf } from "../../engine/formulas";
import type { Company, CompanyId, Plan } from "../../engine/types";
import {
  actionBlocker,
  branchesOf,
  buyoutOdds,
  buyoutPrice,
  campaignCost,
  climateFor,
  crowdingOf,
  mapViewFor,
  openingCost,
  orderBudget,
  projectYear,
  talentAt,
  teamsOn,
  unitCap,
  unitPrice,
  unitsOf,
  unitUpkeep,
  walkCost,
} from "../../map";
import type { BuyoutReason, MapAction, MapCareerState, MapCompanyView, MapEvent, TileIndex, YearBook } from "../../map";
import { branchRent } from "../../map";
import { PLAYER_ID } from "../../state/player";
import { money, moneyExact, percent } from "../format";
import { groundName, seenCityOn } from "./mapCity";

export interface OrderOption {
  /** "open:3", "close:3", "campaign:3", "scout:417", "poach:2", "raise:20", "list"; a team's: "hire:3", "move:1:417", "disband:1". */
  readonly key: string;
  readonly action: MapAction;
  readonly label: string;
  readonly detail: string;
  /** actionBlocker's words, or null. */
  readonly blocked: string | null;
  /** The question asked first; null for a free order. */
  readonly confirm: string | null;
}

/** A bid for a rival (B11): the order with the price it asks, the chance its board says yes, and what moves that chance. */
export interface BuyoutOption extends OrderOption {
  /** What the player pays on a yes, in whole dollars. */
  readonly price: number;
  /** The chance the board says yes, between 0 and 1. */
  readonly chance: number;
  /** "A board starts at 50%", then a line for each reason that moves it: "It is short of cash: +30%". */
  readonly reasons: readonly string[];
}

/** One of the player's dev teams, as the panel lists it. */
export interface TeamRow {
  readonly number: number;
  /** "Dev team 1". */
  readonly name: string;
  /** Where it stands: a city's name, else the ground's, "Open land" or "Hills". */
  readonly place: string;
  /**
   * What it works at where it stands: the place's talent × the crowding, as the player sees the crowd, rounded to four
   * decimals, so that the panel can print it as it stands: 0.9, where the bare product is 0.8999999999999999.
   */
  readonly rate: number;
  /**
   * The teams the player can count on its tile, itself among them, where they lower its rate: the "5" of "works at
   * × 0.5 with 5 teams here". Null where it stands alone, or where sharing the tile costs it nothing.
   */
  readonly crowd: number | null;
  readonly movesLeft: number;
  /** The tile it stands on: what "Show" selects. */
  readonly tile: TileIndex;
}

/** The player's dev teams and their orders; with dev teams switched off, no summary, no row and no order. */
export interface TeamsView {
  /** "1 of 2 dev teams · $50K a year": the teams held, the most allowed now, and their upkeep. Null with the switch off. */
  readonly summary: string | null;
  /** By number. */
  readonly rows: readonly TeamRow[];
  /** For the selected tile: a hire on its city, a walk for each team not on it, a disband for each team on it. */
  readonly here: readonly OrderOption[];
}

export interface OrdersView {
  readonly left: number;
  readonly budget: number;
  /** For the selected tile: scout, and open, close and campaign for a city on it. */
  readonly here: readonly OrderOption[];
  /** Raise 10, 20, 30%; go public. */
  readonly funding: readonly OrderOption[];
  /** One per rival still in the game. */
  readonly poach: readonly OrderOption[];
  /** A bid for each rival still in the game, with the switch on (`buyout.perYear` above 0); absent with it off. */
  readonly buyouts?: readonly BuyoutOption[];
  /** The dev teams, a group of their own: the tile's team orders are here, not in `here`. */
  readonly teams: TeamsView;
  /** This year's orders so far, in words. */
  readonly taken: readonly string[];
  readonly cash: { readonly projected: number; readonly warning: string | null };
}

const UNDONE = "It cannot be undone.";

/** The events of a year's book, in words. Settings and the end of a turn are not orders. */
const takenWords = (state: MapCareerState, events: readonly MapEvent[]): string[] => {
  const city = (event: MapEvent): string => state.map.cities[event.cityId as number]?.name ?? "a city";
  const rival = (event: MapEvent): string => state.companies[event.targetId as number]?.name ?? "a rival";
  return events.flatMap((event): string[] => {
    switch (event.kind) {
      case "scouted":
        return ["Scouted round a tile"];
      case "officeOpened":
        return [`Opened an office in ${city(event)}`];
      case "officeClosed":
        return [`Closed the ${city(event)} office`];
      case "campaign":
        return [`Ran a campaign in ${city(event)}`];
      case "poachWon":
        return [`Poached someone from ${rival(event)}`];
      case "poachLost":
        return [`Tried to poach from ${rival(event)}, and failed`];
      case "raised":
        return [`Raised money: sold ${event.percent as number}% of the company`];
      case "listed":
        return ["Took the company public"];
      case "unitHired":
        return [`Hired Dev team ${event.unit as number} in ${city(event)}`];
      case "unitMoved":
        return [`Moved Dev team ${event.unit as number}`];
      case "unitDisbanded":
        return [`Disbanded Dev team ${event.unit as number}`];
      case "buyoutWon":
        return [`Bid for ${rival(event)}: its board said yes`];
      case "buyoutLost":
        return [`Bid for ${rival(event)}: its board said no`];
      default:
        return [];
    }
  });
};

/** An order as the panel offers it: its key, the rules' action, a label, a detail and the question to ask first, if any. */
type OptionOf = (key: string, action: MapAction, label: string, detail: string, confirm: string | null) => OrderOption;

/** A row's rate is held to this many steps in 1: four decimals. */
const RATE_STEPS = 10_000;

/**
 * A row's rate: the place's talent × the crowding, rounded to four decimals. Floating point's product is not always
 * round (1.5 × 0.6 is 0.8999999999999999, and 0.75 × 0.6 is 0.44999999999999996) and the panel prints the number as it
 * is given. Four decimals keep whole every product of two numbers written with two, as the config's are: 1.25 × 0.75
 * stays 0.9375.
 */
const rowRate = (talent: number, crowding: number): number => Math.round(talent * crowding * RATE_STEPS) / RATE_STEPS;

/** What each reason that moves a board's chance says, without its style: the game shows what a rival is only once it is over. */
const REASON_WORDS: Readonly<Record<BuyoutReason, string>> = {
  runway: "It is short of cash",
  rescued: "It has been rescued before",
  hype: "Your hype is above its own",
  bootstrapper: "Its founder means to stay independent",
  public: "It is a public company",
};

/** A change in a chance as a signed whole percent: "+30%", "−30%" (the true minus, as the cash warning writes it), "0%" for none. */
const changeWords = (change: number): string => {
  const whole = Math.round(change * 100);
  return whole > 0 ? `+${whole}%` : whole < 0 ? `−${-whole}%` : "0%";
};

/**
 * A bid for each of these rivals: its price, its board's chance and the reasons that set it, in words, and the question
 * to ask first. The block is the rules' own (`option`'s `actionBlocker`).
 */
const buyoutsView = (state: MapCareerState, rivals: readonly Company[], config: MapCareerConfig, option: OptionOf): BuyoutOption[] =>
  rivals.map((rival) => {
    const targetId = rival.id as CompanyId;
    const price = buyoutPrice(state, targetId, config);
    const { chance, reasons } = buyoutOdds(state, PLAYER_ID, targetId, config);
    return {
      ...option(
        `buyout:${rival.id}`,
        { kind: "buyout", targetId },
        `Bid for ${rival.name}`,
        `${money(price)} from your cash if its board says yes. ${percent(chance)} likely. A refusal costs only the order.`,
        `Bid ${money(price)} for ${rival.name}? Its board answers at once. If it says yes you pay now, and the company is yours as the year closes. ${UNDONE}`,
      ),
      price,
      chance,
      reasons: [`A board starts at ${percent(config.map.buyout.base)}`, ...reasons.map(({ reason, change }) => `${REASON_WORDS[reason]}: ${changeWords(change)}`)],
    };
  });

/**
 * The player's dev teams (B20): how many it holds and may hold, a row for each, and what the selected tile offers
 * them. A hire is offered on any city the player may be told of, blocked with the rules' reason where it has no
 * office; then a walk for each team not on the tile, and a disband for each team on it, each by the team's number.
 */
const teamsView = (
  state: MapCareerState,
  view: MapCompanyView,
  tile: TileIndex | null,
  config: MapCareerConfig,
  option: OptionOf,
): TeamsView => {
  if (config.map.units.cap.max === 0) return { summary: null, rows: [], here: [] };
  const { map } = state;
  const own = unitsOf(map, PLAYER_ID);
  const cap = unitCap(map, PLAYER_ID, config);
  const price = unitPrice(state, config);
  const upkeep = unitUpkeep(state, config);

  const rows = own.map((unit): TeamRow => {
    // The crowd as the player can count it: its own teams, and the rivals' only on a tile it has in view.
    const crowd = teamsOn(map, unit.tile, { companyId: PLAYER_ID, fog: view.fog });
    return {
      number: unit.number,
      name: `Dev team ${unit.number}`,
      place: seenCityOn(state, view, unit.tile)?.name ?? groundName(state, unit.tile),
      rate: rowRate(talentAt(map, unit.tile, config), crowdingOf(crowd, config)),
      crowd: crowdingOf(crowd, config) < crowdingOf(1, config) ? crowd : null,
      movesLeft: unit.movesLeft,
      tile: unit.tile,
    };
  });

  const here: OrderOption[] = [];
  if (tile !== null) {
    const city = seenCityOn(state, view, tile);
    if (city !== null) {
      here.push(
        option(
          `hire:${city.id}`,
          { kind: "hireUnit", unitKind: "devTeam", cityId: city.id },
          "Hire a dev team here",
          `${moneyExact(price)} now, then ${moneyExact(upkeep)} a year. A team here works at × ${talentAt(map, tile, config)}.` +
            (config.map.reach.teamPresence > 0 ? " It also wins you users round where it stands." : ""),
          `Hire a dev team in ${city.name} for ${moneyExact(price)}? It costs ${moneyExact(upkeep)} a year to keep. ${UNDONE}`,
        ),
      );
    }
    for (const unit of own) {
      if (unit.tile === tile) continue;
      // The cheapest way over ground the player has seen, however far. Water and ground not explored have none, and the
      // label then says no more than the rules' reason does.
      const cost = walkCost(map, PLAYER_ID, unit.tile, tile, config);
      const moves = cost === null ? "" : ` (${cost} of ${unit.movesLeft} ${unit.movesLeft === 1 ? "move" : "moves"})`;
      here.push(
        option(
          `move:${unit.number}:${tile}`,
          { kind: "moveUnit", unit: unit.number, tile },
          `Move Dev team ${unit.number} here${moves}`,
          "Free, and takes no order.",
          null,
        ),
      );
    }
    for (const unit of own) {
      if (unit.tile !== tile) continue;
      here.push(
        option(
          `disband:${unit.number}`,
          { kind: "disbandUnit", unit: unit.number },
          `Disband Dev team ${unit.number}`,
          "Free. Its upkeep stops.",
          `Disband Dev team ${unit.number}? Its upkeep stops, and a new team costs ${moneyExact(price)}. ${UNDONE}`,
        ),
      );
    }
  }

  return {
    summary: `${own.length} of ${cap} dev ${cap === 1 ? "team" : "teams"} · ${moneyExact(own.length * upkeep)} a year`,
    rows,
    here,
  };
};

/**
 * Whether the group offers the selected tile a team order that can be taken now: a hire or a walk that is not blocked.
 * A disband alone is not one. The screen brings the group's orders into view when a newly selected tile has one.
 */
export const offersTeamOrder = (teams: TeamsView): boolean =>
  teams.here.some((order) => order.blocked === null && (order.action.kind === "hireUnit" || order.action.kind === "moveUnit"));

export const ordersView = (
  state: MapCareerState,
  draft: Plan,
  tile: TileIndex | null,
  config: MapCareerConfig = MAP_CAREER,
): OrdersView => {
  const rules = rulesForTurn(config, state.turn);
  const view = mapViewFor(state, PLAYER_ID);
  const self = state.companies[PLAYER_ID] as Company;
  const book = state.map.books[PLAYER_ID] as YearBook;
  const option: OptionOf = (key, action, label, detail, confirm) => ({
    key,
    action,
    label,
    detail,
    blocked: actionBlocker(state, PLAYER_ID, action, config),
    confirm,
  });

  const here: OrderOption[] = [];
  if (tile !== null) {
    here.push(
      option(
        `scout:${tile}`,
        { kind: "scout", tile },
        "Scout round this tile",
        `Takes an order, no cash. Shows the ground within ${config.map.fog.scoutRadius} hexes of it, up to ${config.map.fog.scoutRange} hexes from an office.`,
        null,
      ),
    );
    const city = seenCityOn(state, view, tile);
    if (city !== null) {
      const office = view.offices.find((own) => own.companyId === PLAYER_ID && own.cityId === city.id);
      if (office === undefined) {
        const cost = openingCost(state, PLAYER_ID, config);
        const branches = branchesOf(state.map, PLAYER_ID).length;
        here.push(
          option(
            `open:${city.id}`,
            { kind: "openOffice", cityId: city.id },
            `Open an office in ${city.name}`,
            `${money(cost)}, then ${money(branchRent(state, city.id, config))} a year in rent; one person staffs it. ` +
              `An office costs more with each branch${branches > 0 ? `: you have ${branches}` : ""}.`,
            `Open an office in ${city.name} for ${money(cost)}? ${UNDONE}`,
          ),
        );
      } else {
        if (!office.hq) {
          here.push(
            option(
              `close:${city.id}`,
              { kind: "closeOffice", cityId: city.id },
              `Close the ${city.name} office`,
              "Refunds nothing; its person goes back to work next year.",
              `Close the ${city.name} office? It refunds nothing; its person goes back to work next year. ${UNDONE}`,
            ),
          );
        }
        const cost = campaignCost(state, config);
        here.push(
          option(
            `campaign:${city.id}`,
            { kind: "campaign", cityId: city.id },
            `Run a campaign in ${city.name}`,
            `${money(cost)} for the year. Wins you more of the market round ${city.name}.`,
            `Run a campaign in ${city.name} for ${money(cost)}? ${UNDONE}`,
          ),
        );
      }
    }
  }

  const valuation = valuationOf(self.users, self.hype, climateFor(state, PLAYER_ID, config), rules);
  const funding: OrderOption[] = rules.raise.options.map((percentSold) => {
    const amount = raiseAmount(valuation, percentSold);
    return option(
      `raise:${percentSold}`,
      { kind: "raise", percent: percentSold },
      `Raise money: sell ${percentSold}%`,
      `Brings ${money(amount)}. One of your people spends the year on it, and investors get a seat on your board.`,
      `Sell ${percentSold}% of the company for ${money(amount)}? ${UNDONE}`,
    );
  });
  const listing = listingOf(self, climateFor(state, PLAYER_ID, config), rules);
  funding.push(
    option(
      "list",
      { kind: "goPublic" },
      "Go public",
      `Lists the company and brings ${money(listing.amount)}.`,
      `Go public and bring in ${money(listing.amount)}? ${UNDONE}`,
    ),
  );

  const rivals = state.companies.filter((rival) => rival.id !== PLAYER_ID && rival.out === null);
  const poach: OrderOption[] = rivals.map((rival) => {
    const cost = rules.poach.cost;
    return option(
      `poach:${rival.id}`,
      { kind: "poach", targetId: rival.id as CompanyId },
      `Poach from ${rival.name}`,
      `${money(cost)}, win or lose. ${percent(poachChance(self.hype, rival.hype, rules))} to win one of their people, who joins next year.`,
      `Try to poach from ${rival.name} for ${money(cost)}? ${UNDONE}`,
    );
  });

  const projected = projectYear(state, PLAYER_ID, draft, config).cash;
  return {
    left: state.map.ordersLeft[PLAYER_ID] as number,
    budget: orderBudget(state.map, PLAYER_ID, config),
    here,
    funding,
    poach,
    // The group is there only with buyouts in the game: with `buyout.perYear` at 0 the key is absent.
    ...(config.map.buyout.perYear > 0 ? { buyouts: buyoutsView(state, rivals, config, option) } : {}),
    teams: teamsView(state, view, tile, config, option),
    taken: takenWords(state, book.events),
    cash: {
      projected,
      warning:
        projected < 0
          ? `This plan ends the year at ${money(projected).replace("-", "−")}. Below $0 the company needs its one rescue.`
          : null,
    },
  };
};
