// One turn of the game: (state, every company's plan, seed) → (new state, turn log).
//
// Pure. Nothing here reads a clock, a global or Math.random; every roll comes from a stream keyed
// by (seed, turn, purpose, company). The order of the steps is the order in
// docs/turn-based-design.md, "Order of a turn".

import { CONFIG } from "../config";
import {
  boardPaused,
  closingValuation,
  heldCeiling,
  hiresWithinCap,
  isCpuKind,
  listingEffects,
  listingOf,
  marketTurn,
  officeMove,
  rescueEffects,
  rulesForTurn,
  withMoving,
} from "./career";
import { drawEntrant } from "./cast";
import { NEUTRAL_MODIFIERS, applyEvent, drawEvent, type EventContext } from "./events";
import {
  churnRate,
  clamp,
  departmentWork,
  effectiveWork,
  founderStake,
  hiringCapacity,
  newUsersForTurn,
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
} from "./formulas";
import { byHypeOrder, handOutCandidates } from "./hiring";
import { resolveMarket } from "./market";
import { normalizePlan } from "./plan";
import { STREAM, firstFloat } from "./rng";
import { seatCompany } from "./setup";
import type {
  CareerReport,
  Climate,
  Company,
  CompanyId,
  CompanyReport,
  CostBreakdown,
  GameState,
  Outcome,
  OutReason,
  Plan,
  PlanSet,
  RulesConfig,
  TurnLog,
} from "./types";

export interface TurnResult {
  readonly state: GameState;
  readonly log: TurnLog;
}

/** One company's working figures while a turn resolves, here or in the map career's year end. Mutable: it never leaves a resolution. */
export interface Desk {
  /** The company as the turn started. */
  readonly company: Company;
  plan: Plan;
  readonly notes: string[];
  /** People on payroll this turn: headcount less layoffs. */
  readonly payroll: number;
  readonly raise: CompanyReport["raise"];
  /** Career only: set in the year the company goes public. */
  readonly listing: CareerReport["listing"];
  equity: number;
  investorSeats: number;
  effective: number;
  productWork: number;
  growthWork: number;
  recruitingWork: number;
  catchUp: boolean;
  gain: number;
  quality: number;
  launched: boolean;
  launchedNow: boolean;
  pull: number;
  churned: number;
  won: number;
  users: number;
  share: number;
  poach: CompanyReport["poach"];
  poachFee: number;
  poachedIn: number;
  poachedOut: number;
  capacity: number;
  wanted: number;
  hired: number;
  revenue: number;
  costs: CostBreakdown;
  cash: number;
  profitable: boolean;
  runway: number | null;
  hype: CompanyReport["hype"];
  /** Career only: the hype going public brought this year. */
  listingHype: number;
  headcountEnd: number;
  /** Career only: set in the year the company outgrows its office. */
  office: CareerReport["office"];
  valuation: number;
  board: CompanyReport["board"];
  out: OutReason | null;
  /** Career only: set in the year the company is rescued. */
  rescue: CareerReport["rescue"];
  /** Career only: the change in hype the rescue made. */
  rescueHype: number;
}

const NO_COSTS: CostBreakdown = { salaries: 0, marketing: 0, hiring: 0, poaching: 0, severance: 0, total: 0 };

/** Steps 1–3: check the plan, lay people off, close the raise, or in a career the listing in its place. */
const openDesk = (state: GameState, company: Company, plan: Plan | null, rules: RulesConfig): Desk => {
  const checked = normalizePlan(state, company.id, plan, rules);
  const percent = checked.plan.raisePercent;
  let raise: Desk["raise"] = null;
  if (percent > 0) {
    const valuation = valuationOf(company.users, company.hype, state.climate.multiplier, rules);
    raise = { percent, valuation, amount: raiseAmount(valuation, percent) };
  }
  const listing = checked.plan.goPublic === true ? listingOf(company, state.climate.multiplier, rules) : null;
  const listed = listing === null ? null : listingEffects(company, rules);
  return {
    company,
    plan: checked.plan,
    notes: [...checked.notes],
    payroll: company.headcount - checked.plan.layoffs,
    raise,
    listing,
    equity: listed !== null ? listed.equity : raise ? round6(company.founderEquity * (1 - percent / 100)) : company.founderEquity,
    investorSeats: listed !== null ? listed.investorSeats : company.investorSeats + (raise ? 1 : 0),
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
    poach: null,
    poachFee: 0,
    poachedIn: 0,
    poachedOut: 0,
    capacity: 0,
    wanted: 0,
    hired: 0,
    revenue: 0,
    costs: NO_COSTS,
    cash: company.cash,
    profitable: false,
    runway: null,
    hype: { start: company.hype, end: company.hype, launch: 0, raise: 0, growth: 0, layoffs: 0 },
    listingHype: listed !== null ? listed.hype : 0,
    headcountEnd: company.headcount,
    office: null,
    valuation: 0,
    board: null,
    out: null,
    rescue: null,
    rescueHype: 0,
  };
};

/** Steps 4–5: do the work, then gain, decay, the year's ceiling on quality if one holds, and the launch test. */
const build = (desk: Desk, bestRivalQuality: number, marketingModifier: number, ceiling: number | null, rules: RulesConfig): void => {
  const { company, plan, payroll } = desk;
  const archetype = rules.archetypes[company.archetype];
  desk.effective = effectiveWork(payroll, archetype.workExponent);
  desk.productWork = departmentWork(desk.effective, plan.allocation.product, payroll);
  desk.growthWork = departmentWork(desk.effective, plan.allocation.growth, payroll);
  desk.recruitingWork = departmentWork(desk.effective, plan.allocation.recruiting, payroll);

  desk.catchUp = archetype.catchUpMultiplier > 1 && company.quality < bestRivalQuality;
  desk.gain = qualityGain(company.quality, desk.productWork, desk.catchUp ? archetype.catchUpMultiplier : 1, rules);
  desk.quality = nextQuality(company.quality, desk.gain, rules);
  if (ceiling !== null) desk.quality = Math.min(desk.quality, ceiling);
  desk.launchedNow = !company.launched && desk.quality >= rules.quality.launchAt;
  desk.launched = company.launched || desk.launchedNow;
  desk.pull = desk.launched
    ? pullOf({ quality: desk.quality, growthWork: desk.growthWork, marketing: plan.marketing, tier: plan.price, hype: company.hype, marketingModifier }, rules)
    : 0;
};

/** The best of a list by the given keys, highest first; the lowest id breaks a full tie. */
export const best = (desks: readonly Desk[], ...keys: ((desk: Desk) => number)[]): Desk =>
  [...desks].sort((a, b) => {
    for (const key of keys) {
      const diff = key(b) - key(a);
      if (diff !== 0) return diff;
    }
    return a.company.id - b.company.id;
  })[0];

/**
 * Step 12 for one company: why it would go out this year, or null. Bankruptcy is checked first; otherwise, when
 * investors hold more seats than the founders, the board looks at the year and its report is kept. A board that may
 * not fire this year still says what it saw.
 */
export const failureOf = (desk: Desk, mayFire: boolean, seed: number, turn: number, rules: RulesConfig): OutReason | null => {
  if (desk.cash < 0) return "bankrupt";
  if (desk.investorSeats <= desk.company.founderSeats) return null;
  const usersFell = desk.users < desk.company.usersAtLastClose;
  const lowRunway = desk.runway !== null && desk.runway < rules.board.runwayTurns;
  const fired = mayFire && (usersFell || lowRunway) && firstFloat(seed, turn, STREAM.board, desk.company.id) < rules.board.fireChance;
  desk.board = { usersFell, lowRunway, fired };
  return fired ? "fired" : null;
};

/**
 * A career company's one rescue, from what it would have gone out for: its equity, seats, hype and cash as
 * `rescueEffects` leaves them, then the valuation and the runway worked out again from those.
 */
export const rescue = (desk: Desk, reason: OutReason, climate: number, rules: RulesConfig): void => {
  const { company } = desk;
  desk.rescue = { reason, cashBefore: desk.cash, equityBefore: desk.equity };
  const after = rescueEffects(
    {
      equity: desk.equity,
      investorSeats: desk.investorSeats,
      founderSeats: company.founderSeats,
      hype: desk.hype.end,
      cash: desk.cash,
      stayed: desk.payroll - desk.poachedOut,
    },
    rules,
  );
  desk.equity = after.equity;
  desk.investorSeats = after.investorSeats;
  desk.hype = { ...desk.hype, end: after.hype };
  desk.rescueHype = after.hypeChange;
  desk.cash = after.cash;
  desk.valuation = closingValuation(valuationOf(desk.users, after.hype, climate, rules), company, desk.listing !== null, rules);
  desk.runway = runwayOf(desk.cash, desk.revenue, desk.costs.total);
};

/** The funding climate one year on; a career's wave of new users ticks down the same way. */
export const tickClimate = (climate: Climate): Climate =>
  climate.turnsLeft <= 1 ? { multiplier: 1, turnsLeft: 0 } : { multiplier: climate.multiplier, turnsLeft: climate.turnsLeft - 1 };

export const reportOf = (desk: Desk, rules: RulesConfig): CompanyReport => {
  const { company } = desk;
  const report: CompanyReport = {
    companyId: company.id,
    plan: desk.plan,
    notes: desk.notes,
    headcount: {
      start: company.headcount,
      lostToEvent: Math.max(0, company.headcountAtLastClose - company.headcount),
      laidOff: desk.plan.layoffs,
      hired: desk.hired,
      poachedIn: desk.poachedIn,
      poachedOut: desk.poachedOut,
      end: desk.headcountEnd,
    },
    work: { effective: desk.effective, product: desk.productWork, growth: desk.growthWork, recruiting: desk.recruitingWork },
    quality: {
      start: company.quality,
      gain: desk.gain,
      decay: rules.quality.decay,
      end: desk.quality,
      catchUp: desk.catchUp,
      launchedNow: desk.launchedNow,
    },
    users: {
      open: company.usersAtLastClose,
      lostToEvent: Math.max(0, company.usersAtLastClose - company.users),
      churned: desk.churned,
      won: desk.won,
      end: desk.users,
      pull: desk.pull,
      share: desk.share,
    },
    revenue: desk.revenue,
    costs: desk.costs,
    raise: desk.raise,
    cash: { start: company.cash, end: desk.cash },
    profitable: desk.profitable,
    runway: desk.runway,
    hype: desk.hype,
    poach: desk.poach,
    hiring: { capacity: desk.capacity, wanted: desk.wanted, hired: desk.hired },
    board: desk.board,
    valuation: desk.valuation,
    equity: desk.equity,
    out: desk.out,
  };
  // A career's report says what the career did to the company this year; a race report has no such key.
  if (company.career === undefined) return report;
  const qualityLostToEvent = Math.max(0, company.career.qualityAtLastClose - company.quality);
  return { ...report, career: { listing: desk.listing, rescue: desk.rescue, office: desk.office, hype: { listing: desk.listingHype, rescue: desk.rescueHype }, qualityLostToEvent } };
};

export const closedLog = (state: GameState): TurnLog => ({
  turn: state.turn,
  event: state.event,
  climateMultiplier: state.climate.multiplier,
  market: { newUsers: 0, carriedIn: 0, churned: 0, pool: 0, carriedOut: 0 },
  hiring: { candidates: 0, picks: [] },
  companies: state.companies.map(() => null),
  nextEvent: null,
  outcome: state.outcome,
});

/**
 * A career's newcomers for the coming turn: every seat whose company is out, was played by a computer style and went
 * out at least `replacement.afterYears` turns before it gets a new startup, in seat order. Each newcomer's name joins
 * the names taken before the next seat draws. Without a career nobody enters.
 */
export const seatNewcomers = (
  companies: readonly Company[],
  coming: number,
  seed: number,
  config: RulesConfig,
): { companies: readonly Company[]; entrants: CompanyId[] } => {
  const career = config.career;
  if (career === undefined) return { companies, entrants: [] };
  const taken = new Set(companies.map((company) => company.name.toLowerCase()));
  const entrants: CompanyId[] = [];
  const seated = companies.map((company) => {
    const due = company.out !== null && company.out.turn + career.replacement.afterYears <= coming;
    if (!due || !isCpuKind(company.controller)) return company;
    const newcomer = seatCompany(company.id, drawEntrant(seed, coming, company.id, taken, career), config, coming);
    taken.add(newcomer.name.toLowerCase());
    entrants.push(company.id);
    return newcomer;
  });
  return { companies: seated, entrants };
};

export const resolveTurn = (state: GameState, plans: PlanSet, seed: number, config: RulesConfig = CONFIG): TurnResult => {
  if (state.outcome !== null) return { state, log: closedLog(state) };

  const turn = state.turn;
  // Every number this turn is read from the year's own numbers. The next year's card is drawn on the game's config.
  const rules = rulesForTurn(config, turn);
  const climate = state.climate.multiplier;

  // 1–3. Plans, layoffs, raise. In a career a listing closes here too, at the year's opening valuation.
  const desks = state.companies.filter((company) => company.out === null).map((company) => openDesk(state, company, plans[company.id] ?? null, rules));
  const deskOf = (id: CompanyId): Desk | undefined => desks.find((desk) => desk.company.id === id);

  // 4–5. Work and product. The catch-up bonus looks at rivals' quality as the turn started. In a career, a ceiling
  // that holds through the year caps the quality Product work reaches.
  const ceiling = heldCeiling(state.event, config);
  for (const desk of desks) {
    const rivals = desks.filter((other) => other !== desk && other.company.launched).map((other) => other.company.quality);
    build(desk, rivals.length > 0 ? Math.max(...rivals) : -1, state.modifiers.marketing, ceiling, rules);
  }

  // 6. Market: churn, then the pool is split by pull among launched companies. A career's wave of new users
  // multiplies with the card's change in new users.
  const entrants = desks.filter((desk) => desk.launched);
  const market = resolveMarket(
    entrants.map((desk) => ({ id: desk.company.id, users: desk.company.users, churnRate: churnRate(desk.quality, desk.plan.price, rules), pull: desk.pull })),
    newUsersForTurn(marketTurn(config, turn), state.modifiers.newUsers * (state.wave?.multiplier ?? 1), rules),
    state.carryOverUsers,
  );
  for (const [i, desk] of entrants.entries()) {
    const share = market.companies[i];
    desk.churned = share.churned;
    desk.won = share.won;
    desk.users = share.users;
    desk.share = share.share;
  }

  // 7. Poach attempts, highest hype first.
  const poachers = desks
    .filter((desk) => desk.plan.poachTarget !== null)
    .map((desk) => ({ desk, id: desk.company.id, hype: desk.company.hype, tieKey: firstFloat(seed, turn, STREAM.poachOrder, desk.company.id) }))
    .sort(byHypeOrder);
  for (const { desk } of poachers) {
    const target = deskOf(desk.plan.poachTarget as CompanyId);
    if (target === undefined || target.payroll - target.poachedOut < poachFloor(rules)) {
      desk.notes.push(`Poach dropped: ${target ? target.company.name : "that company"} is too small to lose anyone.`);
      desk.plan = { ...desk.plan, poachTarget: null };
      continue;
    }
    const chance = poachChance(desk.company.hype, target.company.hype, rules);
    const success = firstFloat(seed, turn, STREAM.poach, desk.company.id) < chance;
    desk.poach = { targetId: target.company.id, chance, success };
    desk.poachFee = rules.poach.cost;
    if (success) {
      desk.poachedIn += 1;
      target.poachedOut += 1;
    }
  }

  // 8. Hiring: one candidate at a time in hype order. In a career no team is hired beyond the last office.
  const laidOff = desks.reduce((sum, desk) => sum + desk.plan.layoffs, 0);
  const offered = rules.hiring.candidatesPerTurn + state.modifiers.extraCandidates + state.freedPeople + laidOff;
  // In a career a card that takes candidates away can leave none on the market, never fewer.
  const candidates = rules.career === undefined ? offered : Math.max(0, offered);
  for (const desk of desks) {
    desk.capacity = hiringCapacity(desk.recruitingWork, rules);
    desk.wanted = hiresWithinCap(
      Math.min(desk.capacity, desk.plan.hireLimit ?? desk.capacity),
      desk.payroll + desk.poachedIn - desk.poachedOut,
      rules,
    );
  }
  const hiring = handOutCandidates(
    candidates,
    desks.map((desk) => ({ id: desk.company.id, hype: desk.company.hype, tieKey: firstFloat(seed, turn, STREAM.hiringOrder, desk.company.id), wanted: desk.wanted })),
  );

  // 9–10. Revenue and costs, then hype. In a career a listing's cash came in before the year's work, its hype joins
  // the year's, and a public company's valuation carries the premium. A career team that ends the year larger than
  // its office moves, and the bill is one of the year's costs.
  for (const desk of desks) {
    const { company, plan } = desk;
    desk.hired = hiring.hired[company.id] ?? 0;
    desk.headcountEnd = desk.payroll + desk.hired + desk.poachedIn - desk.poachedOut;

    desk.revenue = revenueOf(desk.users, plan.price, rules);
    const salaries = desk.payroll * rules.salary;
    const hiringFees = desk.hired * rules.hiring.fee;
    const severance = plan.layoffs * rules.layoff.severance;
    desk.costs = {
      salaries,
      marketing: plan.marketing,
      hiring: hiringFees,
      poaching: desk.poachFee,
      severance,
      total: salaries + plan.marketing + hiringFees + desk.poachFee + severance,
    };
    if (rules.career !== undefined && company.career !== undefined) {
      desk.office = officeMove(company.career.office, desk.headcountEnd, rules);
      desk.costs = withMoving(desk.costs, desk.office);
    }
    desk.cash = company.cash + (desk.raise?.amount ?? 0) + (desk.listing?.amount ?? 0) + desk.revenue - desk.costs.total;
    desk.profitable = desk.revenue >= desk.costs.total;
    desk.runway = runwayOf(desk.cash, desk.revenue, desk.costs.total);

    const launch = desk.launchedNow ? rules.hype.launch : 0;
    const raise = desk.raise ? rules.hype.raise : 0;
    const grew = company.usersAtLastClose > 0 && desk.users >= company.usersAtLastClose * (1 + rules.hype.growthThreshold);
    const growth = grew ? rules.hype.growth : 0;
    const layoffs = plan.layoffs > 0 ? rules.layoff.hype : 0;
    const end = round4(clamp(company.hype * (1 - rules.hype.decay) + launch + raise + growth + layoffs + desk.listingHype, 0, 100));
    desk.hype = { start: company.hype, end, launch, raise, growth, layoffs };
    desk.valuation = closingValuation(valuationOf(desk.users, end, climate, rules), company, desk.listing !== null, rules);
  }

  // 11–13. Endings.
  const stakeOf = (desk: Desk): number => founderStake(desk.equity, desk.valuation);
  let outcome: Outcome | null = null;
  if (rules.career === undefined) {
    // The race: an IPO ends the game at once; otherwise bankruptcy, the board, then who is left.
    const listing = desks.filter((desk) => desk.users >= rules.ipo.users && desk.profitable);
    if (listing.length > 0) {
      outcome = { kind: "ipo", turn, winnerId: best(listing, (d) => d.valuation, stakeOf).company.id };
    } else {
      for (const desk of desks) desk.out = failureOf(desk, true, seed, turn, rules);
      const survivors = desks.filter((desk) => desk.out === null);
      if (survivors.length === 0) outcome = { kind: "wipeout", turn, winnerId: null };
      else if (survivors.length === 1) outcome = { kind: "lastStanding", turn, winnerId: survivors[0].company.id };
      else if (turn >= rules.game.maxTurns) outcome = { kind: "turnLimit", turn, winnerId: best(survivors, stakeOf, (d) => d.valuation).company.id };
    }
  } else {
    // A career: bankruptcy and the board vote as in the race, except that the board does not fire in the year after
    // a rescue, and a company's first failure is a rescue, not the end. Reaching the bar ends nothing, nor does one
    // company left or none; the career gets its outcome only after its last year, on the largest founder's stake.
    for (const desk of desks) {
      const failure = failureOf(desk, !boardPaused(desk.company, turn), seed, turn, rules);
      if (failure === null) continue;
      if (desk.company.career?.rescue === null) rescue(desk, failure, climate, rules);
      else desk.out = failure;
    }
    if (turn >= rules.game.maxTurns) {
      const survivors = desks.filter((desk) => desk.out === null);
      if (survivors.length === 0) outcome = { kind: "wipeout", turn, winnerId: null };
      else outcome = { kind: "turnLimit", turn, winnerId: best(survivors, stakeOf, (d) => d.valuation).company.id };
    }
  }

  // Close the books: every company as it stands after this turn. Companies that go out release
  // their users to the next pool and their people to next turn's candidates.
  const gone = desks.filter((desk) => desk.out !== null);
  const carryOverUsers = market.carriedOut + gone.reduce((sum, desk) => sum + desk.users, 0);
  const freedPeople = gone.reduce((sum, desk) => sum + desk.headcountEnd, 0);
  const closed: Company[] = state.companies.map((company) => {
    const desk = deskOf(company.id);
    if (desk === undefined) return company;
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
      // In a career a moving bill is a cost of its own year only: what the next year reads leaves it out (ruling 41).
      lastCosts: rules.career === undefined ? desk.costs.total : desk.costs.total - (desk.costs.moving ?? 0),
      lastPull: desk.launched ? desk.pull : null,
      // A career keeps the quality the year closed with, before next year's card can touch it, records a listing, a
      // rescue and a move, and qualifies a company to list once a year closes at that year's bar with a profit; it
      // stays qualified.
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
  });

  // 14. If the game goes on: in a career newcomers take the seats rivals left, the climate (and a career's wave)
  // ticks down, and next turn's event is drawn and applied, so it can hit a newcomer.
  let next: GameState = { ...state, companies: closed, carryOverUsers, freedPeople, outcome };
  let newcomerSeats: CompanyId[] = [];
  if (outcome === null) {
    const newcomers = seatNewcomers(closed, turn + 1, seed, config);
    newcomerSeats = newcomers.entrants;
    const seated = newcomers.companies;
    const event = drawEvent(seated, turn + 1, seed, config);
    let context: EventContext = { companies: seated, climate: tickClimate(state.climate), modifiers: NEUTRAL_MODIFIERS, carryOverUsers };
    if (state.wave !== undefined) context = { ...context, wave: tickClimate(state.wave) };
    if (event !== null) context = applyEvent(context, event, config);
    next = {
      turn: turn + 1,
      companies: context.companies,
      carryOverUsers: context.carryOverUsers,
      freedPeople,
      climate: context.climate,
      event,
      modifiers: context.modifiers,
      outcome: null,
    };
    // A career's wave of new users, as the card left it. A race state has none, and gains no such key.
    if (context.wave !== undefined) next = { ...next, wave: context.wave };
  }

  const raceLog: TurnLog = {
    turn,
    event: state.event,
    climateMultiplier: climate,
    // Carried out = the part of the pool nobody took, plus the users of companies that went out this turn.
    market: { newUsers: market.newUsers, carriedIn: market.carriedIn, churned: market.churned, pool: market.pool, carriedOut: carryOverUsers },
    hiring: { candidates, picks: hiring.picks },
    companies: state.companies.map((company) => {
      const desk = deskOf(company.id);
      return desk === undefined ? null : reportOf(desk, rules);
    }),
    nextEvent: next.outcome === null ? next.event : null,
    outcome,
  };
  // A career's log names the seats newcomers took, last and always, as an empty list when nobody entered. A race log
  // gains no such key.
  const log: TurnLog = rules.career === undefined ? raceLog : { ...raceLog, entrants: newcomerSeats };

  return { state: next, log };
};
