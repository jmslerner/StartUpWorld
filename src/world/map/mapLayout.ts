/**
 * Where the map's tiles stand: pure arithmetic, no three. The world keeps its own copy of the rules' odd-r hex maths
 * (src/map/hex.ts): pointy-top hexes, odd rows shifted right by half a hex, columns along world x and rows along
 * world z, so the fixed camera sees the map as a diamond. A test holds this copy to the rules', tile by tile.
 */
import { ISO_AZIMUTH, ISO_ELEVATION, type LayoutFrame } from "../office/framing";
import type { MapCityType, MapGround, MapScene, Vec2, Vec3Like } from "../types";

/** A hex, centre to corner. */
export const HEX_SIZE = 0.5;
/** The top of land and of unexplored tiles; the hills' base. */
export const TILE_TOP = 0.08;
export const WATER_TOP = 0.04;
/** A hills tile's mounds at their peak (drawn only: hills are picked at TILE_TOP). */
export const HILLS_TOP = 0.2;
/** A city piece's height above TILE_TOP. */
export const CITY_TOP: Readonly<Record<MapCityType, number>> = {
  consumerMetro: 0.9,
  financeHub: 0.8,
  powerTown: 0.65,
  universityTown: 0.55,
  techValley: 0.45,
  offshoreHub: 0.35,
};
/** A piece stays within this of its tile's centre. */
export const CITY_RADIUS = 0.26;
/** A branch's banner above TILE_TOP; an HQ's is HQ_SCALE times as large. */
export const BANNER_TOP = 0.42;
export const HQ_SCALE = 1.35;
/** A branch's flag at the top of its pole, flying sideways; an HQ's is HQ_SCALE times. */
export const FLAG_WIDTH = 0.16;
export const FLAG_HEIGHT = 0.1;
/** Screen right on the ground, (√½, −√½): where the flags on slots 0 and 2 fly; those on 1 and 3 fly the other way. */
export const FLAG_SIDE: Vec2 = { x: Math.cos(ISO_AZIMUTH), z: -Math.sin(ISO_AZIMUTH) };
/** Banner places round a city, as the camera sees them: right, left, front right, front left. 0.34 from the centre. */
export const OFFICE_SLOTS: readonly Vec2[] = [
  { x: 0.24, z: -0.24 },
  { x: -0.24, z: 0.24 },
  { x: 0.34, z: 0 },
  { x: 0, z: 0.34 },
];
/** A dev team's van above TILE_TOP, at most: low, so the ray under any pixel of it meets the ground on its own tile. */
export const UNIT_TOP = 0.14;
/**
 * A van's footprint at most, as it stands: this long across the screen, the way the flags fly (FLAG_SIDE), and this
 * wide toward the camera. It is the largest that has four clear places on a tile: the place on the left has room for
 * no more between the city's piece and the tile's edge.
 */
export const UNIT_LENGTH = 0.15;
export const UNIT_WIDTH = 0.076;
/** A van stays within this of its place: half its footprint's diagonal. */
export const UNIT_RADIUS = 0.0841;
/**
 * The vans' places on a tile, as the camera sees them: front right, front left, right, left. All in the half of the
 * tile toward the camera (x + z > 0), beside the banners' places: the two at the front side by side before the front
 * banners, the other two each between a front banner and a side one. A van's footprint at each is clear of the city's
 * piece, of every banner's foot and of the other vans. A van is drawn and never picked: under any pixel of one here,
 * the picker's ground point is on the van's own tile.
 */
export const UNIT_SLOTS: readonly Vec2[] = [
  { x: 0.328, z: 0.198 },
  { x: 0.158, z: 0.311 },
  { x: 0.331, z: -0.139 },
  { x: -0.127, z: 0.325 },
];
/** TILE_TOP plus the larger of the tallest city piece and an HQ's banner: the tallest thing on the map. */
export const MAP_TOP: number = TILE_TOP + Math.max(...Object.values(CITY_TOP), BANNER_TOP * HQ_SCALE);
/** The hover and selection rings: inside the hex (its inner radius is 0.433). */
export const RING_RADIUS = 0.36;
/** A city label's point above its piece. */
export const LABEL_LIFT = 0.12;
/** As the office's. */
export const MAP_PAN_MARGIN = 1.5;
export const MAP_FRAME_FILL = 0.85;
/**
 * The map's nearest zoom, as a multiple of the whole map's frame. The office's camera stops at 2.6 (ZOOM_MAX in
 * CameraRig.ts); the map's frame holds a career's 900 tiles, and a dev team's van in it is small: at 2.6, a speck
 * 7 px long. At 8 a van is drawn 23 px long in a 1280x800 window and 17 px in a 1024x768 one, and reads as a
 * vehicle in its company's colour, with some seven tiles across the canvas.
 */
export const MAP_ZOOM_MAX = 8;

const SQRT3 = Math.sqrt(3);
const FRAME_PADDING = 0.6;

export interface MapLayout {
  readonly width: number;
  readonly height: number;
  /** Tile 0's centre: the box round every tile's centre is centred on (0, 0). */
  readonly origin: Vec2;
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };
}

export interface MapMarks {
  readonly cities: readonly { readonly id: number; readonly at: Vec3Like }[];
}

export const mapLayout = (width: number, height: number): MapLayout => {
  const reachX = SQRT3 * HEX_SIZE * (width - 1 + (height > 1 ? 0.5 : 0));
  const reachZ = 1.5 * HEX_SIZE * (height - 1);
  const origin = { x: -reachX / 2, z: -reachZ / 2 };
  return {
    width,
    height,
    origin,
    bounds: { minX: origin.x, maxX: origin.x + reachX, minZ: origin.z, maxZ: origin.z + reachZ },
  };
};

export const tileCentre = (layout: MapLayout, tile: number): Vec2 => {
  const row = Math.floor(tile / layout.width);
  const col = tile - row * layout.width;
  return {
    x: SQRT3 * HEX_SIZE * (col + (row & 1) / 2) + layout.origin.x,
    z: 1.5 * HEX_SIZE * row + layout.origin.z,
  };
};

/** The tile a ground point falls in, by cube rounding; -1 off the grid. */
export const tileAtPoint = (layout: MapLayout, point: Vec2): number => {
  const x = point.x - layout.origin.x;
  const z = point.z - layout.origin.z;
  const q = ((SQRT3 / 3) * x - (1 / 3) * z) / HEX_SIZE;
  const r = ((2 / 3) * z) / HEX_SIZE;
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  // + 0 turns a negative zero into a plain one.
  rq += 0;
  rr += 0;
  const row = rr;
  const col = rq + (row - (row & 1)) / 2;
  if (row < 0 || row >= layout.height || col < 0 || col >= layout.width) return -1;
  return row * layout.width + col;
};

/** Where a tile's top stands: water lower, everything else (unexplored included) at the land's top. */
export const footingOf = (ground: MapGround): number => (ground === 0 ? WATER_TOP : TILE_TOP);

/** The whole map's default shot for the fixed isometric camera: every corner of the bounds, grown by a hex. */
export const mapFrame = (layout: MapLayout): LayoutFrame => {
  const sinA = Math.sin(ISO_AZIMUTH);
  const cosA = Math.cos(ISO_AZIMUTH);
  const sinE = Math.sin(ISO_ELEVATION);
  const cosE = Math.cos(ISO_ELEVATION);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  const include = (x: number, y: number, z: number): void => {
    const u = x * cosA - z * sinA;
    const v = -(x * sinA + z * cosA) * sinE + y * cosE;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  };
  const { minX, maxX, minZ, maxZ } = layout.bounds;
  for (const x of [minX - HEX_SIZE, maxX + HEX_SIZE]) {
    for (const z of [minZ - HEX_SIZE, maxZ + HEX_SIZE]) {
      include(x, 0, z);
      include(x, MAP_TOP, z);
    }
  }
  const u = (minU + maxU) / 2;
  const v = (minV + maxV) / 2;
  const depth = -v / sinE;
  return {
    target: { x: u * cosA + depth * sinA, z: -u * sinA + depth * cosA },
    width: maxU - minU + FRAME_PADDING * 2,
    height: maxV - minV + FRAME_PADDING * 2,
  };
};

/** The point each city's label stands on, over its piece, in the scene's order. */
export const cityMarks = (layout: MapLayout, scene: MapScene): MapMarks => ({
  cities: scene.cities.map((city) => {
    const c = tileCentre(layout, city.tile);
    return { id: city.id, at: { x: c.x, y: TILE_TOP + CITY_TOP[city.type] + LABEL_LIFT, z: c.z } };
  }),
});
