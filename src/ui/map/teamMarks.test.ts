import { describe, expect, it } from "vitest";
import type { MapCareerState } from "../../map";
import { boardTile, teamBoard, withTeams } from "../../map/testKit";
import type { TeamSpec } from "../../map/testKit";
import { mapSceneFor } from "../../scene/mapScene";
import { colourOf } from "../../world/market/MarketSystem";
import { PLAYER_COLOUR } from "../../world/map/mapLook";
import { TILE_TOP, UNIT_SLOTS, UNIT_WIDTH, mapLayout, tileCentre } from "../../world/map/mapLayout";
import { handScene } from "../../world/map/testKit";
import type { MapScene } from "../../world/types/map";
import {
  MARK_DROP,
  MARK_GAP,
  OWN_MARK,
  RIVAL_MARK,
  contrastOf,
  placeTeamMarks,
  teamAnchors,
  teamColour,
  teamMarks,
  type PlacedTeamMark,
  type TeamMark,
  type TeamName,
} from "./teamMarks";

const INCUMBENT = 3;
const HQ = boardTile(6);
const CELL = { width: 800, height: 600 };

const name = (number: number, tile: number): TeamName => ({ number, name: `Dev team ${number}`, tile });
const board = (teams: readonly TeamSpec[]): MapCareerState => withTeams(teamBoard(), teams);
const sceneOf = (state: MapCareerState): MapScene => mapSceneFor({ state, seed: 7 });
/** The player's teams as the Orders panel names them: by number. */
const namesOf = (state: MapCareerState): TeamName[] => state.map.units.filter((unit) => unit.companyId === 0).map((unit) => name(unit.number, unit.tile));
const marksOf = (state: MapCareerState): TeamMark[] => teamMarks(sceneOf(state), namesOf(state));

const overlaps = (a: PlacedTeamMark, b: PlacedTeamMark): boolean =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

describe("the marks over the dev teams", () => {
  it("a mark for each van the scene draws, in the scene's order: yours with its number and name, a rival's with its company's", () => {
    const state = board([
      { companyId: 0, number: 1, tile: HQ },
      { companyId: 0, number: 2, tile: boardTile(5) },
      { companyId: INCUMBENT, number: 1, tile: boardTile(9) },
    ]);
    const scene = sceneOf(state);
    const marks = teamMarks(scene, namesOf(state));
    expect(marks.map(({ key, seat, tile, slot, own, text, title }) => ({ key, seat, tile, slot, own, text, title }))).toEqual([
      { key: `team:${boardTile(5)}:0`, seat: 0, tile: boardTile(5), slot: 0, own: true, text: "2", title: "Dev team 2" },
      { key: `team:${HQ}:0`, seat: 0, tile: HQ, slot: 0, own: true, text: "1", title: "Dev team 1" },
      { key: `team:${boardTile(9)}:0`, seat: INCUMBENT, tile: boardTile(9), slot: 0, own: false, text: "", title: `${scene.companies[INCUMBENT].name}'s dev team` },
    ]);
    // One for each van, and no other.
    expect(marks.map(({ seat, tile, slot }) => ({ seat, tile, slot }))).toEqual(scene.units);
  });

  it("no scene, or no team in it: no mark", () => {
    expect(teamMarks(null, [name(1, HQ)])).toEqual([]);
    // The names alone make no mark: a mark is a van of the scene.
    expect(teamMarks(sceneOf(board([])), [name(1, HQ)])).toEqual([]);
  });

  it("a rival's team out of view has no mark, and one step on, in view, it has one", () => {
    const hidden = board([
      { companyId: 0, number: 1, tile: HQ },
      // On a tile the player has only seen, on one it has never looked at, and another rival's beside that.
      { companyId: INCUMBENT, number: 1, tile: boardTile(10) },
      { companyId: INCUMBENT, number: 2, tile: boardTile(20) },
      { companyId: 1, number: 1, tile: boardTile(21) },
    ]);
    const fog = hidden.map.fog[0] as Uint8Array;
    expect([boardTile(10), boardTile(20), boardTile(21)].map((tile) => fog[tile])).toEqual([1, 0, 0]);
    expect(marksOf(hidden).map((mark) => mark.title)).toEqual(["Dev team 1"]);
    // The marks are those of the same map with no rival's team at all: nothing of a hidden team reaches the page.
    expect(marksOf(hidden)).toEqual(marksOf(board([{ companyId: 0, number: 1, tile: HQ }])));
    const shown = board([
      { companyId: 0, number: 1, tile: HQ },
      { companyId: INCUMBENT, number: 1, tile: boardTile(9) },
    ]);
    expect(marksOf(shown).map((mark) => mark.tile)).toEqual([HQ, boardTile(9)]);
  });

  it("on a shared tile each of your teams keeps its own number, by slot; a team past the last slot has no mark", () => {
    const crowd = boardTile(7);
    const state = board([
      { companyId: 0, number: 3, tile: crowd },
      { companyId: 0, number: 1, tile: crowd },
      { companyId: 1, number: 1, tile: crowd },
      { companyId: INCUMBENT, number: 1, tile: crowd },
      { companyId: INCUMBENT, number: 2, tile: crowd },
      { companyId: 0, number: 2, tile: HQ },
    ]);
    const marks = marksOf(state);
    expect(marks.map(({ tile, slot, text }) => [tile, slot, text])).toEqual([
      [HQ, 0, "2"],
      [crowd, 0, "1"],
      [crowd, 1, "3"],
      [crowd, 2, ""],
      [crowd, 3, ""],
    ]);
    expect(marks).toHaveLength(UNIT_SLOTS.length + 1);
    // A scene's mark with no place on its tile (the scene builder makes none) has no van, and no mark.
    const hand = handScene({ width: 9, height: 9, units: [{ seat: 0, tile: 40 }] });
    const odd: MapScene = { ...hand, units: [...hand.units, { seat: 1, tile: 40, slot: UNIT_SLOTS.length }] };
    expect(teamMarks(odd, [name(1, 40)]).map((mark) => mark.key)).toEqual(["team:40:0"]);
  });

  it("a team of yours the names do not hold is still marked, without a number", () => {
    const scene = handScene({ width: 9, height: 9, units: [{ seat: 0, tile: 40 }, { seat: 0, tile: 40 }] });
    const marks = teamMarks(scene, [name(4, 40)]);
    expect(marks.map(({ text, title }) => [text, title])).toEqual([
      ["4", "Dev team 4"],
      ["", "Your dev team"],
    ]);
  });

  it("a mark is in its company's colour, the one its vans and banners are drawn in", () => {
    for (let seat = 0; seat < 8; seat++) {
      for (const state of ["player", "rival", "out"] as const) {
        expect(teamColour({ seat, state }), `seat ${seat}, ${state}`).toBe(colourOf({ seat, state }, PLAYER_COLOUR));
      }
    }
    const scene = handScene({ width: 9, height: 9, units: [0, 1, 2, 3].map((seat) => ({ seat, tile: 40 })) });
    const fills = teamMarks(scene, [name(1, 40)]).map((mark) => mark.fill);
    expect(fills).toEqual(scene.companies.map((company) => `#${colourOf(company, PLAYER_COLOUR).toString(16).padStart(6, "0")}`));
    expect(new Set(fills).size).toBe(4);
  });

  it("the text on a mark stands out from its colour: 4.5 to 1 at least, dark or light", () => {
    expect(contrastOf("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastOf("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastOf("#777777", "#777777")).toBe(1);
    const scene = handScene({ width: 9, height: 9, units: [0, 1, 2, 3].map((seat) => ({ seat, tile: 40 })) });
    for (const mark of teamMarks(scene, [name(1, 40)])) {
      expect(contrastOf(mark.ink, mark.fill), mark.title).toBeGreaterThanOrEqual(4.5);
    }
    // Every colour a company can have, the fifth seat's and later ones' too.
    for (let seat = 0; seat < 8; seat++) {
      const [mark] = teamMarks({ ...scene, units: [{ seat: 0, tile: 40, slot: 0 }], companies: [{ seat, name: "Any", state: seat === 0 ? "player" : "rival" }] }, []);
      expect(contrastOf(mark.ink, mark.fill), `seat ${seat}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("each mark's anchor is the foot of its van: its tile's centre moved by its slot, then half the van's width toward the camera", () => {
    const scene = handScene({ width: 9, height: 9, units: [{ seat: 0, tile: 12 }, { seat: 1, tile: 40 }, { seat: 2, tile: 40 }] });
    const layout = mapLayout(9, 9);
    const anchors = teamAnchors(scene);
    expect(anchors).toHaveLength(3);
    // The camera looks from (+x, +z): toward it on the ground is (√½, √½).
    const near = (UNIT_WIDTH / 2) * Math.SQRT1_2;
    scene.units.forEach((mark, index) => {
      const c = tileCentre(layout, mark.tile);
      const slot = UNIT_SLOTS[mark.slot];
      expect(anchors[index].x).toBeCloseTo(c.x + slot.x + near, 12);
      expect(anchors[index].y).toBe(TILE_TOP);
      expect(anchors[index].z).toBeCloseTo(c.z + slot.z + near, 12);
    });
    // In the marks' order, one each.
    expect(teamAnchors({ ...scene, units: [...scene.units, { seat: 3, tile: 40, slot: 9 }] })).toHaveLength(3);
    expect(teamAnchors(null)).toEqual([]);
  });
});

describe("placing the marks on the canvas", () => {
  const scene = handScene({ width: 9, height: 9, units: [{ seat: 0, tile: 12 }, { seat: 1, tile: 30 }] });
  const marks = teamMarks(scene, [name(1, 12)]);

  it("a mark hangs under its point, clear of it: yours larger, a rival's smaller", () => {
    const placed = placeTeamMarks({ marks, points: [{ x: 300, y: 200 }, { x: 500, y: 400 }], cell: CELL });
    expect(placed.map(({ key, left, top, width, height }) => ({ key, left, top, width, height }))).toEqual([
      { key: "team:12:0", left: 300 - OWN_MARK.width / 2, top: 200 + MARK_DROP, width: OWN_MARK.width, height: OWN_MARK.height },
      { key: "team:30:0", left: 500 - RIVAL_MARK.width / 2, top: 400 + MARK_DROP, width: RIVAL_MARK.width, height: RIVAL_MARK.height },
    ]);
    expect(RIVAL_MARK.width).toBeLessThan(OWN_MARK.width);
    expect(RIVAL_MARK.height).toBeLessThan(OWN_MARK.height);
    expect(MARK_DROP).toBeGreaterThan(0);
    // What a mark shows is carried through.
    expect(placed.map(({ text, title, fill }) => [text, title, fill])).toEqual(marks.map(({ text, title, fill }) => [text, title, fill]));
  });

  it("a longer number makes a wider mark", () => {
    const [wide] = placeTeamMarks({ marks: teamMarks(scene, [name(12, 12)]).slice(0, 1), points: [{ x: 300, y: 200 }], cell: CELL });
    expect(wide.text).toBe("12");
    expect(wide.width).toBeGreaterThan(OWN_MARK.width);
    expect(wide.left + wide.width / 2).toBe(300);
  });

  it("a mark whose point is off the canvas, or not known, is not shown", () => {
    const shown = (point: { x: number; y: number } | null): number => placeTeamMarks({ marks: marks.slice(0, 1), points: [point], cell: CELL }).length;
    expect(shown({ x: 0, y: 0 })).toBe(1);
    expect(shown({ x: 800, y: 600 })).toBe(1);
    expect(shown({ x: -1, y: 300 })).toBe(0);
    expect(shown({ x: 801, y: 300 })).toBe(0);
    expect(shown({ x: 400, y: -1 })).toBe(0);
    expect(shown({ x: 400, y: 601 })).toBe(0);
    expect(shown(null)).toBe(0);
    // Fewer points than marks: the marks with none are not shown.
    expect(placeTeamMarks({ marks, points: [{ x: 300, y: 200 }], cell: CELL }).map((mark) => mark.key)).toEqual(["team:12:0"]);
    // Before the canvas has a size nothing is.
    expect(placeTeamMarks({ marks, points: [{ x: 0, y: 0 }, { x: 0, y: 0 }], cell: { width: 0, height: 0 } })).toEqual([]);
  });

  it("a mark near the canvas's edge is kept whole inside it", () => {
    const [low] = placeTeamMarks({ marks: marks.slice(0, 1), points: [{ x: 2, y: 598 }], cell: CELL });
    expect(low.left).toBe(0);
    expect(low.top + low.height).toBe(600);
    const [right] = placeTeamMarks({ marks: marks.slice(0, 1), points: [{ x: 799, y: 300 }], cell: CELL });
    expect(right.left + right.width).toBe(800);
    // A row of them too.
    const pair = handScene({ width: 9, height: 9, units: [{ seat: 0, tile: 40 }, { seat: 0, tile: 40 }] });
    const row = placeTeamMarks({ marks: teamMarks(pair, [name(1, 40), name(2, 40)]), points: [{ x: 798, y: 597 }, { x: 796, y: 596 }], cell: CELL });
    expect(Math.max(...row.map((mark) => mark.left + mark.width))).toBe(800);
    expect(Math.max(...row.map((mark) => mark.top + mark.height))).toBe(600);
  });

  it("teams sharing a tile do not cover one another, on the whole map or from near", () => {
    const four = handScene({ width: 9, height: 9, units: [{ seat: 0, tile: 40 }, { seat: 0, tile: 40 }, { seat: 1, tile: 40 }, { seat: 3, tile: 40 }] });
    const shared = teamMarks(four, [name(1, 40), name(2, 40)]);
    // From far, the four vans are a pixel or two apart; from near, tens of pixels.
    for (const spread of [0, 0.5, 2, 6, 14, 40]) {
      const points = [
        { x: 400 + spread, y: 300 + spread / 2 },
        { x: 400 - spread, y: 300 + spread / 2 },
        { x: 400 + 2 * spread, y: 300 - spread / 2 },
        { x: 400 - 2 * spread, y: 300 - spread / 2 },
      ];
      const placed = placeTeamMarks({ marks: shared, points, cell: CELL });
      expect(placed, `spread ${spread}`).toHaveLength(4);
      for (const [index, a] of placed.entries()) {
        for (const b of placed.slice(index + 1)) expect(overlaps(a, b), `spread ${spread}: ${a.key} and ${b.key}`).toBe(false);
      }
      // Each stays by its tile: within the row's width of its own point.
      const row = 2 * OWN_MARK.width + 2 * RIVAL_MARK.width + 3 * MARK_GAP;
      for (const mark of placed) {
        const point = points[shared.findIndex((each) => each.key === mark.key)];
        expect(Math.abs(mark.left + mark.width / 2 - point.x), `spread ${spread}: ${mark.key}`).toBeLessThanOrEqual(row);
      }
    }
    // Far enough apart, each stands over its own van.
    const apart = placeTeamMarks({ marks: shared, points: [{ x: 300, y: 300 }, { x: 360, y: 300 }, { x: 420, y: 300 }, { x: 480, y: 300 }], cell: CELL });
    expect(apart.map((mark) => mark.left + mark.width / 2).sort((a, b) => a - b)).toEqual([300, 360, 420, 480]);
    // In a row, they keep their order across the screen: left to right as their vans stand.
    const row = placeTeamMarks({ marks: shared, points: [{ x: 402, y: 300 }, { x: 398, y: 300 }, { x: 404, y: 300 }, { x: 396, y: 300 }], cell: CELL });
    const byLeft = [...row].sort((a, b) => a.left - b.left).map((mark) => mark.slot);
    expect(byLeft).toEqual([3, 1, 0, 2]);
  });

  it("marks on different tiles are placed each for itself, the nearer the camera the later", () => {
    const two = handScene({ width: 9, height: 9, units: [{ seat: 0, tile: 40 }, { seat: 1, tile: 41 }] });
    const placed = placeTeamMarks({ marks: teamMarks(two, [name(1, 40)]), points: [{ x: 400, y: 320 }, { x: 404, y: 300 }], cell: CELL });
    // Lower on the canvas is nearer the camera: drawn last, so on top.
    expect(placed.map((mark) => mark.tile)).toEqual([41, 40]);
    expect(placed[1].left + placed[1].width / 2).toBe(400);
    expect(placed[0].left + placed[0].width / 2).toBe(404);
  });
});
