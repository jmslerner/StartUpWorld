import { describe, expect, it } from "vitest";
import { actionBlocker, applyAction } from "./actions";
import { MAP_TEST, teamBoard, TEAMS } from "./testKit";
import type { MapAction } from "./types";

/** A hire of a kind of unit the game does not have: no typed caller can send it, a hand-made action can. */
const hireOf = (unitKind: string): MapAction => ({ kind: "hireUnit", unitKind, cityId: 0 }) as unknown as MapAction;

describe("hiring a unit of a kind", () => {
  it("a hire of another kind of unit is refused", () => {
    const state = teamBoard();
    // The dev team is the game's one kind of unit, and the board lets the player hire it at its HQ.
    expect(actionBlocker(state, 0, hireOf("devTeam"), TEAMS)).toBeNull();
    for (const kind of ["tank", "", "DevTeam"]) {
      const action = hireOf(kind);
      expect(actionBlocker(state, 0, action, TEAMS), kind).toBe("No such unit.");
      expect(() => applyAction(state, 0, action, 1, TEAMS), kind).toThrow("No such unit.");
    }
  });

  it("the switch's reason comes first, and the kind's before the city's", () => {
    // With dev teams off the game has no unit at all, whatever kind is asked for.
    expect(actionBlocker(teamBoard(MAP_TEST), 0, hireOf("tank"), MAP_TEST)).toBe("Dev teams are not part of this game.");
    // With them on, a kind that is not one is refused before the place is looked at: city 1 is one the player has not seen.
    const unseen: MapAction = { kind: "hireUnit", unitKind: "tank", cityId: 1 } as unknown as MapAction;
    expect(actionBlocker(teamBoard(), 0, unseen, TEAMS)).toBe("No such unit.");
    expect(actionBlocker(teamBoard(), 0, { kind: "hireUnit", unitKind: "devTeam", cityId: 1 }, TEAMS)).toBe("That city has not been seen.");
  });
});
