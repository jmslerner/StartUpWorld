// A one-year projection for one company on the map, from what that company may see (docs/map-career-rules.md,
// ruling 23). The rivals' planner compares plans with it, and the planning panel will show it in the middle of a turn.
//
// `projectYear` is the career's `projectTurn` (src/engine/project.ts), line for line and in its order, with the
// market counted on the tiles the company reaches, the map's costs added and its dev teams' work and money counted
// (rulings 34 and 35), as `endYear` mirrors the career's year.
// A raise, a listing or a poach already taken this turn is read from the year book, not taken twice. On a map of one
// tile it is the career's projection to the last bit (project.test.ts), except for two kinds of plan that the map's
// rules do not play as the career does, and that the anchor's plans never meet: a raise with layoffs that would take
// the person raising, whom the year's end never lays off (ruling 6), and a poach by a team that fills the last office
// and lays people off, which the rules refuse on the head count as it stands.
//
// What the plans of one move share is worked out once, in `estimateMarket`: the tiles, gathered into groups that
// split alike. `projectYear` then loops over the groups only, so a planner can ask it for hundreds of plans.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { boardPaused, closingValuation, heldCeiling, hiresWithinCap, listingEffects, listingOf, officeMove, peopleCap, rulesForTurn, withMoving } from "../engine/career";
import {
  churnRate,
  clamp,
  departmentWork,
  effectiveWork,
  hiringCapacity,
  nextQuality,
  poachChance,
  poachFloor,
  pullOf,
  qualityGain,
  raiseAmount,
  revenueOf,
  round4,
  round6,
  runwayOf,
  valuationOf,
} from "../engine/formulas";
import { normalizePlanFor } from "../engine/plan";
import { estimateRivals, expectedHires } from "../engine/project";
import type { Projection } from "../engine/project";
import type { Company, CompanyId, CostBreakdown, Plan, PublicCompany } from "../engine/types";
import { viewFor } from "../engine/view";
import { tilesWithin } from "./hex";
import { privateCandidates } from "./hiring";
import { yearSplit } from "./market";
import { climateFor, computeOf, offWork, rentOf, yearNewUsers } from "./money";
import { bonusFactor, cityOf, officeRadius, officesOf, presenceOf } from "./reach";
import type { MapCareerState, TileIndex, YearBook } from "./types";
import { hiresPaid, unitsOf, unitUpkeep, unitWork } from "./units";
import { mapViewFor } from "./view";

/** What one company expects of this year's market, from what it may see. Worked out once a move; every plan reads it. */
export interface MarketEstimate {
  /** The tiles where its presence is above 0, ascending. */
  readonly reached: readonly TileIndex[];
  /** Per tile: its presence × its campaign boost (0 where it has no presence). */
  readonly weight: Float64Array;
  /** Per tile: the year's new users there plus the users waiting there. */
  readonly base: Uint32Array;
  /** Per tile: each rival's expected churn × the share of its users seen there. */
  readonly rivalChurn: Float64Array;
  /** Per tile: each rival's estimated pull × its presence from the offices in sight. */
  readonly rivalWeight: Float64Array;
  /**
   * The reached tiles gathered by equal (weight, rivalWeight): each group's sums, and `ownShare`, the share of the
   * company's own users that sit on the group's tiles (0 when it has none). In order of each group's first tile.
   */
  readonly groups: readonly {
    readonly weight: number;
    readonly rivalWeight: number;
    readonly base: number;
    readonly rivalChurn: number;
    readonly ownShare: number;
  }[];
}

/**
 * The year's market as one company may expect it (ruling 23). Its own weight on a tile is its presence × its campaign
 * boost, as the year's end splits a tile. The year's new users are spread over the tiles by demand as the year's end
 * spreads them, which is the one use of demand beyond its fog. A rival's pull and churn are the career's estimate for
 * that rival alone; its pull counts on the tiles its offices in sight reach, and its churn on the tiles where its users
 * are in view, in proportion. Nothing here writes into an array of the state.
 */
export const estimateMarket = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): MarketEstimate => {
  const view = mapViewFor(state, companyId);
  const { career } = view;
  const { map } = state;
  const { width, height } = map.grid;
  const tiles = width * height;

  const presence = presenceOf(map, companyId, config);
  const boost = new Float64Array(tiles).fill(1);
  for (const campaign of map.campaigns) {
    if (campaign.companyId !== companyId) continue;
    const office = officesOf(map, companyId).find((own) => own.cityId === campaign.cityId);
    if (office === undefined) continue;
    for (const tile of tilesWithin(cityOf(map, campaign.cityId).tile, officeRadius(office, config), width, height)) boost[tile] = config.map.campaign.pull;
  }
  const weight = presence.map((here, tile) => here * (boost[tile] as number));

  const base = yearSplit(yearNewUsers(state, config), map.grid.demand);
  for (let tile = 0; tile < tiles; tile++) base[tile] = (base[tile] as number) + (map.tileCarry[tile] as number);

  // Each rival in the career's order, so that where every company is present at 1 the sums are the career's own.
  const rivalWeight = new Float64Array(tiles);
  const rivalChurn = new Float64Array(tiles);
  const inSight = { ...map, offices: view.offices };
  // The rivals with users, in the same order: each one's expected churn, its users in view by tile, and its users.
  const churning: { readonly churn: number; readonly seen: Uint32Array; readonly users: number }[] = [];
  for (const rival of career.rivals) {
    if (rival.out !== null) continue;
    const one = estimateRivals({ ...career, rivals: [rival] }, config);
    const theirs = presenceOf(inSight, rival.id, config);
    const users = view.tileUsers[rival.id] as Uint32Array;
    if (rival.users > 0) churning.push({ churn: one.churn, seen: users, users: rival.users });
    for (let tile = 0; tile < tiles; tile++) {
      rivalWeight[tile] = (rivalWeight[tile] as number) + one.pull * (theirs[tile] as number);
      if (rival.users > 0) rivalChurn[tile] = (rivalChurn[tile] as number) + one.churn * ((users[tile] as number) / rival.users);
    }
  }

  const own = view.tileUsers[companyId] as Uint32Array;
  const reached: TileIndex[] = [];
  const sums = new Map<string, { weight: number; rivalWeight: number; base: number; seen: number[]; users: number }>();
  for (let tile = 0; tile < tiles; tile++) {
    if ((presence[tile] as number) <= 0) continue;
    reached.push(tile);
    const key = `${weight[tile]}/${rivalWeight[tile]}`;
    let group = sums.get(key);
    if (group === undefined) {
      group = { weight: weight[tile] as number, rivalWeight: rivalWeight[tile] as number, base: 0, seen: churning.map(() => 0), users: 0 };
      sums.set(key, group);
    }
    group.base += base[tile] as number;
    for (const [index, rival] of churning.entries()) group.seen[index] = (group.seen[index] as number) + (rival.seen[tile] as number);
    group.users += own[tile] as number;
  }
  const held = career.self.users;
  // A group's part of a rival's churn is taken once, from that rival's users seen on the group's tiles counted whole:
  // a group that holds all of a rival's users gets exactly its churn, where a sum of the tiles' parts can miss it by
  // the last bits. Where every company is present at 1 everywhere the pool is then the career's own.
  const groups = [...sums.values()].map(({ users, seen, ...group }) => ({
    ...group,
    rivalChurn: churning.reduce((sum, rival, index) => sum + rival.churn * ((seen[index] as number) / rival.users), 0),
    ownShare: held > 0 ? users / held : 0,
  }));
  return { reached, weight, base, rivalChurn, rivalWeight, groups };
};

/** The career's projection, and what the map adds to the year's costs. */
export interface MapProjection extends Projection {
  readonly map: { readonly rent: number; readonly compute: number; readonly orders: number };
  /**
   * The company's dev teams this year: the Product work they add where they stand, with each tile's crowd as the
   * company can count it, their upkeep, and the prices of those hired this year. Only for a company that holds a team
   * or has hired one this year.
   */
  readonly units?: { readonly work: number; readonly upkeep: number; readonly hired: number };
}

const inPlay = (rival: PublicCompany): boolean => rival.out === null && rival.launched;

/**
 * One company's year as a plan would close it (ruling 23): the career's projection with the market counted on the
 * tiles the company reaches, and rent, compute and the turn's one-off costs in the costs. Its dev teams add their
 * work where they stand now, each tile's crowd as the company can count it (ruling 35), and the costs hold their
 * upkeep and the prices paid this year (ruling 34). The company need not be the mover. `market` is `estimateMarket`
 * for the same state and company: hand it in when projecting many plans.
 */
export const projectYear = (
  state: MapCareerState,
  companyId: CompanyId,
  plan: Plan | null,
  config: MapCareerConfig = MAP_CAREER,
  market: MarketEstimate = estimateMarket(state, companyId, config),
): MapProjection => {
  const view = viewFor(state, companyId);
  const rules = rulesForTurn(config, view.turn);
  const { self } = view;
  const book = state.map.books[companyId] as YearBook;
  // The climate the company is valued at: a finance hub office multiplies it (ruling 3).
  const climate = climateFor(state, companyId, config);

  // The plan is checked as the year's end checks the settings: for the people left once those off work are (ruling 6).
  // A company that raised this year cannot list in it, and a poach in the book is the year's one poach.
  const shadow: Company = { ...self, headcount: Math.max(0, self.headcount - offWork(state, companyId, config)) };
  let asked = plan;
  if (asked !== null && book.raise !== null) asked = { ...asked, goPublic: false };
  if (asked !== null && book.poach !== null) asked = { ...asked, poachTarget: null };
  let checked = normalizePlanFor(shadow, view.turn, view.rivals, asked, rules, climate);
  // A raise still to come takes one more person off work, and the year's end never lays that person off (ruling 6):
  // once the raise is in the book the settings are checked for a team one smaller. So the layoffs asked with a raise
  // that passes stop one short of the career's, in the words the year's report then has for it.
  const spared = Math.max(0, shadow.headcount - 2);
  if (asked !== null && book.raise === null && checked.plan.raisePercent > 0 && checked.plan.layoffs > spared) {
    const again = normalizePlanFor(shadow, view.turn, view.rivals, { ...asked, layoffs: spared }, rules, climate);
    checked = { plan: again.plan, notes: [`Laid off ${spared}, not ${Math.floor(asked.layoffs)}: at least one person has to stay.`, ...again.notes] };
  }
  // The rules refuse a poach to a team that fills the last office, by its head count as it stands (`actionBlocker`):
  // the people off work are still on it, and this year's layoffs have not left. The plan check sees the shadow's head
  // count less the layoffs, so it can let through a poach the company cannot order.
  if (checked.plan.poachTarget !== null && self.headcount >= peopleCap(rules.career)) {
    const { offices } = rules.career;
    const last = offices[offices.length - 1].name.toLowerCase();
    checked = { plan: { ...checked.plan, poachTarget: null }, notes: [...checked.notes, `Poach dropped: the ${last} is full.`] };
  }
  // The resolved plan says what the company does this year, as the year's end stamps it.
  const resolved: Plan = {
    ...checked.plan,
    raisePercent: book.raise?.percent ?? checked.plan.raisePercent,
    poachTarget: book.poach?.targetId ?? checked.plan.poachTarget,
    goPublic: book.listing !== null || checked.plan.goPublic === true,
  };
  const archetype = rules.archetypes[self.archetype];
  const payroll = self.headcount - resolved.layoffs;

  let raise: Projection["raise"] = book.raise;
  if (raise === null && resolved.raisePercent > 0) {
    const valuation = valuationOf(self.users, self.hype, climate, rules);
    raise = { percent: resolved.raisePercent, valuation, amount: raiseAmount(valuation, resolved.raisePercent) };
  }
  const listing = book.listing ?? (resolved.goPublic === true ? listingOf(self, climate, rules) : null);
  // A raise or a listing in the book has already changed the company: its cash, its equity and its board. Only one
  // the plan asks for is still to come.
  const raising = book.raise === null ? raise : null;
  const listingNow = book.listing === null ? listing : null;
  const listed = listingNow === null ? null : listingEffects(self, rules);
  const funding = (raising?.amount ?? 0) + (listingNow?.amount ?? 0);
  const equity = listed !== null ? listed.equity : raising ? round6(self.founderEquity * (1 - raising.percent / 100)) : self.founderEquity;
  const investorSeats = listed !== null ? listed.investorSeats : self.investorSeats + (raising ? 1 : 0);

  // A tech valley office multiplies Product work (B4). The company's dev teams add theirs after that factor, counting
  // on each tile its own teams and the rivals' teams it can see there (ruling 35).
  const effective = effectiveWork(payroll, archetype.workExponent);
  const teamWork = unitWork(state.map, companyId, config, state.map.fog[companyId]);
  const work = {
    effective,
    product: departmentWork(effective, resolved.allocation.product, payroll) * bonusFactor(state.map, companyId, "productWork", config) + teamWork,
    growth: departmentWork(effective, resolved.allocation.growth, payroll),
    recruiting: departmentWork(effective, resolved.allocation.recruiting, payroll),
  };

  const rivalQualities = view.rivals.filter(inPlay).map((rival) => rival.quality);
  const catchUp = archetype.catchUpMultiplier > 1 && rivalQualities.length > 0 && self.quality < Math.max(...rivalQualities);
  const built = nextQuality(self.quality, qualityGain(self.quality, work.product, catchUp ? archetype.catchUpMultiplier : 1, rules), rules);
  // A ceiling that holds through the year caps the quality Product work reaches, as in the year.
  const ceiling = heldCeiling(view.event, config);
  const quality = ceiling === null ? built : Math.min(built, ceiling);
  const launchedNow = !self.launched && quality >= rules.quality.launchAt;
  const launched = self.launched || launchedNow;

  const pull = launched
    ? pullOf({ quality, growthWork: work.growth, marketing: resolved.marketing, tier: resolved.price, hype: self.hype, marketingModifier: view.modifiers.marketing }, rules)
    : 0;
  const usersChurned = launched ? Math.min(self.users, Math.round(self.users * churnRate(quality, resolved.price, rules))) : 0;
  // The market, group by group: each group's pool is its new and waiting users, its part of the company's own churn
  // and the rivals' churn seen there, and the company's share of it is its pull × its weight over that plus the
  // rivals'. A tile it does not reach is in no group.
  let pool = 0;
  let won = 0;
  let evenShare: number | null = null;
  let even = true;
  for (const group of market.groups) {
    const weight = pull * group.weight;
    const groupShare = weight > 0 ? weight / (weight + group.rivalWeight) : 0;
    const groupPool = group.base + usersChurned * group.ownShare + group.rivalChurn;
    pool += groupPool;
    won += groupPool * groupShare;
    if (evenShare === null) evenShare = groupShare;
    else if (groupShare !== evenShare) even = false;
  }
  // Where every group splits alike the share is that split and the users won are the career's sum, rounded once.
  const share = even ? (evenShare ?? 0) : pool > 0 ? won / pool : 0;
  const usersWon = Math.round(even ? pool * share : won);
  const users = self.users - usersChurned + usersWon;

  // A poach in the book is settled: its fee is paid, its odds were those of its roll, and the person joins only if
  // it worked. One the plan asks for is the career's.
  const target = book.poach !== null || resolved.poachTarget === null ? undefined : view.rivals.find((rival) => rival.id === resolved.poachTarget);
  const odds = book.poach !== null ? book.poach.chance : target === undefined ? null : poachChance(self.hype, target.hype, rules);
  // The person a poach in the book brought: on the head count as the year ends, which a planned poach's is not.
  const joined = book.poach?.success === true ? 1 : 0;
  const poachedIn = book.poach !== null ? joined : odds === null ? 0 : 1;

  // The hires wanted are capped by the last office as in the career, with room counted from the payroll and, as the
  // year's end counts it, the person a poach in the book brought. The company's private candidates come first (B9);
  // the rest are expected from the shared pool as the career expects them.
  const recruitable = Math.min(hiringCapacity(work.recruiting, rules), resolved.hireLimit ?? Number.MAX_SAFE_INTEGER);
  const hiresWanted = hiresWithinCap(recruitable, payroll + joined, rules);
  const own = Math.min(hiresWanted, privateCandidates(state, companyId, config));
  const hires = own + expectedHires(view, hiresWanted - own, resolved.layoffs, rules);
  // As the career: the most hires the year can make, room for one more for each rival still in the game.
  const poachable = Math.max(0, Math.min(view.rivals.filter((rival) => rival.out === null).length, payroll - poachFloor(rules) + 1));
  const hiresAtMost = hiresWithinCap(recruitable, payroll + joined - poachable, rules);

  const revenue = revenueOf(users, resolved.price, rules);
  const salaries = payroll * rules.salary;
  const hiring = hiresAtMost * rules.hiring.fee;
  const poaching = book.poach !== null ? book.paid.poaching : odds === null ? 0 : rules.poach.cost;
  const severance = resolved.layoffs * rules.layoff.severance;
  const yearCosts: CostBreakdown = { salaries, marketing: resolved.marketing, hiring, poaching, severance, total: salaries + resolved.marketing + hiring + poaching + severance };
  // The office move is worked out as in the career, on the largest team the year can end with.
  const office = self.career === undefined ? null : officeMove(self.career.office, Math.min(payroll + hiresWanted + poachedIn, peopleCap(rules.career)), rules);
  const careerCosts = self.career === undefined ? yearCosts : withMoving(yearCosts, office);
  // The total gains rent, compute on the year's closing users and the turn's one-off costs (ruling 8), then the
  // upkeep of the dev teams it holds and the prices of those it hired this year (ruling 34). Cash pays what was not
  // paid when it was ordered.
  const rent = rentOf(state, companyId, config);
  const compute = computeOf(state, companyId, users, config);
  const orders = book.paid.offices + book.paid.campaigns;
  const teams = unitsOf(state.map, companyId).length;
  const upkeep = teams * unitUpkeep(state, config);
  const hired = hiresPaid(book);
  const costs: CostBreakdown = { ...careerCosts, total: careerCosts.total + rent + compute + orders + upkeep + hired };
  const unpaid = costs.total - orders - book.paid.poaching - hired;
  const cash = self.cash + funding + revenue - unpaid;
  const runway = runwayOf(cash, revenue, costs.total);

  const grew = self.usersAtLastClose > 0 && users >= self.usersAtLastClose * (1 + rules.hype.growthThreshold);
  const hype = round4(
    clamp(
      self.hype * (1 - rules.hype.decay) +
        (launchedNow ? rules.hype.launch : 0) +
        (raise ? rules.hype.raise : 0) +
        (grew ? rules.hype.growth : 0) +
        (resolved.layoffs > 0 ? rules.layoff.hype : 0) +
        (listing !== null ? listingEffects(self, rules).hype : 0),
      0,
      100,
    ),
  );

  const badQuarter = users < self.usersAtLastClose || (runway !== null && runway < rules.board.runwayTurns);
  // The board does not vote in the year after a rescue. The projection does not predict a rescue.
  const boardRisk = investorSeats > self.founderSeats && badQuarter && !boardPaused(self, view.turn) ? rules.board.fireChance : 0;

  return {
    plan: resolved,
    notes: checked.notes,
    work,
    raise,
    equity,
    investorSeats,
    quality,
    launched,
    launchedNow,
    pull,
    pool,
    share,
    usersChurned,
    usersWon,
    users,
    revenue,
    costs,
    cash,
    cashFloor: self.cash + funding + revenueOf(self.users - usersChurned, resolved.price, rules) - unpaid,
    profitable: revenue >= costs.total,
    runway,
    hype,
    valuation: closingValuation(valuationOf(users, hype, climate, rules), self, listing !== null, rules),
    hiresWanted,
    hires,
    headcount: payroll + hires + joined,
    poachChance: odds,
    boardRisk,
    career: { listing, office },
    map: { rent, compute, orders },
    ...(teams > 0 || book.events.some((event) => event.kind === "unitHired") ? { units: { work: teamWork, upkeep, hired } } : {}),
  };
};
