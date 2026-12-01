// The anchor of the map career's year: on a map of one tile, where every company is present at 1 on the whole market
// and no map rule has anything to act on, a year must be the career's year to the last character. The career is
// played by `resolveTurn` and the map career by `resolveYear`, on the same seats, plans and seed.

import { describe, expect, it } from "vitest";
import { choosePlans } from "../ai/choosePlans";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER_DESIGN } from "../config.design";
import { yearOf } from "../engine/career";
import { resolveTurn } from "../engine/resolveTurn";
import { createGame } from "../engine/setup";
import type { Company, GameState, Plan, PlanSet, TurnLog } from "../engine/types";
import { oneTileCareer, withMap } from "./testKit";
import type { MapAction, MapCareerState } from "./types";
import { resolveYear } from "./year";

/** The design's numbers with compute never charged: the one map cost a single tile cannot switch off by itself. */
const PARITY = withMap({ compute: { firstYear: 9999 } }, MAP_CAREER_DESIGN);
const SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);
const LAST_YEAR = 2038;

/** A plan as the actions that play it: the raise or the listing first, then the settings. */
const actionsOf = (plan: Plan | null): MapAction[] | null => {
  if (plan === null) return null;
  const { allocation, marketing, price, layoffs, hireLimit } = plan;
  const settings: MapAction = { kind: "settings", allocation, marketing, price, layoffs, hireLimit };
  if (plan.goPublic === true) return [{ kind: "goPublic" }, settings];
  if (plan.raisePercent > 0) return [{ kind: "raise", percent: plan.raisePercent }, settings];
  return [settings];
};

/** Where two values first differ once written as JSON, as a path with both sides, or null when they are the same. */
const firstDifference = (map: unknown, career: unknown, path = "$"): string | null => {
  if (JSON.stringify(map) === JSON.stringify(career)) return null;
  const nested = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
  if (nested(map) && nested(career)) {
    const mapKeys = Object.keys(map);
    const careerKeys = Object.keys(career);
    if (mapKeys.join() !== careerKeys.join()) return `${path}: keys ${mapKeys.join()} / ${careerKeys.join()}`;
    for (const key of mapKeys) {
      const found = firstDifference(map[key], career[key], `${path}.${key}`);
      if (found !== null) return found;
    }
  }
  return `${path}: ${JSON.stringify(map)} / ${JSON.stringify(career)}`;
};

const hasPull = (log: TurnLog): boolean => log.companies.some((report) => report !== null && report.users.pull > 0);

const sum = (counts: Uint32Array): number => counts.reduce((total, count) => total + count, 0);

/** What a seed's two careers came to: the last year compared, and how many newcomers took a seat on the way. */
interface Compared {
  readonly year: number;
  readonly entrants: number;
}

/**
 * One seed played both ways, year by year, until the career's outcome or the first year in which no company has
 * pull: there the career keeps the pool for next year and the map counts it unserved. `start` changes the companies
 * both careers begin with.
 */
const playBoth = (seed: number, start: (companies: readonly Company[]) => readonly Company[] = (companies) => companies): Compared => {
  const setup = newGameSetup(seed, "Parity", "baseline");
  const game = createGame(setup, PARITY);
  const mapGame = oneTileCareer(PARITY, setup);
  let career: GameState = { ...game, companies: start(game.companies) };
  let onMap: MapCareerState = { ...mapGame, companies: start(mapGame.companies) };
  let compared = 0;
  let entrants = 0;
  while (career.outcome === null) {
    const year = yearOf(career.turn, PARITY.career);
    const plans: PlanSet = choosePlans(career, seed, PARITY).map((plan) => (plan === null ? null : { ...plan, poachTarget: null }));
    const turn = resolveTurn(career, plans, seed, PARITY);
    if (!hasPull(turn.log)) break;
    const played = resolveYear(onMap, plans.map(actionsOf), seed, PARITY);
    const where = `seed ${seed}, ${year}`;

    expect(firstDifference(played.log.career, turn.log), `${where}: the log, map / career`).toBeNull();
    const { map, ...game } = played.state;
    expect(firstDifference(game, turn.state), `${where}: the state, map / career`).toBeNull();
    expect(played.log.map.unserved, `${where}: unserved users`).toBe(0);
    for (const company of played.state.companies) {
      expect(sum(map.tileUsers[company.id] as Uint32Array), `${where}: ${company.name}'s tile users`).toBe(company.users);
    }

    career = turn.state;
    onMap = played.state;
    compared = year;
    entrants += turn.log.entrants?.length ?? 0;
  }
  return { year: compared, entrants };
};

/** The company in this seat with its one rescue spent and cash far below $0: it goes bankrupt in the first year. */
const doomed =
  (seat: number) =>
  (companies: readonly Company[]): readonly Company[] =>
    companies.map((company) =>
      company.id !== seat || company.career === undefined
        ? company
        : { ...company, cash: -1_000_000_000, career: { ...company.career, rescue: { turn: 0, reason: "bankrupt" as const } } },
    );

describe("the year, against the career", () => {
  it("on a one-tile map with no map effects, every year is the career's year", () => {
    const reached = SEEDS.map((seed) => playBoth(seed)).filter(({ year }) => year === LAST_YEAR);
    expect(reached.length).toBeGreaterThanOrEqual(90);
  }, 60_000);

  // In the careers above only the baseline's seat ever goes out, and that seat is never taken. Here a rival's is.
  it("a seat that changes hands plays the career's year too", () => {
    const played = SEEDS.slice(0, 12).map((seed) => playBoth(seed, doomed(1 + (seed % 3))));
    expect(played.every(({ entrants }) => entrants > 0)).toBe(true);
    expect(played.every(({ year }) => year === LAST_YEAR)).toBe(true);
  }, 60_000);
});
