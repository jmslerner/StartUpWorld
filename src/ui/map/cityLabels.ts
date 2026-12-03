/**
 * The labels over the map's cities, as plain values: each city's name and where it stands on the canvas. Pure; a page
 * draws them in HTML over the map, from the screen points the map world reports (MapWorldHandle.mapMarks).
 *
 * A label is one line in the market labels' type (11 px monospaced, so its width follows its characters), centred on
 * its city's mark with its bottom on the mark. Labels nearer the camera (lower on the canvas) are placed first; one
 * that would leave the cell, touch what covers the canvas or overlap a label already placed is not shown.
 */
import type { MapCity, MapScreenMarks } from "../../world/types/map";
import { LABEL_CHAR_PX, LABEL_LINE_PX, LABEL_PAD_X, LABEL_PAD_Y, type LabelRect } from "../marketLabels";

export interface CityLabelInput {
  /** The cities of the map shown. */
  readonly cities: readonly MapCity[];
  /** Where the world draws each city's label point; null while no map is drawn. */
  readonly marks: MapScreenMarks | null;
  /** The canvas's CSS size. */
  readonly cell: { readonly width: number; readonly height: number };
  /** What covers the canvas, in the same pixels: a label never touches any of these. */
  readonly avoid: readonly LabelRect[];
}

export interface PlacedCityLabel {
  readonly key: string;
  readonly cityId: number;
  readonly text: string;
  /** CSS pixels from the canvas's top-left corner, and the label's exact size. */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const LABEL_HEIGHT = LABEL_LINE_PX + 2 * LABEL_PAD_Y;

const rectOf = (label: PlacedCityLabel): LabelRect => ({ left: label.left, top: label.top, right: label.left + label.width, bottom: label.top + label.height });

/** The two share any area. */
const overlaps = (a: LabelRect, b: LabelRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The two share any point, an edge included. */
const touches = (a: LabelRect, b: LabelRect): boolean => a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;

export const placeCityLabels = ({ cities, marks, cell, avoid }: CityLabelInput): PlacedCityLabel[] => {
  if (marks === null) return [];
  const markOf = new Map(marks.cities.map((mark) => [mark.id, mark.at]));
  const wanted = cities
    .flatMap((city) => {
      const at = markOf.get(city.id);
      return at === undefined ? [] : [{ city, at }];
    })
    // Nearest the camera first: lower on the canvas, then the lower id.
    .sort((a, b) => b.at.y - a.at.y || a.city.id - b.city.id);

  const placed: PlacedCityLabel[] = [];
  const taken: LabelRect[] = [];
  for (const { city, at } of wanted) {
    const width = city.name.length * LABEL_CHAR_PX + 2 * LABEL_PAD_X;
    const label: PlacedCityLabel = {
      key: `city:${city.id}`,
      cityId: city.id,
      text: city.name,
      left: at.x - width / 2,
      top: at.y - LABEL_HEIGHT,
      width,
      height: LABEL_HEIGHT,
    };
    const rect = rectOf(label);
    if (rect.left < 0 || rect.top < 0 || rect.right > cell.width || rect.bottom > cell.height) continue;
    if (avoid.some((other) => touches(rect, other)) || taken.some((other) => overlaps(rect, other))) continue;
    placed.push(label);
    taken.push(rect);
  }
  return placed;
};
