// The map's projection (ruling 23). Its anchor: on a map of one tile, where every company is present at 1 on the whole
// market and no map rule has anything to act on, `projectYear` must be the career's `projectTurn` to the last bit, plan
// for plan. The tests after it take the map's parts one at a time, on boards drawn by hand.

import { describe, expect, it } from "vitest";
import { baselinePlan } from "../ai/baselineBot";
import { candidatePlans, chooseCpuPlan } from "../ai/cpu";
import { companyActions } from "../ai/map/companyLayer";
import { takeBaselineTurn, takeRivalTurn } from "../ai/map/takeTurn";
import { newGameSetup } from "../ai/names";
import type { MapCareerConfig } from "../config";
import { MAP_CAREER_DESIGN, MAP_DESIGN } from "../config.design";
import { isCpuKind, peopleCap, rulesForTurn, turnOf, yearOf } from "../engine/career";
import { valuationOf } from "../engine/formulas";
import { estimateRivals, projectTurn } from "../engine/project";
import type { Projection } from "../engine/project";
import { nextFloat01 } from "../engine/rng";
import { BLITZ, BOOT, HUMAN, INCUMBENT, seedWhere } from "../engine/testKit";
import { PRICE_TIERS } from "../engine/types";
import type { Company, CompanyCareer, CompanyId, CompanyReport, Plan } from "../engine/types";
import { viewFor } from "../engine/view";
import { actionBlocker } from "./actions";
import { privateCandidates } from "./hiring";
import { tilesWithin } from "./hex";
import { spreadByWeights } from "./market";
import { branchRent, campaignCost, computeOf, openingCost, yearNewUsers } from "./money";
import { estimateMarket, projectYear } from "./project";
import type { MapProjection } from "./project";
import { presenceOf } from "./reach";
import { act, handMap, MAP_TEST, oneTileCareer, opened, withMap, withMapCompany } from "./testKit";
import type { HandMapSpec } from "./testKit";
import type { CityType, MapAction, MapCareerState, MapYearLog } from "./types";
import { endYear, startYear } from "./year";

/** The design's numbers with compute never charged: the one map cost a single tile cannot switch off by itself. */
const ANCHOR: MapCareerConfig = { ...MAP_CAREER_DESIGN, map: { ...MAP_DESIGN, compute: { ...MAP_DESIGN.compute, firstYear: 9999 } } };

/** The projection without its `map` key: what the career's projection has. */
const stripped = (projection: MapProjection): Projection =>
  Object.fromEntries(Object.entries(projection).filter(([key]) => key !== "map")) as unknown as Projection;

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;
const total = (counts: ArrayLike<number>): number => Array.from(counts).reduce((sum, count) => sum + count, 0);

/**
 * A career on the one-tile map played by the bots for so many years, or to its outcome. `watch.year` is handed each
 * year's state as `startYear` gives it, before any turn; `watch.move` the state as each mover's turn begins.
 */
const playOneTile = (
  seed: number,
  years: number,
  watch: { readonly year?: (state: MapCareerState) => void; readonly move?: (state: MapCareerState, id: CompanyId) => void },
): void => {
  let state = oneTileCareer(ANCHOR, newGameSetup(seed, "Anchor", "baseline"));
  for (let year = 0; year < years && state.outcome === null; year++) {
    let now = startYear(state, seed, ANCHOR).state;
    watch.year?.(now);
    for (const id of now.map.turnOrder) {
      watch.move?.(now, id);
      const bot = isCpuKind(company(now, id).controller) ? takeRivalTurn : takeBaselineTurn;
      now = bot(now, id, seed, ANCHOR).state;
    }
    state = endYear(now, seed, ANCHOR).state;
  }
};

describe("the projection, against the career's", () => {
  it(
    "on a one-tile map it is the career's projection, plan for plan",
    () => {
      let pairs = 0;
      for (let seed = 1; seed <= 10; seed++) {
        playOneTile(seed, Infinity, {
          year: (state) => {
            for (const { id, out, controller } of state.companies) {
              if (out !== null) continue;
              const view = viewFor(state, id);
              const base = candidatePlans(view, isCpuKind(controller) ? controller : "incumbent", ANCHOR);
              const target = view.rivals.find((rival) => rival.out === null);
              const poaching = target === undefined ? [] : base.filter((_, index) => index % 5 === 0).map((plan) => ({ ...plan, poachTarget: target.id }));
              const plans: (Plan | null)[] = [null, baselinePlan(view, ANCHOR), ...base, ...poaching];
              plans.forEach((plan, index) => {
                const where = `seed ${seed}, ${yearOf(state.turn, ANCHOR.career)}, company ${id}, plan ${index}`;
                const projection = projectYear(state, id, plan, ANCHOR);
                expect(stripped(projection), where).toEqual(projectTurn(view, plan, ANCHOR));
                expect(projection.map, where).toEqual({ rent: 0, compute: 0, orders: 0 });
                pairs += 1;
              });
            }
          },
        });
      }
      expect(pairs).toBeGreaterThan(50_000);
    },
    120_000,
  );

  it("with every company present at 1 on every tile of a larger map it is still the career's", () => {
    const config = withMap({ reach: { hqRadius: 3, presenceFalloff: 1 }, compute: { firstYear: 9999 } });
    const state = opened(
      handMap(
        {
          width: 3,
          height: 3,
          cities: [{ type: "powerTown", col: 1, row: 1 }],
          offices: [HUMAN, BLITZ, BOOT, INCUMBENT].map((companyId) => ({ companyId, cityId: 0, hq: true })),
        },
        config,
      ),
      1,
      config,
    );
    // The Incumbent's users lie on all nine tiles, and every company is present at 1 on each of them.
    expect(Array.from(state.map.tileUsers[INCUMBENT] as Uint32Array).every((users) => users > 0)).toBe(true);
    for (const { id } of state.companies) {
      expect(Array.from(presenceOf(state.map, id, config))).toEqual(new Array(9).fill(1));
      const view = viewFor(state, id);
      for (const plan of [null, baselinePlan(view, config)]) {
        const projection = projectYear(state, id, plan, config);
        expect(stripped(projection)).toEqual(projectTurn(view, plan, config));
        expect(projection.map).toEqual({ rent: 0, compute: 0, orders: 0 });
      }
    }

    // And through a played career, once every company's users lie on several tiles: ten years with the bots. A rival's
    // churn is spread over the tiles its users are seen on; gathered again it must be the career's count, whole.
    let played = handMap(
      {
        width: 3,
        height: 3,
        cities: [{ type: "powerTown", col: 1, row: 1 }],
        offices: [HUMAN, BLITZ, BOOT, INCUMBENT].map((companyId) => ({ companyId, cityId: 0, hq: true })),
      },
      config,
    );
    let pairs = 0;
    let spread = 0;
    for (let year = 0; year < 10; year++) {
      let now = startYear(played, 1, config).state;
      for (const { id, out, users } of now.companies) {
        if (out !== null) continue;
        const where = `${yearOf(now.turn, config.career)}, company ${id}`;
        expect(Array.from(presenceOf(now.map, id, config)), where).toEqual(new Array(9).fill(1));
        if (users > 0 && Array.from(now.map.tileUsers[id] as Uint32Array).filter((held) => held > 0).length > 1) spread += 1;
        const view = viewFor(now, id);
        const market = estimateMarket(now, id, config);
        expect(market.groups, where).toHaveLength(1);
        expect(market.groups[0]?.rivalChurn, where).toBe(estimateRivals(view, config).churn);
        for (const plan of [null, baselinePlan(view, config)]) {
          const projection = projectYear(now, id, plan, config, market);
          expect(stripped(projection), where).toEqual(projectTurn(view, plan, config));
          expect(projection.map, where).toEqual({ rent: 0, compute: 0, orders: 0 });
          pairs += 1;
        }
      }
      for (const id of now.map.turnOrder) {
        const bot = isCpuKind(company(now, id).controller) ? takeRivalTurn : takeBaselineTurn;
        now = bot(now, id, 1, config).state;
      }
      played = endYear(now, 1, config).state;
    }
    // Four seats, ten years, two plans, less two for each year a seat stood empty; and more companies than the
    // Incumbent came to hold users on several tiles.
    expect(pairs).toBeGreaterThan(60);
    expect(spread).toBeGreaterThan(10);
  });
});

// Two consumer metros 20 hexes apart on one row, so the distance between two cities is the difference of their
// columns. The player's home is the first; the three rivals start in the second, out of the player's sight.
const WIDTH = 36;
const HEIGHT = 25;
const ROW = 12;
const HOME_COL = 6;
const HOME = 0;
const FAR = 1;
/** The first and the second city a board adds to the two metros. */
const THIRD = 2;
const FOURTH = 3;
const tileAt = (col: number, row = ROW): number => row * WIDTH + col;
const HOME_TILE = tileAt(HOME_COL);
const FAR_TILE = tileAt(HOME_COL + 20);
const RULES = rulesForTurn(MAP_TEST, 1);

const branch = (companyId: CompanyId, cityId: number): HandMapSpec["offices"][number] => ({ companyId, cityId, hq: false });

interface BoardSpec {
  /** The type of the player's home city: a consumer metro unless told otherwise. */
  readonly home?: CityType;
  /** Cities beside the two metros, by column on the metros' row. */
  readonly cities?: readonly { readonly type: CityType; readonly col: number }[];
  /** Offices beside the four HQs. */
  readonly offices?: HandMapSpec["offices"];
  readonly water?: readonly number[];
}

const board = ({ home = "consumerMetro", cities = [], offices = [], water = [] }: BoardSpec = {}, config: MapCareerConfig = MAP_TEST): MapCareerState =>
  handMap(
    {
      width: WIDTH,
      height: HEIGHT,
      cities: [
        { type: home, col: HOME_COL, row: ROW },
        { type: "consumerMetro", col: HOME_COL + 20, row: ROW },
        ...cities.map((city) => ({ ...city, row: ROW })),
      ],
      offices: [
        { companyId: HUMAN, cityId: HOME, hq: true },
        { companyId: BLITZ, cityId: FAR, hq: true },
        { companyId: BOOT, cityId: FAR, hq: true },
        { companyId: INCUMBENT, cityId: FAR, hq: true },
        ...offices,
      ],
      water,
    },
    config,
  );

/** The player's company launched, with a product worth having and no users yet. */
const launched = (state: MapCareerState): MapCareerState => withMapCompany(state, HUMAN, { launched: true, quality: 50 });

/** The company launched with these users, spread over the tiles it reaches as the game's start spreads them. */
const withUsers = (state: MapCareerState, id: CompanyId, users: number, config: MapCareerConfig = MAP_TEST): MapCareerState => {
  const weights = Array.from(presenceOf(state.map, id, config), (here, tile) => here * (state.map.grid.demand[tile] as number));
  const next = withMapCompany(state, id, { launched: true, quality: 50, users, usersAtLastClose: users });
  return {
    ...next,
    map: { ...next.map, tileUsers: next.map.tileUsers.map((row, owner) => (owner === id ? spreadByWeights(users, weights) : row)) },
  };
};

/** The state with so many of a company's users moved from one tile to another. */
const withUsersMoved = (state: MapCareerState, id: CompanyId, from: number, to: number, users: number): MapCareerState => {
  const moved = (state.map.tileUsers[id] as Uint32Array).slice();
  moved[from] = (moved[from] as number) - users;
  moved[to] = (moved[to] as number) + users;
  return { ...state, map: { ...state.map, tileUsers: state.map.tileUsers.map((row, owner) => (owner === id ? moved : row)) } };
};

/** A plan for the player's three people: one builds, two grow, nobody is hired. */
const PLAN: Plan = {
  allocation: { product: 1, growth: 2, recruiting: 0 },
  marketing: 0,
  price: "standard",
  raisePercent: 0,
  poachTarget: null,
  layoffs: 0,
  hireLimit: 0,
  goPublic: false,
};

/** The player's projection for PLAN, with the market worked out afresh. */
const projected = (state: MapCareerState, plan: Plan | null = PLAN, config: MapCareerConfig = MAP_TEST): MapProjection =>
  projectYear(state, HUMAN, plan, config);

/** The plan's settings sent as the company's settings for the year. */
const sent = (state: MapCareerState, id: CompanyId, plan: Plan, seed = 1, config: MapCareerConfig = MAP_TEST): MapCareerState => {
  const { allocation, marketing, price, layoffs, hireLimit } = plan;
  return act(state, id, { kind: "settings", allocation, marketing, price, layoffs, hireLimit }, seed, config);
};

/** One company's report for the year, resolved once every company still to move has ended its turn. */
const reportAfter = (state: MapCareerState, id: CompanyId, seed = 1, config: MapCareerConfig = MAP_TEST): { report: CompanyReport; next: MapCareerState; log: MapYearLog } => {
  let now = state;
  for (const mover of state.map.turnOrder.slice(state.map.mover)) now = act(now, mover, { kind: "endTurn" }, seed, config);
  const { state: next, log } = endYear(now, seed, config);
  return { report: log.career.companies[id] as CompanyReport, next, log };
};

/** The paths at which the career's projection, as JSON, has a number and the map's has anything else. */
const missingNumbers = (ours: unknown, career: unknown, path = "$"): string[] => {
  if (typeof career === "number") return typeof ours === "number" ? [] : [path];
  if (typeof career !== "object" || career === null) return [];
  const held = typeof ours === "object" && ours !== null ? (ours as Record<string, unknown>) : {};
  return Object.entries(career).flatMap(([key, value]) => missingNumbers(held[key], value, `${path}.${key}`));
};

/** Nothing in the projection is NaN or infinite: JSON writes either as null, and a number is expected wherever the career's has one. */
const expectAllNumbers = (state: MapCareerState, plan: Plan | null, config: MapCareerConfig = MAP_TEST): void => {
  const written = JSON.stringify(projected(state, plan, config));
  expect(written).not.toContain("NaN");
  const career = JSON.stringify(projectTurn(viewFor(state, HUMAN), plan, config));
  expect(missingNumbers(JSON.parse(written), JSON.parse(career))).toEqual([]);
  expect(Object.values(projected(state, plan, config).map).every(Number.isFinite)).toBe(true);
};

describe("the market a company reaches", () => {
  it("users are counted only on the tiles the company reaches", () => {
    const state = opened(launched(board()));
    const market = estimateMarket(state, HUMAN, MAP_TEST);
    const projection = projected(state);
    const newUsers = yearNewUsers(state, MAP_TEST);

    // It has no users and sees none of the Incumbent's, so its pool is the year's new users on its 37 tiles.
    expect(market.reached).toEqual(tilesWithin(HOME_TILE, MAP_TEST.map.reach.hqRadius, WIDTH, HEIGHT).sort((a, b) => a - b));
    expect(projection.pool).toBe(market.reached.reduce((sum, tile) => sum + (market.base[tile] as number), 0));
    expect(projection.pool).toBeGreaterThan(0.4 * newUsers);
    expect(projection.pool).toBeLessThan(0.6 * newUsers);
    // The career counts the whole market, and the Incumbent's churn with it.
    expect(projection.pool).toBeLessThan(projectTurn(viewFor(state, HUMAN), PLAN, MAP_TEST).pool);

    expect(projection.pull).toBeGreaterThan(0);
    expect(projection.share).toBe(1);
    expect(projection.usersWon).toBe(projection.pool);

    // With users of its own, and the Incumbent's in sight: its own churn is counted once, on the tiles its users are
    // on, and the Incumbent's on the tiles where it sees the Incumbent's users.
    const shared = opened(withUsers(board({ offices: [branch(INCUMBENT, HOME)] }), HUMAN, 5_000));
    const seen = estimateMarket(shared, HUMAN, MAP_TEST);
    const busy = projected(shared);
    const onReached = (counts: ArrayLike<number>): number => seen.reached.reduce((sum, tile) => sum + (counts[tile] as number), 0);
    expect(busy.usersChurned).toBeGreaterThan(0);
    expect(onReached(seen.rivalChurn)).toBeGreaterThan(0);
    expect(seen.groups.reduce((sum, group) => sum + group.ownShare, 0)).toBeCloseTo(1, 9);
    expect(busy.pool).toBeCloseTo(onReached(seen.base) + busy.usersChurned + onReached(seen.rivalChurn), 6);
  });

  it("a rival's presence on a tile takes its part of that tile", () => {
    const alone = projected(opened(launched(board())));
    const contested = projected(opened(launched(board({ offices: [branch(INCUMBENT, HOME)] }))));
    expect(contested.share).toBeGreaterThan(0);
    expect(contested.share).toBeLessThan(1);
    expect(contested.usersWon).toBeLessThan(alone.usersWon);
  });

  it("a campaign's tiles count at 1.5 times the pull", () => {
    const contested = opened(launched(board({ offices: [branch(INCUMBENT, HOME)] })));
    const campaigned = act(contested, HUMAN, { kind: "campaign", cityId: HOME });
    const edge = tileAt(HOME_COL + 3);
    const presence = presenceOf(contested.map, HUMAN, MAP_TEST);

    expect(MAP_TEST.map.campaign.pull).toBe(1.5);
    expect(estimateMarket(contested, HUMAN, MAP_TEST).weight[HOME_TILE]).toBe(1);
    expect(estimateMarket(campaigned, HUMAN, MAP_TEST).weight[HOME_TILE]).toBe(1.5);
    expect(estimateMarket(campaigned, HUMAN, MAP_TEST).weight[edge]).toBe((presence[edge] as number) * 1.5);
    expect(estimateMarket(campaigned, HUMAN, MAP_TEST).weight[FAR_TILE]).toBe(0);

    expect(projected(campaigned).usersWon).toBeGreaterThan(projected(contested).usersWon);
    expect(projected(contested).map.orders).toBe(0);
    expect(projected(campaigned).map.orders).toBe(campaignCost(contested, MAP_TEST));
  });

  it("a company that reaches nothing worth having projects no users and no NaN", () => {
    const nothingWon = (state: MapCareerState, plan: Plan | null): MapProjection => {
      const projection = projected(state, plan);
      expect(projection.share).toBe(0);
      expect(projection.usersWon).toBe(0);
      expectAllNumbers(state, plan);
      return projection;
    };

    // Nobody builds the product: a company that is not launched stays so, and one at quality 0 stays there.
    const idle: Plan = { ...PLAN, allocation: { product: 0, growth: 3, recruiting: 0 } };

    // Not launched: no pull, on land with users to win.
    const unlaunched = nothingWon(opened(board()), idle);
    expect(unlaunched.launched).toBe(false);
    expect(unlaunched.pool).toBeGreaterThan(0);

    // Launched, with a product at quality 0: no pull either.
    const worthless = nothingWon(opened(withMapCompany(board(), HUMAN, { launched: true, quality: 0 })), idle);
    expect(worthless.launched).toBe(true);
    expect(worthless.pull).toBe(0);

    // An HQ whose every reached tile is water: there is demand on none of them, so its pool is empty.
    const water = tilesWithin(HOME_TILE, MAP_TEST.map.reach.hqRadius, WIDTH, HEIGHT);
    const atSea = opened(board({ water }));
    const market = estimateMarket(atSea, HUMAN, MAP_TEST);
    expect(market.reached.length).toBe(water.length);
    expect(market.reached.every((tile) => atSea.map.grid.demand[tile] === 0)).toBe(true);
    expect(nothingWon(atSea, idle).pool).toBe(0);

    // Launched there, with pull, it still wins nobody.
    const afloat = opened(launched(board({ water })));
    expect(projected(afloat).pull).toBeGreaterThan(0);
    expect(projected(afloat).pool).toBe(0);
    expect(projected(afloat).usersWon).toBe(0);
    expectAllNumbers(afloat, PLAN);
    // With a rival on some of those tiles and not on others, its share is of an empty pool: 0, not 0 / 0.
    const shared = opened(launched(board({ water, offices: [branch(INCUMBENT, HOME)] })));
    expect(new Set(estimateMarket(shared, HUMAN, MAP_TEST).groups.map((group) => group.rivalWeight > 0)).size).toBe(2);
    expect(nothingWon(shared, PLAN).pool).toBe(0);
  });

  it("what it cannot see does not move it", () => {
    // Two power towns: one 3 hexes from the player's home, seen from the start; one 5 hexes away, not seen, whose
    // branch would still reach the outer tiles of the player's home.
    const cities = [
      { type: "powerTown" as const, col: HOME_COL + 3 },
      { type: "powerTown" as const, col: HOME_COL + 5 },
    ];
    const state = opened(launched(board({ cities })));
    const withOffice = (cityId: number): MapCareerState => ({
      ...state,
      map: { ...state.map, offices: [...state.map.offices, { companyId: INCUMBENT, cityId, hq: false, openedTurn: 1 }] },
    });
    const fog = state.map.fog[HUMAN] as Uint8Array;
    expect(fog[tileAt(HOME_COL + 3)]).toBeGreaterThan(0);
    expect(fog[tileAt(HOME_COL + 5)]).toBe(0);

    const hidden = withOffice(FOURTH);
    const reached = estimateMarket(state, HUMAN, MAP_TEST).reached;
    const theirs = presenceOf(hidden.map, INCUMBENT, MAP_TEST);
    expect(reached.some((tile) => (theirs[tile] as number) > 0)).toBe(true);
    expect(estimateMarket(hidden, HUMAN, MAP_TEST)).toEqual(estimateMarket(state, HUMAN, MAP_TEST));
    expect(projected(hidden)).toEqual(projected(state));
    // The same branch in the town it has seen does move it.
    expect(projected(withOffice(THIRD)).share).toBeLessThan(projected(state).share);

    // The Incumbent's users moved between two tiles of its own city, out of the player's view.
    const next = FAR_TILE + 1;
    expect(fog[FAR_TILE]).not.toBe(2);
    expect(fog[next]).not.toBe(2);
    const moved = withUsersMoved(state, INCUMBENT, FAR_TILE, next, 100);
    expect(total(moved.map.tileUsers[INCUMBENT] as Uint32Array)).toBe(company(state, INCUMBENT).users);
    expect(estimateMarket(moved, HUMAN, MAP_TEST)).toEqual(estimateMarket(state, HUMAN, MAP_TEST));
    expect(projected(moved)).toEqual(projected(state));
    // Moved onto a tile in its view, their churn joins its pool.
    const inSight = withUsersMoved(state, INCUMBENT, FAR_TILE, HOME_TILE, 100);
    expect(estimateMarket(inSight, HUMAN, MAP_TEST).rivalChurn[HOME_TILE]).toBeGreaterThan(0);
    expect(projected(inSight).pool).toBeGreaterThan(projected(state).pool);
  });

  it("estimateMarket writes into no array it was given", () => {
    const contested = opened(withUsers(board({ offices: [branch(INCUMBENT, HOME)] }), HUMAN, 5_000));
    const state = act(contested, HUMAN, { kind: "campaign", cityId: HOME });
    const before = structuredClone(state);
    const market = estimateMarket(state, HUMAN, MAP_TEST);
    projectYear(state, HUMAN, PLAN, MAP_TEST, market);
    expect(state).toEqual(before);
    // And what it hands back is its own: none of the state's arrays.
    const given: unknown[] = [state.map.grid.demand, state.map.tileCarry, ...state.map.tileUsers, ...state.map.fog];
    for (const made of [market.weight, market.base, market.rivalChurn, market.rivalWeight]) expect(given).not.toContain(made);
  });
});

describe("the company's own year", () => {
  /** A power town 3 hexes from the player's home: seen from the start, and near enough for a branch. */
  const NEAR = [{ type: "powerTown" as const, col: HOME_COL + 3 }];
  const open: MapAction = { kind: "openOffice", cityId: THIRD };

  it("rent, compute and the turn's one-off costs are in the costs, and nothing is paid twice", () => {
    // Compute charged from the first year, in MAP_TEST's one flat era.
    const config = withMap({ compute: { firstYear: 0, shareByEra: { flat: 0.2 } } });
    const state = opened(withUsers(board({ cities: NEAR }, config), HUMAN, 5_000, config), 1, config);
    const after = act(state, HUMAN, open, 1, config);
    const plan: Plan = { ...PLAN, allocation: { product: 0, growth: 1, recruiting: 1 }, marketing: 25_000, hireLimit: 1 };
    const projection = projected(after, plan, config);
    const { costs, map } = projection;

    expect(map).toEqual({
      rent: branchRent(after, THIRD, config),
      compute: computeOf(after, HUMAN, projection.users, config),
      orders: openingCost(state, HUMAN, config),
    });
    expect(Math.min(map.rent, map.compute, map.orders)).toBeGreaterThan(0);
    const lines = costs.salaries + costs.marketing + costs.hiring + costs.poaching + costs.severance + (costs.moving ?? 0);
    expect(Math.min(costs.salaries, costs.marketing, costs.hiring)).toBeGreaterThan(0);
    expect(costs.total).toBe(lines + map.rent + map.compute + map.orders);
    // The office was paid for when it was ordered: the cash in hand is already short of it.
    expect(company(after, HUMAN).cash).toBe(company(state, HUMAN).cash - map.orders);
    expect(projection.cash).toBe(company(after, HUMAN).cash + projection.revenue - (costs.total - map.orders));
    expect(projection.cash).toBe(company(state, HUMAN).cash + projection.revenue - costs.total);
    expect(projection.profitable).toBe(projection.revenue >= costs.total);
  });

  it("branch staff are left out of the split", () => {
    const state = opened(board({ cities: NEAR }));
    const after = act(state, HUMAN, open);
    const people = ({ plan }: MapProjection): number => plan.allocation.product + plan.allocation.growth + plan.allocation.recruiting;
    const { headcount } = company(after, HUMAN);

    expect(people(projected(state, null))).toBe(headcount);
    expect(people(projected(after, null))).toBe(headcount - 1);
    const refitted = projected(after, PLAN);
    expect(people(refitted)).toBe(headcount - 1);
    expect(refitted.notes).toContain("Team split refitted to 2 people.");
    // The person at the branch is still paid.
    expect(refitted.costs.salaries).toBe(headcount * RULES.salary);
  });

  it("a raise already taken is not taken twice", () => {
    const state = opened(withUsers(board(), HUMAN, 5_000));
    const percent = 20;
    const planWithRaise: Plan = { ...PLAN, allocation: { product: 1, growth: 1, recruiting: 0 }, raisePercent: percent };
    const planned = projected(state, planWithRaise);
    const raised = act(state, HUMAN, { kind: "raise", percent });
    const taken = projected(raised, { ...planWithRaise, raisePercent: 0 });

    expect(planned.raise).not.toBeNull();
    expect(company(raised, HUMAN).cash).toBe(company(state, HUMAN).cash + (planned.raise?.amount ?? 0));
    for (const key of ["cash", "equity", "investorSeats", "hype", "valuation", "users", "raise"] as const) {
      expect(taken[key], key).toEqual(planned[key]);
    }
    // The year's plan says what the company did, as the year's end stamps it; the person raising is off work either way.
    expect(taken.plan).toEqual(planned.plan);
    expect(taken.cashFloor).toBe(planned.cashFloor);
    // Asked for again, it is dropped, and still counted once.
    expect(projected(raised, planWithRaise).cash).toBe(planned.cash);
  });

  it("a raise still to come keeps the person raising out of the layoffs", () => {
    // The year's end never lays off the person raising (ruling 6): of three people, a raise and layoffs of the whole
    // team leave two on the payroll, one raising and one at work. The career would lay off two and leave nobody at work.
    const percent = 20;
    for (const home of ["consumerMetro", "financeHub"] as const) {
      const state = opened(withUsers(board({ home }), HUMAN, 5_000));
      const { headcount } = company(state, HUMAN);
      expect(headcount).toBe(3);
      for (const layoffs of [headcount - 1, headcount, headcount + 4]) {
        const plan: Plan = { ...PLAN, allocation: { product: 1, growth: 0, recruiting: 0 }, layoffs, raisePercent: percent };
        const planned = projected(state, plan);
        // What the year then gives when the company takes that raise and sends those settings.
        const raised = act(state, HUMAN, { kind: "raise", percent });
        const { report } = reportAfter(sent(raised, HUMAN, plan), HUMAN);
        expect(report.raise?.percent).toBe(percent);
        expect(report.plan.layoffs).toBe(headcount - 2);
        expect(report.plan.allocation).toEqual({ product: 1, growth: 0, recruiting: 0 });

        expect(planned.plan, `${home}, layoffs ${layoffs}`).toEqual(report.plan);
        expect(planned.notes).toEqual(report.notes);
        expect(planned.costs).toEqual(report.costs);
        expect(planned.costs.salaries).toBe(2 * RULES.salary);
        expect(planned.costs.severance).toBe(RULES.layoff.severance);
        expect(planned.work).toEqual(report.work);
        expect(planned.headcount).toBe(report.headcount.end);
        expect(planned.users).toBe(report.users.end);
        expect(planned.cash).toBe(report.cash.end);
        // Once the raise is in the book the projection says the same.
        const taken = projected(raised, { ...plan, raisePercent: 0 });
        expect(taken.plan).toEqual(planned.plan);
        expect(taken.notes).toEqual(planned.notes);
        expect(taken.costs).toEqual(planned.costs);
        expect(taken.cash).toBe(planned.cash);
      }
      // Layoffs that leave the person raising and one more are not touched.
      const within: Plan = { ...PLAN, allocation: { product: 1, growth: 0, recruiting: 0 }, layoffs: headcount - 2, raisePercent: percent };
      expect(projected(state, within).plan.layoffs).toBe(headcount - 2);
      expect(projected(state, within).notes).toEqual([]);
      // Without a raise the limit is the career's: everyone but one.
      expect(projected(state, { ...within, layoffs: headcount, raisePercent: 0 }).plan.layoffs).toBe(headcount - 1);
    }
  });

  it("a listing already taken is not taken twice", () => {
    const users = 5_000;
    const qualified = withMapCompany(withUsers(board(), HUMAN, users), HUMAN, {
      career: { ...(company(board(), HUMAN).career as CompanyCareer), qualified: true },
    });
    const state = opened(qualified);
    const listing: Plan = { ...PLAN, goPublic: true };
    const planned = projected(state, listing);
    const listed = act(state, HUMAN, { kind: "goPublic" });
    const taken = projected(listed, { ...listing, goPublic: false });

    expect(planned.career?.listing).not.toBeNull();
    expect(company(listed, HUMAN).cash).toBe(company(state, HUMAN).cash + (planned.career?.listing?.amount ?? 0));
    for (const key of ["cash", "cashFloor", "equity", "investorSeats", "hype", "valuation", "users", "career", "plan"] as const) {
      expect(taken[key], key).toEqual(planned[key]);
    }
    expect(taken.plan.goPublic).toBe(true);
    // The year it lists closes at the listing's premium, and with its hype.
    expect(planned.valuation).toBeGreaterThan(valuationOf(planned.users, planned.hype, state.climate.multiplier, RULES));
    expect(planned.hype).toBeGreaterThan(projected(state).hype);

    // A company that raised this year cannot list in it (ruling 1): the plan's wish is not read.
    const raised = projected(act(state, HUMAN, { kind: "raise", percent: 20 }), listing);
    expect(raised.plan.goPublic).toBe(false);
    expect(raised.career?.listing).toBeNull();
    expect(raised.raise?.percent).toBe(20);
  });

  it("a poach already ordered is paid for once, and its person joins only if it worked", () => {
    // Four people fill the garage, so one more means a move, and its bill. The Incumbent has a branch in the
    // player's city, so the rules let the player poach from it.
    const four = withMapCompany(board({ offices: [branch(INCUMBENT, HOME)] }), HUMAN, { headcount: 4, headcountAtLastClose: 4 });
    const state = opened(four);
    const plan: Plan = { ...PLAN, allocation: { product: 2, growth: 2, recruiting: 0 } };
    const poach: MapAction = { kind: "poach", targetId: INCUMBENT };
    const worked = (seed: number): boolean => act(state, HUMAN, poach, seed).map.books[HUMAN]?.poach?.success === true;
    const planned = projected(state, { ...plan, poachTarget: INCUMBENT });
    expect(planned.costs.poaching).toBe(RULES.poach.cost);
    expect(planned.costs.moving).toBeGreaterThan(0);

    for (const success of [true, false]) {
      const poached = act(state, HUMAN, poach, seedWhere((seed) => worked(seed) === success));
      const taken = projected(poached, plan);
      expect(taken.plan.poachTarget).toBe(INCUMBENT);
      expect(taken.poachChance).toBe(planned.poachChance);
      expect(taken.costs.poaching).toBe(RULES.poach.cost);
      // The fee left the cash in hand when the poach was ordered, and is not paid again.
      expect(company(poached, HUMAN).cash).toBe(company(state, HUMAN).cash - RULES.poach.cost);
      expect(taken.cash).toBe(company(state, HUMAN).cash + taken.revenue - taken.costs.total);
      // Asked for again, it is still the year's one poach; a second target is not read at all.
      expect(projected(poached, { ...plan, poachTarget: INCUMBENT }).cash).toBe(taken.cash);
      expect(projected(poached, { ...plan, poachTarget: HUMAN })).toEqual(taken);
      // The person who came needs a desk: the team moves. Nobody came from a poach that failed.
      expect(taken.costs.moving ?? 0).toBe(success ? planned.costs.moving : 0);
      expect(taken.career?.office === null).toBe(!success);
      // And is on the head count the year ends with.
      const { report } = reportAfter(sent(poached, HUMAN, plan), HUMAN);
      expect(report.headcount.poachedIn).toBe(success ? 1 : 0);
      expect(taken.headcount).toBe(report.headcount.end);
      expect(taken.headcount).toBe(success ? 5 : 4);
      expect(taken.costs).toEqual(report.costs);
      expect(taken.cash).toBe(report.cash.end);
    }

    // One desk short of a full campus, the person who came takes the last one: the year wants no hire, whatever the
    // recruiters could find. A poach that failed leaves the desk for a hire.
    const cap = peopleCap(MAP_TEST.career);
    const last = MAP_TEST.career.offices.length - 1;
    const nearly = opened(
      withMapCompany(four, HUMAN, {
        headcount: cap - 1,
        headcountAtLastClose: cap - 1,
        cash: 1_000_000_000,
        career: { ...(company(four, HUMAN).career as CompanyCareer), office: last },
      }),
    );
    const recruiting: Plan = { ...PLAN, allocation: { product: 0, growth: cap - 11, recruiting: 10 }, hireLimit: null };
    const workedThere = (seed: number): boolean => act(nearly, HUMAN, poach, seed).map.books[HUMAN]?.poach?.success === true;
    for (const success of [true, false]) {
      const seed = seedWhere((candidate) => workedThere(candidate) === success);
      const poached = act(nearly, HUMAN, poach, seed);
      const taken = projected(poached, recruiting);
      const { report } = reportAfter(sent(poached, HUMAN, recruiting, seed), HUMAN, seed);
      expect(report.hiring.capacity).toBeGreaterThan(0);
      expect(taken.hiresWanted, `poach ${success}`).toBe(report.hiring.wanted);
      expect(taken.hiresWanted).toBe(success ? 0 : 1);
      // Hiring is still costed for the desks a rival's poach may free, one fewer of them once the person has come.
      expect(taken.costs.hiring).toBe(projected(nearly, recruiting).costs.hiring - (success ? RULES.hiring.fee : 0));
      if (success) expect(taken.headcount).toBe(report.headcount.end);
      if (success) expect(taken.headcount).toBe(cap);
    }
  });

  it("a team that fills the campus is not projected to poach, whoever is off work", () => {
    // The rules refuse a poach to a team at the last office's size (actions.ts), by its head count: the person at a
    // branch is still on it. The Incumbent has a branch in the player's city, so nothing else stands in the way.
    const cap = peopleCap(MAP_TEST.career);
    const last = MAP_TEST.career.offices.length - 1;
    const full = `the ${(MAP_TEST.career.offices[last] as { name: string }).name.toLowerCase()} is full.`;
    const base = board({ cities: NEAR, offices: [branch(INCUMBENT, HOME), branch(HUMAN, THIRD)] });
    const team = (headcount: number): MapCareerState =>
      opened(
        withMapCompany(base, HUMAN, {
          headcount,
          headcountAtLastClose: headcount,
          cash: 1_000_000_000,
          career: { ...(company(base, HUMAN).career as CompanyCareer), office: last },
        }),
      );
    const poach: MapAction = { kind: "poach", targetId: INCUMBENT };
    const plan = (headcount: number): Plan => ({ ...PLAN, allocation: { product: 50, growth: headcount - 51, recruiting: 0 }, poachTarget: INCUMBENT });

    const state = team(cap);
    expect(actionBlocker(state, HUMAN, poach, MAP_TEST)).toBe(`T${full.slice(1)}`);
    const projection = projected(state, plan(cap));
    expect(projection.plan.poachTarget).toBeNull();
    expect(projection.poachChance).toBeNull();
    expect(projection.costs.poaching).toBe(0);
    expect(projection.notes).toEqual([`Poach dropped: ${full}`]);
    expect(projection.cash).toBe(projected(state, { ...plan(cap), poachTarget: null }).cash);
    // Laying people off does not make room this year: the order is refused on the head count as it stands.
    const leaner = projected(state, { ...plan(cap), allocation: { product: 50, growth: cap - 56, recruiting: 0 }, layoffs: 5 });
    expect(leaner.plan.layoffs).toBe(5);
    expect(leaner.plan.poachTarget).toBeNull();
    expect(leaner.notes).toEqual([`Poach dropped: ${full}`]);

    // One desk free, the rules allow it, and the projection plans it.
    const room = team(cap - 1);
    expect(actionBlocker(room, HUMAN, poach, MAP_TEST)).toBeNull();
    const poaching = projected(room, plan(cap - 1));
    expect(poaching.plan.poachTarget).toBe(INCUMBENT);
    expect(poaching.costs.poaching).toBe(RULES.poach.cost);
    expect(poaching.notes).toEqual([]);
  });

  it("a tech valley office makes Product work x 1.1, and a finance hub the valuation x 1.1", () => {
    const { techValley, financeHub } = MAP_TEST.map.cityTypes;
    expect([techValley.factor, financeHub.factor]).toEqual([1.1, 1.1]);

    const plain = projected(opened(board()));
    const valley = projected(opened(board({ home: "techValley" })));
    expect(plain.work.product).toBeGreaterThan(0);
    expect(valley.work.product).toBe(plain.work.product * 1.1);
    expect(valley.work.growth).toBe(plain.work.growth);
    expect(valley.quality).toBeGreaterThan(plain.quality);

    const raising: Plan = { ...PLAN, allocation: { product: 1, growth: 1, recruiting: 0 }, raisePercent: 20 };
    const hub = opened(withUsers(board({ home: "financeHub" }), HUMAN, 5_000));
    const { hype, users } = company(hub, HUMAN);
    const financed = projected(hub, raising);
    expect(financed.raise?.valuation).toBe(valuationOf(users, hype, hub.climate.multiplier * 1.1, RULES));
    expect(financed.valuation).toBe(valuationOf(financed.users, financed.hype, hub.climate.multiplier * 1.1, RULES));
    expect(financed.valuation).toBeGreaterThan(valuationOf(financed.users, financed.hype, hub.climate.multiplier, RULES));
    // Elsewhere the valuation is the career's.
    const metro = opened(withUsers(board(), HUMAN, 5_000));
    const unfinanced = projected(metro, raising);
    expect(unfinanced.valuation).toBe(valuationOf(unfinanced.users, unfinanced.hype, metro.climate.multiplier, RULES));
  });

  it("private candidates are hired first", () => {
    // Six people, all recruiting: more hires wanted than the shared pool has left once each rival takes its guess.
    const team = (state: MapCareerState): MapCareerState =>
      withMapCompany(state, HUMAN, { headcount: 6, headcountAtLastClose: 6, career: { ...(company(state, HUMAN).career as CompanyCareer), office: 1 } });
    const plan: Plan = { ...PLAN, allocation: { product: 0, growth: 0, recruiting: 6 }, hireLimit: null };
    const metro = opened(team(board()));
    const offshore = opened(team(board({ home: "offshoreHub" })));
    const own = privateCandidates(offshore, HUMAN, MAP_TEST);
    expect(privateCandidates(metro, HUMAN, MAP_TEST)).toBe(0);
    expect(own).toBeGreaterThan(0);

    const shared = projected(metro, plan);
    const first = projected(offshore, plan);
    expect(shared.hires).toBeLessThan(shared.hiresWanted);
    expect(first.hiresWanted).toBe(shared.hiresWanted);
    expect(first.hires).toBe(Math.min(first.hiresWanted, own + shared.hires));
    expect(first.hires).toBeGreaterThan(shared.hires);
    expect(first.headcount).toBe(6 + first.hires);
  });
});

describe("the projection, against the year's end", () => {
  /** The design's numbers in 2022, the first year compute is charged. */
  const IN_2022 = MAP_CAREER_DESIGN;
  const SITUATIONS = ["nothing ordered", "a branch opened", "a campaign", "a raise", "a branch closed", "2022, with compute", "a finance hub", "a tech valley"] as const;

  it(
    "for a company alone on its tiles the projection is what the year's end gives",
    () => {
      // One chain of draws for every setting of every year.
      let rng = 20261201;
      const draw = (): number => {
        const next = nextFloat01(rng);
        rng = next.rng;
        return next.value;
      };
      const upTo = (most: number): number => Math.floor(draw() * (most + 1));

      const compared: Record<string, number> = {};
      let offReach = 0;
      let widest = 0;
      for (let trial = 0; trial < 320; trial++) {
        const situation = SITUATIONS[trial % SITUATIONS.length] as (typeof SITUATIONS)[number];
        const where = `trial ${trial}, ${situation}`;
        const config = situation === "2022, with compute" ? IN_2022 : MAP_TEST;
        const turn = situation === "2022, with compute" ? turnOf(2022, config.career) : 1;
        const rules = rulesForTurn(config, turn);
        const raising = situation === "a raise" || (situation === "a finance hub" && trial % 16 < 8);

        // The player alone around its home, with a power town 3 hexes away for a branch; the rivals 20 hexes off.
        const home = situation === "a finance hub" ? "financeHub" : situation === "a tech valley" ? "techValley" : "consumerMetro";
        const bare = { ...board({ home, cities: [{ type: "powerTown", col: HOME_COL + 3 }], offices: situation === "a branch closed" ? [branch(HUMAN, THIRD)] : [] }, config), turn };
        const headcount = 3 + upTo(7);
        const inMarket = raising || situation === "2022, with compute" || draw() < 0.8;
        const users = inMarket ? rules.raise.minUsers + Math.floor(draw() * draw() * 400_000) : 0;
        const patch: Partial<Company> = {
          headcount,
          headcountAtLastClose: headcount,
          cash: Math.round(rules.salary * (200 + 800 * draw())),
          hype: upTo(60),
          quality: inMarket ? 30 + upTo(60) : upTo(25),
          usersAtLastClose: draw() < 0.5 ? users : Math.floor(users * draw() * 1.5),
        };
        const start = withMapCompany(inMarket ? withUsers(bare, HUMAN, users, config) : bare, HUMAN, patch);
        let now = opened(start, 1, config);
        expect(now.map.turnOrder[0], where).toBe(HUMAN);

        if (raising) now = act(now, HUMAN, { kind: "raise", percent: rules.raise.options[upTo(rules.raise.options.length - 1)] as number }, 1, config);
        if (situation === "a branch opened") now = act(now, HUMAN, { kind: "openOffice", cityId: THIRD }, 1, config);
        if (situation === "a campaign") now = act(now, HUMAN, { kind: "campaign", cityId: HOME }, 1, config);
        if (situation === "a branch closed") now = act(now, HUMAN, { kind: "closeOffice", cityId: THIRD }, 1, config);

        const product = upTo(headcount);
        const growth = upTo(headcount - product);
        const plan: Plan = {
          allocation: { product, growth, recruiting: draw() < 0.5 ? headcount - product - growth : 0 },
          marketing: draw() < 0.5 ? 0 : upTo(8) * rules.pull.marketingStep,
          price: PRICE_TIERS[upTo(PRICE_TIERS.length - 1)] as Plan["price"],
          raisePercent: 0,
          poachTarget: null,
          layoffs: draw() < 0.6 ? 0 : upTo(headcount - 1),
          hireLimit: 0,
          goPublic: false,
        };

        // Alone: no rival reaches a tile it reaches, and it sees no rival's users.
        const market = estimateMarket(now, HUMAN, config);
        expect(market.groups.every((group) => group.rivalWeight === 0 && group.rivalChurn === 0), where).toBe(true);
        const projection = projectYear(now, HUMAN, plan, config, market);
        const { report, next, log } = reportAfter(sent(now, HUMAN, plan, 1, config), HUMAN, 1, config);
        expect(report.out, where).toBeNull();
        expect(company(next, HUMAN).career?.rescue, where).toBeNull();

        // What the company decides and pays for is the year's, whatever the market does.
        expect(projection.plan, where).toEqual(report.plan);
        expect(projection.plan.allocation, where).toEqual(report.plan.allocation);
        expect(projection.notes, where).toEqual(report.notes);
        expect(projection.equity, where).toBe(report.equity);
        expect(projection.map, where).toEqual({ rent: log.map.rent[HUMAN], compute: log.map.compute[HUMAN], orders: log.map.orders[HUMAN] });
        if (situation === "a branch opened") expect(Math.min(projection.map.rent, projection.map.orders), where).toBeGreaterThan(0);
        if (situation === "a campaign") expect(projection.map.orders, where).toBeGreaterThan(0);
        if (situation === "2022, with compute") expect(projection.map.compute, where).toBeGreaterThan(0);
        compared[situation] = (compared[situation] ?? 0) + 1;

        // A branch closed this year leaves users on tiles the company no longer reaches. The year takes its churn off
        // every tile in whole users, by largest remainder, and what it takes off those tiles is won by nobody; the
        // projection counts that part as a fraction. So the users differ by rounding: by less than one user for each
        // such tile, and in every year tried by 5 at most. What follows from the users is not compared for those years.
        const held = now.map.tileUsers[HUMAN] as Uint32Array;
        const reach = presenceOf(now.map, HUMAN, config);
        if (held.some((count, tile) => count > 0 && (reach[tile] as number) === 0)) {
          expect(situation, where).toBe("a branch closed");
          offReach += 1;
          widest = Math.max(widest, Math.abs(projection.users - report.users.end));
          expect(Math.abs(projection.users - report.users.end), where).toBeLessThanOrEqual(5);
          // Compute is charged on the closing users, so the total is compared without it.
          const { total: ours, ...lines } = projection.costs;
          const { total: theirs, ...reported } = report.costs;
          expect(lines, where).toEqual(reported);
          expect(ours - projection.map.compute, where).toBe(theirs - (log.map.compute[HUMAN] as number));
          continue;
        }
        expect(projection.users, where).toBe(report.users.end);
        expect(projection.usersWon, where).toBe(report.users.won);
        expect(projection.revenue, where).toBe(report.revenue);
        expect(projection.costs, where).toEqual(report.costs);
        expect(projection.cash, where).toBe(report.cash.end);
        expect(projection.hype, where).toBe(report.hype.end);
        expect(projection.valuation, where).toBe(report.valuation);
        expect(projection.headcount, where).toBe(report.headcount.end);
      }
      for (const situation of SITUATIONS) expect(compared[situation], situation).toBe(40);
      // Most years with a branch closed leave users out of reach; they are the only ones that do.
      expect(offReach).toBeGreaterThan(20);
      expect(widest).toBeGreaterThan(0);
    },
    60_000,
  );
});

describe("the planner, asked through the map's projection", () => {
  /** Every computer seat's move in the first ten years of a seed's one-tile career: the state as the move begins. */
  const rivalMoves = (seed: number): { state: MapCareerState; id: CompanyId; kind: "blitzscaler" | "bootstrapper" | "incumbent" }[] => {
    const moves: ReturnType<typeof rivalMoves> = [];
    playOneTile(seed, 10, {
      move: (state, id) => {
        const { controller } = company(state, id);
        if (isCpuKind(controller)) moves.push({ state, id, kind: controller });
      },
    });
    return moves;
  };

  it(
    "the planner asked with the map's projection plans as the career's on a one-tile map",
    () => {
      let moves = 0;
      for (let seed = 1; seed <= 5; seed++) {
        for (const { state, id, kind } of rivalMoves(seed)) {
          const plan = chooseCpuPlan(viewFor(state, id), kind, seed, ANCHOR);
          const { allocation, marketing, price, layoffs, hireLimit } = plan;
          const funding: MapAction | null =
            plan.goPublic === true ? { kind: "goPublic" } : plan.raisePercent > 0 ? { kind: "raise", percent: plan.raisePercent } : null;
          const actions = companyActions(state, id, seed, ANCHOR);
          const where = `seed ${seed}, ${yearOf(state.turn, ANCHOR.career)}, company ${id}`;
          expect(actions.settings, where).toEqual({ allocation, marketing, price, layoffs, hireLimit });
          expect(actions.funding, where).toEqual(funding);
          moves += 1;
        }
      }
      // Three computer seats, five seeds, ten years: 150 moves, less one for each year a seat stood empty.
      expect(moves).toBeGreaterThan(100);
    },
    60_000,
  );

  it("chooseCpuPlan with no hooks is chooseCpuPlan", () => {
    for (const { state, id, kind } of rivalMoves(1)) {
      const view = viewFor(state, id);
      const plain = chooseCpuPlan(view, kind, 1, ANCHOR);
      // Hooks that answer as the planner would by itself change nothing.
      const same = { project: (plan: Plan) => projectTurn(view, plan, ANCHOR), mayPoach: () => true };
      expect(chooseCpuPlan(view, kind, 1, ANCHOR, same)).toEqual(plain);
    }
  });

  it("with a project hook it scores what the hook returns", () => {
    const spending = rivalMoves(1).filter(({ state, id, kind }) => chooseCpuPlan(viewFor(state, id), kind, 1, ANCHOR).marketing > 0);
    expect(spending.length).toBeGreaterThan(0);
    for (const { state, id, kind } of spending) {
      const view = viewFor(state, id);
      // Every plan that spends on marketing is told it ends the year below $0.
      const project = (plan: Plan): Projection => {
        const projection = projectTurn(view, plan, ANCHOR);
        return plan.marketing > 0 ? { ...projection, cash: -1 } : projection;
      };
      expect(chooseCpuPlan(view, kind, 1, ANCHOR, { project }).marketing).toBe(0);
    }
  });

  it("with a mayPoach hook it poaches only from a rival the hook allows", () => {
    const poaching = rivalMoves(1).flatMap(({ state, id, kind }) => {
      const view = viewFor(state, id);
      const { poachTarget } = chooseCpuPlan(view, kind, 1, ANCHOR);
      return poachTarget === null ? [] : [{ view, kind, poachTarget }];
    });
    expect(poaching.length).toBeGreaterThan(0);
    for (const { view, kind, poachTarget } of poaching) {
      expect(chooseCpuPlan(view, kind, 1, ANCHOR, { mayPoach: () => false }).poachTarget).toBeNull();
      const other = chooseCpuPlan(view, kind, 1, ANCHOR, { mayPoach: (rival) => rival.id !== poachTarget }).poachTarget;
      expect(other).not.toBe(poachTarget);
    }
  });
});
