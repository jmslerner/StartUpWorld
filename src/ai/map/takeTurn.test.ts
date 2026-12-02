import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { MAP_CAREER_DESIGN } from "../../config.design";
import { isCpuKind, rulesForTurn, yearOf } from "../../engine/career";
import { refitAllocation } from "../../engine/formulas";
import type { Company, CompanyId, CompanyReport } from "../../engine/types";
import { applyAction } from "../../map/actions";
import { branchRent, campaignCost, offWork, openingCost } from "../../map/money";
import { branchesOf } from "../../map/reach";
import { createMapCareer } from "../../map/setup";
import { handMap, MAP_TEST, newMapCareer, opened, withMap, withMapCompany } from "../../map/testKit";
import type { CityType, MapAction, MapCareerState, MapSettings, MapYearLog } from "../../map/types";
import { endYear, startYear } from "../../map/year";
import { newGameSetup } from "../names";
import { expandChoice, orderRunway, rivalScores } from "./mapLayer";
import { takeBaselineTurn, takeRivalTurn } from "./takeTurn";

const YEARS = 10;

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;

/** The turn of the company whose move it is, by the bot its seat calls for. */
const botTurn = (state: MapCareerState, id: CompanyId, seed: number, config: MapCareerConfig = MAP_TEST) =>
  isCpuKind(company(state, id).controller) ? takeRivalTurn(state, id, seed, config) : takeBaselineTurn(state, id, seed, config);

/** One company's turn in a sweep: the state as its move began, and what the bot did. */
interface Turn {
  readonly seed: number;
  readonly config: MapCareerConfig;
  readonly id: CompanyId;
  readonly before: MapCareerState;
  readonly state: MapCareerState;
  readonly actions: readonly MapAction[];
}

/** One year played by the bots: every turn, and the year's log. */
interface Year {
  readonly turns: readonly Turn[];
  readonly log: MapYearLog;
}

/** A whole year played by the bots: the year opened, each mover's turn in order, the year ended. */
const botYear = (state: MapCareerState, seed: number, config: MapCareerConfig): { state: MapCareerState; year: Year } => {
  let now = startYear(state, seed, config).state;
  const turns: Turn[] = [];
  for (const id of now.map.turnOrder) {
    const { state: after, actions } = botTurn(now, id, seed, config);
    turns.push({ seed, config, id, before: now, state: after, actions });
    now = after;
  }
  const { state: closed, log } = endYear(now, seed, config);
  return { state: closed, year: { turns, log } };
};

/** Careers of up to 10 years each, played by the bots from each seed's opening state. */
const playCareers = (seeds: number, start: (seed: number) => MapCareerState, config: MapCareerConfig): Year[] => {
  const years: Year[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    let state = start(seed);
    for (let year = 0; year < YEARS && state.outcome === null; year++) {
      const played = botYear(state, seed, config);
      years.push(played.year);
      state = played.state;
    }
  }
  return years;
};

// On the generator's maps no city stands within a company's first 4 hexes of sight but its own: a rival scouts before
// it can expand, and MAP_TEST's market makes few branches worth their cost. The crowded board puts a city every 4
// hexes, so every company sees its neighbours from the start, and a market twenty times MAP_TEST's makes the nearest
// of them worth a rival's branch.
const CROWDED = withMap({ market: { newUsersScale: 20 } });
const TYPES: readonly CityType[] = ["consumerMetro", "techValley", "financeHub", "universityTown", "powerTown", "offshoreHub"];
const CROWDED_CITIES = Array.from({ length: 24 }, (_, index) => {
  const row = Math.floor(index / 6);
  const col = index % 6;
  return { type: TYPES[(row * 6 + col * 5) % 6] as CityType, col: 4 + col * 4, row: 5 + row * 4 };
});
const crowdedBoard = (config: MapCareerConfig = CROWDED): MapCareerState =>
  handMap(
    { width: 30, height: 22, cities: CROWDED_CITIES, offices: [0, 5, 18, 23].map((cityId, companyId) => ({ companyId, cityId, hq: true })) },
    config,
  );

let sweepCache: Year[] | null = null;

/** 20 careers on the generator's maps and 5 on the crowded board, 10 years each; worked out once for the tests. */
const sweep = (): Year[] => {
  sweepCache ??= [...playCareers(20, (seed) => newMapCareer(seed), MAP_TEST), ...playCareers(5, () => crowdedBoard(), CROWDED)];
  return sweepCache;
};

const allTurns = (): Turn[] => sweep().flatMap((year) => year.turns);
const rivalTurns = (): Turn[] => allTurns().filter((turn) => isCpuKind(company(turn.before, turn.id).controller));
const opensAnOffice = (turn: Turn): boolean => turn.actions.some((action) => action.kind === "openOffice");

/** Each action of a turn with the state it was taken in. */
const replayed = (turn: Turn): { action: MapAction; before: MapCareerState }[] => {
  let now = turn.before;
  return turn.actions.map((action) => {
    const before = now;
    now = applyAction(now, turn.id, action, turn.seed, turn.config).state;
    return { action, before };
  });
};

/** Whether the poacher took a person from the target in the year. */
const poachedFrom = (year: Year, poacher: CompanyId, target: CompanyId): boolean =>
  (year.log.map.events[poacher] ?? []).some((event) => event.kind === "poachWon" && event.targetId === target);

/** The settings a turn sent. Every turn sends them once. */
const settingsOf = (turn: Turn): MapSettings => {
  const sent = turn.actions.find((action) => action.kind === "settings");
  if (sent?.kind !== "settings") throw new Error(`company ${turn.id} sent no settings`);
  return sent;
};

/**
 * The people a company has at work in the state, by the sum of rulings 6 and 22: its head count, which a poach it
 * lost has already cut, less everyone off work (the staff of each branch and the person raising).
 */
const atWork = (state: MapCareerState, id: CompanyId, config: MapCareerConfig): number =>
  company(state, id).headcount - offWork(state, id, config);

/** The note the year's end writes when it refits a split to this many people. */
const refitNote = (people: number): string => `Team split refitted to ${people === 1 ? "1 person" : `${people} people`}.`;

/**
 * Whether rivals' poaches took the company under the baseline's fewest people at work in the year: as the year's
 * turns ended it had fewer than `baseline.minWorkers` at work, and with the people poached from it that year it would
 * have had at least that many.
 */
const poachedShort = (year: Year, id: CompanyId): boolean => {
  const last = year.turns[year.turns.length - 1] as Turn;
  const { minWorkers } = last.config.map.baseline;
  const lost = year.turns.filter((turn) => poachedFrom(year, turn.id, id)).length;
  const left = atWork(last.state, id, last.config);
  return lost > 0 && left < minWorkers && left + lost >= minWorkers;
};

/**
 * A career on the design's numbers, as the simulator plays it, to the close of 2010: the baseline bot's seat, the
 * years played and the state they leave.
 */
const designCareer = (seed: number): { id: CompanyId; years: Year[]; state: MapCareerState } => {
  const config = MAP_CAREER_DESIGN;
  let state = createMapCareer(newGameSetup(seed, "Baseline", "baseline"), seed, config);
  const id = state.companies.findIndex((one) => !isCpuKind(one.controller));
  const years: Year[] = [];
  while (state.outcome === null && yearOf(state.turn, config.career) <= 2010) {
    const played = botYear(state, seed, config);
    years.push(played.year);
    state = played.state;
  }
  return { id, years, state };
};

const reportOf = (log: MapYearLog, id: CompanyId): CompanyReport => {
  const report = log.career.companies[id];
  if (!report) throw new Error(`company ${id} has no report`);
  return report;
};

describe("a bot's turn", () => {
  it(
    "a turn ends with endTurn, and every action it returns was legal",
    () => {
      for (const turn of allTurns()) {
        expect(turn.actions[turn.actions.length - 1]).toEqual({ kind: "endTurn" });
        expect(turn.actions.filter((action) => action.kind === "settings")).toHaveLength(1);
        const replay = turn.actions.reduce((now, action) => applyAction(now, turn.id, action, turn.seed, turn.config).state, turn.before);
        expect(replay).toEqual(turn.state);
      }
    },
    60_000,
  );

  it("the same state and seed give the same turn", () => {
    let state = opened(newMapCareer(7), 7);
    for (const id of state.map.turnOrder) {
      const first = botTurn(state, id, 7);
      expect(botTurn(state, id, 7)).toEqual(first);
      state = first.state;
    }
  });

  it("the same state and seed give the same turn on the crowded board, where a rival's choice draws its noise", () => {
    let state = crowdedBoard();
    let rivalOpened = false;
    for (let year = 0; year < 3 && state.outcome === null; year++) {
      state = startYear(state, 7, CROWDED).state;
      for (const id of state.map.turnOrder) {
        const first = botTurn(state, id, 7, CROWDED);
        expect(botTurn(structuredClone(state), id, 7, CROWDED)).toEqual(first);
        if (isCpuKind(company(state, id).controller) && first.actions.some((action) => action.kind === "openOffice")) rivalOpened = true;
        state = first.state;
      }
      state = endYear(state, 7, CROWDED).state;
    }
    expect(rivalOpened).toBe(true);
  });

  it(
    "a rival scouts, expands and campaigns, and takes no more orders than it has",
    () => {
      const turns = rivalTurns();
      const orderKinds = ["poach", "scout", "openOffice", "campaign"];
      const taken = new Set<string>();
      for (const turn of turns) {
        const orders = turn.actions.filter((action) => orderKinds.includes(action.kind));
        expect(orders.length).toBeLessThanOrEqual(turn.before.map.ordersLeft[turn.id] as number);
        for (const action of turn.actions) {
          expect(["raise", "goPublic", ...orderKinds, "settings", "endTurn"]).toContain(action.kind);
          taken.add(action.kind);
        }
      }
      expect(taken.has("scout")).toBe(true);
      expect(taken.has("openOffice")).toBe(true);
      expect(taken.has("campaign")).toBe(true);
    },
    60_000,
  );

  it(
    "a Bootstrapper never has more than 3 branches",
    () => {
      const boots = rivalTurns().filter((turn) => company(turn.before, turn.id).controller === "bootstrapper");
      expect(boots.some(opensAnOffice)).toBe(true);
      for (const turn of boots) expect(branchesOf(turn.state.map, turn.id).length).toBeLessThanOrEqual(3);
    },
    60_000,
  );

  it(
    "no order leaves a rival under its minimum runway",
    () => {
      const taken = { openOffice: 0, campaign: 0, poach: 0 };
      for (const turn of rivalTurns()) {
        const kind = company(turn.before, turn.id).controller;
        if (!isCpuKind(kind)) continue;
        const { config, id } = turn;
        const { minRunway } = config.map.cpu.personalities[kind];
        // Each order's runway (ruling 24) on the state it was taken in.
        for (const { action, before } of replayed(turn)) {
          let runway: number | null;
          if (action.kind === "openOffice") runway = orderRunway(before, id, openingCost(before, id, config), branchRent(before, action.cityId, config), config);
          else if (action.kind === "campaign") runway = orderRunway(before, id, campaignCost(before, config), 0, config);
          else if (action.kind === "poach") runway = orderRunway(before, id, rulesForTurn(config, before.turn).poach.cost, 0, config);
          else continue;
          taken[action.kind] += 1;
          if (runway !== null) expect(runway).toBeGreaterThanOrEqual(minRunway);
        }
      }
      expect(taken.openOffice).toBeGreaterThan(0);
      expect(taken.campaign).toBeGreaterThan(0);
      expect(taken.poach).toBeGreaterThan(0);
    },
    60_000,
  );

  it(
    "over 50 seeds the Blitzscaler's median branch count after ten years is above the Bootstrapper's",
    () => {
      const branches: Record<"blitzscaler" | "bootstrapper", number[]> = { blitzscaler: [], bootstrapper: [] };
      for (let seed = 1; seed <= 50; seed++) {
        let state = crowdedBoard();
        for (let year = 0; year < YEARS && state.outcome === null; year++) state = botYear(state, seed, CROWDED).state;
        for (const one of state.companies) {
          if (one.out !== null) continue;
          if (one.controller === "blitzscaler" || one.controller === "bootstrapper") branches[one.controller].push(branchesOf(state.map, one.id).length);
        }
      }
      const median = (counts: readonly number[]): number => {
        const sorted = [...counts].sort((a, b) => a - b);
        const middle = Math.floor(sorted.length / 2);
        return sorted.length % 2 === 1 ? (sorted[middle] as number) : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
      };
      // Each style is still in the game in most careers.
      expect(branches.blitzscaler.length).toBeGreaterThan(25);
      expect(branches.bootstrapper.length).toBeGreaterThan(25);
      expect(median(branches.blitzscaler)).toBeGreaterThan(median(branches.bootstrapper));
    },
    120_000,
  );

  it(
    "the split fits the people available after its orders",
    () => {
      const kinds = new Set<string>();
      let poachedLater = 0;
      for (const year of sweep()) {
        year.turns.forEach((turn, index) => {
          if (!opensAnOffice(turn)) return;
          kinds.add(company(turn.before, turn.id).controller);
          const refits = reportOf(year.log, turn.id).notes.filter((note) => note.startsWith("Team split refitted"));
          const lostLater = year.turns.slice(index + 1).filter((later) => poachedFrom(year, later.id, turn.id)).length;
          if (lostLater === 0) {
            expect(refits).toEqual([]);
            return;
          }
          // A company that loses a person to a poach after its own turn has its split refitted by the year's end (step
          // 1 of the year), whatever its bot sent. No such turn is left out: the split it sent fitted the people it
          // had as its turn ended, and the year's one refit is to those people less the ones poached since.
          poachedLater += 1;
          const sent = settingsOf(turn);
          const people = Math.max(0, atWork(turn.state, turn.id, turn.config) - sent.layoffs);
          expect(refitAllocation(sent.allocation, people)).toEqual(sent.allocation);
          expect(refits).toEqual([refitNote(people - lostLater)]);
        });
      }
      // Both bots opened offices: the baseline in the player's seat and at least one rival.
      expect(kinds.has("human")).toBe(true);
      expect([...kinds].some((kind) => kind !== "human")).toBe(true);
      // And some of those turns were poached from before the year was out.
      expect(poachedLater).toBeGreaterThan(0);
    },
    60_000,
  );

  it(
    "a raise comes before the orders it pays for",
    () => {
      // In the sweeps, a raise or a listing is always a turn's first action.
      for (const turn of allTurns()) {
        const funding = turn.actions.findIndex((action) => action.kind === "raise" || action.kind === "goPublic");
        if (funding !== -1) expect(funding).toBe(0);
      }

      // The baseline with 20,000 users and $150,000 raises, and the raise buys the runway an office needs.
      const board = handMap({
        width: 36,
        height: 25,
        cities: [
          { type: "consumerMetro", col: 2, row: 12 },
          { type: "universityTown", col: 6, row: 12 },
          { type: "consumerMetro", col: 30, row: 12 },
        ],
        offices: [
          { companyId: 0, cityId: 0, hq: true },
          { companyId: 3, cityId: 2, hq: true },
        ],
      });
      // A team of five: the person raising and the new branch's staff leave three at work (ruling 22).
      const state = opened(withMapCompany(board, 0, { users: 20_000, launched: true, cash: 150_000, headcount: 5 }));
      const turn = takeBaselineTurn(state, 0, 1, MAP_TEST);
      expect(turn.actions[0]?.kind).toBe("raise");
      expect(turn.actions[1]).toEqual({ kind: "openOffice", cityId: 1 });
      // A raise too recent to repeat: no raise, and the cash alone leaves under 3 years of runway, so no office.
      const unfunded = takeBaselineTurn(withMapCompany(state, 0, { lastRaise: { turn: 1, percent: 20, amount: 1 } }), 0, 1, MAP_TEST);
      expect(unfunded.actions.some((action) => action.kind === "raise" || action.kind === "openOffice")).toBe(false);
    },
    60_000,
  );

  it(
    "the baseline bot hires after its first branch",
    () => {
      // Seeds 1 to 10 on the design's numbers, as the simulator plays them, to the close of 2010. Before ruling 22 the
      // bot was still in the game in 4 of them, each time with 3 people and 2 branches.
      let inGame = 0;
      let grown = 0;
      const leftOut: number[] = [];
      for (let seed = 1; seed <= 10; seed++) {
        const { id, years, state } = designCareer(seed);
        const bot = company(state, id);
        if (bot.out !== null) continue;
        // Ruling 22 keeps three at work through the bot's own orders. A rival's poach is not one of them, and no
        // ruling covers it: a career in which poaches took the bot under three at work is left out here, and the next
        // test says what becomes of the bot in it.
        if (years.some((year) => poachedShort(year, id))) {
          leftOut.push(seed);
          continue;
        }
        inGame += 1;
        if (bot.headcount > 3 && branchesOf(state.map, id).length > 0) grown += 1;
      }
      // The careers left out are pinned, so that this test cannot come to pass over more of them unseen.
      expect(leftOut).toEqual([8]);
      // How many of the 10 the bot is still in by then moves with how its rivals plan, so the count is not pinned.
      // Wherever it is still in the game, it has grown past 3 people and has a branch.
      expect(inGame).toBeGreaterThan(0);
      expect(grown).toBe(inGame);
    },
    60_000,
  );

  it(
    "a rival's poach can leave the baseline bot two at work, where it never hires again (a known trap, not ruled on)",
    () => {
      // Seed 8 on the design's numbers: the career the test above leaves out. This is finding 4 again, by a rival's
      // poach and not by the bot's own branch. It is written down as the bot plays today so that it stays in sight; it
      // is not a rule. When the owner rules on it, this test and the pinned exclusion above change together.
      const config = MAP_CAREER_DESIGN;
      const { minWorkers } = config.map.baseline;
      const { id, years, state } = designCareer(8);
      const ownTurn = (year: Year): Turn => year.turns.find((turn) => turn.id === id) as Turn;
      const trapped = years.findIndex((year) => poachedShort(year, id));
      expect(trapped).not.toBe(-1);
      const year = years[trapped] as Year;
      const own = ownTurn(year);
      const last = year.turns[year.turns.length - 1] as Turn;

      // 1998: with four people the bot opens its first branch, which leaves the three at work that ruling 22 asks for.
      expect(yearOf(own.before.turn, config.career)).toBe(1998);
      expect(company(own.before, id).headcount).toBe(4);
      expect(branchesOf(own.before.map, id)).toHaveLength(0);
      expect(opensAnOffice(own)).toBe(true);
      expect(atWork(own.state, id, config)).toBe(minWorkers);
      // A rival then takes one of them the same year: two at work.
      expect(atWork(last.state, id, config)).toBe(2);

      // Every year after it the bot begins with three people and one branch, and the split it sends has no recruiter,
      // so it hires nobody.
      const after = years.slice(trapped + 1);
      expect(after).toHaveLength(2010 - 1998);
      for (const later of after) {
        const turn = ownTurn(later);
        expect(company(turn.before, id).headcount).toBe(3);
        expect(branchesOf(turn.before.map, id)).toHaveLength(1);
        expect(settingsOf(turn).allocation.recruiting).toBe(0);
      }
      const bot = company(state, id);
      expect(bot.out).toBeNull();
      expect(bot.headcount).toBe(3);
      expect(branchesOf(state.map, id)).toHaveLength(1);
    },
    60_000,
  );
});

describe("a rival's expand score", () => {
  const INCUMBENT = 3;
  const BLITZ = 1;

  /** The year opened on the crowded board, the Blitzscaler launched, with these users; every turn before the Incumbent's ended. */
  const incumbentMoves = (users: Readonly<Record<CompanyId, number>>, config: MapCareerConfig): MapCareerState => {
    let state = withMapCompany(crowdedBoard(config), BLITZ, { launched: true });
    for (const [id, count] of Object.entries(users)) state = withMapCompany(state, Number(id), { users: count });
    state = startYear(state, 1, config).state;
    while (state.map.turnOrder[state.map.mover] !== INCUMBENT) {
      state = applyAction(state, state.map.turnOrder[state.map.mover] as CompanyId, { kind: "endTurn" }, 1, config).state;
    }
    return state;
  };
  const scores = (state: MapCareerState, config: MapCareerConfig) =>
    rivalScores(state, INCUMBENT, config.map.cpu.personalities.incumbent, 1, config);

  it("a rival's expand score grows with the users in the market", () => {
    // The same board, the same year's new users (newUsersScale unchanged), the same draws: only the users held differ.
    const empty = scores(incumbentMoves({ [INCUMBENT]: 0, [BLITZ]: 0 }, CROWDED), CROWDED);
    const full = scores(incumbentMoves({ [INCUMBENT]: 400_000, [BLITZ]: 200_000 }, CROWDED), CROWDED);
    expect(empty.length).toBeGreaterThan(0);
    expect(full.map((city) => city.cityId)).toEqual(empty.map((city) => city.cityId));
    full.forEach((city, index) => expect(city.score).toBeGreaterThan((empty[index] as { score: number }).score));
  });

  it("a rival that would not expand with an empty market does expand with a full one", () => {
    // On MAP_TEST's own market of 20,000 new users in turn 1, no branch is worth its cost to the Incumbent; with
    // 2,000,000 users held between it and the Blitzscaler, its best city is.
    const empty = incumbentMoves({ [INCUMBENT]: 0, [BLITZ]: 0 }, MAP_TEST);
    expect(expandChoice(empty, INCUMBENT, 1, MAP_TEST)).toBeNull();
    const full = incumbentMoves({ [INCUMBENT]: 1_500_000, [BLITZ]: 500_000 }, MAP_TEST);
    expect(expandChoice(full, INCUMBENT, 1, MAP_TEST)).not.toBeNull();
  });
});
