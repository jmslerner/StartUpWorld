import { describe, expect, it } from "vitest";
import { mapViewFor } from "../../map";
import type { MapCareerState } from "../../map";
import { act, boardTile, teamBoard, TEAMS } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { cardFor, cardOrNone, MAX_CARD_LINES, tileCard } from "./hoverCard";
import { NO_HOVER } from "./hoverStore";
import { ordersView } from "./mapOrders";
import { teamFocus } from "./teamFocus";
import { walkPreview } from "./walkPath";

// The team board of hoverCard.test.ts: city 0, the player's headquarters, on column 6 of row 12; city 3, a finance hub
// with the Incumbent's branch, on column 9; city 1, a tech valley the player has not seen, on column 13.

const HQ = boardTile(6);
const NEAR = boardTile(7, 11);
const CITY3 = boardTile(9);
const VALLEY = boardTile(13);

const hired = (): MapCareerState => act(teamBoard(), 0, { kind: "hireUnit", unitKind: "devTeam", cityId: 0 }, 1, TEAMS);
const WALK = "Dev team 1: 2 of 3 moves";

describe("the walk's line on a tile's card", () => {
  it("the walk's words are the card's first line, over the tile's own", () => {
    const state = hired();
    const view = mapViewFor(state, 0);
    const plain = tileCard(state, view, NEAR, TEAMS);
    const walking = tileCard(state, view, NEAR, TEAMS, WALK);
    expect(walking.title).toBe(plain.title);
    expect(walking.lines[0]).toBe(WALK);
    expect(walking.lines.slice(1)).toEqual(plain.lines.slice(0, MAX_CARD_LINES - 1));
    // Made from the preview itself, the words are the preview's.
    const text = walkPreview(teamFocus(state, HQ, TEAMS), NEAR)?.text;
    expect(text).toBe(WALK);
    expect(tileCard(state, view, NEAR, TEAMS, text).lines[0]).toBe(WALK);
  });

  it("a card with the walk's line has no more than four lines, on the longest card there is", () => {
    const state = hired();
    const view = mapViewFor(state, 0);
    // A finance hub with a rival's branch, and a rival's team on it: the most a card says.
    const plain = tileCard(state, view, CITY3, TEAMS);
    expect(plain.lines.length).toBeGreaterThanOrEqual(3);
    const walking = tileCard(state, view, CITY3, TEAMS, "Too far: 4 moves, 3 left");
    expect(walking.lines.length).toBeLessThanOrEqual(MAX_CARD_LINES);
    expect(walking.lines[0]).toBe("Too far: 4 moves, 3 left");
    expect(walking.lines.slice(1)).toEqual(plain.lines.slice(0, walking.lines.length - 1));
  });

  it("with no walk the card is the card it was", () => {
    const state = hired();
    const view = mapViewFor(state, 0);
    for (const tile of [HQ, NEAR, CITY3, VALLEY, boardTile(4)]) {
      expect(tileCard(state, view, tile, TEAMS, null)).toEqual(tileCard(state, view, tile, TEAMS));
    }
  });

  it("ground not explored says only that, whatever words come with it", () => {
    const state = hired();
    const view = mapViewFor(state, 0);
    expect(tileCard(state, view, VALLEY, TEAMS, WALK)).toEqual({ title: "Not explored yet", lines: [] });
  });

  it("a chip's card has no walk, and a hover over a tile carries it through cardFor and cardOrNone", () => {
    const state = hired();
    const view = mapViewFor(state, 0);
    const rows = ordersView(state, draftFor(state, TEAMS), null, TEAMS).teams.rows;
    const chip = { ...NO_HOVER, tile: NEAR, chip: { seat: 0, unit: 1, tile: HQ } };
    expect(cardFor(state, view, chip, rows, TEAMS, WALK)?.lines).not.toContain(WALK);
    const over = { ...NO_HOVER, tile: NEAR };
    expect(cardFor(state, view, over, rows, TEAMS, WALK)?.lines[0]).toBe(WALK);
    expect(cardOrNone(state, view, over, rows, TEAMS, WALK)?.lines[0]).toBe(WALK);
    expect(cardOrNone(state, view, over, rows, TEAMS)?.lines).not.toContain(WALK);
  });
});
