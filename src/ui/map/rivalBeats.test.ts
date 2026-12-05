import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { CompanyId } from "../../engine/types";
import { actionBlocker } from "../../map";
import type { MapCareerState, MapEvent } from "../../map";
import { opening } from "../../map/testKit";
import type { RivalBeat } from "../../state/mapStore";
import { beatLines, beatsVisible, endsAtOnce, nextBeat, playerToMove, resumedPlayFrom } from "./rivalBeats";
import { board, cityName } from "./testBoard";

// On the board the player has seen city 0 (its home) and city 3, never cities 1 and 2. Seat 1 is Zipp, seat 2
// Oakline, seat 3 Nimbus, the Incumbent.

/** A rival's move as the store keeps it: the lines read only its events and the player's fog in its state. */
const beatOf = (state: MapCareerState, id: number, events: readonly MapEvent[]): RivalBeat => ({
  companyId: id as CompanyId,
  actions: [],
  events,
  state,
});

describe("what the player hears of a rival's move", () => {
  it("a rival's office in a city the player has not seen gives no line", () => {
    const opened = (cityId: number): MapEvent => ({ kind: "officeOpened", companyId: 1, cityId, cost: 40_000 });
    expect(beatLines(beatOf(board(), 1, [opened(1)]))).toEqual(["Zipp made no move you could see."]);
    expect(beatLines(beatOf(board(), 1, [opened(3)]))).toEqual([`Zipp opened an office in ${cityName(3)}.`]);
  });

  it("an office closed and a campaign are told only in a city the player has seen", () => {
    const closed = (cityId: number): MapEvent => ({ kind: "officeClosed", companyId: 1, cityId });
    const campaign = (cityId: number): MapEvent => ({ kind: "campaign", companyId: 3, cityId, cost: 20_000 });
    expect(beatLines(beatOf(board(), 1, [closed(3)]))).toEqual([`Zipp closed its office in ${cityName(3)}.`]);
    expect(beatLines(beatOf(board(), 1, [closed(2)]))).toEqual(["Zipp made no move you could see."]);
    expect(beatLines(beatOf(board(), 3, [campaign(3)]))).toEqual([`Nimbus ran a campaign in ${cityName(3)}.`]);
    expect(beatLines(beatOf(board(), 3, [campaign(2)]))).toEqual(["Nimbus made no move you could see."]);
  });

  it("a raise is told with its amount", () => {
    const raised: MapEvent = { kind: "raised", companyId: 1, percent: 20, valuation: 10_000_000, amount: 2_000_000 };
    expect(beatLines(beatOf(board(), 1, [raised]))).toEqual(["Zipp raised $2.00M."]);
    const listed: MapEvent = { kind: "listed", companyId: 2, valuation: 80_000_000, amount: 16_000_000 };
    expect(beatLines(beatOf(board(), 2, [listed]))).toEqual(["Oakline went public."]);
  });

  it("a poach of the player is told, a poach between rivals is not", () => {
    const poach = (kind: "poachWon" | "poachLost", targetId: number): MapEvent => ({ kind, companyId: 1, targetId, chance: 0.4, cost: 30_000 });
    expect(beatLines(beatOf(board(), 1, [poach("poachWon", 0)]))).toEqual(["Zipp hired one of your people away."]);
    expect(beatLines(beatOf(board(), 1, [poach("poachLost", 0)]))).toEqual(["Zipp tried to hire one of your people away, and failed."]);
    expect(beatLines(beatOf(board(), 1, [poach("poachWon", 2)]))).toEqual(["Zipp made no move you could see."]);
    expect(beatLines(beatOf(board(), 1, [poach("poachLost", 3)]))).toEqual(["Zipp made no move you could see."]);
  });

  it("a scout is never told", () => {
    const scouted: MapEvent = { kind: "scouted", companyId: 3, tile: 12 * 36 + 8, revealed: 9 };
    const settings: MapEvent = { kind: "settings", companyId: 3 };
    const ended: MapEvent = { kind: "turnEnded", companyId: 3 };
    expect(beatLines(beatOf(board(), 3, [settings, scouted, ended]))).toEqual(["Nimbus made no move you could see."]);
  });

  it("each public move is a line, in the order made", () => {
    const events: MapEvent[] = [
      { kind: "raised", companyId: 3, percent: 10, valuation: 20_000_000, amount: 2_000_000 },
      { kind: "officeOpened", companyId: 3, cityId: 0, cost: 40_000 },
      { kind: "campaign", companyId: 3, cityId: 0, cost: 20_000 },
    ];
    expect(beatLines(beatOf(board(), 3, events))).toEqual([
      "Nimbus raised $2.00M.",
      `Nimbus opened an office in ${cityName(0)}.`,
      `Nimbus ran a campaign in ${cityName(0)}.`,
    ]);
  });
});

describe("the rivals' moves, one beat at a time", () => {
  it("one more move goes on show while any is waiting", () => {
    expect(nextBeat(0, 2, false)).toBe(1);
    expect(nextBeat(1, 3, true)).toBe(2);
  });

  it("with every move on show, it waits for the year to end, then is over", () => {
    expect(nextBeat(2, 2, false)).toBe(2);
    expect(nextBeat(3, 3, true)).toBe("over");
  });
});

describe("how the rivals' moves are paced", () => {
  it("paced, they come one at a time; skipped or held still, all that are ready show at once", () => {
    expect(beatsVisible({ shown: 1, mode: "paced" }, 3)).toBe(1);
    expect(beatsVisible({ shown: 5, mode: "paced" }, 2)).toBe(2);
    expect(beatsVisible({ shown: 1, mode: "skipped" }, 3)).toBe(3);
    expect(beatsVisible({ shown: 1, mode: "still" }, 3)).toBe(3);
  });

  it("a skip ends as soon as the year has; held still (reduced motion), it waits for Continue", () => {
    expect(endsAtOnce({ shown: 1, mode: "skipped" }, true)).toBe(true);
    expect(endsAtOnce({ shown: 1, mode: "skipped" }, false)).toBe(false);
    expect(endsAtOnce({ shown: 1, mode: "still" }, true)).toBe(false);
    expect(endsAtOnce({ shown: 3, mode: "paced" }, true)).toBe(false);
  });
});

describe("a year resumed in the rivals' hands", () => {
  // opening(): the player has ended its turn and the first rival is to move, as a save made mid-year holds it.
  it("starts the rivals' moves from the resumed board, the panels shown as the player ended its turn", () => {
    const resumed = opening();
    const from = resumedPlayFrom("rivals", false, resumed);
    expect(from).not.toBeNull();
    expect(from?.map.turnOrder[from.map.mover]).toBe(0);
    expect(from?.companies).toBe(resumed.companies);
  });

  it("starts nothing while a play is on show, while planning, or with no board", () => {
    expect(resumedPlayFrom("rivals", true, opening())).toBeNull();
    expect(resumedPlayFrom("planning", false, opening())).toBeNull();
    expect(resumedPlayFrom("rivals", false, null)).toBeNull();
  });

  it("the panels' board says no order is the rivals' move, and the store's board is untouched", () => {
    const resumed = opening();
    const mover = resumed.map.mover;
    const scout = { kind: "scout", tile: resumed.map.cities[0]?.tile ?? 0 } as const;
    expect(actionBlocker(resumed, 0, scout, MAP_CAREER)).toBe("It is not this company's move.");
    expect(actionBlocker(playerToMove(resumed), 0, scout, MAP_CAREER)).not.toBe("It is not this company's move.");
    expect(resumed.map.mover).toBe(mover);
  });
});
