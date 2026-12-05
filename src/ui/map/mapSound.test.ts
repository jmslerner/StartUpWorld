import { describe, expect, it } from "vitest";
import type { SoundName } from "../../audio/sounds";
import { MAP_CAREER } from "../../config";
import type { CompanyId } from "../../engine/types";
import type { MapCareerState, MapEvent, MapYearLog } from "../../map";
import { MAP_TEST, withMapCompany } from "../../map/testKit";
import type { CareerRecord, Milestone } from "../../state/careerRecord";
import type { MapGame, RivalBeat } from "../../state/mapStore";
import { SOUND_PAN_SPREAD } from "../../world/core/WorldSound";
import type { ScreenPoint } from "../../world/types/handle";
import type { MapWorldHandle } from "../../world/types/map";
import { beatLines, toldEvents } from "./rivalBeats";
import { beatCue, endCue, mapPan, orderCues, PAN_SPREAD, RIVAL_GAIN, shownCue, yearCue } from "./mapSound";
import type { MapCue } from "./mapSound";
import { board, tileAt } from "./testBoard";

// On the board the player has seen city 0 (its home, column 6) and city 3 (column 9), never cities 1 and 2. It has
// columns 3 to 9 in view, has seen columns 2 and 10, and nothing beyond. Seat 1 is Zipp, seat 3 Nimbus, the Incumbent.

const ev = (kind: string, extra: Readonly<Record<string, unknown>> = {}, companyId = 0): MapEvent => ({ kind, companyId: companyId as CompanyId, ...extra });

/** The board with these events written into the player's year book, as the rules write them. */
const withOwn = (state: MapCareerState, events: readonly MapEvent[]): MapCareerState => ({
  ...state,
  map: { ...state.map, books: state.map.books.map((book, id) => (id === 0 ? { ...book, events: [...book.events, ...events] } : book)) },
});

type Slice = Pick<MapGame, "career" | "phase" | "state">;
const slice = (state: MapCareerState | null, patch: Partial<Slice> = {}): Slice => ({ career: 1, phase: "planning", state, ...patch });

/** The cues the player's orders earned between the board and the board with the events written. */
const cuesOf = (events: readonly MapEvent[], pan?: (tile: number) => number | null): readonly MapCue[] => {
  const before = board();
  return orderCues(slice(before), slice(withOwn(before, events)), pan);
};

describe("the player's own orders", () => {
  it("each event the rules write has its sound", () => {
    const cases: readonly [MapEvent, MapCue][] = [
      [ev("unitHired", { unit: 1, unitKind: "devTeam", cityId: 0, cost: 1 }), { sound: "hire-arrival" }],
      [ev("unitDisbanded", { unit: 1, tile: tileAt(6) }), { sound: "departure" }],
      [ev("officeOpened", { cityId: 3, cost: 1 }), { sound: "door-open" }],
      [ev("officeClosed", { cityId: 3 }), { sound: "door-close" }],
      [ev("campaign", { cityId: 0, cost: 1 }), { sound: "coins-out" }],
      [ev("scouted", { tile: tileAt(12), revealed: 3 }), { sound: "bubble-pop" }],
      [ev("raised", { percent: 20, valuation: 1, amount: 1 }), { sound: "raise-ok", options: { intensity: 20 / 30 } }],
      [ev("listed", { valuation: 1, amount: 1 }), { sound: "cash-in" }],
      [ev("poachWon", { targetId: 3, chance: 0.5, cost: 1 }), { sound: "positive-small" }],
      [ev("poachLost", { targetId: 3, chance: 0.5, cost: 1 }), { sound: "negative-small" }],
      [ev("buyoutWon", { targetId: 3, price: 1, chance: 0.5 }), { sound: "pitch-ok" }],
      [ev("buyoutLost", { targetId: 3, price: 1, chance: 0.5 }), { sound: "pitch-fail" }],
    ];
    for (const [event, cue] of cases) expect(cuesOf([event]), event.kind).toEqual([cue]);
  });

  it("a raise's coins follow its size, never past the recipe's range", () => {
    const intensity = (percent: number) => cuesOf([ev("raised", { percent })])[0]?.options?.intensity;
    expect([intensity(10), intensity(30), intensity(90)]).toEqual([10 / 30, 1, 1]);
  });

  it("a walk is one set of footsteps, a step for each move it cost (one to six), panned from the screen", () => {
    const walk = (moves: number) => ev("unitMoved", { unit: 1, from: tileAt(6), to: tileAt(8), moves });
    const pan = (tile: number): number | null => (tile === tileAt(6) ? -0.3 : 0.2);
    expect(cuesOf([walk(2)], pan)).toEqual([{ sound: "footsteps", options: { steps: 2, approach: 0, pan: -0.3, panTo: 0.2 } }]);
    expect(cuesOf([walk(0)], pan)[0]?.options?.steps).toBe(1);
    expect(cuesOf([walk(9)], pan)[0]?.options?.steps).toBe(6);
    // No world, or a tile it does not draw: no pan, and the footsteps are still the walk's.
    expect(cuesOf([walk(3)])).toEqual([{ sound: "footsteps", options: { steps: 3, approach: 0 } }]);
    expect(cuesOf([walk(3)], () => null)).toEqual([{ sound: "footsteps", options: { steps: 3, approach: 0 } }]);
    expect(cuesOf([walk(3)], (tile) => (tile === tileAt(6) ? 0.1 : null))).toEqual([{ sound: "footsteps", options: { steps: 3, approach: 0 } }]);
  });

  it("an order's several events sound in the order the rules wrote them", () => {
    const events = [ev("officeOpened", { cityId: 3 }), ev("campaign", { cityId: 3 })];
    expect(cuesOf(events).map((cue) => cue.sound)).toEqual(["door-open", "coins-out"]);
  });

  it("the plan's settings and the end of the move make no sound of their own", () => {
    expect(cuesOf([ev("settings"), ev("turnEnded"), ev("somethingNew")])).toEqual([]);
  });

  it("only what the diff added is heard: nothing twice", () => {
    const before = withOwn(board(), [ev("officeOpened", { cityId: 3 })]);
    expect(orderCues(slice(before), slice(before))).toEqual([]);
    expect(orderCues(slice(before), slice(withOwn(before, [ev("campaign", { cityId: 3 })]))).map((cue) => cue.sound)).toEqual(["coins-out"]);
  });

  it("nothing across a career, a year, a phase, or a book that is no longer than it was", () => {
    const before = board();
    const after = withOwn(before, [ev("officeOpened", { cityId: 3 })]);
    expect(orderCues(slice(before), slice(after, { career: 2 }))).toEqual([]);
    expect(orderCues(slice(before), slice(after, { phase: "rivals" }))).toEqual([]);
    expect(orderCues(slice(before, { phase: "rivals" }), slice(after))).toEqual([]);
    expect(orderCues(slice(after), slice({ ...before, turn: before.turn + 1 }))).toEqual([]);
    expect(orderCues(slice(after), slice(before))).toEqual([]);
    expect(orderCues(slice(null), slice(after))).toEqual([]);
    expect(orderCues(slice(before), slice(null))).toEqual([]);
    // The year turned over with events in the new book: another year's, not this order's.
    expect(orderCues(slice(before), slice({ ...after, turn: before.turn + 1 }))).toEqual([]);
  });
});

/** A rival's move as the store keeps it: the lines and the cues read only its events and the player's fog in its state. */
const beatOf = (state: MapCareerState, id: number, events: readonly MapEvent[]): RivalBeat => ({ companyId: id as CompanyId, actions: [], events, state });

/** The board with city 3's tile seen by the player but no longer in its view. */
const city3OutOfView = (): MapCareerState => {
  const state = board();
  const fog = (state.map.fog[0] as Uint8Array).slice();
  fog[tileAt(9)] = 1;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

const quiet = (cue: MapCue): MapCue => ({ ...cue, options: { ...cue.options, gain: RIVAL_GAIN } });
const hired = (id: number, cityId: number) => ev("unitHired", { unit: 1, unitKind: "devTeam", cityId, cost: 1 }, id);
const moved = (id: number, from: number, to: number, moves = 1) => ev("unitMoved", { unit: 1, from, to, moves }, id);

describe("what the player hears of a rival's move", () => {
  it("each public fact has its sound, quieter than the player's own", () => {
    const cases: readonly [MapEvent, MapCue][] = [
      [ev("buyoutWon", { targetId: 2, price: 1, chance: 0.5 }, 1), { sound: "pitch-ok" }],
      [ev("buyoutLost", { targetId: 2, price: 1, chance: 0.5 }, 1), { sound: "pitch-fail" }],
      [ev("listed", { valuation: 1, amount: 1 }, 1), { sound: "crowd-cheer" }],
      [ev("raised", { percent: 30, valuation: 1, amount: 1 }, 1), { sound: "raise-ok", options: { intensity: 1 } }],
      [ev("poachWon", { targetId: 0, chance: 0.5, cost: 1 }, 1), { sound: "departure" }],
      [ev("poachLost", { targetId: 0, chance: 0.5, cost: 1 }, 1), { sound: "neutral" }],
      [ev("officeOpened", { cityId: 3, cost: 1 }, 1), { sound: "door-open" }],
      [ev("officeClosed", { cityId: 3 }, 1), { sound: "door-close" }],
      [ev("campaign", { cityId: 0, cost: 1 }, 1), { sound: "phone-ring" }],
      [hired(1, 3), { sound: "hire-arrival" }],
      [moved(1, tileAt(8), tileAt(9), 2), { sound: "footsteps", options: { steps: 2, approach: 0 } }],
    ];
    for (const [event, cue] of cases) {
      expect(beatCue(beatOf(board(), 1, [event])), event.kind).toEqual(quiet(cue));
    }
    expect(RIVAL_GAIN).toBeLessThan(1);
  });

  // The cue is as blind as the line: made of the same told events.
  it("a rival's move out of view plays nothing", () => {
    const state = city3OutOfView();
    const hidden: readonly [string, MapCareerState, MapEvent][] = [
      ["a hire in a city out of view", state, hired(3, 3)],
      ["a hire in a city never seen", board(), hired(3, 2)],
      ["an office in a city never seen", board(), ev("officeOpened", { cityId: 1, cost: 1 }, 1)],
      ["an office closed in a city never seen", board(), ev("officeClosed", { cityId: 1 }, 1)],
      ["a campaign in a city never seen", board(), ev("campaign", { cityId: 2, cost: 1 }, 1)],
      ["a scout", board(), ev("scouted", { tile: tileAt(5), revealed: 3 }, 1)],
      ["a disband", board(), ev("unitDisbanded", { unit: 1, tile: tileAt(9) }, 3)],
      ["a poach between rivals", board(), ev("poachWon", { targetId: 2, chance: 0.5, cost: 1 }, 1)],
      ["a failed poach between rivals", board(), ev("poachLost", { targetId: 2, chance: 0.5, cost: 1 }, 1)],
      ["a walk that ends out of view", board(), moved(1, tileAt(19), tileAt(20))],
      ["a walk onto a city seen but out of view", state, moved(1, tileAt(8), tileAt(9))],
      ["the plan's settings and the end of the move", board(), ev("settings", {}, 1)],
    ];
    for (const [what, at, event] of hidden) {
      const beat = beatOf(at, event.companyId, [event]);
      expect(beatCue(beat), what).toBeNull();
      expect(toldEvents(beat), what).toEqual([]);
    }
    // Nothing at all, and a company that gave no orders: silent.
    expect(beatCue(beatOf(board(), 1, []))).toBeNull();
  });

  it("a walk that began out of view, though its line is told, makes no footsteps: they would tell where it came from", () => {
    // Column 11 is not in the player's view, and column 8 is.
    const beat = beatOf(board(), 1, [moved(1, tileAt(11), tileAt(8))]);
    expect(beatLines(beat)).toEqual(["Zipp moved a dev team into your view."]);
    expect(beatCue(beat)).toBeNull();
    // And onto a tile of a walk begun in view and ended in view, the footsteps are heard.
    expect(beatCue(beatOf(board(), 1, [moved(1, tileAt(8), tileAt(9))]))?.sound).toBe("footsteps");
    // A walk that began in view and ended out of it is not told, so not heard.
    expect(beatCue(beatOf(board(), 1, [moved(1, tileAt(9), tileAt(10))]))).toBeNull();
  });

  it("a beat plays one cue, the most important of what is told", () => {
    const told = (events: readonly MapEvent[]): SoundName | undefined => beatCue(beatOf(board(), 3, events))?.sound;
    const bid = ev("buyoutLost", { targetId: 2, price: 1 }, 3);
    const listed = ev("listed", { valuation: 1, amount: 1 }, 3);
    const raised = ev("raised", { percent: 10, valuation: 1, amount: 1 }, 3);
    const poach = ev("poachWon", { targetId: 0, chance: 0.5, cost: 1 }, 3);
    const office = ev("officeOpened", { cityId: 3, cost: 1 }, 3);
    const hire = hired(3, 3);
    const walk = moved(3, tileAt(8), tileAt(9));
    const campaign = ev("campaign", { cityId: 0, cost: 1 }, 3);
    // Each beats everything after it, whatever order the rules wrote them in.
    const order = [bid, listed, raised, poach, office, hire, walk, campaign];
    for (let i = 0; i < order.length; i++) {
      const rest = order.slice(i);
      const expected = beatCue(beatOf(board(), 3, [rest[0] as MapEvent]))?.sound;
      expect(expected, `${rest[0]?.kind} alone`).toBeDefined();
      expect(told([...rest].reverse()), `from ${rest[0]?.kind}`).toBe(expected);
    }
    expect(told([campaign, hire, office])).toBe("door-open");
    expect(told([campaign, bid, listed])).toBe("pitch-fail");
  });

  it("the lines and the cues agree on what is told: no cue where the line says no move could be seen", () => {
    const beats: RivalBeat[] = [
      beatOf(board(), 1, [ev("raised", { percent: 20, valuation: 1, amount: 1 }, 1)]),
      beatOf(board(), 1, [ev("officeOpened", { cityId: 1, cost: 1 }, 1)]),
      beatOf(board(), 1, [ev("officeOpened", { cityId: 3, cost: 1 }, 1)]),
      beatOf(board(), 1, [ev("scouted", { tile: tileAt(5), revealed: 1 }, 1)]),
      beatOf(board(), 3, [hired(3, 2)]),
      beatOf(board(), 3, [hired(3, 3)]),
      beatOf(city3OutOfView(), 3, [hired(3, 3)]),
      beatOf(board(), 1, [moved(1, tileAt(11), tileAt(8))]),
      beatOf(board(), 1, [moved(1, tileAt(8), tileAt(9))]),
      beatOf(board(), 3, [ev("poachWon", { targetId: 2, chance: 0.5, cost: 1 }, 3), ev("poachLost", { targetId: 0, chance: 0.5, cost: 1 }, 3)]),
      beatOf(board(), 2, [ev("unitDisbanded", { unit: 1, tile: tileAt(9) }, 2), ev("campaign", { cityId: 2, cost: 1 }, 2)]),
      beatOf(board(), 2, []),
    ];
    for (const beat of beats) {
      const told = toldEvents(beat);
      // The lines are the told events', or the one line that says there was nothing to tell.
      const lines = beatLines(beat);
      expect(lines, JSON.stringify(beat.events)).toEqual(told.length > 0 ? told.map((each) => each.line) : [expect.stringMatching(/made no move you could see|has agreed to be bought/)]);
      // A cue is made of told events only.
      const cue = beatCue(beat);
      if (told.length === 0) expect(cue, JSON.stringify(beat.events)).toBeNull();
    }
  });
});

describe("a jump of several moves", () => {
  const campaign = beatOf(board(), 1, [ev("campaign", { cityId: 0, cost: 1 }, 1)]);
  const buyout = beatOf(board(), 3, [ev("buyoutWon", { targetId: 2, price: 1, chance: 1 }, 3)]);
  const nothing = beatOf(board(), 2, []);
  const first = beatOf(board(), 1, [ev("raised", { percent: 10, valuation: 1, amount: 1 }, 1)]);
  const second = beatOf(board(), 2, [ev("raised", { percent: 30, valuation: 1, amount: 1 }, 2)]);

  it("is one cue, the strongest of the moves newly on show", () => {
    expect(shownCue([campaign, buyout, nothing], 0, 3)?.sound).toBe("pitch-ok");
    expect(shownCue([campaign, buyout, nothing], 0, 1)?.sound).toBe("phone-ring");
    expect(shownCue([campaign, buyout, nothing], 1, 3)?.sound).toBe("pitch-ok");
    expect(shownCue([campaign, buyout, nothing], 2, 3)).toBeNull();
  });

  it("only counts the moves not yet shown", () => {
    expect(shownCue([buyout, campaign], 1, 2)?.sound).toBe("phone-ring");
    expect(shownCue([buyout, campaign], 2, 2)).toBeNull();
    expect(shownCue([buyout, campaign], 2, 1)).toBeNull();
    expect(shownCue([buyout, campaign], 0, 9)?.sound).toBe("pitch-ok");
  });

  it("takes the first of two as strong", () => {
    expect(shownCue([first, second], 0, 2)).toEqual(beatCue(first));
  });
});

type Close = Pick<MapGame, "career" | "phase" | "state" | "lastLog" | "milestones" | "over">;
const LOG = {} as MapYearLog;
const NEXT_LOG = {} as MapYearLog;
const closing = (turns: readonly [number, number], added: readonly Milestone[], patch: Partial<Close> = {}): readonly [Close, Close] => {
  const record: CareerRecord = [{ kind: "launch", turn: 1 }];
  const at = (turn: number): MapCareerState => ({ ...board(), turn });
  return [
    { career: 1, phase: "rivals", state: at(turns[0]), lastLog: LOG, milestones: record, over: false },
    { career: 1, phase: "planning", state: at(turns[1]), lastLog: NEXT_LOG, milestones: [...record, ...added], over: false, ...patch },
  ];
};
const bought = (buyer: string | undefined): Milestone => ({ kind: "rivalOut", turn: 7, seat: 2, name: "Oakline", founded: 1, reason: "acquired", ...(buyer === undefined ? {} : { buyer }) });

describe("the year's close", () => {
  it("is the Classic career's sound for the year, once the report is up to play it", () => {
    // 1996 to 1997: no new era, no shift newly announced.
    expect(yearCue(...closing([7, 8], [{ kind: "launch", turn: 7 }]), MAP_CAREER)).toEqual({ sound: "launch-ok" });
    expect(yearCue(...closing([7, 8], [{ kind: "listed", turn: 7, amount: 1 }, { kind: "launch", turn: 7 }]), MAP_CAREER)).toEqual({ sound: "crowd-cheer" });
    expect(yearCue(...closing([7, 8], []), MAP_CAREER)).toBeNull();
    // A new era is a year's sound too.
    expect(yearCue(...closing([5, 6], []), MAP_CAREER)).toEqual({ sound: "phase-change" });
  });

  it("a rival the player bought is the buyer's sound; one taken by another is the Classic career's", () => {
    expect(yearCue(...closing([7, 8], [bought("you")]), MAP_CAREER)).toEqual({ sound: "asset-acquired" });
    expect(yearCue(...closing([7, 8], [bought("Nimbus")]), MAP_CAREER)).toEqual({ sound: "power-down" });
    expect(yearCue(...closing([7, 8], [bought(undefined)]), MAP_CAREER)).toEqual({ sound: "power-down" });
    // A bought rival does not outrank what the year earned above it.
    expect(yearCue(...closing([7, 8], [bought("you"), { kind: "listed", turn: 7, amount: 1 }]), MAP_CAREER)).toEqual({ sound: "crowd-cheer" });
    // Another rival's exit beside the player's purchase: the purchase.
    expect(yearCue(...closing([7, 8], [bought("Nimbus"), bought("you")]), MAP_CAREER)).toEqual({ sound: "asset-acquired" });
  });

  it("is silent for a career that is over, and for anything but the rivals' moves ending", () => {
    const [before, after] = closing([7, 8], [{ kind: "listed", turn: 7, amount: 1 }]);
    expect(yearCue(before, { ...after, over: true }, MAP_CAREER)).toBeNull();
    // The report opened again, or a career begun: no year closed.
    expect(yearCue(before, { ...after, lastLog: LOG }, MAP_CAREER)).toBeNull();
    expect(yearCue({ ...before, phase: "planning" }, after, MAP_CAREER)).toBeNull();
    expect(yearCue(before, { ...after, career: 2 }, MAP_CAREER)).toBeNull();
    expect(yearCue(before, { ...after, lastLog: null }, MAP_CAREER)).toBeNull();
    expect(yearCue({ ...before, state: null }, after, MAP_CAREER)).toBeNull();
    expect(yearCue(before, { ...after, state: null }, MAP_CAREER)).toBeNull();
    expect(yearCue(before, after, MAP_CAREER)).toEqual({ sound: "crowd-cheer" });
  });
});

describe("the ending", () => {
  const out = (reason: "bankrupt" | "fired") => withMapCompany(board(), 0, { out: { turn: 5, reason, users: 0, headcount: 0 } });

  it("is the Classic career's ending sound, by how the career ended", () => {
    expect(endCue(out("bankrupt"), [], MAP_TEST)).toEqual({ sound: "gameover-bankruptcy" });
    expect(endCue(out("fired"), [], MAP_TEST)).toEqual({ sound: "gameover-founder-removal" });
    const won = { ...board(), outcome: { kind: "turnLimit", turn: 48, winnerId: 0 } } as unknown as MapCareerState;
    const lost = { ...board(), outcome: { kind: "turnLimit", turn: 48, winnerId: 1 } } as unknown as MapCareerState;
    expect(endCue(won, [], MAP_TEST)).toEqual({ sound: "gameover-ipo" });
    expect(endCue(lost, [], MAP_TEST)).toEqual({ sound: "gameover-zombie-saas" });
  });

  it("is none while the career goes on", () => {
    expect(endCue(board(), [], MAP_TEST)).toBeNull();
    expect(endCue(null, [], MAP_TEST)).toBeNull();
  });
});

describe("where footsteps sound in the stereo field", () => {
  const handle = (at: (tile: number) => ScreenPoint | null): Pick<MapWorldHandle, "project"> => ({
    project: (target) => (target.kind === "tile" ? at(target.tile) : null),
  });

  it("is the map's own spread, the office world's", () => {
    expect(PAN_SPREAD).toBe(SOUND_PAN_SPREAD);
  });

  it("is the tile's place across the canvas, kept moderate", () => {
    const pan = mapPan(() => handle((tile) => ({ x: tile, y: 10 })), () => 800);
    expect(pan(0)).toBeCloseTo(-PAN_SPREAD, 9);
    expect(pan(400)).toBeCloseTo(0, 9);
    expect(pan(800)).toBeCloseTo(PAN_SPREAD, 9);
    expect(pan(200)).toBeCloseTo(-0.5 * PAN_SPREAD, 9);
    // Off the canvas: at its edge, not further.
    expect(pan(-300)).toBeCloseTo(-PAN_SPREAD, 9);
    expect(pan(5000)).toBeCloseTo(PAN_SPREAD, 9);
  });

  it("is none with no world, no width, or a tile the world does not draw", () => {
    expect(mapPan(() => null, () => 800)(3)).toBeNull();
    expect(mapPan(() => handle(() => ({ x: 1, y: 1 })), () => 0)(3)).toBeNull();
    expect(mapPan(() => handle(() => null), () => 800)(3)).toBeNull();
    expect(mapPan(() => handle(() => ({ x: Number.NaN, y: 1 })), () => 800)(3)).toBeNull();
  });

  it("never throws for a world that does", () => {
    const pan = mapPan(
      () => {
        throw new Error("disposed");
      },
      () => 800,
    );
    expect(pan(3)).toBeNull();
  });
});
