// A small fuzz of the map's rules: careers in which every company, before its bot plays its turn, tries a few random
// actions (poaches, closures and campaigns among them, which the bots never take) and takes those the rules allow.
// After every year the year's invariants must hold. The random actions come from a seeded stream, so the run is the
// same every time.

import { describe, expect, it } from "vitest";
import { takeBaselineTurn, takeRivalTurn } from "../ai/map/takeTurn";
import { newGameSetup } from "../ai/names";
import type { MapCareerConfig } from "../config";
import { MAP_CAREER_DESIGN } from "../config.design";
import { isCpuKind, peopleCap, rulesForTurn } from "../engine/career";
import { nextFloat01, streamSeed } from "../engine/rng";
import type { Company } from "../engine/types";
import { actionBlocker, applyAction } from "./actions";
import { officesOf } from "./reach";
import { createMapCareer } from "./setup";
import type { MapAction, MapCareerState } from "./types";
import { endYear, resolveYear, startYear } from "./year";

const CONFIG: MapCareerConfig = MAP_CAREER_DESIGN;
const CAREERS = 8;
/** The fuzz's own stream id, far from the game's, so its draws never share a stream with a roll of the game. */
const FUZZ_STREAM = 200;
/** At most this many random actions tried by each company each year. */
const MOST_TRIES = 6;

const sum = (values: ArrayLike<number>): number => {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i] as number;
  return total;
};

/** Whether any number in the value, its typed arrays included, is NaN. */
const hasNaN = (value: unknown): boolean => {
  if (typeof value === "number") return Number.isNaN(value);
  if (ArrayBuffer.isView(value)) return Array.from(value as unknown as ArrayLike<number>).some(Number.isNaN);
  if (Array.isArray(value)) return value.some(hasNaN);
  if (typeof value === "object" && value !== null) return Object.values(value).some(hasNaN);
  return false;
};

/** Whole numbers below `n` drawn one after another from a seeded stream. */
const drawer = (seed: number): ((n: number) => number) => {
  let rng = streamSeed(seed, 0, FUZZ_STREAM);
  return (n) => {
    const draw = nextFloat01(rng);
    rng = draw.rng;
    return Math.floor(draw.value * n);
  };
};

/** A random action for the company: it may well be blocked. */
const randomAction = (state: MapCareerState, id: number, draw: (n: number) => number): MapAction => {
  const own = officesOf(state.map, id);
  const ownCity = (): number => (own[draw(own.length)] as { cityId: number }).cityId;
  switch (draw(6)) {
    case 0:
      return { kind: "campaign", cityId: ownCity() };
    case 1:
      return { kind: "closeOffice", cityId: ownCity() };
    case 2:
      return { kind: "poach", targetId: draw(state.companies.length) };
    case 3:
      return { kind: "openOffice", cityId: draw(state.map.cities.length) };
    case 4:
      return { kind: "scout", tile: draw(state.map.grid.width * state.map.grid.height) };
    default:
      return { kind: "raise", percent: [10, 20, 30][draw(3)] as number };
  }
};

describe("a fuzz of the map's rules", () => {
  it(
    "8 careers with random legal actions keep every invariant, year after year",
    () => {
      const taken: Record<string, number> = {};
      for (let seed = 1; seed <= CAREERS; seed++) {
        const draw = drawer(seed);
        let state = createMapCareer(newGameSetup(seed, "Baseline", "baseline"), seed, CONFIG);
        while (state.outcome === null) {
          const opening = state;
          let now = startYear(state, seed, CONFIG).state;
          const actions: (readonly MapAction[] | null)[] = now.companies.map(() => null);
          for (const id of now.map.turnOrder) {
            const mine: MapAction[] = [];
            for (let tries = draw(MOST_TRIES + 1); tries > 0; tries--) {
              const action = randomAction(now, id, draw);
              if (actionBlocker(now, id, action, CONFIG) !== null) continue;
              now = applyAction(now, id, action, seed, CONFIG).state;
              mine.push(action);
              taken[action.kind] = (taken[action.kind] ?? 0) + 1;
            }
            const bot = isCpuKind((now.companies[id] as Company).controller) ? takeRivalTurn : takeBaselineTurn;
            const turn = bot(now, id, seed, CONFIG);
            actions[id] = [...mine, ...turn.actions];
            now = turn.state;
          }
          const stepped = endYear(now, seed, CONFIG);
          const { state: after, log } = stepped;

          const resolved = resolveYear(opening, actions, seed, CONFIG);
          expect(resolved.state).toEqual(after);
          expect(resolved.log).toEqual(log);

          // Users are conserved: last year's users and those waiting, with the year's new users, are this year's
          // users and those nobody served.
          const before = sum(opening.companies.map((company) => company.users)) + opening.carryOverUsers;
          const closing = sum(log.career.companies.map((report) => (report === null ? 0 : report.users.end)));
          expect(before + log.career.market.newUsers).toBe(closing + log.map.unserved);
          expect(after.carryOverUsers).toBe(sum(after.map.tileCarry));

          const cap = peopleCap(rulesForTurn(CONFIG, opening.turn).career);
          for (const company of after.companies) {
            expect(sum(after.map.tileUsers[company.id] as Uint32Array)).toBe(company.users);
            expect(company.headcount).toBeLessThanOrEqual(cap);
          }
          expect(hasNaN(after.companies)).toBe(false);
          expect(hasNaN(log)).toBe(false);
          state = after;
        }
      }
      expect(taken.poach ?? 0).toBeGreaterThan(0);
      expect(taken.closeOffice ?? 0).toBeGreaterThan(0);
      expect(taken.campaign ?? 0).toBeGreaterThan(0);
    },
    60_000,
  );
});
