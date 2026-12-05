import { describe, expect, it } from "vitest";
import { neighbourTiles } from "../../map/hex";
import { CameraRig } from "../core/CameraRig";
import type { MapCityType, MapGround, MapScene, Vec2 } from "../types";
import { ISO_LEAN, pickColumns, pickTile } from "./hexPicking";
import {
  BANNER_TOP,
  CITY_RADIUS,
  FLAG_HEIGHT,
  FLAG_SIDE,
  FLAG_WIDTH,
  HILLS_TOP,
  HQ_SCALE,
  MAP_TOP,
  OFFICE_SLOTS,
  TILE_TOP,
  WATER_TOP,
  footingOf,
  mapLayout,
  tileCentre,
  type MapLayout,
} from "./mapLayout";
import { handScene, type HandSceneSpec } from "./testKit";

/** The 3D point taken down to the ground point under its pixel. */
const down = (x: number, y: number, z: number): Vec2 => ({ x: x - ISO_LEAN.x * y, z: z - ISO_LEAN.z * y });

const pick = (layout: MapLayout, scene: MapScene, at: Vec2, withColumns = true): number =>
  pickTile(layout, at, scene.ground, withColumns ? pickColumns(layout, scene) : []);

const nine = (spec: Partial<HandSceneSpec> = {}): { scene: MapScene; layout: MapLayout } => ({
  scene: handScene({ width: 9, height: 9, ...spec }),
  layout: mapLayout(9, 9),
});

const hub = (type: MapCityType = "offshoreHub") => [{ type, col: 4, row: 4 }];

describe("hexPicking", () => {
  it("ISO_LEAN is the camera's: a point and the ground under its pixel are ISO_LEAN times its height apart", () => {
    const rig = new CameraRig();
    rig.setViewport(1280, 800);
    rig.setFraming({ x: 3, z: -2 }, 25.6, { instant: true });
    for (const point of [
      { x: 0, y: MAP_TOP, z: 0 },
      { x: 4.2, y: 0.3, z: -6.1 },
      { x: -10, y: TILE_TOP, z: 7 },
    ]) {
      const ground = rig.screenToGround(rig.project(point));
      expect(ground.x + ISO_LEAN.x * point.y).toBeCloseTo(point.x, 6);
      expect(ground.z + ISO_LEAN.z * point.y).toBeCloseTo(point.z, 6);
    }
  });

  it("every tile's centre picks back to that tile", () => {
    for (const [width, height] of [
      [36, 25],
      [128, 80],
    ] as const) {
      const scene = handScene({ width, height, ground: (t) => (t % 3) as 0 | 1 | 2 });
      const layout = mapLayout(width, height);
      const wrong: number[] = [];
      for (let t = 0; t < width * height; t++) {
        const c = tileCentre(layout, t);
        if (pick(layout, scene, down(c.x, footingOf(scene.ground[t] as MapGround), c.z)) !== t) wrong.push(t);
      }
      expect(wrong).toEqual([]);
    }
  });

  it("pickColumns stands a column on each city and each flag", () => {
    const { scene, layout } = nine({
      cities: hub(),
      offices: [
        { seat: 0, cityId: 0, hq: true },
        { seat: 1, cityId: 0, hq: false },
      ],
    });
    const c = tileCentre(layout, 40);
    const columns = pickColumns(layout, scene);
    expect(columns).toHaveLength(3);
    const [city, hq, branch] = columns;
    expect(city).toMatchObject({ tile: 40, radius: CITY_RADIUS });
    expect(city?.x).toBeCloseTo(c.x, 12);
    expect(city?.z).toBeCloseTo(c.z, 12);
    expect(city?.bottom).toBeCloseTo(TILE_TOP, 12);
    expect(city?.top).toBeCloseTo(TILE_TOP + 0.35, 12);
    const half = (FLAG_WIDTH * HQ_SCALE) / 2;
    expect(hq?.tile).toBe(40);
    expect(hq?.x).toBeCloseTo(c.x + OFFICE_SLOTS[0]!.x + FLAG_SIDE.x * half, 12);
    expect(hq?.z).toBeCloseTo(c.z + OFFICE_SLOTS[0]!.z + FLAG_SIDE.z * half, 12);
    expect(hq?.radius).toBeCloseTo(half, 12);
    expect(hq?.bottom).toBeCloseTo(TILE_TOP + (BANNER_TOP - FLAG_HEIGHT) * HQ_SCALE, 12);
    expect(hq?.top).toBeCloseTo(TILE_TOP + BANNER_TOP * HQ_SCALE, 12);
    expect(branch?.x).toBeCloseTo(c.x + OFFICE_SLOTS[1]!.x - FLAG_SIDE.x * FLAG_WIDTH / 2, 12);
    expect(branch?.z).toBeCloseTo(c.z + OFFICE_SLOTS[1]!.z - FLAG_SIDE.z * FLAG_WIDTH / 2, 12);
    expect(branch?.radius).toBeCloseTo(FLAG_WIDTH / 2, 12);
    expect(branch?.bottom).toBeCloseTo(TILE_TOP + BANNER_TOP - FLAG_HEIGHT, 12);
    expect(branch?.top).toBeCloseTo(TILE_TOP + BANNER_TOP, 12);
  });

  it("the top of a city's piece picks the city's tile, not the one behind it", () => {
    const { scene, layout } = nine({ cities: hub("consumerMetro") });
    const c = tileCentre(layout, 40);
    const at = down(c.x, TILE_TOP + 0.85, c.z);
    expect(pick(layout, scene, at)).toBe(40);
    expect(pick(layout, scene, at, false)).not.toBe(40);
  });

  it("the ground behind a short city picks its own tile", () => {
    const { scene, layout } = nine({ cities: hub() });
    const c = tileCentre(layout, 30);
    expect(pick(layout, scene, down(c.x, TILE_TOP, c.z))).toBe(30);
  });

  it("a banner's flag picks its city", () => {
    for (let s = 0; s < 4; s++) {
      const offices = Array.from({ length: s + 1 }, (_, seat) => ({ seat, cityId: 0, hq: seat === s }));
      const { scene, layout } = nine({ cities: hub(), offices });
      const without = nine({ cities: hub(), offices: offices.slice(0, s) }).scene;
      const c = tileCentre(layout, 40);
      const sign = s === 1 || s === 3 ? -1 : 1;
      const half = (FLAG_WIDTH * HQ_SCALE) / 2;
      const at = down(
        c.x + OFFICE_SLOTS[s]!.x + sign * FLAG_SIDE.x * half,
        TILE_TOP + (BANNER_TOP - FLAG_HEIGHT / 2) * HQ_SCALE,
        c.z + OFFICE_SLOTS[s]!.z + sign * FLAG_SIDE.z * half
      );
      expect(pick(layout, scene, at)).toBe(40);
      if (s <= 1) expect(pick(layout, without, at)).not.toBe(40);
      else expect(pick(layout, without, at)).toBe(40);
    }
  });

  it("hills are picked at the land's top", () => {
    const { scene, layout } = nine({ ground: (t) => (t === 40 ? 2 : 1) });
    const c = tileCentre(layout, 40);
    expect(pick(layout, scene, down(c.x + 0.12, HILLS_TOP, c.z))).toBe(40);
    const n = tileCentre(layout, 30);
    const dx = n.x - c.x;
    const dz = n.z - c.z;
    const len = Math.hypot(dx, dz);
    const px = c.x + 0.5 * dx + (0.1 * dx) / len;
    const pz = c.z + 0.5 * dz + (0.1 * dz) / len;
    expect(pick(layout, scene, down(px, TILE_TOP, pz))).toBe(30);
  });

  it("unexplored tiles stand at one height", () => {
    const hidden = nine({ ground: () => 0, fog: () => 0 });
    expect([...hidden.scene.ground].every((g) => g === 3)).toBe(true);
    const wrong: number[] = [];
    for (let t = 0; t < 81; t++) {
      const c = tileCentre(hidden.layout, t);
      if (pick(hidden.layout, hidden.scene, down(c.x, TILE_TOP, c.z)) !== t) wrong.push(t);
    }
    expect(wrong).toEqual([]);
    const a = tileCentre(hidden.layout, 40);
    const b = tileCentre(hidden.layout, 30);
    const p = down(a.x + 0.47 * (b.x - a.x), TILE_TOP, a.z + 0.47 * (b.z - a.z));
    expect(pick(hidden.layout, hidden.scene, p)).toBe(40);
    const seen = nine({ ground: () => 0, fog: () => 2 });
    expect(pick(seen.layout, seen.scene, p)).toBe(30);
  });

  it("water is picked at its own top, and a land tile's side wall in front of it", () => {
    const { scene, layout } = nine({ ground: (t) => (t === 40 ? 0 : 1) });
    const c = tileCentre(layout, 40);
    expect(pick(layout, scene, down(c.x, WATER_TOP, c.z))).toBe(40);
    const edge = tileCentre(layout, 41).x - c.x;
    const inner = HEX_INNER;
    expect(edge).toBeCloseTo(2 * inner, 9);
    expect(pick(layout, scene, down(c.x + inner - 0.02, WATER_TOP, c.z))).toBe(41);
  });

  it("a pixel off the map picks nothing", () => {
    const scene = handScene({ width: 36, height: 25 });
    const layout = mapLayout(36, 25);
    const { minX, maxX, minZ, maxZ } = layout.bounds;
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    for (const at of [
      { x: minX - 20, z: midZ },
      { x: maxX + 20, z: midZ },
      { x: midX, z: minZ - 20 },
      { x: midX, z: maxZ + 20 },
    ]) {
      expect(pick(layout, scene, at)).toBe(-1);
    }
    const corner = tileCentre(layout, 899);
    const vx = corner.x + 0.433;
    const vz = corner.z + 0.25;
    expect(pick(layout, scene, { x: vx + 0.1, z: vz + 0.1 })).toBe(-1);
    expect(pick(layout, scene, down(vx + 0.01, TILE_TOP, vz + 0.01))).toBe(899);
  });

  it("points near an edge pick the nearer tile on flat ground", () => {
    const scene = handScene({ width: 36, height: 25 });
    const layout = mapLayout(36, 25);
    const wrong: string[] = [];
    for (let t = 0; t < 36 * 25; t++) {
      const c = tileCentre(layout, t);
      for (const n of neighbourTiles(t, 36, 25)) {
        const m = tileCentre(layout, n);
        const at = down(c.x + 0.45 * (m.x - c.x), TILE_TOP, c.z + 0.45 * (m.z - c.z));
        if (pick(layout, scene, at, false) !== t) wrong.push(`${t}>${n}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

const HEX_INNER = (Math.sqrt(3) / 2) * 0.5;
