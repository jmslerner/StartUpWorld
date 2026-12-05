// Plays whole map careers headlessly: the baseline bot in the player's seat against the three computer styles, each
// year opened, every mover's turn taken by the bot its seat calls for, and the year ended, until the game has an
// outcome. A career is a pure function of its seed: the record it returns replays it exactly (src/map/replay.ts).

import { takeBaselineTurn, takeRivalTurn } from "../ai/map/takeTurn";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { isCpuKind, turnOf, yearOf } from "../engine/career";
import type { Company, CompanyId, Controller } from "../engine/types";
import { branchesOf, cityOf, demandReached } from "../map/reach";
import { createMapCareer } from "../map/setup";
import type { CityType, MapAction, MapCareerRecord, MapCareerState, MapYearLog } from "../map/types";
import { unitsOf } from "../map/units";
import { endYear, startYear } from "../map/year";
import type { MapPilot } from "./mapPilots";
import { freshStory, idleRivals, leaderOf, snapshotOf, stakeOf, type CareerSnapshot, type SimCareer, type Story } from "./runCareer";

/** One year as the simulator reads it: the state as the year opened, the year's log, and the state after it. */
export interface MapYear {
  readonly opening: MapCareerState;
  readonly log: MapYearLog;
  readonly after: MapCareerState;
}

/**
 * A whole career played by the bots: the record that replays it, the final state, each year's log, and each year's
 * states. The player's seat is played by `pilot`, the baseline bot unless told otherwise.
 */
export const playMapCareer = (
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
  pilot: MapPilot = takeBaselineTurn,
): { record: MapCareerRecord; state: MapCareerState; logs: MapYearLog[]; years: MapYear[] } => {
  const setup = newGameSetup(seed, "Baseline", "baseline");
  let state = createMapCareer(setup, seed, config);
  const actionsByYear: (readonly MapAction[] | null)[][] = [];
  const logs: MapYearLog[] = [];
  const years: MapYear[] = [];
  while (state.outcome === null) {
    const opening = startYear(state, seed, config).state;
    let now = opening;
    // A company that does not move this year (one that is out) has null for its actions.
    const actions: (readonly MapAction[] | null)[] = now.companies.map(() => null);
    for (const id of now.map.turnOrder) {
      const bot = isCpuKind((now.companies[id] as Company).controller) ? takeRivalTurn : pilot;
      const turn = bot(now, id, seed, config);
      actions[id] = turn.actions;
      now = turn.state;
    }
    const year = endYear(now, seed, config);
    actionsByYear.push(actions);
    logs.push(year.log);
    years.push({ opening, log: year.log, after: year.state });
    state = year.state;
  }
  return { record: { setup, seed, years: actionsByYear }, state, logs, years };
};

/** A career as the career's simulator records it, with the map's facts beside it. */
export interface SimMapCareer extends SimCareer {
  readonly map: {
    /** Whether no map came within the spread allowed and the fairest was kept. */
    readonly fallback: boolean;
    /** The kept map's spread of home values. */
    readonly spread: number;
    /** Users in no company's reach, summed over the years. */
    readonly unserved: number;
    /** People hired from a private pool, summed over the years and the companies. */
    readonly privateHires: number;
    /** By checkpoint year, then seat: the branches the company has as that year closes. */
    readonly branches: Readonly<Record<number, readonly number[]>>;
    /** By checkpoint year, then seat: the share of the map's demand the company reaches as that year closes. */
    readonly reached: Readonly<Record<number, readonly number[]>>;
    /** By seat: the type of the city each 1990 company's HQ stands in. */
    readonly homes: readonly CityType[];
    /** By checkpoint year, then seat: the dev teams the company holds as that year closes. */
    readonly teams: Readonly<Record<number, readonly number[]>>;
    /** By checkpoint year, then seat: the Product work the company's dev teams added that year. */
    readonly teamWork: Readonly<Record<number, readonly number[]>>;
    /** The dev teams hired over the career, by every company. */
    readonly teamsHired: number;
    /**
     * By checkpoint year, then seat: the users the company's dev teams won that year by standing where they did (ruling
     * 43), 0 in a run where no team has presence. Optional in the type, so that facts built by hand need not hold it,
     * and present in every career `runMapCareer` plays.
     */
    readonly teamUsers?: Readonly<Record<number, readonly number[]>>;
    /**
     * The bids made over the career by every company, won and lost (every `buyoutWon` and `buyoutLost` event of its logs),
     * 0 in a run with the switch off. Optional in the type, so that facts built by hand need not hold it, and present in
     * every career `runMapCareer` plays.
     */
    readonly bids?: number;
    /**
     * The buyouts the career closed and carried out (those of its logs' `buyouts` that were taken), in the order they
     * closed: the year, the buyer's style as that year opened, and the users it took. `[]` when none; present in every
     * career `runMapCareer` plays.
     */
    readonly buyouts?: readonly { readonly year: number; readonly buyer: Controller; readonly users: number }[];
  };
}

const foundedOf = (company: Company): number => company.career?.founded ?? 1;

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** One whole map career, read off one pass of the bots' play with the career's own helpers. Pure. */
export const runMapCareer = (seed: number, config: MapCareerConfig = MAP_CAREER, pilot?: MapPilot): SimMapCareer => {
  const career = config.career;
  const year = (turn: number): number => yearOf(turn, career);
  const leaderTurn = turnOf(config.map.sim.leaderYear, career);
  const checkpointTurns = new Set(config.map.sim.checkpointYears.map((each) => turnOf(each, career)));

  const played = playMapCareer(seed, config, pilot);
  const stories: Story[] = played.years.length === 0 ? [] : played.years[0].opening.companies.map(freshStory);
  /** Which story each seat's company is telling. */
  const holder = stories.map((_, seat) => seat);
  const checkpoints: Record<number, CareerSnapshot[]> = {};
  const branches: Record<number, number[]> = {};
  const reached: Record<number, number[]> = {};
  const teams: Record<number, number[]> = {};
  const teamWork: Record<number, number[]> = {};
  const teamUsers: Record<number, number[]> = {};
  let teamsHired = 0;
  let bids = 0;
  const buyouts: { year: number; buyer: Controller; users: number }[] = [];
  const targetedCards: { year: number; hit: boolean }[] = [];
  const targetedYears = new Set(career.dated.filter((card) => card.target !== undefined).map((card) => card.year));
  let idleRivalYears = 0;
  let leader: { readonly seat: CompanyId; readonly founded: number } | null = null;

  for (const { opening, log, after } of played.years) {
    const turn = opening.turn;
    idleRivalYears += idleRivals(opening, config);
    log.career.companies.forEach((report, seat) => {
      if (report === null) return;
      const story = stories[holder[seat]];
      if (report.career?.listing) story.listedYear = year(turn);
      if (report.career?.rescue) story.rescuedYear = year(turn);
      if (report.out !== null) {
        story.outYear = year(turn);
        story.outReason = report.out;
      }
      story.finalStake = report.out === null ? stakeOf(report) : 0;
    });
    if (targetedYears.has(year(turn))) targetedCards.push({ year: year(turn), hit: (opening.event?.targetId ?? null) !== null });
    if (checkpointTurns.has(turn)) {
      checkpoints[year(turn)] = snapshotOf(opening, log.career);
      branches[year(turn)] = after.companies.map((company) => branchesOf(after.map, company.id).length);
      reached[year(turn)] = after.companies.map((company) => demandReached(after.map, company.id, config));
      teams[year(turn)] = after.companies.map((company) => unitsOf(after.map, company.id).length);
      // A year with no team has no such block in its log (ruling 40).
      teamWork[year(turn)] = after.companies.map((company) => log.map.units?.work[company.id] ?? 0);
      // Likewise a year with no team presence has no `won` in its log (ruling 43); the offices' own users are not counted.
      teamUsers[year(turn)] = after.companies.map((company) => log.map.units?.won?.[company.id] ?? 0);
    }
    const events = log.map.events.flat();
    teamsHired += events.filter((event) => event.kind === "unitHired").length;
    bids += events.filter((event) => event.kind === "buyoutWon" || event.kind === "buyoutLost").length;
    // The deals the year closed and carried out; the buyer's style is read as the year opened, before a seat is refilled.
    for (const deal of log.map.buyouts ?? []) {
      if (deal.taken) buyouts.push({ year: year(turn), buyer: (opening.companies[deal.buyerId] as Company).controller, users: deal.users });
    }
    if (turn === leaderTurn) {
      const best = leaderOf(log.career);
      leader = best === null ? null : { seat: best.companyId, founded: foundedOf(opening.companies[best.companyId]) };
    }
    // Newcomers take their seats for the next year: the turn after this log.
    for (const seat of log.career.entrants ?? []) holder[seat] = stories.push(freshStory(after.companies[seat])) - 1;
  }

  // Each company's home: the city of its HQ as the first year opened.
  const first = played.years[0]?.opening;
  const homes: CityType[] =
    first === undefined
      ? []
      : first.companies.map((company) => {
          const hq = first.map.offices.find((office) => office.companyId === company.id && office.hq);
          if (hq === undefined) throw new Error(`Company ${company.id} has no HQ.`);
          return cityOf(first.map, hq.cityId).type;
        });

  const final = played.state;
  const outcome = final.outcome;
  const winnerSeat = outcome === null ? null : outcome.winnerId;
  const winner = winnerSeat === null ? null : final.companies[winnerSeat];
  const winnerFounded = winner === null ? null : foundedOf(winner);
  return {
    seed,
    idleRivalYears,
    winner: winner === null ? null : winner.controller,
    winnerSeat,
    winnerFounded,
    companies: stories,
    player: stories[0],
    leaderHeld: leader === null ? null : leader.seat === winnerSeat && leader.founded === winnerFounded,
    checkpoints,
    targetedCards,
    map: {
      fallback: final.map.generated.fallback,
      spread: final.map.generated.spread,
      unserved: sum(played.logs.map((each) => each.map.unserved)),
      privateHires: sum(played.logs.flatMap((each) => each.map.privateHires)),
      branches,
      reached,
      homes,
      teams,
      teamWork,
      teamsHired,
      teamUsers,
      bids,
      buyouts,
    },
  };
};

/** Map careers with seeds firstSeed, firstSeed + 1, … */
export const runMapBatch = (careers: number, firstSeed: number, config: MapCareerConfig = MAP_CAREER, pilot?: MapPilot): SimMapCareer[] =>
  Array.from({ length: careers }, (_, i) => runMapCareer(firstSeed + i, config, pilot));
