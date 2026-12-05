// The pilots and dev teams (docs/map-career-rules.md, ruling 38): the two pilots that play the baseline's turn with
// another policy for its teams, and the teams the older pilots keep. Played on TEAMS_DESIGN, the design's numbers with
// dev teams switched on: never on MAP_CAREER, whose numbers the tuning moves.

import { describe, expect, it } from "vitest";
import { expandChoice, orderRunway, scoutChoice } from "../ai/map/mapLayer";
import { takeBaselineTurn } from "../ai/map/takeTurn";
import type { MapTurn } from "../ai/map/takeTurn";
import { unitPolicyOf } from "../ai/map/unitLayer";
import type { CompanyId } from "../engine/types";
import { applyAction } from "../map/actions";
import { cityOf } from "../map/reach";
import { replayMapCareer } from "../map/replay";
import { handMap, newMapCareer, opened, TEAMS_DESIGN, withMapCompany, withTeams } from "../map/testKit";
import type { CityType, MapAction, MapCareerState, TileIndex } from "../map/types";
import { unitCap, unitPrice, unitsOf, unitUpkeep } from "../map/units";
import { alwaysExpandsPilot, alwaysHiresPilot, campaignPilot, MAP_PILOT_NAMES, neverExpandsPilot, neverHiresPilot, poachPilot } from "./mapPilots";
import type { MapPilot } from "./mapPilots";
import { playMapCareer } from "./runMap";

const config = TEAMS_DESIGN;
const PLAYER = 0;
const INCUMBENT = 3;
const UNIT_KINDS: readonly MapAction["kind"][] = ["hireUnit", "moveUnit", "disbandUnit"];
const BASELINE_ORDERS: readonly MapAction["kind"][] = ["openOffice", "scout"];

const ofKind = (actions: readonly MapAction[], ...kinds: readonly MapAction["kind"][]): MapAction[] =>
  actions.filter((action) => kinds.includes(action.kind));
/** A company's actions over a whole career, year after year. */
const careerActions = (played: ReturnType<typeof playMapCareer>, id: CompanyId): MapAction[] =>
  played.years.flatMap((year) => year.log.map.actions[id] ?? []);

/** Seed 1's map as 1990 opens, the player to move. */
const first1990 = (): MapCareerState => opened(newMapCareer(1, config), 1, config);
/** The tile of the player's HQ. */
const hqTile = (state: MapCareerState): TileIndex => {
  const hq = state.map.offices.find((office) => office.companyId === PLAYER && office.hq);
  if (hq === undefined) throw new Error("The player has no HQ.");
  return cityOf(state.map, hq.cityId).tile;
};

/** Each action of a turn with the state it was taken in. */
const replayed = (state: MapCareerState, turn: MapTurn, seed = 1): { action: MapAction; before: MapCareerState }[] => {
  let now = state;
  return turn.actions.map((action) => {
    const before = now;
    now = applyAction(now, PLAYER, action, seed, config).state;
    return { action, before };
  });
};

/** A crowded board, as the older pilots' tests have: a city every 4 hexes, in six columns and four rows. */
const TYPES: readonly CityType[] = ["consumerMetro", "techValley", "financeHub", "universityTown", "powerTown", "offshoreHub"];
const CITIES = Array.from({ length: 24 }, (_, index) => {
  const row = Math.floor(index / 6);
  const col = index % 6;
  return { type: TYPES[(row * 6 + col * 5) % 6] as CityType, col: 4 + col * 4, row: 5 + row * 4 };
});
const RICH = 10_000_000;
/**
 * That board opened, each company's HQ far from the others', and the player rich, with this many branches (0 to 4) in
 * the cities beside its HQ.
 */
const branched = (branches: number): MapCareerState => {
  const offices = [
    { companyId: PLAYER, cityId: 0, hq: true },
    ...[1, 2, 6, 7].slice(0, branches).map((cityId) => ({ companyId: PLAYER, cityId, hq: false })),
    { companyId: 1, cityId: 5, hq: true },
    { companyId: 2, cityId: 18, hq: true },
    { companyId: INCUMBENT, cityId: 23, hq: true },
  ];
  return withMapCompany(opened(handMap({ width: 30, height: 22, cities: CITIES, offices }, config), 1, config), PLAYER, { cash: RICH });
};

describe("never hires dev teams", () => {
  it("never hires: no team, ever", () => {
    for (const seed of [1, 2, 3]) {
      const played = playMapCareer(seed, config, neverHiresPilot);
      // The baseline hires on the same map, and so do the pilot's rivals: the pilot alone goes without.
      expect(ofKind(careerActions(playMapCareer(seed, config), PLAYER), "hireUnit").length, `seed ${seed}`).toBeGreaterThan(0);
      expect(played.logs.some((log) => log.map.events.some((events, id) => id !== PLAYER && events.some((event) => event.kind === "unitHired")))).toBe(true);
      expect(ofKind(careerActions(played, PLAYER), ...UNIT_KINDS)).toEqual([]);
      for (const { log, after } of played.years) {
        expect(unitsOf(after.map, PLAYER)).toEqual([]);
        expect(log.map.units?.work[PLAYER] ?? 0).toBe(0);
        expect(log.map.units?.upkeep[PLAYER] ?? 0).toBe(0);
        expect(log.map.units?.hired[PLAYER] ?? 0).toBe(0);
      }
    }
  }, 60_000);

  it("never hires: its orders are the baseline's, an office when one scores, else a scout", () => {
    // In 1990 the baseline spends an order on its first team; the pilot has that order for the map.
    const state = first1990();
    const baseline = takeBaselineTurn(state, PLAYER, 1, config);
    expect(ofKind(baseline.actions, "hireUnit")).toHaveLength(1);
    const turn = neverHiresPilot(state, PLAYER, 1, config);
    expect(ofKind(turn.actions, ...UNIT_KINDS)).toEqual([]);
    const orders = replayed(state, turn).filter(({ action }) => BASELINE_ORDERS.includes(action.kind));
    expect(orders).toHaveLength(ofKind(baseline.actions, ...BASELINE_ORDERS).length + 1);
    for (const { action, before } of orders) expect(action).toEqual(expandChoice(before, PLAYER, 1, config) ?? scoutChoice(before, PLAYER, config));
    // Rich, with three branches and room for four teams: still none, where the baseline hires its two.
    const rich = branched(3);
    expect(ofKind(takeBaselineTurn(rich, PLAYER, 1, config).actions, "hireUnit")).toHaveLength(config.map.baseline.maxTeams);
    expect(ofKind(neverHiresPilot(rich, PLAYER, 1, config).actions, ...UNIT_KINDS)).toEqual([]);
  });
});

describe("hires dev teams whenever it can", () => {
  it("hires whenever it can: as many as the cap allows, with any runway, and never disbands", () => {
    // As many as the cap allows: the baseline stops at its two, the pilot at the rules' cap, which a branch lifts by
    // one, to four at most.
    const { cap, baseline } = { cap: config.map.units.cap, baseline: config.map.baseline };
    expect([baseline.maxTeams, cap.max]).toEqual([2, 4]);
    for (const branches of [0, 1, 2, 3, 4]) {
      const state = branched(branches);
      const allowed = unitCap(state.map, PLAYER, config);
      expect(allowed, `${branches} branches`).toBe(Math.min(cap.base + cap.perBranch * branches, cap.max));
      const turn = alwaysHiresPilot(state, PLAYER, 1, config);
      expect(ofKind(turn.actions, "hireUnit"), `${branches} branches`).toHaveLength(allowed);
      expect(unitsOf(turn.state.map, PLAYER)).toHaveLength(allowed);
      expect(ofKind(takeBaselineTurn(state, PLAYER, 1, config).actions, "hireUnit")).toHaveLength(Math.min(allowed, baseline.maxTeams));
      // Its orders are still the baseline's.
      for (const { action, before } of replayed(state, turn).filter(({ action }) => BASELINE_ORDERS.includes(action.kind))) {
        expect(action).toEqual(expandChoice(before, PLAYER, 1, config) ?? scoutChoice(before, PLAYER, config));
      }
    }

    // With any runway: a 1990 with $300,000, where a hire leaves under the baseline's 1.5 years. The baseline does
    // not hire; the pilot does.
    const short = withMapCompany(first1990(), PLAYER, { cash: 300_000 });
    const left = orderRunway(short, PLAYER, unitPrice(short, config), unitUpkeep(short, config), config);
    expect(left).not.toBeNull();
    expect(left as number).toBeLessThan(baseline.teamRunway);
    expect(unitPolicyOf(short, PLAYER, config).runway).toBe(baseline.teamRunway);
    expect(ofKind(takeBaselineTurn(short, PLAYER, 1, config).actions, "hireUnit")).toEqual([]);
    expect(ofKind(alwaysHiresPilot(short, PLAYER, 1, config).actions, "hireUnit")).toHaveLength(1);
    // The rules still hold: with less than the price it hires none.
    const broke = withMapCompany(first1990(), PLAYER, { cash: unitPrice(short, config) - 1 });
    expect(ofKind(alwaysHiresPilot(broke, PLAYER, 1, config).actions, "hireUnit")).toEqual([]);

    // Never disbands: a team held from an earlier year and $10,000 in hand, under the line the baseline sheds its
    // teams at. The baseline disbands it; the pilot keeps it.
    const held = withMapCompany(withTeams(first1990(), [{ companyId: PLAYER, number: 1, tile: hqTile(first1990()), hiredTurn: 0 }], config), PLAYER, { cash: 10_000 });
    expect(orderRunway(held, PLAYER, 0, 0, config) as number).toBeLessThan(config.map.cpu.teamDisbandRunway);
    expect(ofKind(takeBaselineTurn(held, PLAYER, 1, config).actions, "disbandUnit")).toEqual([{ kind: "disbandUnit", unit: 1 }]);
    const kept = alwaysHiresPilot(held, PLAYER, 1, config);
    expect(ofKind(kept.actions, "disbandUnit")).toEqual([]);
    expect(unitsOf(kept.state.map, PLAYER)).toHaveLength(1);
    // And none in a whole career, its first ten years among them, on maps where it holds teams.
    for (const seed of [1, 2, 3]) {
      const actions = careerActions(playMapCareer(seed, config, alwaysHiresPilot), PLAYER);
      expect(ofKind(actions, "disbandUnit"), `seed ${seed}`).toEqual([]);
      expect(ofKind(actions, "hireUnit").length, `seed ${seed}`).toBeGreaterThan(0);
    }
  }, 60_000);
});

describe("the older pilots", () => {
  it("the never-expands pilot keeps the baseline's teams", () => {
    // Seed 1's 1990: the baseline hires its first team and scouts; the pilot hires the same team and gives no order.
    const state = first1990();
    const baseline = takeBaselineTurn(state, PLAYER, 1, config);
    const hire = ofKind(baseline.actions, "hireUnit");
    expect(hire).toHaveLength(1);
    expect(ofKind(baseline.actions, "scout").length).toBeGreaterThan(0);
    const turn = neverExpandsPilot(state, PLAYER, 1, config);
    expect(ofKind(turn.actions, "hireUnit")).toEqual(hire);
    expect(ofKind(turn.actions, "openOffice", "scout")).toEqual([]);
    // And so does every other pilot of before dev teams.
    for (const pilot of [alwaysExpandsPilot, campaignPilot, poachPilot]) expect(ofKind(pilot(state, PLAYER, 1, config).actions, "hireUnit")).toEqual(hire);
  });
});

describe("every pilot, with dev teams", () => {
  const PILOTS: readonly { readonly name: string; readonly pilot: MapPilot }[] = [
    { name: MAP_PILOT_NAMES.neverExpands, pilot: neverExpandsPilot },
    { name: MAP_PILOT_NAMES.neverHires, pilot: neverHiresPilot },
    { name: MAP_PILOT_NAMES.alwaysExpands, pilot: alwaysExpandsPilot },
    { name: MAP_PILOT_NAMES.campaigner, pilot: campaignPilot },
    { name: MAP_PILOT_NAMES.poacher, pilot: poachPilot },
    { name: MAP_PILOT_NAMES.alwaysHires, pilot: alwaysHiresPilot },
  ];

  it("the two new pilots have their names", () => {
    expect(MAP_PILOT_NAMES.neverHires).toBe("Never hires dev teams");
    expect(MAP_PILOT_NAMES.alwaysHires).toBe("Hires dev teams whenever it can");
    expect(new Set(PILOTS.map(({ name }) => name)).size).toBe(6);
  });

  it("a pilot's career replays", () => {
    for (const { name, pilot } of PILOTS) {
      const played = playMapCareer(3, config, pilot);
      const again = replayMapCareer(played.record, config);
      expect(again.state, name).toEqual(played.state);
      expect(again.logs, name).toEqual(played.logs);
    }
  }, 120_000);

  it("a pilot plays a player's seat only", () => {
    const state = first1990();
    for (const { name, pilot } of PILOTS) {
      expect(() => pilot(state, INCUMBENT, 1, config), name).toThrow("A pilot plays a player's seat.");
      const turn = pilot(state, PLAYER, 1, config);
      expect(turn.actions[turn.actions.length - 1], name).toEqual({ kind: "endTurn" });
    }
  });
});
