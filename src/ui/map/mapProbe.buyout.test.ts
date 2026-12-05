import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { actionBlocker, buyoutOdds, buyoutPrice } from "../../map";
import type { MapCareerState } from "../../map";
import { BUYOUTS, TEAMS, buyoutBoard, withMapCompany } from "../../map/testKit";
import type { CareerRecord } from "../../state/careerRecord";
import type { MapGame, MapPhase } from "../../state/mapStore";
import { createMapProbe } from "./mapProbe";
import type { MapCareerProbe } from "./mapProbe";

const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;

/**
 * A probe on a link made by hand, as mapProbe.units.test.ts makes one: a game on `state` with the record given, no view
 * and no scene, a runner that never ran, and the config given.
 */
const probeOn = (state: MapCareerState | null, config: MapCareerConfig = BUYOUTS, milestones: CareerRecord = [], phase: MapPhase = "planning"): MapCareerProbe =>
  createMapProbe({
    game: () => ({ phase, state, choice: null, lastLog: null, milestones }) as MapGame,
    view: () => ({ status: "starting", handle: null }),
    scene: () => null,
    rivals: {
      play: () => Promise.reject(new Error("no rival plays here")),
      where: () => "main",
      warm: () => undefined,
      timings: () => [],
      dispose: () => undefined,
    },
    config,
  });

describe("the map career's probe and the buyouts", () => {
  it("the probe's bids", () => {
    const state = buyoutBoard();
    const bids = probeOn(state).bids();
    // One for each rival, by seat.
    expect(bids.map((bid) => bid.id)).toEqual([ZIPP, OAKLINE, NIMBUS]);
    for (const bid of bids) {
      const action = { kind: "buyout", targetId: bid.id } as const;
      expect(bid, `seat ${bid.id}`).toEqual({
        id: bid.id,
        blocked: actionBlocker(state, PLAYER, action, BUYOUTS),
        price: buyoutPrice(state, bid.id, BUYOUTS),
        chance: buyoutOdds(state, PLAYER, bid.id, BUYOUTS).chance,
      });
    }
    // Oakline may be bid for, on its price and its board's odds; Zipp and Nimbus are not weak enough.
    expect(bids[1]).toEqual({ id: OAKLINE, blocked: null, price: 120_000, chance: 0.2 });
    expect(bids[0]?.blocked).toMatch(/^Zipp is not for sale yet/);
    expect(bids[2]?.blocked).toMatch(/^Nimbus is not for sale yet/);

    // A rival that is out is not among them.
    const gone = withMapCompany(state, ZIPP, { out: { turn: 1, reason: "bankrupt", users: 0, headcount: 0 } });
    expect(probeOn(gone).bids().map((bid) => bid.id)).toEqual([OAKLINE, NIMBUS]);

    // With the switch off, or with no game, none.
    expect(probeOn(state, TEAMS).bids()).toEqual([]);
    expect(probeOn(null).bids()).toEqual([]);
  });

  it("a bid read after the player has bid says so", () => {
    const state = buyoutBoard();
    const bidden = { ...state, map: { ...state.map, books: state.map.books.map((book, id) => (id === PLAYER ? { ...book, events: [{ kind: "buyoutLost", companyId: PLAYER, targetId: OAKLINE, price: 120_000, chance: 0.2 }] } : book)) } };
    expect(probeOn(bidden).bids().map((bid) => bid.blocked)).toEqual(["One bid a year.", "One bid a year.", "One bid a year."]);
  });

  it("who bought a seat's company", () => {
    const record: CareerRecord = [
      { kind: "rivalOut", turn: 3, seat: ZIPP, name: "Zipp", founded: 1, reason: "acquired", buyer: "Nimbus" },
      { kind: "rivalOut", turn: 4, seat: OAKLINE, name: "Oakline", founded: 1, reason: "acquired", buyer: "you" },
      { kind: "rivalIn", turn: 6, seat: OAKLINE, name: "Newco", pitch: "Something new." },
      { kind: "rivalOut", turn: 9, seat: OAKLINE, name: "Newco", founded: 5, reason: "fired" },
    ];
    const probe = probeOn(buyoutBoard(), BUYOUTS, record);
    expect(probe.boughtBy(ZIPP)).toBe("Nimbus");
    // A seat whose last company went out another way, a seat that never lost one, and the player's: none.
    expect(probe.boughtBy(OAKLINE)).toBeNull();
    expect(probe.boughtBy(NIMBUS)).toBeNull();
    expect(probe.boughtBy(PLAYER)).toBeNull();
    // The player buying a seat's company is "you".
    expect(probeOn(null, BUYOUTS, [{ kind: "rivalOut", turn: 4, seat: NIMBUS, name: "Nimbus", founded: 1, reason: "acquired", buyer: "you" }]).boughtBy(NIMBUS)).toBe("you");
    // With no record, nobody.
    expect(probeOn(buyoutBoard()).boughtBy(ZIPP)).toBeNull();
  });
});
