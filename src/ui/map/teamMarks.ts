/**
 * The marks on the dev teams' vans, as plain values: a small chip for each van the map draws, so a team can be found
 * on the whole map, where its van is a few pixels. Pure; a page draws them in HTML over the map (MapTeamMarks.tsx),
 * from where the map world draws each van's foot (MapWorldHandle.projectPoint).
 *
 * A mark hangs under its van: a city's name stands over its piece, and a team in a city would cover it from above.
 *
 * A mark is made from the scene and from nothing else: the scene holds the player's own teams and a rival's only on a
 * tile the player has in view (src/scene/mapScene.ts), so a team the fog hides has no mark. The player's marks take
 * their numbers and names from the panels' rows.
 */
import { FLAG_SIDE, TILE_TOP, UNIT_SLOTS, UNIT_WIDTH, mapLayout, tileCentre } from "../../world/map/mapLayout";
import type { Vec3Like } from "../../world/types/geometry";
import type { ScreenPoint } from "../../world/types/handle";
import type { MapCompany, MapScene, MapUnitMark } from "../../world/types/map";

/** One of the player's teams as the panels name it: a row of the Orders panel's "Dev teams" group is one. */
export interface TeamName {
  readonly number: number;
  /** "Dev team 1". */
  readonly name: string;
  /** The tile it stands on. */
  readonly tile: number;
}

export interface TeamMark {
  /** "team:417:0": its tile and its slot there, one for each van. */
  readonly key: string;
  /** Its company's seat; 0 is the player. */
  readonly seat: number;
  /** The tile a click on it selects. */
  readonly tile: number;
  readonly slot: number;
  /** The player's own. */
  readonly own: boolean;
  /** What it shows: the number of the player's team, "1"; nothing on a rival's. */
  readonly text: string;
  /** "Dev team 1", or "Zipp's dev team". */
  readonly title: string;
  /** Its company's colour, and the colour of the text on it: "#rrggbb". */
  readonly fill: string;
  readonly ink: string;
}

export interface PlacedTeamMark extends TeamMark {
  /** CSS pixels from the canvas's top-left corner, and the mark's exact size. */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The player's mark with a number of one digit, and a rival's, in CSS px. */
export const OWN_MARK = { width: 14, height: 14 } as const;
export const RIVAL_MARK = { width: 10, height: 10 } as const;
/** The marks' type: 10 px monospaced and bold, so a digit is 6 px wide. A longer number makes a wider mark. */
export const MARK_FONT_PX = 10;
const MARK_CHAR_PX = MARK_FONT_PX * 0.6;
/** From a van's foot down to the top of its mark. */
export const MARK_DROP = 4;
/** Between two marks of one tile set in a row: their outlines do not touch. */
export const MARK_GAP = 4;

/**
 * The companies' colours on the map: the player's, and the rivals' by seat. A copy of the world's choice (the map
 * draws a company's tint, banner and van with the market's colourOf against the map's PLAYER_COLOUR), kept here so
 * the screen does not load the 3D code for six numbers. A test holds the copy to the world's, seat by seat.
 */
const PLAYER_FILL = 0xe4574a;
const RIVAL_FILLS: readonly number[] = [0x4f8fdc, 0x4fa16b, 0x8b70d6, 0xf4c544, 0x36b3a6];

/** The colour the map draws a company in: its banner's, its vans' and its tint's. */
export const teamColour = (company: Pick<MapCompany, "seat" | "state">): number =>
  company.state === "player" || company.seat === 0 ? PLAYER_FILL : RIVAL_FILLS[(Math.max(1, company.seat) - 1) % RIVAL_FILLS.length];

/** The text on a mark: the page's ink on a light colour, its paper on a dark one. */
const INK = "#0d0f12";
const PAPER = "#f3f4f6";

const css = (colour: number): string => `#${colour.toString(16).padStart(6, "0")}`;

/** A "#rrggbb" colour's relative luminance, as WCAG 2 defines it. */
const luminance = (colour: string): number => {
  const value = Number.parseInt(colour.slice(1), 16);
  const [r, g, b] = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff].map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The contrast of two "#rrggbb" colours, 1 to 21, whichever way round. */
export const contrastOf = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** The vans the map draws: a mark past its tile's last place has no van, as in the map itself (HexMapSystem). */
const drawn = (scene: MapScene): MapUnitMark[] => scene.units.filter((unit) => UNIT_SLOTS[unit.slot] !== undefined);

/**
 * A mark for each van of the scene, in the scene's order (by tile, then slot). The player's teams on a tile take the
 * numbers of `own`'s teams on that tile, lowest first, as the scene orders them; one the names do not hold is still
 * marked, with no number.
 */
export const teamMarks = (scene: MapScene | null, own: readonly TeamName[]): TeamMark[] => {
  if (scene === null) return [];
  const byNumber = [...own].sort((a, b) => a.number - b.number);
  const taken = new Map<number, number>();
  return drawn(scene).map((unit): TeamMark => {
    const company = scene.companies[unit.seat];
    const mine = unit.seat === 0;
    let team: TeamName | undefined;
    if (mine) {
      const rank = taken.get(unit.tile) ?? 0;
      taken.set(unit.tile, rank + 1);
      team = byNumber.filter((each) => each.tile === unit.tile)[rank];
    }
    const fill = css(teamColour(company ?? { seat: unit.seat, state: mine ? "player" : "rival" }));
    return {
      key: `team:${unit.tile}:${unit.slot}`,
      seat: unit.seat,
      tile: unit.tile,
      slot: unit.slot,
      own: mine,
      text: team === undefined ? "" : String(team.number),
      title: mine ? (team?.name ?? "Your dev team") : `${company?.name ?? "A rival"}'s dev team`,
      fill,
      ink: contrastOf(INK, fill) >= contrastOf(PAPER, fill) ? INK : PAPER,
    };
  });
};

/**
 * The point each mark hangs from, in the marks' order: the foot of its van, the middle of the side it shows the
 * camera, on the ground, in world units. Toward the camera on the ground is FLAG_SIDE turned a quarter round.
 */
export const teamAnchors = (scene: MapScene | null): Vec3Like[] => {
  if (scene === null) return [];
  const layout = mapLayout(scene.width, scene.height);
  const near = { x: (-FLAG_SIDE.z * UNIT_WIDTH) / 2, z: (FLAG_SIDE.x * UNIT_WIDTH) / 2 };
  return drawn(scene).map((unit) => {
    const c = tileCentre(layout, unit.tile);
    const slot = UNIT_SLOTS[unit.slot];
    return { x: c.x + slot.x + near.x, y: TILE_TOP, z: c.z + slot.z + near.z };
  });
};

export interface TeamMarkInput {
  readonly marks: readonly TeamMark[];
  /** Where the world draws each mark's anchor, in the marks' order, in canvas CSS px; null where it cannot say. */
  readonly points: readonly (ScreenPoint | null)[];
  /** The canvas's CSS size. */
  readonly cell: { readonly width: number; readonly height: number };
}

const sizeOf = (mark: TeamMark): { readonly width: number; readonly height: number } =>
  mark.own ? { width: OWN_MARK.width + Math.max(0, mark.text.length - 1) * MARK_CHAR_PX, height: OWN_MARK.height } : RIVAL_MARK;

const clamp = (value: number, least: number, most: number): number => Math.min(Math.max(value, least), Math.max(least, most));

/** Two marks nearer than MARK_GAP, or one over the other. */
const crowd = (a: PlacedTeamMark, b: PlacedTeamMark): boolean =>
  a.left < b.left + b.width + MARK_GAP && b.left < a.left + a.width + MARK_GAP && a.top < b.top + b.height + MARK_GAP && b.top < a.top + a.height + MARK_GAP;

/**
 * Each mark centred under its point with its top MARK_DROP below it, kept whole inside the canvas; one whose point is
 * off the canvas is not shown. The marks of one tile that would crowd one another are set in a row instead, MARK_GAP
 * apart, in the order their vans stand across the screen, centred under them. Marks of different tiles are placed
 * each for itself. Given farthest first, so that the nearer the camera a mark is, the later it is drawn.
 */
export const placeTeamMarks = ({ marks, points, cell }: TeamMarkInput): PlacedTeamMark[] => {
  if (cell.width <= 0 || cell.height <= 0) return [];
  interface Seen {
    readonly mark: TeamMark;
    readonly at: ScreenPoint;
    readonly width: number;
    readonly height: number;
  }
  const byTile = new Map<number, Seen[]>();
  marks.forEach((mark, index) => {
    const at = points[index] ?? null;
    if (at === null || at.x < 0 || at.x > cell.width || at.y < 0 || at.y > cell.height) return;
    const seen = byTile.get(mark.tile) ?? [];
    seen.push({ mark, at, ...sizeOf(mark) });
    byTile.set(mark.tile, seen);
  });

  const placed: { readonly mark: PlacedTeamMark; readonly depth: number }[] = [];
  for (const seen of byTile.values()) {
    const alone = seen.map(
      ({ mark, at, width, height }): PlacedTeamMark => ({
        ...mark,
        left: clamp(at.x - width / 2, 0, cell.width - width),
        top: clamp(at.y + MARK_DROP, 0, cell.height - height),
        width,
        height,
      }),
    );
    const crowded = alone.some((a, index) => alone.slice(index + 1).some((b) => crowd(a, b)));
    if (!crowded) {
      alone.forEach((mark, index) => placed.push({ mark, depth: seen[index].at.y }));
      continue;
    }
    // A row: left to right as the vans stand, centred under them, its top under the lowest van.
    const across = [...seen].sort((a, b) => a.at.x - b.at.x || a.mark.slot - b.mark.slot);
    const row = across.reduce((sum, each) => sum + each.width, 0) + MARK_GAP * (across.length - 1);
    const middle = across.reduce((sum, each) => sum + each.at.x, 0) / across.length;
    const depth = Math.max(...across.map((each) => each.at.y));
    const tall = Math.max(...across.map((each) => each.height));
    let left = clamp(middle - row / 2, 0, cell.width - row);
    const top = clamp(depth + MARK_DROP, 0, cell.height - tall);
    for (const { mark, width, height } of across) {
      // A smaller mark is centred on the row's line, as the larger are.
      placed.push({ mark: { ...mark, left, top: top + (tall - height) / 2, width, height }, depth });
      left += width + MARK_GAP;
    }
  }
  return placed.sort((a, b) => a.depth - b.depth || a.mark.tile - b.mark.tile || a.mark.left - b.mark.left).map((each) => each.mark);
};
