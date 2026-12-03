/**
 * Which tile is drawn under a pixel: pure arithmetic, no three. The ray under a pixel leans toward the camera, so at
 * height h it is over `at + ISO_LEAN · h`. What stands up (a city's piece, a banner's flag) is an upright column
 * round it, a close fit and not the drawn shape; the column the ray meets highest wins, else the flat ground.
 */
import { ISO_AZIMUTH, ISO_ELEVATION } from "../office/framing";
import type { MapScene, Vec2 } from "../types";
import {
  BANNER_TOP,
  CITY_RADIUS,
  CITY_TOP,
  FLAG_HEIGHT,
  FLAG_SIDE,
  FLAG_WIDTH,
  HQ_SCALE,
  OFFICE_SLOTS,
  TILE_TOP,
  WATER_TOP,
  tileAtPoint,
  tileCentre,
  type MapLayout,
} from "./mapLayout";

/** How far the ray under a pixel moves across the ground per unit it climbs toward the camera: (1, 1). */
export const ISO_LEAN: Vec2 = {
  x: Math.sin(ISO_AZIMUTH) / Math.tan(ISO_ELEVATION),
  z: Math.cos(ISO_AZIMUTH) / Math.tan(ISO_ELEVATION),
};

/** Something that stands on a tile, as the picker sees it: an upright column round (x, z), from `bottom` to `top`. */
export interface PickColumn {
  readonly tile: number;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly bottom: number;
  readonly top: number;
}

/** Every city's piece, then every office's flag, in the scene's order. */
export const pickColumns = (layout: MapLayout, scene: MapScene): PickColumn[] => {
  const columns: PickColumn[] = [];
  for (const city of scene.cities) {
    const c = tileCentre(layout, city.tile);
    columns.push({
      tile: city.tile,
      x: c.x,
      z: c.z,
      radius: CITY_RADIUS,
      bottom: TILE_TOP,
      top: TILE_TOP + CITY_TOP[city.type],
    });
  }
  for (const office of scene.offices) {
    const c = tileCentre(layout, office.tile);
    const slot = OFFICE_SLOTS[office.slot];
    if (!slot) continue;
    const s = office.hq ? HQ_SCALE : 1;
    const sign = office.slot === 1 || office.slot === 3 ? -1 : 1;
    const half = (FLAG_WIDTH * s) / 2;
    columns.push({
      tile: office.tile,
      x: c.x + slot.x + sign * FLAG_SIDE.x * half,
      z: c.z + slot.z + sign * FLAG_SIDE.z * half,
      radius: half,
      bottom: TILE_TOP + (BANNER_TOP - FLAG_HEIGHT) * s,
      top: TILE_TOP + BANNER_TOP * s,
    });
  }
  return columns;
};

/**
 * The tile drawn at the pixel whose ground point (y = 0) is `at`, or -1: the column the ray meets highest, else the
 * flat ground, read from `ground` (the scene's codes: water at WATER_TOP, every other code at TILE_TOP).
 */
export const pickTile = (
  layout: MapLayout,
  at: Vec2,
  ground: ArrayLike<number>,
  columns: readonly PickColumn[],
  lean: Vec2 = ISO_LEAN
): number => {
  const a = lean.x * lean.x + lean.z * lean.z;
  let best = -1;
  let bestHeight = -Infinity;
  for (const column of columns) {
    const dx = at.x - column.x;
    const dz = at.z - column.z;
    const b = 2 * (dx * lean.x + dz * lean.z);
    const c = dx * dx + dz * dz - column.radius * column.radius;
    const disc = b * b - 4 * a * c;
    if (disc < 0) continue;
    const root = Math.sqrt(disc);
    const h1 = (-b - root) / (2 * a);
    const h2 = (-b + root) / (2 * a);
    const high = Math.min(h2, column.top);
    if (high < Math.max(h1, column.bottom)) continue;
    if (high > bestHeight) {
      bestHeight = high;
      best = column.tile;
    }
  }
  if (best >= 0) return best;
  const land = tileAtPoint(layout, { x: at.x + lean.x * TILE_TOP, z: at.z + lean.z * TILE_TOP });
  if (land >= 0 && ground[land] !== 0) return land;
  return tileAtPoint(layout, { x: at.x + lean.x * WATER_TOP, z: at.z + lean.z * WATER_TOP });
};
