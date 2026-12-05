// A year on the map (docs/map-career-rules.md, B1, B2 and B7 to B10): who moves and in what order; the year's opening,
// which hands out the orders and starts every company's year book afresh; and the year's end, which plays the
// career's fourteen steps from the career engine's own helpers, in the career's order, with the market split tile by
// tile. On a map of one tile with no map effect, a year is the career's year to the last character
// (year.parity.test.ts): the career's part of the state and of the log is built as `resolveTurn` builds it. Four
// kinds of year differ: one in which no company has pull (the map counts the pool unserved, ruling 9); one with a
// poach (the target pays no salary for the person, who does no work, ruling 4, and the fee is left out of last year's
// costs, ruling 18); one in which a company raises and its layoffs would take the person raising (ruling 6); and one in
// which a deal closes (B11, rulings 47 to 49): the bought company goes out as "acquired" and what it held moves to its buyer.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { boardPaused, closingValuation, heldCeiling, hiresWithinCap, isCpuKind, officeMove, peopleCap, rulesForTurn, withMoving } from "../engine/career";
import { NEUTRAL_MODIFIERS, applyEvent, drawEvent } from "../engine/events";
import type { EventContext } from "../engine/events";
import {
  churnRate,
  clamp,
  departmentWork,
  effectiveWork,
  founderStake,
  hiringCapacity,
  nextQuality,
  pullOf,
  qualityGain,
  revenueOf,
  round4,
  runwayOf,
  valuationOf,
} from "../engine/formulas";
import { byHypeOrder } from "../engine/hiring";
import { normalizePlanFor } from "../engine/plan";
import { best, closedLog, failureOf, reportOf, rescue, seatNewcomers, tickClimate } from "../engine/resolveTurn";
import type { Desk } from "../engine/resolveTurn";
import { firstFloat, STREAM } from "../engine/rng";
import type { ActiveEvent, Company, CompanyId, GameState, Outcome, Plan, TurnLog } from "../engine/types";
import { applyAction } from "./actions";
import { pendingBuyouts } from "./buyout";
import { freshFog, refreshView } from "./fog";
import { groundOf } from "./ground";
import type { Ground } from "./ground";
import { tileDistance, tilesWithin } from "./hex";
import { hireByReach, privateCandidates } from "./hiring";
import { splitTileMarket, takeFromTiles, yearSplit } from "./market";
import { climateFor, computeOf, offWork, orderBudget, rentOf, yearNewUsers } from "./money";
import { bonusFactor } from "./reach";
import { emptyBook } from "./setup";
import type { BuyoutClosed, BuyoutDeal, MapAction, MapCareerState, MapLog, MapState, MapStep, MapUnit, MapYearLog, Office, YearBook } from "./types";
import { hiresPaid, nextUnitNumber, unitCap, unitsOf, unitUpkeep, unitWork } from "./units";

/**
 * The year's movers: first every player still in the game, in seat order (ruling 13); then the computer seats still
 * in the game, by hype, highest first, equal hype by the turn-order stream's draw, lowest first.
 */
export const turnOrderOf = (state: MapCareerState, seed: number): CompanyId[] => {
  const inGame = state.companies.filter((company) => company.out === null);
  const players = inGame.filter((company) => !isCpuKind(company.controller)).map((company) => company.id);
  const rivals = inGame
    .filter((company) => isCpuKind(company.controller))
    .map((company) => ({
      id: company.id,
      hype: company.hype,
      tieKey: firstFloat(seed, state.turn, STREAM.mapTurnOrder, company.id),
    }))
    .sort(byHypeOrder)
    .map((rival) => rival.id);
  return [...players, ...rivals];
};

/**
 * The year opened: the movers in order, the first to move, each company's orders (none for one that is out), no
 * action taken, no campaign or poach yet, every year book empty with the company as it stands, and every dev team's
 * moves set again (ruling 32). Throws for a game that is over or a year already open.
 */
export const startYear = (state: MapCareerState, seed: number, config: MapCareerConfig = MAP_CAREER): MapStep => {
  if (state.outcome !== null) throw new Error("The game is over.");
  const { map } = state;
  if (map.open) throw new Error("The year is already open.");
  return {
    state: {
      ...state,
      map: {
        ...map,
        open: true,
        turnOrder: turnOrderOf(state, seed),
        mover: 0,
        ordersLeft: state.companies.map((company) => (company.out === null ? orderBudget(map, company.id, config) : 0)),
        actionsTaken: state.companies.map(() => 0),
        campaigns: [],
        poached: [],
        books: state.companies.map(emptyBook),
        units: map.units.map((unit) => ({ ...unit, movesLeft: config.map.units.moves })),
      },
    },
    events: [],
  };
};

// ── The year's end ──

const sumOf = (counts: ArrayLike<number>): number => {
  let sum = 0;
  for (let i = 0; i < counts.length; i++) sum += counts[i] as number;
  return sum;
};

/** A new array, tile by tile: `a + b`. */
const plus = (a: Uint32Array, b: Uint32Array): Uint32Array => a.map((count, tile) => count + (b[tile] as number));

/** A new array, tile by tile: `a − b`. No tile of `b` holds more than the same tile of `a`. */
const minus = (a: Uint32Array, b: Uint32Array): Uint32Array => a.map((count, tile) => count - (b[tile] as number));

/**
 * Steps 1 to 3 for one company. Its settings are checked as the career checks a plan, for the people left once the
 * branch staff and the person raising are off work (ruling 6) and against the cash it had as it ended its turn.
 * Nothing closes here: the raise, the listing and the poach were settled when they were ordered, and the desk takes
 * them from the year book. `desk.company` is the company as the year opened, which is what the career's desk holds.
 */
const openDesk = (state: MapCareerState, now: Company, config: MapCareerConfig): Desk => {
  const rules = rulesForTurn(config, state.turn);
  const book = state.map.books[now.id] as YearBook;
  const company = book.opened;
  const shadow: Company = {
    ...now,
    headcount: Math.max(0, now.headcount - offWork(state, now.id, config)),
    cash: book.cashAtEndTurn ?? now.cash,
  };
  const asked: Plan | null = book.settings === null ? null : { ...book.settings, raisePercent: 0, poachTarget: null };
  const checked = normalizePlanFor(shadow, state.turn, state.companies, asked, config, state.climate.multiplier);
  // The resolved plan says what the company did this year, in the career's key order.
  const plan: Plan = {
    ...checked.plan,
    raisePercent: book.raise?.percent ?? 0,
    poachTarget: book.poach?.targetId ?? null,
    goPublic: book.listing !== null,
  };
  return {
    company,
    plan,
    notes: [...checked.notes],
    payroll: company.headcount - plan.layoffs,
    raise: book.raise,
    listing: book.listing,
    equity: now.founderEquity,
    investorSeats: now.investorSeats,
    effective: 0,
    productWork: 0,
    growthWork: 0,
    recruitingWork: 0,
    catchUp: false,
    gain: 0,
    quality: company.quality,
    launched: company.launched,
    launchedNow: false,
    pull: 0,
    churned: 0,
    won: 0,
    users: company.users,
    share: 0,
    poach: book.poach,
    poachFee: book.paid.poaching,
    poachedIn: book.poach?.success === true ? 1 : 0,
    poachedOut: book.poachedOut,
    capacity: 0,
    wanted: 0,
    hired: 0,
    revenue: 0,
    costs: { salaries: 0, marketing: 0, hiring: 0, poaching: 0, severance: 0, total: 0 },
    cash: now.cash,
    profitable: false,
    runway: null,
    hype: { start: company.hype, end: company.hype, launch: 0, raise: 0, growth: 0, layoffs: 0 },
    listingHype: book.listing === null ? 0 : rules.career.listing.hype,
    headcountEnd: company.headcount,
    office: null,
    valuation: 0,
    board: null,
    out: null,
    rescue: null,
    rescueHype: 0,
  };
};

/**
 * Steps 4 and 5 for one company, as the career: the work of everyone on the payroll who was not poached away, shared
 * out by the split, which leaves out the people off work; then gain, decay, the year's ceiling and the launch test.
 * A tech valley office multiplies Product work (B4). `teamWork`, the work of the company's dev teams where they stand,
 * is added after that factor, and the catch-up multiplier then applies to the whole (ruling 33).
 */
const doWork = (
  state: MapCareerState,
  desk: Desk,
  bestRivalQuality: number,
  ceiling: number | null,
  teamWork: number,
  config: MapCareerConfig,
): void => {
  const rules = rulesForTurn(config, state.turn);
  const { company, plan } = desk;
  const archetype = rules.archetypes[company.archetype];
  const workers = desk.payroll - desk.poachedOut;
  desk.effective = effectiveWork(workers, archetype.workExponent);
  desk.productWork =
    departmentWork(desk.effective, plan.allocation.product, workers) * bonusFactor(state.map, company.id, "productWork", config) + teamWork;
  desk.growthWork = departmentWork(desk.effective, plan.allocation.growth, workers);
  desk.recruitingWork = departmentWork(desk.effective, plan.allocation.recruiting, workers);

  desk.catchUp = archetype.catchUpMultiplier > 1 && company.quality < bestRivalQuality;
  desk.gain = qualityGain(company.quality, desk.productWork, desk.catchUp ? archetype.catchUpMultiplier : 1, rules);
  desk.quality = nextQuality(company.quality, desk.gain, rules);
  if (ceiling !== null) desk.quality = Math.min(desk.quality, ceiling);
  desk.launchedNow = !company.launched && desk.quality >= rules.quality.launchAt;
  desk.launched = company.launched || desk.launchedNow;
  desk.pull = desk.launched
    ? pullOf({ quality: desk.quality, growthWork: desk.growthWork, marketing: plan.marketing, tier: plan.price, hype: company.hype, marketingModifier: state.modifiers.marketing }, rules)
    : 0;
};

/** The year's market, tile by tile. Every list is by company id; `won`, `lost` and `tileUsers` hold one count per tile. */
interface TileMarket {
  readonly newUsers: number;
  readonly carriedIn: number;
  readonly churned: number;
  readonly pool: number;
  readonly unserved: number;
  readonly won: readonly Uint32Array[];
  readonly lost: readonly Uint32Array[];
  /** Each company's users after the split. */
  readonly tileUsers: readonly Uint32Array[];
  /** The users each company's teams won (ruling 43), rounded once; 0 for a company that is not launched. */
  readonly teamWon: readonly number[];
}

/**
 * The users a company's teams won (ruling 43): on every tile where its teams are present, the users it won there ×
 * its teams' part of its presence there, summed over the tiles and rounded once. 0 with no team, or none present.
 */
const wonByTeams = (won: Uint32Array, ground: Ground): number => {
  let sum = 0;
  for (let tile = 0; tile < won.length; tile++) {
    const team = ground.team[tile] as number;
    if (team > 0) sum += ((won[tile] as number) * team) / ((ground.office[tile] as number) + team);
  }
  return Math.round(sum);
};

/**
 * Step 6 (B8). The year's new users are spread over the tiles by demand; each launched company loses the career's
 * churn, taken off its tiles in proportion; each tile's pool is its new users, the users churned there and those
 * waiting there, and goes to the launched companies that reach it by pull × presence, × `campaign.pull` on a
 * campaign's tiles. A company's presence is its offices' plus its dev teams' (`groundOf`, rulings 41 and 42), and a
 * company that is not launched has none. A pool nobody reaches is unserved and leaves the market. Fills each desk's
 * market figures.
 */
const splitMarket = (state: MapCareerState, desks: readonly Desk[], config: MapCareerConfig): TileMarket => {
  const { map, turn } = state;
  const rules = rulesForTurn(config, turn);
  const tiles = map.tileCarry.length;
  const launched = new Map(desks.filter((desk) => desk.launched).map((desk) => [desk.company.id, desk]));

  // The year's new users on the whole map (ruling 11).
  const newUsers = yearNewUsers(state, config);
  const lost = state.companies.map(({ id }) => {
    const desk = launched.get(id);
    if (desk === undefined) return new Uint32Array(tiles);
    const { users } = desk.company;
    desk.churned = Math.min(users, Math.round(users * churnRate(desk.quality, desk.plan.price, rules)));
    // Never more than the company's users, which are what its tiles sum to (ruling 9).
    return takeFromTiles(map.tileUsers[id] as Uint32Array, desk.churned);
  });
  const pools = lost.reduce(plus, plus(yearSplit(newUsers, map.grid.demand), map.tileCarry));

  // A launched company's ground, once; a company that is not launched keeps no presence and no boost.
  const grounds = state.companies.map(({ id }) => (launched.has(id) ? groundOf(map, id, config) : null));
  const presence = grounds.map((ground) => ground?.presence ?? new Float64Array(tiles));
  const boost = grounds.map((ground) => ground?.boost ?? new Float64Array(tiles).fill(1));
  const pull = state.companies.map(({ id }) => launched.get(id)?.pull ?? 0);
  const { won, unserved } = splitTileMarket({ pools, presence, pull, boost });

  const pool = sumOf(pools);
  for (const [id, desk] of launched) {
    desk.won = sumOf(won[id] as Uint32Array);
    desk.users = desk.company.users - desk.churned + desk.won;
    desk.share = pool > 0 ? desk.won / pool : 0;
  }
  return {
    newUsers,
    carriedIn: sumOf(map.tileCarry),
    churned: desks.reduce((sum, desk) => sum + desk.churned, 0),
    pool,
    unserved,
    won,
    lost,
    tileUsers: map.tileUsers.map((held, id) => (launched.has(id) ? plus(minus(held, lost[id] as Uint32Array), won[id] as Uint32Array) : held)),
    teamWon: grounds.map((ground, id) => (ground === null ? 0 : wonByTeams(won[id] as Uint32Array, ground))),
  };
};

/**
 * Step 8 (B9). The hires each company wants are the career's; its private candidates come first and the shared pool
 * after: the year's candidates, the card's extras, the people freed last year and everyone laid off this year, never
 * fewer than none, then the private candidates nobody took (ruling 10). Fills each desk's capacity and wanted hires.
 */
const hire = (state: MapCareerState, desks: readonly Desk[], seed: number, config: MapCareerConfig): ReturnType<typeof hireByReach> => {
  const rules = rulesForTurn(config, state.turn);
  const laidOff = desks.reduce((sum, desk) => sum + desk.plan.layoffs, 0);
  const shared = Math.max(0, rules.hiring.candidatesPerTurn + state.modifiers.extraCandidates + state.freedPeople + laidOff);
  for (const desk of desks) {
    desk.capacity = hiringCapacity(desk.recruitingWork, rules);
    desk.wanted = hiresWithinCap(Math.min(desk.capacity, desk.plan.hireLimit ?? desk.capacity), desk.payroll + desk.poachedIn - desk.poachedOut, rules);
  }
  return hireByReach(
    shared,
    desks.map((desk) => ({
      id: desk.company.id,
      hype: desk.company.hype,
      tieKey: firstFloat(seed, state.turn, STREAM.hiringOrder, desk.company.id),
      wanted: desk.wanted,
      private: privateCandidates(state, desk.company.id, config),
    })),
  );
};

/** What the map adds to one company's costs for the year. */
interface MapCosts {
  readonly rent: number;
  readonly compute: number;
  /** The offices and campaigns ordered this turn, paid when they were ordered. */
  readonly orders: number;
  /** A year's upkeep of each dev team the company holds as the year ends (ruling 34). */
  readonly upkeep: number;
  /** The prices of the dev teams hired this turn, paid when they were hired: dollars, not the people `closeAccounts` is told were hired. */
  readonly hired: number;
}

/**
 * Steps 9 and 10 for one company. The career's cost lines in the career's order, with salaries for the people who
 * were not poached away (ruling 4); then the total gains rent, compute on the year's closing users, the turn's
 * one-off costs (ruling 8), and its dev teams' upkeep and the prices of those hired this turn (ruling 34). Cash pays
 * what was not paid when it was ordered. Hype is the career's, and the valuation the career's at the climate a finance
 * hub office gives (ruling 3).
 */
const closeAccounts = (state: MapCareerState, desk: Desk, hired: number, config: MapCareerConfig): MapCosts => {
  const rules = rulesForTurn(config, state.turn);
  const { company, plan } = desk;
  const id = company.id;
  const now = state.companies[id] as Company;
  const book = state.map.books[id] as YearBook;
  const { paid } = book;
  desk.hired = hired;
  desk.headcountEnd = desk.payroll + desk.hired + desk.poachedIn - desk.poachedOut;

  desk.revenue = revenueOf(desk.users, plan.price, rules);
  const salaries = (desk.payroll - desk.poachedOut) * rules.salary;
  const hiringFees = desk.hired * rules.hiring.fee;
  const severance = plan.layoffs * rules.layoff.severance;
  if (company.career !== undefined) desk.office = officeMove(company.career.office, desk.headcountEnd, rules);
  const career = withMoving(
    {
      salaries,
      marketing: plan.marketing,
      hiring: hiringFees,
      poaching: desk.poachFee,
      severance,
      total: salaries + plan.marketing + hiringFees + desk.poachFee + severance,
    },
    desk.office,
  );
  const added: MapCosts = {
    rent: rentOf(state, id, config),
    compute: computeOf(state, id, desk.users, config),
    orders: paid.offices + paid.campaigns,
    upkeep: unitsOf(state.map, id).length * unitUpkeep(state, config),
    hired: hiresPaid(book),
  };
  desk.costs = { ...career, total: career.total + added.rent + added.compute + added.orders + added.upkeep + added.hired };
  desk.cash = now.cash + desk.revenue - (desk.costs.total - added.orders - paid.poaching - added.hired);
  desk.profitable = desk.revenue >= desk.costs.total;
  desk.runway = runwayOf(desk.cash, desk.revenue, desk.costs.total);

  const launch = desk.launchedNow ? rules.hype.launch : 0;
  const raise = desk.raise ? rules.hype.raise : 0;
  const grew = company.usersAtLastClose > 0 && desk.users >= company.usersAtLastClose * (1 + rules.hype.growthThreshold);
  const growth = grew ? rules.hype.growth : 0;
  const layoffs = plan.layoffs > 0 ? rules.layoff.hype : 0;
  const end = round4(clamp(company.hype * (1 - rules.hype.decay) + launch + raise + growth + layoffs + desk.listingHype, 0, 100));
  desk.hype = { start: company.hype, end, launch, raise, growth, layoffs };
  desk.valuation = closingValuation(valuationOf(desk.users, end, climateFor(state, id, config), rules), now, desk.listing !== null, rules);
  return added;
};

/**
 * One company as the year closes, as the career closes its books. What it carries forward as last year's costs
 * leaves out the moving bill and everything paid when it was ordered: offices, campaigns and a poach (ruling 8), and
 * `teamPrices`, what it paid for the dev teams it hired this turn. The teams' upkeep stays in, as rent does (ruling 34).
 */
const closeBooks = (desk: Desk, paid: YearBook["paid"], teamPrices: number, turn: number, config: MapCareerConfig): Company => {
  const rules = rulesForTurn(config, turn);
  const { company } = desk;
  const left = desk.out !== null;
  return {
    ...company,
    cash: desk.cash,
    headcount: left ? 0 : desk.headcountEnd,
    users: left ? 0 : desk.users,
    quality: desk.quality,
    launched: desk.launched,
    hype: desk.hype.end,
    price: desk.plan.price,
    founderEquity: desk.equity,
    investorSeats: desk.investorSeats,
    lastRaise: desk.raise ? { turn, percent: desk.raise.percent, amount: desk.raise.amount } : company.lastRaise,
    lastQuarter: {
      qualityAtOpen: company.quality,
      hypeAtOpen: company.hype,
      usersAtOpen: company.usersAtLastClose,
      usersLostToEvent: Math.max(0, company.usersAtLastClose - company.users),
      usersChurned: desk.churned,
      usersWon: desk.won,
      joined: desk.hired + desk.poachedIn,
      left: desk.plan.layoffs + desk.poachedOut + Math.max(0, company.headcountAtLastClose - company.headcount),
    },
    out: desk.out !== null ? { turn, reason: desk.out, users: desk.users, headcount: desk.headcountEnd } : null,
    lastPlan: desk.plan,
    usersAtLastClose: left ? 0 : desk.users,
    headcountAtLastClose: left ? 0 : desk.headcountEnd,
    lastRevenue: desk.revenue,
    lastCosts: desk.costs.total - (desk.costs.moving ?? 0) - paid.offices - paid.campaigns - paid.poaching - teamPrices,
    lastPull: desk.launched ? desk.pull : null,
    ...(company.career === undefined
      ? {}
      : {
          career: {
            ...company.career,
            qualityAtLastClose: desk.quality,
            office: desk.office === null ? company.career.office : desk.office.to,
            listed: desk.listing === null ? company.career.listed : { turn, ...desk.listing },
            rescue: desk.rescue === null ? company.career.rescue : { turn, reason: desk.rescue.reason },
            qualified: company.career.qualified || (desk.users >= rules.ipo.users && desk.profitable),
          },
        }),
  };
};

/** A newcomer's home (B6): the city that is not a consumer metro with the fewest offices, the lower id on a tie. */
const newcomerHome = (map: MapState, offices: readonly Office[]): number => {
  let home: { readonly id: number; readonly offices: number } | null = null;
  for (const city of map.cities) {
    if (city.type === "consumerMetro") continue;
    const count = offices.filter((office) => office.cityId === city.id).length;
    if (home === null || count < home.offices || (count === home.offices && city.id < home.id)) home = { id: city.id, offices: count };
  }
  if (home === null) throw new Error("The map has no city for a newcomer's home.");
  return home.id;
};

/**
 * For each tile, the city its users are counted under in the log: the nearest within `demand.radius`, the lower id
 * on a tie, and -1 for a tile near none.
 */
const cityByTile = (map: MapState, config: MapCareerConfig): Int16Array => {
  const { width, height } = map.grid;
  const nearest = new Int16Array(width * height).fill(-1);
  const distance = new Uint16Array(width * height);
  for (const city of map.cities) {
    for (const tile of tilesWithin(city.tile, config.map.demand.radius, width, height)) {
      const here = tileDistance(city.tile, tile, width);
      const held = nearest[tile] as number;
      if (held === -1 || here < (distance[tile] as number) || (here === distance[tile] && city.id < held)) {
        nearest[tile] = city.id;
        distance[tile] = here;
      }
    }
  }
  return nearest;
};

/** Counts per tile summed by city id; a tile near no city is counted nowhere. */
const byCity = (counts: Uint32Array, cities: Int16Array, cityCount: number): number[] => {
  const sums = new Array<number>(cityCount).fill(0);
  counts.forEach((count, tile) => {
    const city = cities[tile] as number;
    if (city >= 0) sums[city] = (sums[city] as number) + count;
  });
  return sums;
};

/** A map log in which nothing happened: what a year resolved after the game's end returns. */
const emptyMapLog = (state: MapCareerState): MapLog => {
  const zeros = (): number[] => state.companies.map(() => 0);
  const noCities = (): number[] => state.map.cities.map(() => 0);
  return {
    actions: state.companies.map(() => []),
    events: state.companies.map(() => []),
    wonByCity: state.companies.map(noCities),
    lostByCity: state.companies.map(noCities),
    unserved: 0,
    privateHires: zeros(),
    rent: zeros(),
    compute: zeros(),
    orders: zeros(),
  };
};

/** What the year's deals leave of the companies, the offices, the dev teams, the users by tile and the fog, and one log entry a deal. */
interface Merger {
  readonly companies: readonly Company[];
  readonly offices: readonly Office[];
  readonly units: readonly MapUnit[];
  readonly tileUsers: readonly Uint32Array[];
  readonly fog: readonly Uint8Array[];
  readonly log: readonly BuyoutClosed[];
}

/**
 * The year's deals closed, each in the order accepted (B11, rulings 47 to 49), once every company's books are closed and
 * the ones that went out have left the map. `after` is what the map holds with no deal: the companies as they closed, the
 * offices and teams of those still in the game, and each one's users by tile. `rows` is each company's users by tile as
 * the market left them, a bought company's among them; `map` is the map as the year closed, with the bought company's
 * offices and teams still on it.
 *
 * A deal whose buyer is out as the year closes, for any reason, takes nothing: the target's users wait on their tiles
 * (the caller leaves them out of `after`) and its whole head count is freed. Otherwise, in this order: the target's
 * users are added to the buyer's, tile by tile; its people join up to the last office's size and the rest are freed;
 * its closing cash, when above $0, is added to the buyer's; each of its offices in a city where the buyer has none
 * becomes a branch of the buyer's, and the rest close; its dev teams, lowest number first, join up to the buyer's cap
 * counted with those branches, under the buyer's lowest free numbers, and the rest disband; and the buyer's view is
 * worked out again, which takes nothing of the target's fog. The buyer's office is left as it is: if it is now too small,
 * the career's own move comes as next year closes.
 */
const mergeDeals = (
  map: MapState,
  deals: readonly BuyoutDeal[],
  after: Pick<Merger, "companies" | "offices" | "units" | "tileUsers">,
  rows: readonly Uint32Array[],
  turn: number,
  config: MapCareerConfig,
): Merger => {
  const seats = peopleCap(rulesForTurn(config, turn).career);
  let { companies, offices, units, tileUsers } = after;
  let fog = map.fog;
  const log: BuyoutClosed[] = [];
  for (const deal of deals) {
    const { buyerId, targetId } = deal;
    const target = companies[targetId] as Company;
    const gone = target.out as NonNullable<Company["out"]>;
    if ((companies[buyerId] as Company).out !== null) {
      log.push({ ...deal, taken: false, users: 0, people: 0, freed: gone.headcount, cash: 0, offices: [], teams: 0 });
      continue;
    }
    // People: up to the last office's size, counted as the buyer's head count stands, never under 0.
    const people = Math.max(0, Math.min(gone.headcount, seats - (companies[buyerId] as Company).headcount));
    const cash = Math.max(0, target.cash);
    companies = companies.map((each) =>
      each.id === buyerId
        ? {
            ...each,
            users: each.users + gone.users,
            usersAtLastClose: each.usersAtLastClose + gone.users,
            headcount: each.headcount + people,
            headcountAtLastClose: each.headcountAtLastClose + people,
            cash: each.cash + cash,
          }
        : each,
    );
    tileUsers = tileUsers.map((row, id) => (id === buyerId ? plus(row, rows[targetId] as Uint32Array) : row));

    // Offices: the target's, in the map's order, in a city where the buyer has none, counting those just gained.
    const cities = new Set(offices.filter((office) => office.companyId === buyerId).map((office) => office.cityId));
    const gained: Office[] = [];
    for (const office of map.offices) {
      if (office.companyId !== targetId || cities.has(office.cityId)) continue;
      cities.add(office.cityId);
      gained.push({ companyId: buyerId, cityId: office.cityId, hq: false, openedTurn: turn + 1 });
    }
    offices = [...offices, ...gained];

    // Teams: the cap is the buyer's with the branches it now holds; the target's, lowest number first, take the room.
    const standing: MapState = { ...map, offices, units };
    const room = Math.max(0, unitCap(standing, buyerId, config) - unitsOf(standing, buyerId).length);
    const joined = unitsOf(map, targetId).slice(0, room);
    for (const team of joined) {
      const number = nextUnitNumber({ ...map, units }, buyerId);
      units = [...units, { ...team, companyId: buyerId, number, hiredTurn: turn + 1 }].sort((a, b) => a.companyId - b.companyId || a.number - b.number);
    }

    // View: worked out from the buyer's offices and teams as they now stand.
    fog = refreshView({ ...map, offices, units, fog }, buyerId, config).fog;
    log.push({
      ...deal,
      taken: true,
      users: gone.users,
      people,
      freed: gone.headcount - people,
      cash,
      offices: gained.map((office) => office.cityId).sort((a, b) => a - b),
      teams: joined.length,
    });
  }
  return { companies, offices, units, tileUsers, fog, log };
};

/**
 * The year resolved: the career's fourteen steps on the year books the turns have written (B1). Throws unless the
 * year is open and every mover has ended its turn. The state it returns has the career's keys in the career's order,
 * then `map`, with the year closed and every book fresh.
 */
export const endYear = (state: MapCareerState, seed: number, config: MapCareerConfig = MAP_CAREER): { state: MapCareerState; log: MapYearLog } => {
  const { map, ...game } = state;
  const { turn } = game;
  if (!map.open) throw new Error("The year has not been opened.");
  const waiting = map.turnOrder[map.mover];
  if (waiting !== undefined) throw new Error(`${(state.companies[waiting] as Company).name} has yet to end its turn.`);
  // Every number this year is read from the year's own numbers. The next year's card is drawn on the game's config.
  const rules = rulesForTurn(config, turn);

  // The year's deals as the books hold them, in the order accepted, read before anything closes (ruling 47).
  const deals = pendingBuyouts(map);
  const bought = new Set(deals.map((deal) => deal.targetId));

  // 1–3. Settings, layoffs, and the raise, listing and poach the turn already settled.
  const desks = state.companies.filter((company) => company.out === null).map((company) => openDesk(state, company, config));
  const deskOf = (id: CompanyId): Desk | undefined => desks.find((desk) => desk.company.id === id);

  // 4–5. Work and product. The catch-up bonus looks at rivals' quality as the year opened. Each company's dev teams
  // add their work where they stand now, a tile's crowd counting every company's teams (ruling 33); it is worked out
  // once, by company id, 0 for a company with no desk, and the log shows it.
  const ceiling = heldCeiling(state.event, config);
  const teamWork = state.companies.map(({ id }) => (deskOf(id) === undefined ? 0 : unitWork(map, id, config)));
  for (const desk of desks) {
    const rivals = desks.filter((other) => other !== desk && other.company.launched).map((other) => other.company.quality);
    doWork(state, desk, rivals.length > 0 ? Math.max(...rivals) : -1, ceiling, teamWork[desk.company.id] as number, config);
  }

  // 6. The market, tile by tile. 7. No poach here: each was settled when it was ordered.
  const market = splitMarket(state, desks, config);

  // 8. Hiring: private candidates first, then the shared pool.
  const hiring = hire(state, desks, seed, config);

  // 9–10. Revenue and costs, then hype and the closing valuation.
  const mapCosts = new Map<CompanyId, MapCosts>();
  for (const desk of desks) mapCosts.set(desk.company.id, closeAccounts(state, desk, hiring.hired[desk.company.id] ?? 0, config));

  // 11–13. Endings, as the career: a first failure is a rescue, and only the last year gives an outcome. A company that has
  // agreed to be bought goes out as "acquired" with no failure test: no bankruptcy, no board vote and no rescue, whatever its
  // cash (ruling 47). No bid is allowed in the last year, so the ranking below never meets a deal.
  const stakeOf = (desk: Desk): number => founderStake(desk.equity, desk.valuation);
  let outcome: Outcome | null = null;
  for (const desk of desks) {
    if (bought.has(desk.company.id)) {
      desk.out = "acquired";
      continue;
    }
    const failure = failureOf(desk, !boardPaused(desk.company, turn), seed, turn, rules);
    if (failure === null) continue;
    if (desk.company.career?.rescue === null) rescue(desk, failure, climateFor(state, desk.company.id, config), rules);
    else desk.out = failure;
  }
  if (turn >= rules.game.maxTurns) {
    const survivors = desks.filter((desk) => desk.out === null);
    if (survivors.length === 0) outcome = { kind: "wipeout", turn, winnerId: null };
    else outcome = { kind: "turnLimit", turn, winnerId: best(survivors, stakeOf, (d) => d.valuation).company.id };
  }

  // Close the books. A company that goes out leaves the map: its offices close, its dev teams go (ruling 36), and
  // its users wait on their tiles for next year's pools, unless a buyer that is still in the game as the year closes
  // takes them (ruling 48). Nothing else is carried: every pool was handed out whole or was unserved (ruling 9). No
  // company that is out keeps an office or a team, so a seat a newcomer takes has none, even one it takes as this year closes.
  const gone = new Set(desks.filter((desk) => desk.out !== null).map((desk) => desk.company.id));
  const closedBooks: Company[] = state.companies.map((company) => {
    const desk = deskOf(company.id);
    const book = map.books[company.id] as YearBook;
    return desk === undefined ? company : closeBooks(desk, book.paid, hiresPaid(book), turn, config);
  });
  const tiles = map.tileCarry.length;
  const taken = new Set(deals.filter((deal) => closedBooks[deal.buyerId]?.out === null).map((deal) => deal.targetId));
  const merger = mergeDeals(
    map,
    deals,
    {
      companies: closedBooks,
      offices: map.offices.filter((office) => closedBooks[office.companyId]?.out === null),
      units: map.units.filter((unit) => closedBooks[unit.companyId]?.out === null),
      tileUsers: market.tileUsers.map((held, id) => (gone.has(id) ? new Uint32Array(tiles) : held)),
    },
    market.tileUsers,
    turn,
    config,
  );
  const closed = merger.companies;
  const { units } = merger;
  let offices = merger.offices;
  let tileUsers = merger.tileUsers;
  // The people of a bought company reach the shared pool only through its deal (the part that found no room, or all of
  // them when the deal is not taken); the others' who went out, as the career has it.
  const freedPeople =
    desks.reduce((sum, desk) => (desk.out !== null && desk.out !== "acquired" ? sum + desk.headcountEnd : sum), 0) +
    merger.log.reduce((sum, deal) => sum + deal.freed, 0);
  let tileCarry = market.tileUsers.reduce((carry, row, id) => (gone.has(id) && !taken.has(id) ? plus(carry, row) : carry), new Uint32Array(tiles));
  const carriedOut = sumOf(tileCarry);

  // 14. If the game goes on: newcomers take the seats rivals left, each with a new home and a fresh fog; the climate
  // and the wave tick down; and next year's card is drawn and applied, so it can hit a newcomer. Users a card takes
  // come off that company's tiles in proportion and wait there.
  let fog = merger.fog;
  let companies: readonly Company[] = closed;
  let next: GameState = { ...game, companies: closed, carryOverUsers: carriedOut, freedPeople, outcome };
  let entrants: CompanyId[] = [];
  let nextEvent: ActiveEvent | null = null;
  if (outcome === null) {
    const newcomers = seatNewcomers(closed, turn + 1, seed, config);
    entrants = newcomers.entrants;
    for (const id of entrants) offices = [...offices, { companyId: id, cityId: newcomerHome(map, offices), hq: true, openedTurn: turn + 1 }];
    // The map a newcomer's fog is drawn from holds no team of the company whose seat it takes.
    const housed: MapState = { ...map, offices, units };
    fog = fog.map((own, id) => (entrants.includes(id) ? freshFog(housed, id, config) : own));

    const event = drawEvent(newcomers.companies, turn + 1, seed, config);
    let context: EventContext = { companies: newcomers.companies, climate: tickClimate(state.climate), modifiers: NEUTRAL_MODIFIERS, carryOverUsers: carriedOut };
    if (state.wave !== undefined) context = { ...context, wave: tickClimate(state.wave) };
    if (event !== null) context = applyEvent(context, event, config);
    for (const { id, users } of context.companies) {
      const held = tileUsers[id] as Uint32Array;
      const over = sumOf(held) - users;
      if (over <= 0) continue;
      const taken = takeFromTiles(held, over);
      tileUsers = tileUsers.map((row, owner) => (owner === id ? minus(row, taken) : row));
      tileCarry = plus(tileCarry, taken);
    }
    companies = context.companies;
    nextEvent = event;
    next = {
      turn: turn + 1,
      companies,
      carryOverUsers: sumOf(tileCarry),
      freedPeople,
      climate: context.climate,
      event,
      modifiers: context.modifiers,
      outcome: null,
    };
    if (context.wave !== undefined) next = { ...next, wave: context.wave };
  }

  const zeros = state.companies.map(() => 0);
  const closedMap: MapState = {
    ...map,
    offices,
    units,
    tileUsers,
    tileCarry,
    fog,
    turnOrder: [],
    mover: 0,
    ordersLeft: zeros,
    actionsTaken: zeros.slice(),
    campaigns: [],
    poached: [],
    open: false,
    books: companies.map(emptyBook),
    // What each company closed at, after the exit step so a rescue's new valuation counts: 0 for a seat that had no desk
    // or went out, a newcomer's included. A buyout's price and its weakness are read from it next year.
    lastValuation: state.companies.map(({ id }) => {
      const desk = deskOf(id);
      return desk !== undefined && desk.out === null ? desk.valuation : 0;
    }),
  };

  // The career's log, key for key; a career's log names the seats newcomers took, last and always.
  const career: TurnLog = {
    turn,
    event: state.event,
    climateMultiplier: state.climate.multiplier,
    market: { newUsers: market.newUsers, carriedIn: market.carriedIn, churned: market.churned, pool: market.pool, carriedOut },
    hiring: { candidates: hiring.candidates, picks: hiring.picks },
    companies: state.companies.map((company) => {
      const desk = deskOf(company.id);
      return desk === undefined ? null : reportOf(desk, rules);
    }),
    nextEvent,
    outcome,
    entrants,
  };
  const cities = cityByTile(map, config);
  const perCity = (counts: readonly Uint32Array[]): number[][] => counts.map((row) => byCity(row, cities, map.cities.length));
  const costOf = (line: keyof MapCosts): number[] => state.companies.map(({ id }) => mapCosts.get(id)?.[line] ?? 0);
  // The dev teams' block is in the log only of a year with teams: one held as the year ended, or one hired (ruling 40).
  const teamsThisYear = map.units.length > 0 || map.books.some((book) => book.events.some((event) => event.kind === "unitHired"));
  const mapLog: MapLog = {
    actions: map.books.map((book) => book.actions),
    events: map.books.map((book) => book.events),
    wonByCity: perCity(market.won),
    lostByCity: perCity(market.lost),
    unserved: market.unserved,
    privateHires: state.companies.map(({ id }) => hiring.privateHired[id] ?? 0),
    rent: costOf("rent"),
    compute: costOf("compute"),
    orders: costOf("orders"),
    // Only the first year's log says how the map was drawn; no later log has the key.
    ...(turn === 1 ? { generated: map.generated } : {}),
    // The deals the year closed, in the order accepted; the key is in the log of a year with one.
    ...(merger.log.length > 0 ? { buyouts: merger.log } : {}),
    // The users the teams won are counted only where a team has presence (ruling 43); with that at 0 the block is as it was.
    ...(teamsThisYear
      ? {
          units: {
            work: teamWork,
            upkeep: costOf("upkeep"),
            hired: costOf("hired"),
            ...(config.map.reach.teamPresence > 0 ? { won: market.teamWon } : {}),
          },
        }
      : {}),
  };

  return { state: { ...next, map: closedMap }, log: { career, map: mapLog } };
};

/**
 * A whole year from a record: the year opened, each mover's actions applied in turn order, each turn ended (a list
 * need not end with `endTurn`; an empty list and null both keep last year's settings, ruling 14), and the year
 * resolved. Throws the block reason of an action that is not allowed. On a game that is over nothing happens.
 */
export const resolveYear = (
  state: MapCareerState,
  actions: readonly (readonly MapAction[] | null)[],
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
): { state: MapCareerState; log: MapYearLog } => {
  if (state.outcome !== null) return { state, log: { career: closedLog(state), map: emptyMapLog(state) } };
  let year = startYear(state, seed, config).state;
  for (const id of year.map.turnOrder) {
    for (const action of actions[id] ?? []) year = applyAction(year, id, action, seed, config).state;
    if (year.map.turnOrder[year.map.mover] === id) year = applyAction(year, id, { kind: "endTurn" }, seed, config).state;
  }
  return endYear(year, seed, config);
};
