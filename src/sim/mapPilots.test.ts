import { describe, expect, it } from "vitest";
import { expandChoice, orderRunway, scoutChoice } from "../ai/map/mapLayer";
import { takeBaselineTurn, takeRivalTurn } from "../ai/map/takeTurn";
import type { MapTurn } from "../ai/map/takeTurn";
import type { MapCareerConfig } from "../config";
import { MAP_CAREER_DESIGN } from "../config.design";
import { isCpuKind } from "../engine/career";
import type { Company, CompanyId } from "../engine/types";
import { actionBlocker, applyAction } from "../map/actions";
import { tilesWithin } from "../map/hex";
import { campaignCost, offWork, openingCost } from "../map/money";
import { presenceOf } from "../map/reach";
import { replayMapCareer } from "../map/replay";
import { handMap, MAP_TEST, newMapCareer, opened, withMapCompany } from "../map/testKit";
import type { CityType, MapAction, MapCareerState } from "../map/types";
import { mapViewFor } from "../map/view";
import { endYear, startYear } from "../map/year";
import { alwaysExpandsPilot, campaignPilot, MAP_PILOT_NAMES, neverExpandsPilot, poachPilot } from "./mapPilots";
import type { MapPilot } from "./mapPilots";
import { playMapCareer } from "./runMap";

const PLAYER = 0;
const ORDER_KINDS: readonly MapAction["kind"][] = ["scout", "openOffice", "campaign", "poach"];

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;
const orders = (actions: readonly MapAction[]): MapAction[] => actions.filter((action) => ORDER_KINDS.includes(action.kind));

const PILOTS: readonly { readonly name: string; readonly pilot: MapPilot }[] = [
  { name: MAP_PILOT_NAMES.neverExpands, pilot: neverExpandsPilot },
  { name: MAP_PILOT_NAMES.alwaysExpands, pilot: alwaysExpandsPilot },
  { name: MAP_PILOT_NAMES.campaigner, pilot: campaignPilot },
  { name: MAP_PILOT_NAMES.poacher, pilot: poachPilot },
];

/** A crowded board: a city every 4 hexes, so each company sees its neighbours from the start. */
const TYPES: readonly CityType[] = ["consumerMetro", "techValley", "financeHub", "universityTown", "powerTown", "offshoreHub"];
const CITIES = Array.from({ length: 24 }, (_, index) => {
  const row = Math.floor(index / 6);
  const col = index % 6;
  return { type: TYPES[(row * 6 + col * 5) % 6] as CityType, col: 4 + col * 4, row: 5 + row * 4 };
});
type Offices = readonly { readonly companyId: CompanyId; readonly cityId: number; readonly hq: boolean }[];
const board = (offices: Offices, config: MapCareerConfig = MAP_TEST): MapCareerState =>
  opened(handMap({ width: 30, height: 22, cities: CITIES, offices }, config), 1, config);
/** Every company's HQ is far from the others'; the player has one more office. */
const SPREAD: Offices = [
  { companyId: 0, cityId: 0, hq: true },
  { companyId: 1, cityId: 5, hq: true },
  { companyId: 2, cityId: 18, hq: true },
  { companyId: 3, cityId: 23, hq: true },
];
/** The player with offices in cities 0, 1 and 2; rival 1 shares city 1, rival 2 shares city 2, rival 3 shares none. */
const SHARED: Offices = [
  { companyId: 0, cityId: 0, hq: true },
  { companyId: 0, cityId: 2, hq: false },
  { companyId: 0, cityId: 1, hq: false },
  { companyId: 1, cityId: 1, hq: true },
  { companyId: 2, cityId: 2, hq: true },
  { companyId: 3, cityId: 23, hq: true },
];
const RICH = 10_000_000;

/** The orders of a turn, with the state each was taken in. */
const replayed = (state: MapCareerState, turn: MapTurn, seed = 1, config: MapCareerConfig = MAP_TEST): { action: MapAction; before: MapCareerState }[] => {
  let now = state;
  return turn.actions.map((action) => {
    const before = now;
    now = applyAction(now, PLAYER, action, seed, config).state;
    return { action, before };
  });
};

describe("never expands", () => {
  it("never expands: no order in 5 careers of 15 years, and its plan is the baseline's", () => {
    let comparable = 0;
    for (let seed = 1; seed <= 5; seed++) {
      let state = newMapCareer(seed);
      for (let year = 0; year < 15 && state.outcome === null; year++) {
        let now = startYear(state, seed, MAP_TEST).state;
        for (const id of now.map.turnOrder) {
          if (isCpuKind(company(now, id).controller)) {
            now = takeRivalTurn(now, id, seed, MAP_TEST).state;
            continue;
          }
          const turn = neverExpandsPilot(now, id, seed, MAP_TEST);
          expect(orders(turn.actions)).toEqual([]);
          const baseline = takeBaselineTurn(now, id, seed, MAP_TEST);
          // A scout is free and changes nobody's work, so a year of scouts alone leaves the same plan and settings.
          if (baseline.actions.every((action) => action.kind !== "openOffice")) {
            comparable++;
            expect(turn.actions).toEqual(baseline.actions.filter((action) => !ORDER_KINDS.includes(action.kind)));
          }
          now = turn.state;
        }
        state = endYear(now, seed, MAP_TEST).state;
      }
    }
    expect(comparable).toBeGreaterThan(0);
  }, 60_000);
});

describe("expands whenever it can", () => {
  it("expands whenever it can: it opens an office the baseline's runway rule refuses", () => {
    const start = board(SPREAD);
    const cost = openingCost(start, PLAYER, MAP_TEST);
    // Ten people, so the baseline's team rule is met: only its runway rule refuses.
    const state = withMapCompany(start, PLAYER, { cash: cost + 1, headcount: 10 });
    // The baseline wants three years of runway after the order; one dollar over the cost leaves almost none, even
    // before the new office's rent is counted.
    expect(orderRunway(state, PLAYER, cost, 0, MAP_TEST) ?? Infinity).toBeLessThan(MAP_TEST.map.baseline.minRunway);
    expect(expandChoice(state, PLAYER, 1, MAP_TEST)).toBeNull();
    const turn = alwaysExpandsPilot(state, PLAYER, 1, MAP_TEST);
    expect(turn.actions.some((action) => action.kind === "openOffice")).toBe(true);
    expect(takeBaselineTurn(state, PLAYER, 1, MAP_TEST).actions.some((action) => action.kind === "openOffice")).toBe(false);
  });

  it("expands whenever it can: one that leaves fewer than three people at work", () => {
    const start = withMapCompany(board(SPREAD), PLAYER, { cash: RICH, headcount: 3 });
    const { minWorkers } = MAP_TEST.map.baseline;
    expect(company(start, PLAYER).headcount - offWork(start, PLAYER, MAP_TEST) - MAP_TEST.map.offices.staff).toBeLessThan(minWorkers);
    expect(expandChoice(start, PLAYER, 1, MAP_TEST)).toBeNull();
    const turn = alwaysExpandsPilot(start, PLAYER, 1, MAP_TEST);
    const opens = turn.actions.filter((action) => action.kind === "openOffice");
    expect(opens.length).toBeGreaterThan(0);
    // The rules still hold: nobody is sent out who is not there.
    expect(company(turn.state, PLAYER).headcount - offWork(turn.state, PLAYER, MAP_TEST)).toBeGreaterThanOrEqual(1);
  });

  it("expands whenever it can: it opens the city with the most demand newly reached among the seen cities the rules allow", () => {
    const state = withMapCompany(board(SPREAD), PLAYER, { cash: RICH });
    const view = mapViewFor(state, PLAYER);
    const presence = presenceOf(state.map, PLAYER, MAP_TEST);
    const { width, height, demand } = state.map.grid;
    const allowed = view.cities
      .filter((city) => actionBlocker(state, PLAYER, { kind: "openOffice", cityId: city.id }, MAP_TEST) === null)
      .sort((a, b) => a.id - b.id);
    const newDemand = (cityId: number): number => {
      const city = allowed.find((each) => each.id === cityId);
      return tilesWithin((city as { tile: number }).tile, MAP_TEST.map.reach.branchRadius, width, height)
        .filter((tile) => presence[tile] === 0 && (view.fog[tile] as number) > 0)
        .reduce((sum, tile) => sum + (demand[tile] as number), 0);
    };
    expect(allowed.length).toBeGreaterThan(1);
    const scores = allowed.map((city) => newDemand(city.id));
    expect(new Set(scores).size).toBeGreaterThan(1);
    const best = allowed[scores.indexOf(Math.max(...scores))] as { id: number };

    const first = alwaysExpandsPilot(state, PLAYER, 1, MAP_TEST).actions.find((action) => action.kind === "openOffice");
    expect(first).toEqual({ kind: "openOffice", cityId: best.id });
  });

  it("expands whenever it can: with no city to open it scouts", () => {
    // On a generated map no city but the company's own stands within its first sight.
    const state = opened(newMapCareer(1));
    expect(mapViewFor(state, PLAYER).cities.filter((city) => actionBlocker(state, PLAYER, { kind: "openOffice", cityId: city.id }, MAP_TEST) === null)).toEqual([]);
    const scout = scoutChoice(state, PLAYER, MAP_TEST);
    expect(scout).not.toBeNull();
    const turn = alwaysExpandsPilot(state, PLAYER, 1, MAP_TEST);
    expect(turn.actions.find((action) => ORDER_KINDS.includes(action.kind))).toEqual(scout);
  });
});

describe("campaigns with every order", () => {
  it("campaigns with every order: a campaign in each city where it has an office, lowest id first, then the baseline's orders", () => {
    const state = withMapCompany(board(SHARED), PLAYER, { cash: RICH });
    const turn = campaignPilot(state, PLAYER, 1, MAP_TEST);
    const taken = replayed(state, turn).filter(({ action }) => ORDER_KINDS.includes(action.kind));
    const campaigns = taken.filter(({ action }) => action.kind === "campaign").map(({ action }) => action);
    expect(campaigns).toEqual([0, 1, 2].map((cityId) => ({ kind: "campaign", cityId })));
    // The campaigns come first, then the baseline's orders, each as the baseline would choose it in that state.
    expect(taken.slice(0, 3).map(({ action }) => action.kind)).toEqual(["campaign", "campaign", "campaign"]);
    for (const { action, before } of taken.slice(3)) {
      expect(action).toEqual(expandChoice(before, PLAYER, 1, MAP_TEST) ?? scoutChoice(before, PLAYER, MAP_TEST));
    }
    // It spends every order it has.
    expect(taken.length).toBe(state.map.ordersLeft[PLAYER]);
  });

  it("campaigns with every order: only as many as it has cash for", () => {
    const start = board(SHARED);
    const cost = campaignCost(start, MAP_TEST);
    const state = withMapCompany(start, PLAYER, { cash: cost + 1 });
    const campaigns = campaignPilot(state, PLAYER, 1, MAP_TEST).actions.filter((action) => action.kind === "campaign");
    expect(campaigns).toEqual([{ kind: "campaign", cityId: 0 }]);
  });
});

describe("poaches every year", () => {
  const rivals = (users: readonly [number, number, number], quality: readonly [number, number, number] = [50, 50, 50]): MapCareerState => {
    let state = withMapCompany(board(SHARED), PLAYER, { cash: RICH });
    for (const id of [1, 2, 3]) {
      state = withMapCompany(state, id, { users: users[id - 1], quality: quality[id - 1], headcount: 5, launched: true });
    }
    return state;
  };
  const poached = (state: MapCareerState): MapAction | undefined => poachPilot(state, PLAYER, 1, MAP_TEST).actions.find((action) => action.kind === "poach");

  it("poaches every year: the rival with the most users among those the rules allow, then the baseline's orders", () => {
    // Rival 3 has the most users but shares no city with the player; rival 2 beats rival 1.
    const state = rivals([100, 5000, 90_000]);
    const turn = poachPilot(state, PLAYER, 1, MAP_TEST);
    const taken = replayed(state, turn).filter(({ action }) => ORDER_KINDS.includes(action.kind));
    expect(taken[0]?.action).toEqual({ kind: "poach", targetId: 2 });
    expect(taken.filter(({ action }) => action.kind === "poach")).toHaveLength(1);
    for (const { action, before } of taken.slice(1)) {
      expect(action).toEqual(expandChoice(before, PLAYER, 1, MAP_TEST) ?? scoutChoice(before, PLAYER, MAP_TEST));
    }
  });

  it("poaches every year: a tie in users goes to the higher quality, then to the lower seat", () => {
    expect(poached(rivals([800, 800, 0], [40, 60, 50]))).toEqual({ kind: "poach", targetId: 2 });
    expect(poached(rivals([800, 800, 0], [60, 60, 50]))).toEqual({ kind: "poach", targetId: 1 });
  });

  it("poaches every year: not a rival too small to lose anyone", () => {
    const state = withMapCompany(rivals([9000, 100, 0]), 1, { headcount: 1 });
    expect(poached(state)).toEqual({ kind: "poach", targetId: 2 });
  });
});

describe("a pilot with nothing to do its one thing with", () => {
  it("a pilot with nothing to do its one thing with plays the baseline's turn", () => {
    // The poacher with no city shared with a rival.
    const apart = withMapCompany(board(SPREAD), PLAYER, { cash: RICH });
    expect(poachPilot(apart, PLAYER, 1, MAP_TEST).actions).toEqual(takeBaselineTurn(apart, PLAYER, 1, MAP_TEST).actions);
    // The campaigner and the poacher with no cash.
    const broke = withMapCompany(board(SHARED), PLAYER, { cash: 0 });
    for (const pilot of [campaignPilot, poachPilot]) {
      const turn = pilot(broke, PLAYER, 1, MAP_TEST);
      expect(orders(turn.actions).every((action) => action.kind === "scout")).toBe(true);
      expect(turn.actions).toEqual(takeBaselineTurn(broke, PLAYER, 1, MAP_TEST).actions);
    }
  });
});

describe("every pilot", () => {
  it("throws for a computer seat, as the baseline does", () => {
    const state = opened(newMapCareer(1));
    for (const { pilot } of PILOTS) expect(() => pilot(state, 3, 1, MAP_TEST)).toThrow();
  });

  it("every action a pilot returns was legal, and its turn ends with endTurn", () => {
    for (const { name, pilot } of PILOTS) {
      const starts: { state: MapCareerState; seed: number }[] = [
        { state: withMapCompany(board(SHARED), PLAYER, { cash: RICH }), seed: 1 },
        { state: newMapCareer(2), seed: 2 },
      ];
      for (const { state: first, seed } of starts) {
        let state = first;
        for (let year = 0; year < 6 && state.outcome === null; year++) {
          let now = state.map.open ? state : startYear(state, seed, MAP_TEST).state;
          for (const id of now.map.turnOrder) {
            const turn = isCpuKind(company(now, id).controller) ? takeRivalTurn(now, id, seed, MAP_TEST) : pilot(now, id, seed, MAP_TEST);
            let replay = now;
            for (const action of turn.actions) {
              expect(actionBlocker(replay, id, action, MAP_TEST), `${name}: ${JSON.stringify(action)}`).toBeNull();
              replay = applyAction(replay, id, action, seed, MAP_TEST).state;
            }
            expect(turn.actions[turn.actions.length - 1]).toEqual({ kind: "endTurn" });
            expect(replay).toEqual(turn.state);
            expect(turn.actions.filter((action) => ORDER_KINDS.includes(action.kind)).length).toBeLessThanOrEqual(now.map.ordersLeft[id] as number);
            now = turn.state;
          }
          state = endYear(now, seed, MAP_TEST).state;
        }
      }
    }
  }, 60_000);

  it("a career played by a pilot replays from its record", () => {
    for (const { name, pilot } of PILOTS) {
      const played = playMapCareer(3, MAP_CAREER_DESIGN, pilot);
      const replayed = replayMapCareer(played.record, MAP_CAREER_DESIGN);
      expect(replayed.state, name).toEqual(played.state);
    }
  }, 120_000);

  it("playMapCareer with no pilot is the baseline's career", () => {
    const plain = playMapCareer(2, MAP_CAREER_DESIGN);
    const baseline = playMapCareer(2, MAP_CAREER_DESIGN, takeBaselineTurn);
    expect(plain.record).toEqual(baseline.record);
    expect(plain.state).toEqual(baseline.state);
  }, 60_000);
});
