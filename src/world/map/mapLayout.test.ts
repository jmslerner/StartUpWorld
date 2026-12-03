import { describe, expect, it } from "vitest";
import { neighbourTiles, pointToHex, toAxial, toTile, hexToPoint } from "../../map/hex";
import { CameraRig } from "../core/CameraRig";
import {
  CITY_TOP,
  HEX_SIZE,
  LABEL_LIFT,
  MAP_PAN_MARGIN,
  MAP_TOP,
  TILE_TOP,
  WATER_TOP,
  cityMarks,
  footingOf,
  mapFrame,
  mapLayout,
  tileAtPoint,
  tileCentre,
} from "./mapLayout";
import { handScene } from "./testKit";

const SIZES: readonly (readonly [number, number])[] = [
  [36, 25],
  [128, 80],
  [1, 1],
  [2, 3],
];

describe("mapLayout", () => {
  it("a tile's centre is the rules' hexToPoint at HEX_SIZE, moved by the origin", () => {
    for (const [width, height] of SIZES) {
      const layout = mapLayout(width, height);
      for (let tile = 0; tile < width * height; tile++) {
        const point = hexToPoint(toAxial(tile, width), HEX_SIZE);
        expect(tileCentre(layout, tile).x).toBeCloseTo(point.x + layout.origin.x, 9);
        expect(tileCentre(layout, tile).z).toBeCloseTo(point.y + layout.origin.z, 9);
      }
    }
  });

  it("the box round every tile's centre is centred on the world's origin", () => {
    for (const [width, height] of SIZES) {
      const layout = mapLayout(width, height);
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (let tile = 0; tile < width * height; tile++) {
        const c = tileCentre(layout, tile);
        minX = Math.min(minX, c.x);
        maxX = Math.max(maxX, c.x);
        minZ = Math.min(minZ, c.z);
        maxZ = Math.max(maxZ, c.z);
      }
      expect((minX + maxX) / 2).toBeCloseTo(0, 9);
      expect((minZ + maxZ) / 2).toBeCloseTo(0, 9);
      expect(layout.bounds.minX).toBeCloseTo(minX, 9);
      expect(layout.bounds.maxX).toBeCloseTo(maxX, 9);
      expect(layout.bounds.minZ).toBeCloseTo(minZ, 9);
      expect(layout.bounds.maxZ).toBeCloseTo(maxZ, 9);
    }
    expect(tileCentre(mapLayout(1, 1), 0)).toEqual({ x: 0, z: 0 });
  });

  it("tileAtPoint agrees with the rules' pointToHex and toTile on and round the map", () => {
    for (const [width, height] of [
      [36, 25],
      [2, 3],
      [1, 1],
    ] as const) {
      const layout = mapLayout(width, height);
      const { minX, maxX, minZ, maxZ } = layout.bounds;
      const step = HEX_SIZE / 7;
      const grow = 2 * HEX_SIZE;
      const mismatches: { x: number; z: number; got: number; want: number }[] = [];
      for (let x = minX - grow; x <= maxX + grow; x += step) {
        for (let z = minZ - grow; z <= maxZ + grow; z += step) {
          const got = tileAtPoint(layout, { x, z });
          const want = toTile(pointToHex({ x: x - layout.origin.x, y: z - layout.origin.z }, HEX_SIZE), width, height);
          if (got !== want) mismatches.push({ x, z, got, want });
        }
      }
      expect(mismatches).toEqual([]);
    }
  });

  it("a point off the grid is -1, never a tile of the row before or after", () => {
    const layout = mapLayout(36, 25);
    const at = (col: number, row: number) => ({
      x: layout.origin.x + Math.sqrt(3) * HEX_SIZE * (col + (row & 1) / 2),
      z: layout.origin.z + 1.5 * HEX_SIZE * row,
    });
    expect(tileAtPoint(layout, at(-1, 2))).toBe(-1);
    expect(tileAtPoint(layout, at(36, 3))).toBe(-1);
    expect(tileAtPoint(layout, at(0, -1))).toBe(-1);
    expect(tileAtPoint(layout, at(0, 25))).toBe(-1);
  });

  it("a point near an edge goes to the nearer tile", () => {
    const layout = mapLayout(36, 25);
    for (let tile = 0; tile < 36 * 25; tile++) {
      const c = tileCentre(layout, tile);
      for (const n of neighbourTiles(tile, 36, 25)) {
        const m = tileCentre(layout, n);
        expect(tileAtPoint(layout, { x: c.x + 0.45 * (m.x - c.x), z: c.z + 0.45 * (m.z - c.z) })).toBe(tile);
        expect(tileAtPoint(layout, { x: c.x + 0.55 * (m.x - c.x), z: c.z + 0.55 * (m.z - c.z) })).toBe(n);
      }
    }
  });

  it("the whole map's frame holds every corner at the ground and at MAP_TOP", () => {
    for (const [width, height] of [
      [36, 25],
      [128, 80],
    ] as const) {
      const layout = mapLayout(width, height);
      const frame = mapFrame(layout);
      const rig = new CameraRig();
      rig.setViewport(1000, 1000);
      rig.setFraming(frame.target, 10, { instant: true });
      const centre = rig.project({ x: frame.target.x, y: 0, z: frame.target.z });
      const { minX, maxX, minZ, maxZ } = layout.bounds;
      const sinA = Math.SQRT1_2;
      const sinE = Math.sin(Math.atan(Math.SQRT1_2));
      const cosE = Math.cos(Math.atan(Math.SQRT1_2));
      const u = (x: number, z: number) => (x - z) * sinA;
      const v = (x: number, y: number, z: number) => -(x + z) * sinA * sinE + y * cosE;
      const tu = u(frame.target.x, frame.target.z);
      const tv = v(frame.target.x, 0, frame.target.z);
      expect(centre).toBeDefined();
      for (const x of [minX - HEX_SIZE, maxX + HEX_SIZE]) {
        for (const z of [minZ - HEX_SIZE, maxZ + HEX_SIZE]) {
          for (const y of [0, MAP_TOP]) {
            expect(Math.abs(u(x, z) - tu)).toBeLessThanOrEqual(frame.width / 2);
            expect(Math.abs(v(x, y, z) - tv)).toBeLessThanOrEqual(frame.height / 2);
          }
        }
      }
    }
  });

  it("the largest map stays inside the camera's clip range", () => {
    expect(mapFrame(mapLayout(128, 80)).height + 2 * MAP_PAN_MARGIN).toBeLessThan(84);
  });

  it("MAP_TOP is the tallest piece", () => {
    expect(MAP_TOP).toBeCloseTo(0.98, 12);
  });

  it("cityMarks puts a mark over each city's piece", () => {
    const scene = handScene({ width: 9, height: 9, cities: [{ type: "consumerMetro", col: 4, row: 4 }] });
    const layout = mapLayout(9, 9);
    const marks = cityMarks(layout, scene);
    const c = tileCentre(layout, 40);
    expect(marks.cities).toHaveLength(1);
    expect(marks.cities[0]?.id).toBe(0);
    expect(marks.cities[0]?.at.x).toBeCloseTo(c.x, 12);
    expect(marks.cities[0]?.at.y).toBeCloseTo(TILE_TOP + CITY_TOP.consumerMetro + LABEL_LIFT, 12);
    expect(marks.cities[0]?.at.z).toBeCloseTo(c.z, 12);
  });

  it("footingOf: water lower, the rest at the land's top", () => {
    expect(footingOf(0)).toBe(WATER_TOP);
    for (const g of [1, 2, 3] as const) expect(footingOf(g)).toBe(TILE_TOP);
  });
});
