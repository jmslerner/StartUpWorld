import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import type { Company, CompanyId } from "../../engine/types";
import { applyAction } from "../../map/actions";
import { tileDistance, tilesWithin } from "../../map/hex";
import { cityOf, officesOf, presenceOf } from "../../map/reach";
import { act, handMap, MAP_TEST, opened, withMap, withMapCompany } from "../../map/testKit";
import type { HandMapSpec } from "../../map/testKit";
import type { MapCareerState } from "../../map/types";
import { expandChoice, scoutChoice } from "./mapLayer";
import { takeBaselineTurn, takeRivalTurn } from "./takeTurn";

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
