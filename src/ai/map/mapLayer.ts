// The map layer of a map bot (docs/map-career-rules.md, B14, and rulings 15, 22 and 24 to 27): which order it takes
// next. A rival scores every order the rules allow that leaves it its style's runway (an office, a campaign, a scout)
// and takes the best above 0. The baseline expands, and scouts when it will not. A bot reads its own company in full,
// its rivals and their offices only through `mapViewFor`, and demand only on tiles its fog has seen.
//
// A rival's choice rolls from the `mapCpu` stream, keyed by the company and advanced by the actions it has taken this
// year, so a turn is a pure function of the state and the seed.

import type { MapCareerConfig, MapCpuPersonality } from "../../config";
import { isCpuKind, rulesForTurn } from "../../engine/career";
import { churnRate } from "../../engine/formulas";
import { nextFloat01, STREAM, streamSeed } from "../../engine/rng";
import type { Company, CompanyId, PublicCompany } from "../../engine/types";
import { actionBlocker } from "../../map/actions";
import { buyoutOdds, buyoutPrice } from "../../map/buyout";
import { citySeen } from "../../map/fog";
import { tileDistance, tilesWithin } from "../../map/hex";
import { branchRent, campaignCost, offWork, openingCost, runwayAfter, yearNewUsers } from "../../map/money";
import { estimateMarket } from "../../map/project";
import type { MarketEstimate } from "../../map/project";
import { branchesOf, citiesInRange, cityOf, officeRadius, officesOf, presenceOf } from "../../map/reach";
import type { City, MapAction, MapCareerState, MapCompanyView, TileIndex } from "../../map/types";
import { mapViewFor } from "../../map/view";

/** An order a bot may take now, and what it expects of it: dollars for an office or a campaign, tiles for a scout. */
export interface ScoredOrder {
  readonly action: MapAction;
  readonly score: number;
}

/** The seen cities, in id order, where the company may open an office now. */
const candidatesOf = (state: MapCareerState, companyId: CompanyId, view: MapCompanyView, config: MapCareerConfig): City[] =>
  view.cities
    .filter((city) => actionBlocker(state, companyId, { kind: "openOffice", cityId: city.id }, config) === null)
    .sort((a, b) => a.id - b.id);

/** The seen tiles a branch in the city would reach that the company does not reach now. */
const newlyReached = (state: MapCareerState, companyId: CompanyId, city: City, presence: Float64Array, config: MapCareerConfig): TileIndex[] => {
  const { width, height } = state.map.grid;
  const fog = state.map.fog[companyId] as Uint8Array;
  return tilesWithin(city.tile, config.map.reach.branchRadius, width, height).filter(
    (tile) => presence[tile] === 0 && (fog[tile] as number) > 0,
  );
};

/** Years of runway after an order (ruling 24): the rules' own, `runwayAfter` (src/map/money.ts). */
export const orderRunway = (state: MapCareerState, companyId: CompanyId, cost: number, rent: number, config: MapCareerConfig): number | null =>
  runwayAfter(state, companyId, cost, rent, config);

export const leavesRunway = (runway: number | null, least: number): boolean => runway === null || runway >= least;

/** The stream of one decision of a rival: its own in the year, then the count of the actions it has taken. */
const decisionStream = (state: MapCareerState, companyId: CompanyId, seed: number): number =>
  streamSeed(streamSeed(seed, state.turn, STREAM.mapCpu, companyId), state.map.actionsTaken[companyId] as number, STREAM.mapCpu);

/** The expand scores of `rivalScores` drawn from a stream, and the stream after their draws. */
const expansionScores = (
  state: MapCareerState,
  companyId: CompanyId,
  personality: MapCpuPersonality,
  stream: number,
  config: MapCareerConfig,
): { readonly scores: { readonly cityId: number; readonly score: number }[]; readonly rng: number } => {
  const { map, turn } = state;
  const view = mapViewFor(state, companyId);
  const candidates = candidatesOf(state, companyId, view, config);
  if (candidates.length === 0) return { scores: [], rng: stream };

  const rules = rulesForTurn(config, turn);
  const { self } = view.career;
  const { rentYears, favour } = config.map.cpu;
  const presence = presenceOf(map, companyId, config);
  const inSight = { ...map, offices: view.offices };
  const rivals = state.companies
    .filter((rival) => rival.id !== companyId && rival.launched && rival.out === null)
    .map((rival) => presenceOf(inSight, rival.id, config));
  const held = view.career.rivals.filter((rival) => rival.out === null).reduce((sum, rival) => sum + rival.users, self.users);
  const usersValue = (held + yearNewUsers(state, config)) * rules.priceTiers[self.price].price * rentYears * personality.expandWeight;
  const cost = openingCost(state, companyId, config);

  let rng = stream;
  const scores = candidates.map((city) => {
    const draw = nextFloat01(rng);
    rng = draw.rng;
    const opened = { ...map, offices: [...map.offices, { companyId, cityId: city.id, hq: false, openedTurn: turn }] };
    const after = presenceOf(opened, companyId, config);
    let reached = 0;
    for (const tile of newlyReached(state, companyId, city, presence, config)) {
      const own = after[tile] as number;
      const theirs = rivals.reduce((sum, rival) => sum + (rival[tile] as number), 0);
      reached += ((map.grid.demand[tile] as number) * own) / (own + theirs);
    }
    const favoured = personality.favours.includes(city.type) ? 1 + favour : 1;
    const value = reached * usersValue * favoured - (cost + rentYears * branchRent(state, city.id, config));
    return { cityId: city.id, score: value * (1 + rules.cpu.noise * (draw.value - 0.5)) };
  });
  return { scores, rng };
};

/**
 * A rival's expand score for each seen city in range where it may open an office, in id order (ruling 15). A city
 * scores (the demand newly reached × the company's expected share there) × the users in the market × its tier's price
 * × `cpu.rentYears` × its expand weight × (1 + `cpu.favour` for a favoured city type), less the opening cost and
 * `cpu.rentYears` of the branch's rent; then × (1 + noise × (draw − 0.5)). The users in the market are the year's new
 * users plus the users of every company still in the game, its own and its rivals' public counts. Its expected share
 * on a tile is its presence there after opening over that plus the presence of every launched rival still in the game
 * from the offices it can see. Each city draws its noise in turn, so a score is the same whichever cities the runway
 * then rules out.
 */
export const rivalScores = (
  state: MapCareerState,
  companyId: CompanyId,
  personality: MapCpuPersonality,
  seed: number,
  config: MapCareerConfig,
): { readonly cityId: number; readonly score: number }[] =>
  expansionScores(state, companyId, personality, decisionStream(state, companyId, seed), config).scores;

/**
 * A rival's expansions as orders, in city order, and the stream after their draws: each scored city whose branch
 * leaves the company its style's runway (ruling 24). None, and no draw, for a company at its style's most branches.
 */
const expansionOrders = (
  state: MapCareerState,
  companyId: CompanyId,
  personality: MapCpuPersonality,
  stream: number,
  config: MapCareerConfig,
): { readonly orders: ScoredOrder[]; readonly rng: number } => {
  if (branchesOf(state.map, companyId).length >= personality.maxBranches) return { orders: [], rng: stream };
  const { scores, rng } = expansionScores(state, companyId, personality, stream, config);
  const cost = openingCost(state, companyId, config);
  const orders = scores
    .filter(({ cityId }) => leavesRunway(orderRunway(state, companyId, cost, branchRent(state, cityId, config), config), personality.minRunway))
    .map(({ cityId, score }): ScoredOrder => ({ action: { kind: "openOffice", cityId }, score }));
  return { orders, rng };
};

/** The action of the best score above 0, the first listed on a tie; null when no score is above 0. */
const bestOrder = (orders: readonly ScoredOrder[]): MapAction | null => {
  let best: ScoredOrder | null = null;
  for (const order of orders) if (order.score > (best?.score ?? 0)) best = order;
  return best?.action ?? null;
};

/**
 * The baseline's expansion: the city whose branch reaches the most demand it does not reach yet, lowest id on a tie.
 * None while a branch would leave fewer than `baseline.minWorkers` people at work (ruling 22): the head count less
 * everyone off work now and the new branch's `offices.staff`.
 */
const baselineExpansion = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): MapAction | null => {
  const { headcount } = state.companies[companyId] as Company;
  if (headcount - offWork(state, companyId, config) - config.map.offices.staff < config.map.baseline.minWorkers) return null;
  const { demand } = state.map.grid;
  const presence = presenceOf(state.map, companyId, config);
  let best: number | null = null;
  let bestScore = 0;
  for (const city of candidatesOf(state, companyId, mapViewFor(state, companyId), config)) {
    const score = newlyReached(state, companyId, city, presence, config).reduce((sum, tile) => sum + (demand[tile] as number), 0);
    const runway = orderRunway(state, companyId, openingCost(state, companyId, config), branchRent(state, city.id, config), config);
    if (score > bestScore && leavesRunway(runway, config.map.baseline.minRunway)) {
      best = city.id;
      bestScore = score;
    }
  }
  return best === null ? null : { kind: "openOffice", cityId: best };
};

/**
 * The office the company opens next, or null: among the seen cities in range where it may open one, the best score
 * above 0 that leaves it the runway it needs. A computer seat scores as a rival, with its style's weights, and never
 * passes its style's most branches; any other seat scores as the baseline, and keeps its people at work.
 */
export const expandChoice = (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig): MapAction | null => {
  const { controller } = state.companies[companyId] as Company;
  return isCpuKind(controller)
    ? bestOrder(expansionOrders(state, companyId, config.map.cpu.personalities[controller], decisionStream(state, companyId, seed), config).orders)
    : baselineExpansion(state, companyId, config);
};

/**
 * A scout and its score, or null: of the tiles within `fog.scoutRange` of an office, the one nearest to the unexplored
 * tile nearest the company's offices (lowest index on a tie, both times). Its score is the number of unexplored tiles
 * it would reveal. null when that is 0 or the scout may not be ordered.
 */
export const scoutOrder = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): ScoredOrder | null => {
  const { map } = state;
  const { width, height } = map.grid;
  const fog = map.fog[companyId] as Uint8Array;
  const centres = officesOf(map, companyId).map((office) => cityOf(map, office.cityId).tile);
  if (centres.length === 0) return null;

  let target: TileIndex | null = null;
  let targetDistance = Infinity;
  for (let tile = 0; tile < fog.length; tile++) {
    if (fog[tile] !== 0) continue;
    const distance = Math.min(...centres.map((centre) => tileDistance(centre, tile, width)));
    if (distance < targetDistance) {
      target = tile;
      targetDistance = distance;
    }
  }
  if (target === null) return null;

  const { scoutRange, scoutRadius } = config.map.fog;
  const inRange = [...new Set(centres.flatMap((centre) => tilesWithin(centre, scoutRange, width, height)))].sort((a, b) => a - b);
  let tile: TileIndex | null = null;
  let tileDistanceToTarget = Infinity;
  for (const option of inRange) {
    const distance = tileDistance(option, target, width);
    if (distance < tileDistanceToTarget) {
      tile = option;
      tileDistanceToTarget = distance;
    }
  }
  if (tile === null) return null;
  const score = tilesWithin(tile, scoutRadius, width, height).filter((near) => fog[near] === 0).length;
  if (score === 0) return null;
  const action: MapAction = { kind: "scout", tile };
  return actionBlocker(state, companyId, action, config) === null ? { action, score } : null;
};

/** The baseline's scout, when `baseline.scouts`: `scoutOrder`'s, or null. */
export const scoutChoice = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): MapAction | null =>
  config.map.baseline.scouts ? (scoutOrder(state, companyId, config)?.action ?? null) : null;

/**
 * A launched company's campaign score for each city where it has an office and may campaign now, in id order
 * (ruling 27). A city scores the users expected in this year's pools on the tiles its office there reaches where a
 * rival in sight is present, × `cpu.campaignGain` × the style's campaign weight × its tier's price, less the
 * campaign's cost; then × (1 + noise × (draw − 0.5)), one draw a city from `rng`. The users expected on a tile are the
 * year's new users there, the users waiting there, the rivals' expected churn there and the company's own users there
 * × its churn rate at the quality and price it has now. `market` is `estimateMarket` for the same state and company.
 */
export const campaignScores = (
  state: MapCareerState,
  companyId: CompanyId,
  personality: MapCpuPersonality,
  rng: number,
  config: MapCareerConfig,
  market?: MarketEstimate,
): { readonly cityId: number; readonly score: number }[] => {
  const { map } = state;
  const self = state.companies[companyId] as Company;
  if (!self.launched) return [];
  const offices = officesOf(map, companyId)
    .filter((office) => actionBlocker(state, companyId, { kind: "campaign", cityId: office.cityId }, config) === null)
    .sort((a, b) => a.cityId - b.cityId);
  if (offices.length === 0) return [];

  const rules = rulesForTurn(config, state.turn);
  const { width, height } = map.grid;
  const { base, rivalChurn, rivalWeight } = market ?? estimateMarket(state, companyId, config);
  const own = map.tileUsers[companyId] as Uint32Array;
  const churn = churnRate(self.quality, self.price, rules);
  const perUser = config.map.cpu.campaignGain * personality.campaignWeight * rules.priceTiers[self.price].price;
  const cost = campaignCost(state, config);

  let stream = rng;
  return offices.map((office) => {
    const draw = nextFloat01(stream);
    stream = draw.rng;
    let users = 0;
    for (const tile of tilesWithin(cityOf(map, office.cityId).tile, officeRadius(office, config), width, height)) {
      if ((rivalWeight[tile] as number) <= 0) continue;
      users += (base[tile] as number) + (rivalChurn[tile] as number) + (own[tile] as number) * churn;
    }
    return { cityId: office.cityId, score: (users * perUser - cost) * (1 + rules.cpu.noise * (draw.value - 0.5)) };
  });
};

/** How many cities are open to the company (ruling 26): seen, with no office of its own, within `offices.expansionRange` of one. */
const openCities = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): number => {
  const { map } = state;
  const own = new Set(officesOf(map, companyId).map((office) => office.cityId));
  return citiesInRange(map, companyId, config.map.offices.expansionRange).filter((cityId) => !own.has(cityId) && citySeen(map, companyId, cityId)).length;
};

/**
 * A style that buys: a bid for each other company, by id, that the rules allow, whose board agrees at `buyout.botBidAt`
 * or more and whose price leaves the company its style's runway (rulings 24 and 50). Its score is the target's users at
 * its tier's price for `buyout.botYears` years, less the price, then × (1 + noise × (draw − 0.5)): the target's public
 * users and tier, and the first number of a stream of the bid's own, keyed by the target, so that no expansion's or
 * campaign's draw moves. None, and nothing drawn, when the style does not buy or `buyout.perYear` is 0.
 */
const bidOrders = (state: MapCareerState, companyId: CompanyId, personality: MapCpuPersonality, seed: number, config: MapCareerConfig): ScoredOrder[] => {
  const { buyout } = config.map;
  if (!personality.buys || buyout.perYear <= 0) return [];
  const orders: ScoredOrder[] = [];
  const rules = rulesForTurn(config, state.turn);
  let rivals: readonly PublicCompany[] | null = null;
  for (const target of state.companies) {
    const targetId = target.id;
    const action: MapAction = { kind: "buyout", targetId };
    if (targetId === companyId || actionBlocker(state, companyId, action, config) !== null) continue;
    if (buyoutOdds(state, companyId, targetId, config).chance < buyout.botBidAt) continue;
    const price = buyoutPrice(state, targetId, config);
    if (!leavesRunway(orderRunway(state, companyId, price, 0, config), personality.minRunway)) continue;
    // What the company reads of the target is its public record, made once a call and only when a bid is to be scored.
    rivals ??= mapViewFor(state, companyId).career.rivals;
    const rival = rivals.find((each) => each.id === targetId) as PublicCompany;
    const draw = nextFloat01(streamSeed(decisionStream(state, companyId, seed), 1 + targetId, STREAM.mapCpu)).value;
    orders.push({ action, score: (rival.users * rules.priceTiers[rival.price].price * buyout.botYears - price) * (1 + rules.cpu.noise * (draw - 0.5)) });
  }
  return orders;
};

/**
 * Every order a rival may take now, with its score (ruling 25): its expansions, then its campaigns, each in city
 * order, then its bids, by target id, then its scout. An expansion or a campaign is listed only if it leaves the company
 * its style's runway (ruling 24), and a bid by ruling 50's rules. It scouts only while fewer than `cpu.scoutBelowCities`
 * cities are open to it and it is under its style's most branches (ruling 26). One stream a decision: the expansions
 * draw first, then the campaigns; a bid draws from a stream of its own. Throws for a seat that is not a computer's.
 */
export const rivalOrders = (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig): ScoredOrder[] => {
  const { map } = state;
  const self = state.companies[companyId] as Company;
  if (!isCpuKind(self.controller)) throw new Error("rivalOrders scores a computer seat's orders.");
  if ((map.ordersLeft[companyId] as number) <= 0) return [];
  const personality = config.map.cpu.personalities[self.controller];

  const { orders, rng } = expansionOrders(state, companyId, personality, decisionStream(state, companyId, seed), config);
  // A campaign costs the same in every city, so the runway rules all of them in or out. `campaignScores` estimates the
  // market itself, once a call, and only when a city of the company's still allows a campaign.
  if (self.launched && leavesRunway(orderRunway(state, companyId, campaignCost(state, config), 0, config), personality.minRunway)) {
    for (const { cityId, score } of campaignScores(state, companyId, personality, rng, config)) {
      orders.push({ action: { kind: "campaign", cityId }, score });
    }
  }
  orders.push(...bidOrders(state, companyId, personality, seed, config));
  if (branchesOf(map, companyId).length < personality.maxBranches && openCities(state, companyId, config) < config.map.cpu.scoutBelowCities) {
    const scout = scoutOrder(state, companyId, config);
    if (scout !== null) orders.push(scout);
  }
  return orders;
};

/** A rival's next order (ruling 25): the best score above 0 among `rivalOrders`, the first listed on a tie; else null. */
export const rivalOrder = (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig): MapAction | null =>
  bestOrder(rivalOrders(state, companyId, seed, config));
