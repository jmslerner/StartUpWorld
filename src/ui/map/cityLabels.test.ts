import { describe, expect, it } from "vitest";
import type { MapCity, MapScreenMarks } from "../../world/types/map";
import { LABEL_CHAR_PX, LABEL_LINE_PX, LABEL_PAD_X, LABEL_PAD_Y, type LabelRect } from "../marketLabels";
import { placeCityLabels, type CityLabelInput, type PlacedCityLabel } from "./cityLabels";

const city = (id: number, name: string): MapCity => ({ id, name, type: "consumerMetro", tile: id });

const CITIES: readonly MapCity[] = [city(0, "Ashford"), city(1, "Bramble"), city(2, "Coldwater"), city(3, "Dunmore")];
const CELL = { width: 800, height: 600 };
const HEIGHT = LABEL_LINE_PX + 2 * LABEL_PAD_Y;
const widthOf = (name: string): number => name.length * LABEL_CHAR_PX + 2 * LABEL_PAD_X;

const marks = (...at: Array<[number, number, number]>): MapScreenMarks => ({ cities: at.map(([id, x, y]) => ({ id, at: { x, y } })) });

const place = (patch: Partial<CityLabelInput>): PlacedCityLabel[] =>
  placeCityLabels({ cities: CITIES, marks: null, cell: CELL, avoid: [], ...patch });

const rectOf = (label: PlacedCityLabel): LabelRect => ({ left: label.left, top: label.top, right: label.left + label.width, bottom: label.top + label.height });
const overlaps = (a: LabelRect, b: LabelRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe("the labels over the map's cities", () => {
  it("a city with no mark has no label", () => {
    expect(place({ marks: null })).toEqual([]);
    const placed = place({ marks: marks([1, 300, 300]) });
    expect(placed.map((label) => label.cityId)).toEqual([1]);
    // A mark of a city the scene does not hold names nothing either.
    expect(place({ marks: marks([9, 300, 300]) })).toEqual([]);
  });

  it("a label is the city's name, centred over its mark", () => {
    const [label] = place({ marks: marks([2, 400, 250]) });
    const width = widthOf("Coldwater");
    expect(label).toEqual({ key: "city:2", cityId: 2, text: "Coldwater", left: 400 - width / 2, top: 250 - HEIGHT, width, height: HEIGHT });
    expect(HEIGHT).toBe(20);
  });

  it("labels nearer the camera are placed first, and one that would overlap is left out", () => {
    // Ashford and Bramble at the same point: the one lower on the canvas (nearer the camera) is placed.
    const nearer = place({ marks: marks([0, 300, 200], [1, 302, 208]) });
    expect(nearer.map((label) => label.cityId)).toEqual([1]);
    // At the same height the lower id goes first.
    const tied = place({ marks: marks([3, 300, 200], [0, 304, 200]) });
    expect(tied.map((label) => label.cityId)).toEqual([0]);
    // Apart, both are placed, nearest the camera first.
    const apart = place({ marks: marks([0, 100, 100], [1, 500, 400], [2, 300, 250]) });
    expect(apart.map((label) => label.cityId)).toEqual([1, 2, 0]);
    for (const a of apart) for (const b of apart) if (a !== b) expect(overlaps(rectOf(a), rectOf(b))).toBe(false);
  });

  it("no label leaves the cell or sits under what covers it", () => {
    // Too near an edge: left out rather than cut.
    const edges = place({ marks: marks([0, 5, 300], [1, 400, 10], [2, 798, 300], [3, 400, 600]) });
    expect(edges.map((label) => label.cityId)).toEqual([3]);
    for (const label of edges) {
      expect(label.left).toBeGreaterThanOrEqual(0);
      expect(label.top).toBeGreaterThanOrEqual(0);
      expect(label.left + label.width).toBeLessThanOrEqual(CELL.width);
      expect(label.top + label.height).toBeLessThanOrEqual(CELL.height);
    }
    // Under the button that opens the controls, or touching it: left out; a label a pixel clear of it stays.
    const button: LabelRect = { left: 8, top: 8, right: 120, bottom: 52 };
    const covered = place({ marks: marks([0, 60, 60], [1, 300, 300]), avoid: [button] });
    expect(covered.map((label) => label.cityId)).toEqual([1]);
    const touching = place({ marks: marks([0, 60, button.bottom + HEIGHT]), avoid: [button] });
    expect(touching.map((label) => label.cityId)).toEqual([]);
    const below = place({ marks: marks([0, 60, button.bottom + 1 + HEIGHT]), avoid: [button] });
    expect(below.map((label) => label.cityId)).toEqual([0]);
  });
});
