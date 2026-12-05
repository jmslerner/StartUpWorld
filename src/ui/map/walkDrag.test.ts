import { afterEach, describe, expect, it, vi } from "vitest";
import { CLICK_THRESHOLD_PX } from "../../world/interaction/gestures";
import type { MapCareerState, TileIndex } from "../../map";
import { act, boardTile, playYear, TEAMS, teamBoard, teamMap, withTeams } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { ordersView } from "./mapOrders";
import { teamFocus, type TeamFocus } from "./teamFocus";
import { canvasPoint, createWalkDrag, DRAG_HINT, DRAG_START_PX, dragChipOf, type DragChip, type DragPoint, type MoveOrder, type WalkDragLink } from "./walkDrag";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6; water on column 4,
// hills on column 8; the player has columns 3 to 9 in view and has seen columns 2 and 10 of the row; column 30 is far
// from anything it has seen. In these tests a point of the page is (tile, 0): the tile under it is its x, and a point
// above the page (y below 0) is off the map.

afterEach(() => {
  vi.restoreAllMocks();
});

const HQ = boardTile(6);
const WATER = boardTile(4);
const HILLS = boardTile(8);
const NEAR = boardTile(7, 11);
const UNSEEN = boardTile(30);

const HIRE = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 } as const;
/** The board after the player hired Dev team 1 at its headquarters: 3 moves left. */
const hired = (): MapCareerState => act(teamBoard(), 0, HIRE, 1, TEAMS);
/** The board with Dev team 1 at its headquarters and only `movesLeft` moves left. */
const withMoves = (movesLeft: number): MapCareerState => withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ, movesLeft }]);

/** The board before the year is opened, Dev team 1 at its headquarters with all its moves: a state a whole year can be played from. */
const closed = (): MapCareerState => withTeams(teamMap(TEAMS), [{ companyId: 0, number: 1, tile: HQ }], TEAMS);

const CHIP: DragChip = { unit: 1, tile: HQ };
const MOUSE = { button: 0, kind: "mouse" } as const;
/** The press, and where the pointer is at each step of a drag: a point of the page. */
const press = (x = HQ, y = 10): DragPoint & typeof MOUSE => ({ id: 1, x, y, ...MOUSE });
const at = (x: number, y = 10, id = 1): DragPoint => ({ id, x, y });
const OFF_MAP = (x = HQ): DragPoint => at(x, -50);

/** A drag wired to a page of plain values: what it was told, in order. */
const rig = (state: MapCareerState = hired(), patch: Partial<WalkDragLink> = {}) => {
  let focus: TeamFocus = teamFocus(state, HQ, TEAMS);
  let allowed = true;
  const told: string[] = [];
  const sent: MoveOrder[] = [];
  const overs: (TileIndex | null)[] = [];
  const carries: ({ readonly dx: number; readonly dy: number } | null)[] = [];
  const held: boolean[] = [];
  const dragged: (number | null)[] = [];
  const link: WalkDragLink = {
    focus: () => focus,
    allowed: () => allowed,
    tileAt: (x, y) => (y < 0 || x < 0 || x >= 36 * 25 ? null : x),
    over: (tile) => {
      told.push(`over:${tile}`);
      overs.push(tile);
    },
    carry: (by) => {
      told.push(by === null ? "carry:back" : "carry");
      carries.push(by);
    },
    send: (order) => {
      told.push("send");
      sent.push(order);
    },
    held: (on) => void held.push(on),
    dragged: (unit) => void dragged.push(unit),
    ...patch,
  };
  const base = createWalkDrag(link);
  const drag = Object.assign(base, {
    /** A press on the focused team's chip, and a pointer taken to `to`: a drag begun. */
    begun: (to: number = NEAR) => {
      expect(base.press(CHIP, press())).toBe(true);
      base.move(at(to));
    },
  });
  return {
    drag,
    told,
    sent,
    overs,
    carries,
    held,
    dragged,
    refocus: (next: TeamFocus) => {
      focus = next;
    },
    allow: (on: boolean) => {
      allowed = on;
    },
  };
};

const buttonOrder = (state: MapCareerState, tile: TileIndex) =>
  ordersView(state, draftFor(state, TEAMS), tile, TEAMS).teams.here.find((order) => order.key === `move:1:${tile}`);

describe("dragging a dev team's chip", () => {
  it("a drop on a reachable tile sends exactly the order the Move button sends", () => {
    const state = hired();
    const focus = teamFocus(state, HQ, TEAMS);
    expect(focus.reach.length).toBeGreaterThan(10);
    for (const tile of focus.reach) {
      const { drag, sent } = rig(state);
      // Pressed well away from the tiles of the page (a point is (tile, 0) here), so that each is a drag and not a click.
      expect(drag.press(CHIP, press(HQ, 400))).toBe(true);
      drag.move(at(tile));
      drag.release(at(tile));
      const button = buttonOrder(state, tile);
      expect(button, `tile ${tile}`).toBeDefined();
      expect(button?.blocked, `tile ${tile}`).toBeNull();
      // The same action, field for field: the store's one way to walk a team.
      expect(sent, `tile ${tile}`).toEqual([button?.action]);
      expect(sent[0]).toStrictEqual({ kind: "moveUnit", unit: 1, tile });
    }
  });

  it("a drop sends the order once, after the chip has gone back", () => {
    const { drag, told, sent } = rig();
    drag.press(CHIP, press());
    drag.move(at(NEAR));
    drag.release(at(NEAR));
    expect(sent).toHaveLength(1);
    expect(told.at(-2)).toBe("carry:back");
    expect(told.at(-1)).toBe("send");
    // A second release, a late cancel or a lost capture after the drop: nothing more happens.
    const before = [...told];
    drag.release(at(NEAR));
    drag.cancel(1);
    drag.key("Escape");
    expect(told).toEqual(before);
    expect(drag.phase()).toBe("idle");
  });

  it("a drop out of reach sends nothing: the chip goes back and the rules' own words are left to the card", () => {
    const state = withMoves(1);
    const focus = teamFocus(state, HQ, TEAMS);
    // Two moves away, and the team has one left.
    expect(focus.reach).not.toContain(NEAR);
    const { drag, sent, told } = rig(state);
    drag.press(CHIP, press());
    drag.move(at(NEAR));
    drag.release(at(NEAR));
    expect(sent).toEqual([]);
    expect(told).toContain(`over:${NEAR}`);
    expect(told.at(-1)).toBe("carry:back");
  });

  it("a drop on the team's own tile sends nothing", () => {
    const { drag, sent, told } = rig();
    drag.press(CHIP, press());
    drag.move(at(NEAR));
    drag.move(at(HQ, 80));
    drag.release(at(HQ, 80));
    expect(sent).toEqual([]);
    expect(told.at(-1)).toBe("carry:back");
  });

  it("a drop on water, on ground not explored, and off the map sends nothing", () => {
    for (const [name, point] of [
      ["water", at(WATER)],
      ["unexplored ground", at(UNSEEN)],
      ["off the map", OFF_MAP()],
      ["past the map's last tile", at(36 * 25 + 4)],
    ] as const) {
      const { drag, sent } = rig();
      drag.press(CHIP, press());
      drag.move(at(NEAR));
      drag.move(point);
      drag.release(point);
      expect(sent, name).toEqual([]);
    }
  });

  it("Escape sends nothing, the chip goes back, and the release after it does nothing either", () => {
    const { drag, sent, told, dragged } = rig();
    drag.begun();
    drag.key("Escape");
    expect(told.at(-1)).toBe("carry:back");
    expect(drag.phase()).toBe("idle");
    drag.release(at(NEAR));
    expect(sent).toEqual([]);
    expect(dragged).toEqual([1, null]);
  });

  it("another key changes nothing", () => {
    const { drag, sent } = rig();
    drag.begun();
    drag.key("Enter");
    drag.key("a");
    expect(drag.phase()).toBe("dragging");
    drag.release(at(NEAR));
    expect(sent).toHaveLength(1);
  });

  it("a cancelled pointer sends nothing and the chip goes back", () => {
    const { drag, sent, told } = rig();
    drag.begun();
    drag.cancel(1);
    expect(told.at(-1)).toBe("carry:back");
    drag.release(at(NEAR));
    expect(sent).toEqual([]);
    expect(drag.phase()).toBe("idle");
  });

  it("a lost capture sends nothing, and one after a drop changes nothing", () => {
    const lost = rig();
    lost.drag.begun();
    // The capture is lost before the pointer is let go (the chip was taken off the page, the window lost focus).
    lost.drag.cancel(1);
    lost.drag.release(at(NEAR));
    expect(lost.sent).toEqual([]);
    expect(lost.told.at(-1)).toBe("carry:back");

    // After a normal release the browser says "lost capture" too: the drop stands and nothing is undone or done twice.
    const dropped = rig();
    dropped.drag.begun();
    dropped.drag.release(at(NEAR));
    const told = [...dropped.told];
    dropped.drag.cancel(1);
    expect(dropped.sent).toHaveLength(1);
    expect(dropped.told).toEqual(told);
  });

  it("a press that does not move 6 px stays a click: nothing is carried, shown or sent", () => {
    expect(DRAG_START_PX).toBe(CLICK_THRESHOLD_PX);
    expect(DRAG_START_PX).toBe(6);
    const { drag, told, sent, held } = rig();
    expect(drag.press(CHIP, press(HQ, 10))).toBe(true);
    drag.move(at(HQ + 3, 13));
    drag.move(at(HQ + 5, 10));
    expect(drag.phase()).toBe("pressed");
    drag.release(at(HQ + 5, 10));
    expect(told).toEqual([]);
    expect(sent).toEqual([]);
    expect(held).toEqual([true, false]);
    // The click that follows is the chip's own: it is not swallowed.
    expect(drag.consumeClick()).toBe(false);
  });

  it("6 px starts the drag, and measured in a straight line", () => {
    const short = rig();
    short.drag.press(CHIP, press(100, 100));
    short.drag.move(at(100 + 4, 100 + 4));
    expect(short.drag.phase()).toBe("pressed");
    const long = rig();
    long.drag.press(CHIP, press(100, 100));
    long.drag.move(at(100 + 6, 100));
    expect(long.drag.phase()).toBe("dragging");
    const diagonal = rig();
    diagonal.drag.press(CHIP, press(100, 100));
    diagonal.drag.move(at(100 + 5, 100 + 5));
    expect(diagonal.drag.phase()).toBe("dragging");
  });

  it("a release that comes before any move was seen drops where the pointer is, as a drag", () => {
    const { drag, sent } = rig();
    drag.press(CHIP, press());
    drag.release(at(NEAR));
    expect(sent).toEqual([{ kind: "moveUnit", unit: 1, tile: NEAR }]);
  });

  it("the chip follows the pointer, from where it was pressed, and goes back at the end", () => {
    const { drag, carries } = rig();
    drag.press(CHIP, press(HQ, 10));
    drag.move(at(HQ + 20, 40));
    drag.move(at(HQ + 30, 25));
    drag.release(at(HQ + 30, 25));
    expect(carries).toEqual([{ dx: 20, dy: 30 }, { dx: 30, dy: 15 }, null]);
  });

  it("the tile under the pointer is told as it changes, once for each, and null off the map", () => {
    const { drag, overs } = rig();
    drag.press(CHIP, press());
    drag.move(at(NEAR));
    drag.move(at(NEAR, 11));
    drag.move(at(NEAR, 12));
    drag.move(at(HILLS));
    drag.move(OFF_MAP(HILLS));
    drag.move(OFF_MAP(HILLS + 1));
    drag.move(at(HILLS));
    expect(overs).toEqual([NEAR, HILLS, null, HILLS]);
  });

  it("is told when a chip is held and when a drag is under way, and when each is over", () => {
    const { drag, held, dragged } = rig();
    expect(held).toEqual([]);
    drag.press(CHIP, press());
    expect(held).toEqual([true]);
    drag.move(at(HQ + 2));
    expect(dragged).toEqual([]);
    drag.move(at(NEAR));
    expect(dragged).toEqual([1]);
    drag.release(at(NEAR));
    expect(held).toEqual([true, false]);
    expect(dragged).toEqual([1, null]);
  });
});

describe("what a press may take", () => {
  it("only the focused team's own chip", () => {
    const { drag, held } = rig();
    // Another team's number, a chip on another tile, no number (a rival's, or one the panels do not name).
    expect(drag.press({ unit: 2, tile: HQ }, press())).toBe(false);
    expect(drag.press({ unit: 1, tile: HQ + 1 }, press())).toBe(false);
    expect(drag.press(null, press())).toBe(false);
    expect(drag.phase()).toBe("idle");
    expect(held).toEqual([]);
    expect(drag.press(CHIP, press())).toBe(true);
  });

  it("no team in focus has nothing to drag", () => {
    const state = hired();
    const { drag, refocus } = rig(state);
    refocus(teamFocus(state, boardTile(7), TEAMS));
    expect(drag.press(CHIP, press())).toBe(false);
    // A team with no moves left is no team in focus.
    const spent = withMoves(0);
    refocus(teamFocus(spent, HQ, TEAMS));
    expect(drag.press(CHIP, press())).toBe(false);
  });

  it("not with a touch, not with another button, and not while the page says no", () => {
    const { drag, allow } = rig();
    expect(drag.press(CHIP, { ...press(), kind: "touch" })).toBe(false);
    expect(drag.press(CHIP, { ...press(), button: 2 })).toBe(false);
    expect(drag.press(CHIP, { ...press(), button: 1 })).toBe(false);
    expect(drag.press(CHIP, { ...press(), kind: "pen" })).toBe(true);
    drag.cancel();
    allow(false);
    expect(drag.press(CHIP, press())).toBe(false);
    expect(drag.phase()).toBe("idle");
  });

  it("a second pointer is no part of a drag under way", () => {
    const { drag, sent, told } = rig();
    drag.begun();
    const before = [...told];
    drag.move(at(UNSEEN, 10, 2));
    drag.release(at(NEAR, 10, 2));
    drag.cancel(2);
    expect(told).toEqual(before);
    expect(sent).toEqual([]);
    expect(drag.phase()).toBe("dragging");
    drag.release(at(NEAR));
    expect(sent).toHaveLength(1);
  });

  it("a new press while one is held takes the old one off first: nothing is sent for it", () => {
    const { drag, sent, told } = rig();
    drag.begun();
    expect(drag.press(CHIP, { ...press(), id: 2 })).toBe(true);
    expect(told.at(-1)).toBe("carry:back");
    expect(sent).toEqual([]);
    drag.release(at(NEAR, 10, 1));
    expect(sent).toEqual([]);
  });
});

describe("a drag that stops being allowed", () => {
  it("the page saying no during the drag ends it with nothing sent", () => {
    const { drag, allow, sent, told } = rig();
    drag.begun();
    allow(false);
    drag.move(at(NEAR + 1));
    expect(drag.phase()).toBe("idle");
    expect(told.at(-1)).toBe("carry:back");
    drag.release(at(NEAR + 1));
    expect(sent).toEqual([]);
  });

  it("a drop with the page saying no sends nothing", () => {
    const { drag, allow, sent } = rig();
    drag.begun();
    allow(false);
    drag.release(at(NEAR));
    expect(sent).toEqual([]);
    expect(drag.phase()).toBe("idle");
  });

  it("another team in focus, or none, by the time of the drop: nothing is sent", () => {
    const state = hired();
    const none = rig(state);
    none.drag.begun();
    none.refocus(teamFocus(state, boardTile(7), TEAMS));
    none.drag.release(at(NEAR));
    expect(none.sent).toEqual([]);

    const other = rig(state);
    other.drag.begun();
    // Dev team 2 on the same tile, and the team dragged gone: the focus is the other one.
    const two = withTeams(teamBoard(), [{ companyId: 0, number: 2, tile: HQ, movesLeft: 3 }]);
    other.refocus(teamFocus(two, HQ, TEAMS));
    other.drag.release(at(NEAR));
    expect(other.sent).toEqual([]);
  });

  it("cancelled with nothing held, or for no team, does nothing", () => {
    const { drag, told, held } = rig();
    drag.cancel();
    drag.cancel(1);
    drag.key("Escape");
    drag.move(at(NEAR));
    drag.release(at(NEAR));
    expect(told).toEqual([]);
    expect(held).toEqual([]);
  });
});

describe("the click that follows a drag", () => {
  it("is swallowed once, and the next press starts afresh", () => {
    const { drag } = rig();
    drag.begun();
    drag.release(at(NEAR));
    expect(drag.consumeClick()).toBe(true);
    expect(drag.consumeClick()).toBe(false);

    drag.begun();
    drag.release(at(UNSEEN));
    // Never read, and a new press of any chip (or any press on the map) clears it: a later click is a click.
    drag.press(null, press());
    expect(drag.consumeClick()).toBe(false);
  });

  it("follows Escape too, since the button is still down; not a cancelled pointer, which clicks nothing", () => {
    const escaped = rig();
    escaped.drag.begun();
    escaped.drag.key("Escape");
    expect(escaped.drag.consumeClick()).toBe(true);

    const cancelled = rig();
    cancelled.drag.begun();
    cancelled.drag.cancel(1);
    expect(cancelled.drag.consumeClick()).toBe(false);
  });

  it("follows a cancel that says the button is still down (the wheel turned under the chip), and only a drag has one", () => {
    const wheel = rig();
    wheel.drag.begun();
    wheel.drag.cancel(undefined, true);
    expect(wheel.sent).toEqual([]);
    expect(wheel.told.at(-1)).toBe("carry:back");
    expect(wheel.drag.consumeClick()).toBe(true);

    // A press that never became a drag has its own click, which is not swallowed.
    const pressed = rig();
    pressed.drag.press(CHIP, press());
    pressed.drag.cancel(undefined, true);
    expect(pressed.drag.consumeClick()).toBe(false);
  });
});

describe("a page that fails", () => {
  it("a world that cannot say what is under the pointer is a pointer off the map", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { drag, sent, overs } = rig(hired(), {
      tileAt: () => {
        throw new Error("the world is gone");
      },
    });
    drag.press(CHIP, press());
    drag.move(at(NEAR));
    expect(overs).toEqual([null]);
    drag.release(at(NEAR));
    expect(sent).toEqual([]);
    expect(drag.phase()).toBe("idle");
    expect(error).toHaveBeenCalled();
  });

  it("an order that throws is told of and the drag is over, and the next drag works", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let fail = true;
    const sent: MoveOrder[] = [];
    const { drag } = rig(hired(), {
      send: (order) => {
        if (fail) throw new Error("the store refused");
        sent.push(order);
      },
    });
    drag.press(CHIP, press());
    drag.release(at(NEAR));
    expect(error).toHaveBeenCalled();
    expect(drag.phase()).toBe("idle");
    fail = false;
    drag.press(CHIP, press());
    drag.release(at(NEAR));
    expect(sent).toEqual([{ kind: "moveUnit", unit: 1, tile: NEAR }]);
  });

  it("a chip that cannot be carried or a store that cannot be told does not stop the drag", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { drag, sent } = rig(hired(), {
      carry: () => {
        throw new Error("the chip is gone");
      },
      over: () => {
        throw new Error("a listener failed");
      },
      held: () => {
        throw new Error("no listeners");
      },
      dragged: () => {
        throw new Error("no probe");
      },
    });
    drag.press(CHIP, press());
    drag.move(at(NEAR));
    drag.release(at(NEAR));
    expect(sent).toEqual([{ kind: "moveUnit", unit: 1, tile: NEAR }]);
    expect(error).toHaveBeenCalled();
  });
});

describe("a drag changes nothing in the game", () => {
  it("a cancelled or refused drag leaves the state as it was, and the year played after it is the year played without", () => {
    const state = closed();
    const untouched = structuredClone(state);
    for (const finish of ["escape", "cancel", "unreachable", "own tile"] as const) {
      const { drag, sent } = rig(state);
      drag.begun(finish === "unreachable" ? UNSEEN : NEAR);
      if (finish === "escape") drag.key("Escape");
      else if (finish === "cancel") drag.cancel(1);
      else if (finish === "unreachable") drag.release(at(UNSEEN));
      else drag.release(at(HQ));
      expect(sent, finish).toEqual([]);
    }
    expect(state).toEqual(untouched);
    const played = playYear(state, {}, 1, TEAMS);
    const unplayed = playYear(untouched, {}, 1, TEAMS);
    expect(played.state).toEqual(unplayed.state);
    expect(played.log).toEqual(unplayed.log);
  });

  it("a drop's order and the button's give equal states and logs for a whole year", () => {
    const state = closed();
    const { drag, sent } = rig(state);
    drag.begun(NEAR);
    drag.release(at(NEAR));
    const button = buttonOrder(state, NEAR)?.action;
    expect(button).toBeDefined();
    const dropped = playYear(state, { 0: sent }, 1, TEAMS);
    const pressed = playYear(state, { 0: button ? [button] : [] }, 1, TEAMS);
    expect(dropped.state).toEqual(pressed.state);
    expect(dropped.log).toEqual(pressed.log);
  });
});

describe("the points the drag reads", () => {
  it("a point of the page is a point of the canvas from its corner, and none outside it", () => {
    const rect = { left: 20, top: 30, width: 800, height: 600 };
    expect(canvasPoint(rect, 20, 30)).toEqual({ x: 0, y: 0 });
    expect(canvasPoint(rect, 420, 330)).toEqual({ x: 400, y: 300 });
    expect(canvasPoint(rect, 820, 630)).toEqual({ x: 800, y: 600 });
    for (const [x, y] of [
      [19, 100],
      [100, 29],
      [821, 100],
      [100, 631],
      [Number.NaN, 100],
      [100, Infinity],
    ] as const) {
      expect(canvasPoint(rect, x, y), `${x},${y}`).toBeNull();
    }
    // A canvas with no size shows nothing to point at.
    expect(canvasPoint({ left: 0, top: 0, width: 0, height: 0 }, 0, 0)).toBeNull();
  });

  it("a chip's attributes name its team, and a rival's or an unnamed chip has none", () => {
    expect(dragChipOf("2", "417")).toEqual({ unit: 2, tile: 417 });
    expect(dragChipOf("1", "0")).toEqual({ unit: 1, tile: 0 });
    for (const [unit, tile] of [
      [undefined, "417"],
      ["2", undefined],
      ["", "417"],
      ["2", ""],
      ["two", "417"],
      ["2", "1.5"],
      ["-1", "4"],
      ["2", "-4"],
    ] as const) {
      expect(dragChipOf(unit, tile), `${unit}/${tile}`).toBeNull();
    }
  });
});

describe("the words", () => {
  it("the hint's sentence says moves and years, never turns or quarters", () => {
    expect(DRAG_HINT).toMatch(/drag/i);
    expect(DRAG_HINT).not.toMatch(/\bturns?\b|\bquarters?\b/i);
  });
});
