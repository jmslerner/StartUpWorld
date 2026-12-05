/**
 * The map's pieces, each baked once under its key and standing on y 0 at its own origin: three tiles, six cities,
 * one banner and one van. Never dispose one: the art kit's cache owns them (disposeSharedResources frees them with
 * the world).
 *
 * The tiles are baked white, and the banner and the van white and grey, so the instance colour is the colour drawn: a
 * tile's ground, fog and owner tint, a banner's or a van's company. A city is baked in the palette's colours, one
 * silhouette per type and each a different height (CITY_TOP), and drawn white in view and grey where only seen.
 */
import type * as THREE from "three";
import { bakeModel, C, circlePoints, type ModelBuilder, type Point2 } from "../core/palette";
import type { MapCityType } from "../types";
import { BANNER_TOP, CITY_TOP, FLAG_HEIGHT, FLAG_WIDTH, HEX_SIZE, HILLS_TOP, TILE_TOP, UNIT_LENGTH, UNIT_TOP, UNIT_WIDTH, WATER_TOP } from "./mapLayout";

/** A tile stops this share of its hex short of each corner: the thin line of the page left round every hex. */
const TILE_FILL = 0.97;
/** A hills tile's mounds: centred this far either side of the tile's centre along x, each within MOUND_RADIUS of it. */
const MOUND_OFFSET = 0.12;
const MOUND_RADIUS = 0.16;
/** The lower mound's peak, below HILLS_TOP. */
const MOUND_DROP = 0.05;

/** The banner's pole, its foot, and the flag's thickness; the pole and foot are grey, so they draw darker than the flag. */
const POLE_RADIUS = 0.012;
const FOOT_RADIUS = 0.04;
const FOOT_HEIGHT = 0.01;
const FLAG_THICKNESS = 0.006;
const POLE_GREY = 0xd0d0d0;

/**
 * The van, as it is built along +x: its length, its body's width, its width over the wheels, which stand a little
 * proud of the body, and its parts' heights. Turned as it stands, it fills its footprint (UNIT_LENGTH by UNIT_WIDTH)
 * to within a hair, and its roof is just under UNIT_TOP.
 */
const VAN_LENGTH = UNIT_LENGTH - 0.002;
const VAN_TRACK = UNIT_WIDTH - 0.002;
const VAN_WIDTH = VAN_TRACK - 0.01;
const WHEEL_RADIUS = 0.024;
const WHEEL_WIDTH = 0.014;
/** How far each axle is from the middle. */
const AXLE = 0.042;
/** The floor, clear of the ground; the waist, where the cab and the box begin; the cab's roof; the box's, the van's top. */
const VAN_FLOOR = 0.02;
const VAN_WAIST = 0.07;
const CAB_TOP = 0.106;
const VAN_TOP = UNIT_TOP - 0.002;
const CAB_LENGTH = 0.046;
/** Between the cab and the box. */
const CAB_GAP = 0.005;
/** The tyres and the cab's glass: greys, so they draw as darker shades of the van's company's colour. */
const TYRE_GREY = 0x3a3a3a;
const GLASS_GREY = 0x565656;

/** A tile's hexagon in plan, pointy-top (a corner along ±z), as the layout lays the hexes. */
const tileOutline = (): Point2[] => circlePoints(TILE_FILL * HEX_SIZE, 6, Math.PI / 6);

/** A hills tile's mound: six-sided and flat-shaded, from the land's top up to `peak`. */
const mound = (b: ModelBuilder, x: number, peak: number): void => {
  const h = peak - TILE_TOP;
  const profile: Point2[] = [
    [MOUND_RADIUS, 0],
    [MOUND_RADIUS * 0.8, h * 0.45],
    [MOUND_RADIUS * 0.45, h * 0.85],
    [0, h],
  ];
  b.lathe(profile, 0xffffff, x, TILE_TOP, 0, { seg: 6, flat: true });
};

/** Tiles: water low, land at TILE_TOP, and hills, the land tile with two mounds well inside the hex. */
export const tileGeometry = (ground: 0 | 1 | 2): THREE.BufferGeometry =>
  bakeModel(`map:tile:${ground}`, (b) => {
    if (ground === 0) {
      b.plate(tileOutline(), WATER_TOP, 0xffffff);
      return;
    }
    b.plate(tileOutline(), TILE_TOP, 0xffffff);
    if (ground === 2) {
      // The taller at the back (−x, away from the camera), so the nearer one never hides it.
      mound(b, -MOUND_OFFSET, HILLS_TOP);
      mound(b, MOUND_OFFSET, HILLS_TOP - MOUND_DROP);
    }
  });

// ── The cities: each within CITY_RADIUS of its origin and exactly CITY_TOP[type] tall ─────────────────────────────
// The camera looks from (+x, +y, +z): the tallest parts stand toward −x and −z, at the back.

/** A skyline on a round paved plaza: four towers of glass and pale stone, a dark band every 0.15. */
const consumerMetro = (b: ModelBuilder): void => {
  const plaza = 0.03;
  const width = 0.11;
  const band = 0.15;
  b.cyl(0.25, plaza, C.paving, 0, 0, 0, { seg: 20 });
  const towers: readonly (readonly [number, number, number, number])[] = [
    [-0.075, -0.075, CITY_TOP.consumerMetro, C.glass],
    [0.075, -0.075, 0.7, C.greyLight],
    [-0.075, 0.075, 0.55, C.cream],
    [0.075, 0.075, 0.4, C.blue],
  ];
  for (const [x, z, top, colour] of towers) {
    b.box(width, top - plaza, width, colour, x, plaza, z);
    for (let k = 1; k * band < top - 0.02; k++) b.box(width + 0.006, 0.018, width + 0.006, C.navy, x, k * band - 0.009, z, { r: 0 });
  }
};

/** One slim tower on a low marble podium, its shaft in dark glass bands, stepped in twice near the top, a brass crown. */
const financeHub = (b: ModelBuilder): void => {
  const podium = 0.06;
  const shaftTop = 0.6;
  const bands = 6;
  const band = (shaftTop - podium) / bands;
  b.box(0.36, podium, 0.36, C.marble, 0, 0, 0);
  for (let k = 0; k < bands; k++) b.box(0.14, band, 0.14, k % 2 === 0 ? C.navy : C.marbleLight, 0, podium + k * band, 0, { r: 0 });
  b.box(0.11, 0.08, 0.11, C.navy, 0, shaftTop, 0, { r: 0 });
  b.box(0.08, 0.06, 0.08, C.marbleLight, 0, shaftTop + 0.08, 0, { r: 0 });
  b.cyl(0.035, CITY_TOP.financeHub - (shaftTop + 0.14), C.brass, 0, shaftTop + 0.14, 0, { taper: 0, seg: 8 });
};

/** A waisted cooling tower beside a thin chimney with two red bands, and a low hall. */
const powerTown = (b: ModelBuilder): void => {
  const tower: Point2[] = [
    [0.12, 0],
    [0.095, 0.15],
    [0.08, 0.3],
    [0.09, 0.45],
  ];
  b.lathe(tower, C.concrete, -0.08, 0, -0.02, { seg: 16 });
  // Its open mouth, seen from above.
  b.cyl(0.085, 0.01, C.concreteDark, -0.08, 0.43, -0.02, { seg: 16 });
  b.cyl(0.025, CITY_TOP.powerTown, C.white, 0.13, 0, -0.1, { seg: 10 });
  for (const y of [0.5, 0.58]) b.cyl(0.027, 0.04, C.red, 0.13, y, -0.1, { seg: 10 });
  b.box(0.16, 0.08, 0.1, C.greyDark, 0.12, 0, 0.13);
};

/** A long hall with a terracotta roof and a teal dome, and a slim brick clock tower, on a lawn. */
const universityTown = (b: ModelBuilder): void => {
  const lawn = 0.02;
  const hall = 0.12;
  const spire = 0.05;
  b.cyl(0.25, lawn, C.grass, 0, 0, 0, { seg: 20 });
  b.box(0.34, hall, 0.13, C.cream, 0.02, lawn, 0.06);
  b.box(0.36, 0.05, 0.15, C.terracotta, 0.02, lawn + hall, 0.06, { taperZ: 0.15, r: 0 });
  b.ball(0.055, C.teal, 0.02, lawn + hall - 0.01, 0.06);
  b.box(0.07, CITY_TOP.universityTown - spire - lawn, 0.07, C.brick, -0.12, lawn, -0.1);
  b.box(0.08, spire, 0.08, C.brick, -0.12, CITY_TOP.universityTown - spire, -0.1, { taper: 0, r: 0 });
  // The clock's faces, toward the camera.
  b.box(0.04, 0.04, 0.004, C.cream, -0.12, 0.41, -0.1 + 0.037, { r: 0 });
  b.box(0.004, 0.04, 0.04, C.cream, -0.12 + 0.037, 0.41, -0.1, { r: 0 });
};

/** Two low slabs, glass and white, joined by a bridge, a garden on one roof and a dish on a mast on the other. */
const techValley = (b: ModelBuilder): void => {
  const low = 0.2;
  const high = 0.28;
  const mast = 0.41;
  b.box(0.16, low, 0.22, C.glass, -0.11, 0, 0.05);
  b.box(0.13, 0.015, 0.19, C.leaf, -0.11, low, 0.05, { r: 0 });
  b.box(0.14, high, 0.2, C.white, 0.1, 0, -0.05);
  for (const y of [0.07, 0.16]) b.box(0.146, 0.04, 0.206, C.glass, 0.1, y, -0.05, { r: 0 });
  b.box(0.08, 0.04, 0.05, C.white, 0, 0.12, 0, { r: 0 });
  b.cyl(0.008, mast - high, C.chrome, 0.1, high, -0.05, { seg: 6 });
  // The dish opens upward, 0.018 to 0.05 across.
  b.cyl(0.018, CITY_TOP.techValley - mast, C.chrome, 0.1, mast, -0.05, { taper: 2.8, seg: 12 });
};

/** Three small office blocks with coral roofs on a quay of planks, and a crane. */
const offshoreHub = (b: ModelBuilder): void => {
  const quay = 0.03;
  const jib = 0.03;
  b.box(0.46, quay, 0.4, C.walnut, 0, 0, 0, { r: 0 });
  for (let k = -2; k <= 2; k++) b.box(0.006, 0.002, 0.4, C.walnutDark, k * 0.08, quay, 0, { r: 0 });
  const blocks: readonly (readonly [number, number, number])[] = [
    [-0.12, -0.08, 0.14],
    [0.02, -0.1, 0.18],
    [-0.1, 0.08, 0.11],
  ];
  for (const [x, z, h] of blocks) {
    b.box(0.1, h, 0.1, C.white, x, quay, z);
    b.box(0.108, 0.02, 0.108, C.coral, x, quay + h, z, { r: 0 });
  }
  const top = CITY_TOP.offshoreHub;
  b.box(0.025, top - jib - quay, 0.025, C.yellow, 0.15, quay, 0.1, { r: 0 });
  b.box(0.2, jib, 0.025, C.yellow, 0.12, top - jib, 0.1, { r: 0 });
  b.box(0.004, 0.08, 0.004, C.black, 0.2, top - jib - 0.08, 0.1, { r: 0 });
};

const CITY_PIECES: Readonly<Record<MapCityType, (b: ModelBuilder) => void>> = {
  consumerMetro,
  financeHub,
  powerTown,
  universityTown,
  techValley,
  offshoreHub,
};

/** A city's piece, by its type. */
export const cityGeometry = (type: MapCityType): THREE.BufferGeometry => bakeModel(`map:city:${type}`, CITY_PIECES[type]);

/**
 * A company's banner: a pole BANNER_TOP tall on a foot disc, a FLAG_WIDTH × FLAG_HEIGHT flag hung from its top, from
 * the pole's axis outward, flying toward screen right (FLAG_SIDE: built along +x, turned π/4 about y, so it faces
 * the camera too). pickColumns (./hexPicking.ts) stands its column on exactly this flag.
 */
export const bannerGeometry = (): THREE.BufferGeometry =>
  bakeModel("map:banner", (b) => {
    b.cyl(FOOT_RADIUS, FOOT_HEIGHT, POLE_GREY, 0, 0, 0, { seg: 12 });
    b.cyl(POLE_RADIUS, BANNER_TOP, POLE_GREY, 0, 0, 0, { seg: 8 });
    b.at(0, 0, 0, Math.PI / 4, () => {
      b.box(FLAG_WIDTH, FLAG_HEIGHT, FLAG_THICKNESS, 0xffffff, FLAG_WIDTH / 2, BANNER_TOP - FLAG_HEIGHT, 0, { r: 0 });
    });
  });

/**
 * A dev team's van: a box behind a lower cab, on four wheels, under UNIT_TOP. Its body is white, so its instance
 * colour is its company's; its tyres and the cab's glass are grey, and draw as darker shades of that colour, which is
 * what makes a few pixels read as a vehicle. Built along +x and turned π/4 about y, as the banner's flag is: it drives
 * toward screen right and shows the camera its side.
 */
export const unitGeometry = (): THREE.BufferGeometry =>
  bakeModel("map:unit", (b) => {
    const white = 0xffffff;
    const box = VAN_LENGTH - CAB_LENGTH - CAB_GAP;
    b.at(0, 0, 0, Math.PI / 4, () => {
      for (const x of [-AXLE, AXLE]) {
        for (const side of [-1, 1]) b.cyl(WHEEL_RADIUS, WHEEL_WIDTH, TYRE_GREY, x, 0, (side * (VAN_TRACK - WHEEL_WIDTH)) / 2, { axis: "z" });
      }
      b.box(VAN_LENGTH, VAN_WAIST - VAN_FLOOR, VAN_WIDTH, white, 0, VAN_FLOOR, 0, { r: 0.008 });
      b.box(box, VAN_TOP - VAN_WAIST, VAN_WIDTH, white, (box - VAN_LENGTH) / 2, VAN_WAIST, 0, { r: 0.008 });
      // The cab's glass: its windscreen leans back, so it is shorter at the roof than at the waist.
      b.box(CAB_LENGTH, CAB_TOP - VAN_WAIST, VAN_WIDTH - 0.008, GLASS_GREY, (VAN_LENGTH - CAB_LENGTH) / 2, VAN_WAIST, 0, { r: 0.005, taperX: 0.7 });
    });
  });
