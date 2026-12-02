import { describe, expect, it, vi } from "vitest";
import type { MapCareerConfig } from "../../config";
import { isCpuKind, rulesForTurn } from "../../engine/career";
import { churnRate } from "../../engine/formulas";
import { nextFloat01 } from "../../engine/rng";
import type { Company, CompanyId } from "../../engine/types";
import { actionBlocker, applyAction } from "../../map/actions";
import { tileDistance, tilesWithin } from "../../map/hex";
import { branchRent, campaignCost } from "../../map/money";
import { estimateMarket } from "../../map/project";
import type * as Project from "../../map/project";
import { citiesInRange, cityOf, officesOf, presenceOf } from "../../map/reach";
import { act, handMap, MAP_TEST, opened, withMap, withMapCompany } from "../../map/testKit";
import type { HandMapSpec } from "../../map/testKit";
import type { CityType, MapAction, MapCareerState } from "../../map/types";
import { mapViewFor } from "../../map/view";
import { endYear, startYear } from "../../map/year";
import { companyActions } from "./companyLayer";
import { campaignScores, expandChoice, orderRunway, rivalOrder, rivalOrders, scoutChoice, scoutOrder } from "./mapLayer";
import { takeBaselineTurn, takeRivalTurn } from "./takeTurn";

// The real `estimateMarket`, with its calls counted: one test below reads the count. Nothing it returns is changed.
vi.mock("../../map/project", async (importOriginal) => {
  const real = await importOriginal<typeof Project>();
  return { ...real, estimateMarket: vi.fn(real.estimateMarket) };
});

const ROW = 12;
const WIDTH = 36;
const HEIGHT = 25;
const SEED = 1;
const PLAYER = 0;
const BLITZ = 1;
const BOOT = 2;
const INCUMBENT = 3;

// On one row but where told, so the distance between two cities on the row is the difference of their columns.
const CITIES: HandMapSpec["cities"] = [
  { type: "consumerMetro", col: 2, row: ROW }, // 0: the player's home
  { type: "powerTown", col: 5, row: ROW }, // 1: 3 hexes from the player's home, in view from the start
  { type: "universityTown", col: 2, row: ROW - 4 }, // 2: 4 hexes from the player's home, seen from the start
  { type: "consumerMetro", col: 10, row: ROW }, // 3: 8 hexes from the player's home: in range, never seen
  { type: "consumerMetro", col: 30, row: ROW }, // 4: the Incumbent's home
  { type: "consumerMetro", col: 26, row: ROW }, // 5: 4 hexes from the Incumbent's home, seen by it
  { type: "consumerMetro", col: 22, row: ROW }, // 6: 8 hexes from the Incumbent's home: in range, never seen by it
  { type: "universityTown", col: 17, row: ROW }, // 7: the Bootstrapper's home
  { type: "powerTown", col: 15, row: ROW }, // 8: 2 hexes from the Bootstrapper's home
  { type: "universityTown", col: 19, row: ROW }, // 9: 2 hexes from the Bootstrapper's home
  { type: "offshoreHub", col: 17, row: ROW - 3 }, // 10: 3 hexes from the Bootstrapper's home
  { type: "powerTown", col: 17, row: ROW + 3 }, // 11: 3 hexes from the Bootstrapper's home
];
const POWER = 1;
const UNIVERSITY = 2;
const UNSEEN_METRO = 3;
const INCUMBENT_UNSEEN = 6;

const HOMES: HandMapSpec["offices"] = [
  { companyId: PLAYER, cityId: 0, hq: true },
  { companyId: INCUMBENT, cityId: 4, hq: true },
  { companyId: BOOT, cityId: 7, hq: true },
];
const branch = (companyId: CompanyId, cityId: number): HandMapSpec["offices"][number] => ({ companyId, cityId, hq: false });

/**
 * New users twenty times MAP_TEST's: in a market of MAP_TEST's 20,000 new users in turn 1 and the Incumbent's 10,000
 * a rival's branch here is not worth its cost (ruling 15); with 400,000 new users the rivals' nearest cities are.
 */
const BIG = withMap({ market: { newUsersScale: 20 } });

const board = (extra: HandMapSpec["offices"] = [], config: MapCareerConfig = MAP_TEST): MapCareerState =>
  handMap({ width: WIDTH, height: HEIGHT, cities: CITIES, offices: [...HOMES, ...extra] }, config);

/** The Incumbent as if it had scouted around its home: every tile within 7 hexes of it seen, city 6 still not. */
const incumbentBoard = (patch: Partial<Company> = {}): MapCareerState => {
  const state = withMapCompany(board([], BIG), INCUMBENT, patch);
  const near = new Set(tilesWithin(cityOf(state.map, 4).tile, 7, WIDTH, HEIGHT));
  const fog = (state.map.fog[INCUMBENT] as Uint8Array).map((level, tile) => (near.has(tile) ? Math.max(level, 1) : level));
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === INCUMBENT ? fog : own)) } };
};

/** The year opened and every turn before the company's ended: the company is the mover. */
const moverIs = (state: MapCareerState, id: CompanyId, config: MapCareerConfig = MAP_TEST): MapCareerState => {
  let next = opened(state, SEED, config);
  while (next.map.turnOrder[next.map.mover] !== id) {
    next = act(next, next.map.turnOrder[next.map.mover] as CompanyId, { kind: "endTurn" }, SEED, config);
  }
  return next;
};

/** The demand on the seen tiles a branch in the city would reach and the company does not reach yet. */
const demandNewlyReached = (state: MapCareerState, id: CompanyId, cityId: number): number => {
  const { map } = state;
  const presence = presenceOf(map, id, MAP_TEST);
  const fog = map.fog[id] as Uint8Array;
  return tilesWithin(cityOf(map, cityId).tile, MAP_TEST.map.reach.branchRadius, WIDTH, HEIGHT)
    .filter((tile) => presence[tile] === 0 && (fog[tile] as number) > 0)
    .reduce((sum, tile) => sum + (map.grid.demand[tile] as number), 0);
};

/** How far a tile is from the company's nearest office. */
const fromOffices = (state: MapCareerState, id: CompanyId, tile: number): number =>
  Math.min(...officesOf(state.map, id).map((office) => tileDistance(cityOf(state.map, office.cityId).tile, tile, WIDTH)));

/** A team of four with the cash for a branch: one opened leaves three at work (ruling 22) and 3.3 years of runway. */
const FOUR: Partial<Company> = { headcount: 4, cash: 600_000 };

/** The state with these tiles seen by the company, at least. */
const seeing = (state: MapCareerState, id: CompanyId, tiles: readonly number[]): MapCareerState => {
  const shown = new Set(tiles);
  const fog = (state.map.fog[id] as Uint8Array).map((level, tile) => (shown.has(tile) ? Math.max(level, 1) : level));
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, owner) => (owner === id ? fog : own)) } };
};

/** The state with every tile seen by the company. */
const seeingAll = (state: MapCareerState, id: CompanyId): MapCareerState =>
  seeing(state, id, Array.from({ length: WIDTH * HEIGHT }, (_, tile) => tile));

/** The state with so many users of the company, all on one tile. */
const withUsersAt = (state: MapCareerState, id: CompanyId, tile: number, users: number): MapCareerState => {
  const placed = withMapCompany(state, id, { users });
  const row = new Uint32Array(WIDTH * HEIGHT);
  row[tile] = users;
  return { ...placed, map: { ...placed.map, tileUsers: placed.map.tileUsers.map((own, owner) => (owner === id ? row : own)) } };
};

/** How many cities are open to the company (ruling 26): seen, with no office of its own, in range of one. */
const openCities = (state: MapCareerState, id: CompanyId, config: MapCareerConfig = MAP_TEST): number => {
  const inRange = citiesInRange(state.map, id, config.map.offices.expansionRange);
  const own = officesOf(state.map, id).map((office) => office.cityId);
  return mapViewFor(state, id).cities.filter((city) => inRange.includes(city.id) && !own.includes(city.id)).length;
};

const kindsOf = (actions: readonly MapAction[]): MapAction["kind"][] => actions.map((action) => action.kind);
const scoutsIn = (state: MapCareerState, id: CompanyId, config: MapCareerConfig): number =>
  rivalOrders(state, id, SEED, config).filter((order) => order.action.kind === "scout").length;
const campaignsIn = (state: MapCareerState, id: CompanyId, config: MapCareerConfig): MapAction[] =>
  rivalOrders(state, id, SEED, config)
    .map((order) => order.action)
    .filter((action) => action.kind === "campaign");

const HOME = 4; // the Incumbent's
const NEAR = 5; // the one city the Incumbent sees from its home
/** The Blitzscaler's home, 20 hexes from the Incumbent's and out of its sight. */
const BLITZ_HOME: HandMapSpec["offices"][number] = { companyId: BLITZ, cityId: UNSEEN_METRO, hq: true };

/**
 * The Blitzscaler launched, with a product good enough to pull and 5,000 users on the tile of the Incumbent's home,
 * and these offices beside its own home; the big market; the Incumbent to move.
 */
const contested = (extra: HandMapSpec["offices"], config: MapCareerConfig = BIG, patch: Partial<Company> = {}): MapCareerState => {
  const start = withMapCompany(board([BLITZ_HOME, ...extra], config), BLITZ, { launched: true, quality: 40 });
  const state = withMapCompany(withUsersAt(start, BLITZ, cityOf(start.map, HOME).tile, 5_000), INCUMBENT, patch);
  return moverIs(state, INCUMBENT, config);
};
/** The board where the Blitzscaler has entered the Incumbent's home city. */
const entered = (config: MapCareerConfig = BIG, patch: Partial<Company> = {}): MapCareerState => contested([branch(BLITZ, HOME)], config, patch);

describe("the baseline's map layer", () => {
  it("the baseline opens an office in the seen city in range with the most demand newly reached", () => {
    const state = moverIs(withMapCompany(board(), PLAYER, FOUR), PLAYER);
    const power = demandNewlyReached(state, PLAYER, POWER);
    const university = demandNewlyReached(state, PLAYER, UNIVERSITY);
    expect(power).not.toBe(university);
    const most = power > university ? POWER : UNIVERSITY;
    // The unseen metro would reach more demand than either, if the baseline could read it.
    expect(demandNewlyReached({ ...state, map: { ...state.map, fog: state.map.fog.map((fog) => fog.map(() => 1)) } }, PLAYER, UNSEEN_METRO)).toBeGreaterThan(
      Math.max(power, university),
    );

    expect(expandChoice(state, PLAYER, SEED, MAP_TEST)).toEqual({ kind: "openOffice", cityId: most });
    const turn = takeBaselineTurn(state, PLAYER, SEED, MAP_TEST);
    expect(turn.actions.find((action) => action.kind !== "settings")).toEqual({ kind: "openOffice", cityId: most });
  });

  it("the baseline opens no office when under 3 years of runway would be left", () => {
    // $540,000 less the $40,000 office, over a payroll of 4 × $40,000 and a branch's $10,000 rent: 2.9 years.
    const state = moverIs(withMapCompany(board(), PLAYER, { ...FOUR, cash: 540_000 }), PLAYER);
    expect(expandChoice(state, PLAYER, SEED, MAP_TEST)).toBeNull();
    // With $600,000 it is 3.3 years, and it opens one.
    expect(expandChoice(moverIs(withMapCompany(board(), PLAYER, FOUR), PLAYER), PLAYER, SEED, MAP_TEST)).not.toBeNull();
  });

  it("the baseline opens no branch that would leave fewer than three people at work", () => {
    const team = (headcount: number, extra: HandMapSpec["offices"] = []): MapCareerState =>
      moverIs(withMapCompany(board(extra), PLAYER, { headcount, cash: 5_000_000 }), PLAYER);
    // A seen city in range, plenty of cash: three people would leave two at work, four leave three.
    expect(expandChoice(team(3), PLAYER, SEED, MAP_TEST)).toBeNull();
    expect(expandChoice(team(4), PLAYER, SEED, MAP_TEST)).not.toBeNull();
    // A branch already open keeps one more off work.
    expect(expandChoice(team(4, [branch(PLAYER, POWER)]), PLAYER, SEED, MAP_TEST)).toBeNull();
    expect(expandChoice(team(5, [branch(PLAYER, POWER)]), PLAYER, SEED, MAP_TEST)).toEqual({ kind: "openOffice", cityId: UNIVERSITY });
    // In a whole turn the team of four opens one branch and no second, and scouts with the orders left.
    const turn = takeBaselineTurn(team(4), PLAYER, SEED, MAP_TEST);
    const orders = turn.actions.filter((action) => action.kind !== "settings" && action.kind !== "endTurn");
    expect(orders[0]?.kind).toBe("openOffice");
    expect(orders.slice(1).every((action) => action.kind === "scout")).toBe(true);
  });

  it("it scouts instead, toward the nearest unexplored tile", () => {
    const state = moverIs(withMapCompany(board(), PLAYER, { cash: 400_000 }), PLAYER);
    const fog = state.map.fog[PLAYER] as Uint8Array;
    const unexplored = Array.from(fog.keys()).filter((tile) => fog[tile] === 0);
    const nearest = Math.min(...unexplored.map((tile) => fromOffices(state, PLAYER, tile)));

    const scout = scoutChoice(state, PLAYER, MAP_TEST);
    if (scout === null || scout.kind !== "scout") throw new Error("expected a scout");
    expect(fog[scout.tile]).toBe(0);
    expect(fromOffices(state, PLAYER, scout.tile)).toBe(nearest);
    const { events } = applyAction(state, PLAYER, scout, SEED, MAP_TEST);
    expect(events[0]?.revealed).toBeGreaterThan(0);

    const turn = takeBaselineTurn(state, PLAYER, SEED, MAP_TEST);
    const orders = turn.actions.filter((action) => action.kind !== "settings" && action.kind !== "endTurn");
    expect(orders[0]).toEqual(scout);
    expect(orders.every((action) => action.kind === "scout")).toBe(true);
    expect(orders).toHaveLength(3);
  });

  it("it does not scout when a scout would reveal nothing", () => {
    const state = moverIs(withMapCompany(board(), PLAYER, { cash: 400_000 }), PLAYER);
    const seeing = { ...state, map: { ...state.map, fog: state.map.fog.map((fog, id) => (id === PLAYER ? fog.map((level) => Math.max(level, 1)) : fog)) } };
    expect(scoutChoice(seeing, PLAYER, MAP_TEST)).toBeNull();
  });
});

describe("a rival's map layer", () => {
  it("a Bootstrapper with 3 branches opens no fourth", () => {
    const rich = { cash: 5_000_000, headcount: 12 };
    const two = moverIs(withMapCompany(board([branch(BOOT, 8), branch(BOOT, 9)], BIG), BOOT, rich), BOOT, BIG);
    expect(expandChoice(two, BOOT, SEED, BIG)).not.toBeNull();
    const three = moverIs(withMapCompany(board([branch(BOOT, 8), branch(BOOT, 9), branch(BOOT, 10)], BIG), BOOT, rich), BOOT, BIG);
    expect(expandChoice(three, BOOT, SEED, BIG)).toBeNull();
  });

  it("a rival opens no office that would leave it under its minimum runway", () => {
    // The Incumbent pays 8 × $40,000 a year before its first: $500,000 less a $40,000 office is under 1.5 years.
    const short = moverIs(incumbentBoard({ cash: 500_000 }), INCUMBENT, BIG);
    expect(expandChoice(short, INCUMBENT, SEED, BIG)).toBeNull();
    expect(expandChoice(moverIs(incumbentBoard(), INCUMBENT, BIG), INCUMBENT, SEED, BIG)).not.toBeNull();
  });

  it("a bot's choice does not change when a city it has not seen changes", () => {
    const base = withMapCompany(incumbentBoard(), BLITZ, { launched: true, users: 5_000 });
    const state = moverIs(base, INCUMBENT, BIG);
    const fog = state.map.fog[INCUMBENT] as Uint8Array;
    expect(fog[cityOf(state.map, INCUMBENT_UNSEEN).tile]).toBe(0);

    // The unseen city becomes a favoured finance hub, every unseen tile has five times the demand, and a launched rival
    // opens there.
    const changed = (start: MapCareerState): MapCareerState => {
      const { map } = start;
      return {
        ...start,
        map: {
          ...map,
          cities: map.cities.map((city) => (city.id === INCUMBENT_UNSEEN ? { ...city, type: "financeHub" } : city)),
          grid: { ...map.grid, demand: map.grid.demand.map((demand, tile) => (fog[tile] === 0 ? demand * 5 : demand)) },
          offices: [...map.offices, { companyId: BLITZ, cityId: INCUMBENT_UNSEEN, hq: false, openedTurn: 1 }],
        },
      };
    };

    const choice = expandChoice(state, INCUMBENT, SEED, BIG);
    expect(choice).not.toBeNull();
    expect(expandChoice(changed(state), INCUMBENT, SEED, BIG)).toEqual(choice);
    expect(takeRivalTurn(changed(state), INCUMBENT, SEED, BIG).actions).toEqual(takeRivalTurn(state, INCUMBENT, SEED, BIG).actions);

    const player = moverIs(withMapCompany(base, PLAYER, FOUR), PLAYER, BIG);
    expect(expandChoice(player, PLAYER, SEED, BIG)).not.toBeNull();
    const playerFog = player.map.fog[PLAYER] as Uint8Array;
    expect(playerFog[cityOf(player.map, UNSEEN_METRO).tile]).toBe(0);
    const metroChanged: MapCareerState = {
      ...player,
      map: {
        ...player.map,
        grid: { ...player.map.grid, demand: player.map.grid.demand.map((demand, tile) => (playerFog[tile] === 0 ? demand * 5 : demand)) },
      },
    };
    expect(takeBaselineTurn(metroChanged, PLAYER, SEED, BIG).actions).toEqual(takeBaselineTurn(player, PLAYER, SEED, BIG).actions);
  });
});

describe("runway after an order", () => {
  it("runway after an order counts the rent of every branch opened this year", () => {
    const state = moverIs(withMapCompany(board(), PLAYER, { headcount: 6, cash: 5_000_000 }), PLAYER);
    const first = act(state, PLAYER, { kind: "openOffice", cityId: POWER });
    const self = first.companies[PLAYER] as Company;
    const cost = 12_345;
    const rent = 6_789;
    // Before a first year the costs are the payroll.
    const payroll = self.headcount * rulesForTurn(MAP_TEST, first.turn).salary;
    const firstRent = branchRent(first, POWER, MAP_TEST);
    expect(firstRent).toBeGreaterThan(0);
    expect(orderRunway(first, PLAYER, cost, rent, MAP_TEST)).toBe((self.cash - cost) / (payroll + firstRent + rent));
    // Before the branch opened, only the order's own rent is added.
    expect(orderRunway(state, PLAYER, cost, rent, MAP_TEST)).toBe(((state.companies[PLAYER] as Company).cash - cost) / (payroll + rent));

    // The year after, that branch's rent is in last year's costs and is not counted again.
    let closing = first;
    while (closing.map.mover < closing.map.turnOrder.length) closing = act(closing, closing.map.turnOrder[closing.map.mover] as CompanyId, { kind: "endTurn" });
    const next = endYear(closing, SEED, MAP_TEST).state;
    const later = next.companies[PLAYER] as Company;
    if (later.lastCosts === null || later.lastRevenue === null) throw new Error("expected a closed year");
    expect(later.lastCosts - later.lastRevenue).toBeGreaterThan(0);
    expect(orderRunway(next, PLAYER, cost, rent, MAP_TEST)).toBe((later.cash - cost) / (later.lastCosts - later.lastRevenue + rent));
    // No limit when the burn is 0 or less.
    expect(orderRunway(withMapCompany(next, PLAYER, { lastRevenue: later.lastCosts + rent }), PLAYER, cost, rent, MAP_TEST)).toBeNull();
  });
});

describe("a rival's scout", () => {
  it("a rival scouts while fewer than 2 seen cities are open to it, and not once 2 are", () => {
    // The Incumbent sees one city from its home.
    const one = moverIs(board(), INCUMBENT);
    expect(openCities(one, INCUMBENT)).toBe(1);
    expect(scoutsIn(one, INCUMBENT, MAP_TEST)).toBe(1);
    expect(kindsOf(takeRivalTurn(one, INCUMBENT, SEED, MAP_TEST).actions)).toContain("scout");

    // With the second city in its range seen, two are open to it.
    const two = seeing(one, INCUMBENT, [cityOf(one.map, INCUMBENT_UNSEEN).tile]);
    expect(openCities(two, INCUMBENT)).toBe(2);
    expect(scoutsIn(two, INCUMBENT, MAP_TEST)).toBe(0);
    expect(kindsOf(takeRivalTurn(two, INCUMBENT, SEED, MAP_TEST).actions)).not.toContain("scout");

    // The count is `cpu.scoutBelowCities`: at 1, one open city is enough to stop scouting; at 3, two are not.
    expect(scoutsIn(one, INCUMBENT, withMap({ cpu: { scoutBelowCities: 1 } }))).toBe(0);
    expect(scoutsIn(two, INCUMBENT, withMap({ cpu: { scoutBelowCities: 3 } }))).toBe(1);
  });

  it("a scout's score is the tiles it would reveal", () => {
    const state = moverIs(board(), INCUMBENT);
    const order = scoutOrder(state, INCUMBENT, MAP_TEST);
    if (order === null || order.action.kind !== "scout") throw new Error("expected a scout");
    const { events } = applyAction(state, INCUMBENT, order.action, SEED, MAP_TEST);
    expect(order.score).toBeGreaterThan(0);
    expect(order.score).toBe(events[0]?.revealed);
    expect(rivalOrders(state, INCUMBENT, SEED, MAP_TEST)).toContainEqual(order);

    // The tile is Phase 1's, whoever asks: the baseline's scout from the same offices. Only the baseline's choice
    // reads `baseline.scouts`.
    const player = moverIs(board(), PLAYER);
    const choice = scoutChoice(player, PLAYER, MAP_TEST);
    expect(choice).not.toBeNull();
    expect(scoutOrder(player, PLAYER, MAP_TEST)?.action).toEqual(choice);
    const noScouts = withMap({ baseline: { scouts: false } });
    expect(scoutChoice(player, PLAYER, noScouts)).toBeNull();
    expect(scoutOrder(player, PLAYER, noScouts)?.action).toEqual(choice);
    expect(scoutOrder(state, INCUMBENT, noScouts)).toEqual(order);
  });

  it("a rival at its most branches does not scout", () => {
    const three = moverIs(board([branch(BOOT, 8), branch(BOOT, 10), branch(BOOT, 11)]), BOOT);
    expect(MAP_TEST.map.cpu.personalities.bootstrapper.maxBranches).toBe(3);
    // One city is open to it, fewer than 2, and a scout would reveal tiles.
    expect(openCities(three, BOOT)).toBe(1);
    expect(scoutOrder(three, BOOT, MAP_TEST)).not.toBeNull();
    expect(scoutsIn(three, BOOT, MAP_TEST)).toBe(0);
    expect(kindsOf(takeRivalTurn(three, BOOT, SEED, MAP_TEST).actions)).not.toContain("scout");
    // Allowed a fourth branch, it scouts.
    const { personalities } = MAP_TEST.map.cpu;
    const four = withMap({ cpu: { personalities: { ...personalities, bootstrapper: { ...personalities.bootstrapper, maxBranches: 4 } } } });
    expect(scoutsIn(three, BOOT, four)).toBe(1);
  });

  it("a scout that would reveal nothing is not an order", () => {
    const state = moverIs(board(), INCUMBENT);
    expect(scoutsIn(state, INCUMBENT, MAP_TEST)).toBe(1);
    // Every tile seen.
    const all = seeingAll(state, INCUMBENT);
    expect(scoutOrder(all, INCUMBENT, MAP_TEST)).toBeNull();
    expect(scoutsIn(all, INCUMBENT, MAP_TEST)).toBe(0);
    // A scout that cannot reach an unexplored tile: one hex from an office, where the start has seen four.
    const short = withMap({ fog: { scoutRange: 1, scoutRadius: 1 } });
    expect(scoutOrder(state, INCUMBENT, short)).toBeNull();
    expect(scoutsIn(state, INCUMBENT, short)).toBe(0);
    // The turn ends all the same.
    for (const [now, config] of [[all, MAP_TEST], [state, short]] as const) {
      const kinds = kindsOf(takeRivalTurn(now, INCUMBENT, SEED, config).actions);
      expect(kinds).not.toContain("scout");
      expect(kinds.slice(-2)).toEqual(["settings", "endTurn"]);
    }
  });
});

describe("a rival's campaign", () => {
  it("the Incumbent campaigns in a city that a rival has entered", () => {
    const turn = takeRivalTurn(entered(), INCUMBENT, SEED, BIG);
    expect(turn.actions).toContainEqual({ kind: "campaign", cityId: HOME });
    // The same board without that office: the Blitzscaler is out of its sight, and nobody contests its tiles.
    const alone = takeRivalTurn(contested([]), INCUMBENT, SEED, BIG);
    expect(kindsOf(alone.actions)).not.toContain("campaign");
  });

  it("a campaign's score is the contested pool at the style's weight, less its cost", () => {
    const QUIET: MapCareerConfig = { ...BIG, cpu: { ...BIG.cpu, noise: 0 } };
    const personality = QUIET.map.cpu.personalities.incumbent;
    expect(QUIET.map.cpu.campaignGain).toBe(0.5);
    expect(personality.campaignWeight).toBe(1.5);

    /** Ruling 27's sum for a city, before the noise: the pool on the office's tiles a rival in sight reaches, and its worth. */
    const worth = (state: MapCareerState, cityId: number, radius: number, config: MapCareerConfig): { pool: number; value: number } => {
      const market = estimateMarket(state, INCUMBENT, config);
      const rules = rulesForTurn(config, state.turn);
      const self = state.companies[INCUMBENT] as Company;
      const own = state.map.tileUsers[INCUMBENT] as Uint32Array;
      const churn = churnRate(self.quality, self.price, rules);
      let pool = 0;
      for (const tile of tilesWithin(cityOf(state.map, cityId).tile, radius, WIDTH, HEIGHT)) {
        if ((market.rivalWeight[tile] as number) <= 0) continue;
        pool += (market.base[tile] as number) + (market.rivalChurn[tile] as number) + (own[tile] as number) * churn;
      }
      return { pool, value: pool * 0.5 * 1.5 * rules.priceTiers[self.price].price - campaignCost(state, config) };
    };

    // The Incumbent has a branch beside its home; the Blitzscaler's branch in its home city reaches tiles of both.
    const offices = [branch(BLITZ, HOME), branch(INCUMBENT, NEAR)];
    const state = contested(offices, QUIET);
    expect(rulesForTurn(QUIET, state.turn).cpu.noise).toBe(0);
    const { hqRadius, branchRadius } = QUIET.map.reach;
    const home = worth(state, HOME, hqRadius, QUIET);
    const near = worth(state, NEAR, branchRadius, QUIET);
    expect(home.pool).toBeGreaterThan(near.pool);
    expect(near.pool).toBeGreaterThan(0);
    // Every part of the pool counts: the rival's churn and the company's own are in it.
    const market = estimateMarket(state, INCUMBENT, QUIET);
    const homeTile = cityOf(state.map, HOME).tile;
    expect(market.rivalChurn[homeTile]).toBeGreaterThan(0);
    expect((state.map.tileUsers[INCUMBENT] as Uint32Array)[homeTile]).toBeGreaterThan(0);
    expect(home.pool).toBeGreaterThan(tilesWithin(homeTile, hqRadius, WIDTH, HEIGHT).reduce((sum, tile) => sum + ((market.rivalWeight[tile] as number) > 0 ? (market.base[tile] as number) : 0), 0));

    const quiet = campaignScores(state, INCUMBENT, personality, 123, QUIET);
    expect(quiet.map((city) => city.cityId)).toEqual([HOME, NEAR]);
    expect(quiet[0]?.score).toBeCloseTo(home.value, 6);
    expect(quiet[1]?.score).toBeCloseTo(near.value, 6);
    // The market handed in is the market it would work out.
    expect(campaignScores(state, INCUMBENT, personality, 123, QUIET, market)).toEqual(quiet);

    // With noise, one draw a city in id order from the stream given.
    const loud = contested(offices, BIG);
    const noise = rulesForTurn(BIG, loud.turn).cpu.noise;
    expect(noise).toBeGreaterThan(0);
    const first = nextFloat01(123);
    const second = nextFloat01(first.rng);
    const scores = campaignScores(loud, INCUMBENT, BIG.map.cpu.personalities.incumbent, 123, BIG);
    expect(scores[0]?.score).toBeCloseTo(worth(loud, HOME, hqRadius, BIG).value * (1 + noise * (first.value - 0.5)), 6);
    expect(scores[1]?.score).toBeCloseTo(worth(loud, NEAR, branchRadius, BIG).value * (1 + noise * (second.value - 0.5)), 6);
    expect(first.value).not.toBe(second.value);
  });

  it("a company that is not launched does not campaign", () => {
    const state = entered();
    const personality = BIG.map.cpu.personalities.incumbent;
    expect(campaignScores(state, INCUMBENT, personality, 123, BIG).map((city) => city.cityId)).toEqual([HOME]);
    expect(campaignsIn(state, INCUMBENT, BIG)).toEqual([{ kind: "campaign", cityId: HOME }]);

    const unlaunched = withMapCompany(state, INCUMBENT, { launched: false });
    expect(campaignScores(unlaunched, INCUMBENT, personality, 123, BIG)).toEqual([]);
    expect(campaignsIn(unlaunched, INCUMBENT, BIG)).toEqual([]);
    expect(kindsOf(takeRivalTurn(unlaunched, INCUMBENT, SEED, BIG).actions)).not.toContain("campaign");
  });

  it("a campaign that would leave a rival under its minimum runway is not an order", () => {
    // The Incumbent pays 8 × $40,000 a year before its first, and a campaign costs $20,000: $500,000 leaves 1.5 years
    // exactly, and $499,999 less.
    expect(campaignCost(entered(), BIG)).toBe(20_000);
    expect(campaignsIn(entered(BIG, { cash: 500_000 }), INCUMBENT, BIG)).toEqual([{ kind: "campaign", cityId: HOME }]);
    const short = entered(BIG, { cash: 499_999 });
    expect(campaignsIn(short, INCUMBENT, BIG)).toEqual([]);
    // The rules would allow it, and it would score.
    expect(campaignScores(short, INCUMBENT, BIG.map.cpu.personalities.incumbent, 123, BIG)[0]?.score).toBeGreaterThan(0);
  });

  it("no second campaign in a city the same year", () => {
    const state = entered();
    const campaign: MapAction = { kind: "campaign", cityId: HOME };
    expect(campaignsIn(state, INCUMBENT, BIG)).toEqual([campaign]);
    const after = act(state, INCUMBENT, campaign, SEED, BIG);
    expect(campaignScores(after, INCUMBENT, BIG.map.cpu.personalities.incumbent, 123, BIG)).toEqual([]);
    expect(campaignsIn(after, INCUMBENT, BIG)).toEqual([]);
    // In a whole turn the city is campaigned in once.
    const turn = takeRivalTurn(state, INCUMBENT, SEED, BIG);
    expect(turn.actions.filter((action) => action.kind === "campaign")).toEqual([campaign]);
  });

  it("the market is estimated once for a rival that may campaign, and not at all once no city of its allows one", () => {
    const estimates = vi.mocked(estimateMarket);
    const state = entered();
    const campaign: MapAction = { kind: "campaign", cityId: HOME };
    estimates.mockClear();
    expect(campaignsIn(state, INCUMBENT, BIG)).toEqual([campaign]);
    expect(estimates).toHaveBeenCalledTimes(1);

    // Campaigned in its one office city: it has orders left, it is launched and it has the runway, and nothing to score.
    const after = act(state, INCUMBENT, campaign, SEED, BIG);
    expect(after.map.ordersLeft[INCUMBENT]).toBeGreaterThan(0);
    expect(officesOf(after.map, INCUMBENT).map((office) => office.cityId)).toEqual([HOME]);
    const { minRunway } = BIG.map.cpu.personalities.incumbent;
    expect(orderRunway(after, INCUMBENT, campaignCost(after, BIG), 0, BIG) ?? Infinity).toBeGreaterThanOrEqual(minRunway);
    estimates.mockClear();
    expect(campaignsIn(after, INCUMBENT, BIG)).toEqual([]);
    expect(estimates).not.toHaveBeenCalled();
  });
});

describe("a rival's poach", () => {
  // The crowded board of takeTurn.test.ts: a city every 4 hexes, so every company sees its neighbours from the start.
  const TYPES: readonly CityType[] = ["consumerMetro", "techValley", "financeHub", "universityTown", "powerTown", "offshoreHub"];
  const CROWDED_CITIES = Array.from({ length: 24 }, (_, index) => {
    const row = Math.floor(index / 6);
    const col = index % 6;
    return { type: TYPES[(row * 6 + col * 5) % 6] as CityType, col: 4 + col * 4, row: 5 + row * 4 };
  });
  const crowdedBoard = (): MapCareerState =>
    handMap({ width: 30, height: 22, cities: CROWDED_CITIES, offices: [0, 5, 18, 23].map((cityId, companyId) => ({ companyId, cityId, hq: true })) }, BIG);

  const RICH: Partial<Company> = { cash: 5_000_000 };
  const poachesIn = (state: MapCareerState): MapAction[] =>
    takeRivalTurn(state, INCUMBENT, SEED, BIG).actions.filter((action) => action.kind === "poach");

  it("the Incumbent poaches only a rival it shares a city with: the one with the most users", () => {
    // The player has the most users and shares no city with the Incumbent. The Blitzscaler and the Bootstrapper do.
    const users = (state: MapCareerState): MapCareerState =>
      withMapCompany(withMapCompany(withMapCompany(state, PLAYER, { users: 50_000 }), BLITZ, { users: 8_000 }), BOOT, { users: 3_000 });
    const both = moverIs(users(withMapCompany(board([BLITZ_HOME, branch(BLITZ, HOME), branch(BOOT, HOME)], BIG), INCUMBENT, RICH)), INCUMBENT, BIG);
    expect(poachesIn(both)).toEqual([{ kind: "poach", targetId: BLITZ }]);
    // With only the Bootstrapper in its city, it poaches from the Bootstrapper.
    const boot = moverIs(users(withMapCompany(board([BLITZ_HOME, branch(BOOT, HOME)], BIG), INCUMBENT, RICH)), INCUMBENT, BIG);
    expect(poachesIn(boot)).toEqual([{ kind: "poach", targetId: BOOT }]);
    // Sharing a city with nobody, it poaches from nobody, though the rules of the career would let it.
    const nobody = moverIs(users(withMapCompany(board([BLITZ_HOME], BIG), INCUMBENT, RICH)), INCUMBENT, BIG);
    expect(poachesIn(nobody)).toEqual([]);
  });

  it("a poach the plan asks for is not ordered when it would leave the rival under its minimum runway", () => {
    const poach: MapAction = { kind: "poach", targetId: BLITZ };
    // No raise this year, so the cash it has is all it will have. Last year cost it $3,000,000 or $5,000,000.
    const spent = (lastCosts: number): MapCareerState =>
      moverIs(
        withMapCompany(board([BLITZ_HOME, branch(BLITZ, HOME)], BIG), INCUMBENT, { ...RICH, lastCosts, lastRevenue: 0, lastRaise: { turn: 1, percent: 20, amount: 1 } }),
        INCUMBENT,
        BIG,
      );
    const fee = rulesForTurn(BIG, 1).poach.cost;
    const { minRunway } = BIG.map.cpu.personalities.incumbent;
    for (const [state, taken] of [[spent(3_000_000), true], [spent(5_000_000), false]] as const) {
      // The plan asks for the poach and the rules allow it, both times.
      expect(companyActions(state, INCUMBENT, SEED, BIG).poach).toEqual(poach);
      expect(actionBlocker(state, INCUMBENT, poach, BIG)).toBeNull();
      const runway = orderRunway(state, INCUMBENT, fee, 0, BIG);
      if (runway === null) throw new Error("expected a runway");
      expect(runway >= minRunway).toBe(taken);
      expect(poachesIn(state)).toEqual(taken ? [poach] : []);
    }
  });

  it(
    "a style that does not poach in the career never poaches",
    () => {
      let turns = 0;
      let couldPoach = 0;
      for (let seed = 1; seed <= 20; seed++) {
        let state = crowdedBoard();
        for (let year = 0; year < 10 && state.outcome === null; year++) {
          state = startYear(state, seed, BIG).state;
          for (const id of state.map.turnOrder) {
            const { controller } = state.companies[id] as Company;
            const turn = isCpuKind(controller) ? takeRivalTurn(state, id, seed, BIG) : takeBaselineTurn(state, id, seed, BIG);
            if (controller === "blitzscaler" || controller === "bootstrapper") {
              turns += 1;
              // The rules would have let it poach from somebody as its move began.
              if (state.companies.some((rival) => actionBlocker(state, id, { kind: "poach", targetId: rival.id }, BIG) === null)) couldPoach += 1;
              expect(kindsOf(turn.actions)).not.toContain("poach");
            }
            state = turn.state;
          }
          state = endYear(state, seed, BIG).state;
        }
      }
      expect(turns).toBeGreaterThan(300);
      expect(couldPoach).toBeGreaterThan(0);
    },
    60_000,
  );
});

describe("a rival's next order", () => {
  it("the best order above 0 is taken, and none at or below 0", () => {
    const state = entered();
    const orders = rivalOrders(state, INCUMBENT, SEED, BIG);
    // An expansion, a campaign and a scout are all on offer.
    expect(new Set(orders.map((order) => order.action.kind))).toEqual(new Set(["openOffice", "campaign", "scout"]));
    const top = orders.reduce((best, order) => (order.score > best.score ? order : best));
    expect(top.score).toBeGreaterThan(0);
    expect(rivalOrder(state, INCUMBENT, SEED, BIG)).toEqual(top.action);
    // A turn takes them best first.
    const turn = takeRivalTurn(state, INCUMBENT, SEED, BIG);
    expect(turn.actions.find((action) => action.kind !== "raise" && action.kind !== "poach")).toEqual(top.action);
    // The scores are a rival's: a player's seat has none.
    expect(() => rivalOrders(state, PLAYER, SEED, BIG)).toThrow();

    // On MAP_TEST's own small market, with two cities open to it, neither branch is worth its cost and it does not scout.
    const small = seeing(moverIs(board(), INCUMBENT), INCUMBENT, [cityOf(state.map, INCUMBENT_UNSEEN).tile]);
    const poor = rivalOrders(small, INCUMBENT, SEED, MAP_TEST);
    expect(poor.length).toBeGreaterThan(0);
    for (const order of poor) expect(order.score).toBeLessThanOrEqual(0);
    expect(rivalOrder(small, INCUMBENT, SEED, MAP_TEST)).toBeNull();
    expect(kindsOf(takeRivalTurn(small, INCUMBENT, SEED, MAP_TEST).actions)).toEqual(["settings", "endTurn"]);
  });

  it("a rival with no cash takes no order that costs anything", () => {
    // A raise too recent to repeat, so the cash it has is all it will have.
    const noRaise: Partial<Company> = { lastRaise: { turn: 1, percent: 20, amount: 1 } };
    const paid = ["openOffice", "campaign", "poach"];
    // With its cash it opens an office and campaigns.
    const funded = kindsOf(takeRivalTurn(entered(BIG, noRaise), INCUMBENT, SEED, BIG).actions);
    expect(funded).toContain("openOffice");
    expect(funded).toContain("campaign");
    for (const cash of [0, -1]) {
      const state = entered(BIG, { ...noRaise, cash });
      const kinds = kindsOf(takeRivalTurn(state, INCUMBENT, SEED, BIG).actions);
      expect(kinds).not.toContain("raise");
      expect(kinds).not.toContain("goPublic");
      for (const kind of paid) expect(kinds).not.toContain(kind);
      expect(rivalOrders(state, INCUMBENT, SEED, BIG).every((order) => order.action.kind === "scout")).toBe(true);
      // It may still scout, and its turn ends as every turn does.
      expect(kinds).toContain("scout");
      expect(kinds.slice(-2)).toEqual(["settings", "endTurn"]);
    }
  });

  it("a rival's orders do not change when a city it has not seen changes", () => {
    const state = entered();
    expect((state.map.fog[INCUMBENT] as Uint8Array)[cityOf(state.map, INCUMBENT_UNSEEN).tile]).toBe(0);
    const withOffice = (cityId: number): MapCareerState => ({
      ...state,
      map: { ...state.map, offices: [...state.map.offices, { companyId: BLITZ, cityId, hq: false, openedTurn: 1 }] },
    });
    const orders = rivalOrders(state, INCUMBENT, SEED, BIG);
    expect(orders.length).toBeGreaterThan(0);
    // The Blitzscaler opens in a city the Incumbent has not seen.
    expect(rivalOrders(withOffice(INCUMBENT_UNSEEN), INCUMBENT, SEED, BIG)).toEqual(orders);
    expect(rivalOrder(withOffice(INCUMBENT_UNSEEN), INCUMBENT, SEED, BIG)).toEqual(rivalOrder(state, INCUMBENT, SEED, BIG));
    // The same office in a city it has seen does change them.
    expect(rivalOrders(withOffice(NEAR), INCUMBENT, SEED, BIG)).not.toEqual(orders);
  });
});
