import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { C, STEEL } from "../core/colors";
import { colourOf } from "../market/MarketSystem";
import type { MapCityType, MapGround, MapScene, Vec2 } from "../types";
import { ISO_LEAN } from "./hexPicking";
import { HexMapSystem, MAP_DRAW_CEILING } from "./HexMapSystem";
import { CITY_SEEN, PLAYER_COLOUR, tileColour } from "./mapLook";
import {
  CITY_RADIUS,
  HQ_SCALE,
  OFFICE_SLOTS,
  RING_RADIUS,
  TILE_TOP,
  WATER_TOP,
  cityMarks,
  footingOf,
  mapLayout,
  tileCentre,
} from "./mapLayout";
import { MAP_WORDS } from "./mapWords";
import { handScene } from "./testKit";

/** The ground point (y = 0) drawn at the same pixel as a point `y` up. */
const down = (x: number, y: number, z: number): Vec2 => ({ x: x - ISO_LEAN.x * y, z: z - ISO_LEAN.z * y });

/**
 * A map with everything on it: ground `tile % 3`; in view on the first half of the rows and, below that, only seen on
 * even columns and unexplored on odd ones; an owner on every fifth tile (the kit keeps it only in view); one city of
 * each type, three in view and three only seen; an office of each seat.
 */
const full = (width: number, height: number, runId?: string): MapScene => {
  const below = Math.ceil(height / 2);
  return handScene({
    width,
    height,
    runId,
    ground: (t) => (t % 3) as 0 | 1 | 2,
    fog: (t) => (Math.floor(t / width) < height / 2 ? 2 : (t % width) % 2 === 0 ? 1 : 0),
    owner: (t) => (t % 5 === 0 ? t % 4 : -1),
    cities: [
      { type: "consumerMetro", col: 4, row: 2 },
      { type: "financeHub", col: 12, row: 4 },
      { type: "powerTown", col: 20, row: 6 },
      { type: "universityTown", col: 6, row: below + 2 },
      { type: "techValley", col: 14, row: below + 4 },
      { type: "offshoreHub", col: 22, row: below + 6 },
    ],
    offices: [
      { seat: 0, cityId: 0, hq: true },
      { seat: 1, cityId: 0, hq: false },
      { seat: 2, cityId: 1, hq: true },
      { seat: 3, cityId: 3, hq: false },
    ],
  });
};

/** Four companies in one consumer metro on a 9 × 9 map, two HQs and two branches. */
const four = (): MapScene =>
  handScene({
    width: 9,
    height: 9,
    cities: [{ type: "consumerMetro", col: 4, row: 4 }],
    offices: [
      { seat: 0, cityId: 0, hq: true },
      { seat: 1, cityId: 0, hq: false },
      { seat: 2, cityId: 0, hq: false },
      { seat: 3, cityId: 0, hq: true },
    ],
  });

const shown = (scene: MapScene): HexMapSystem => {
  const map = new HexMapSystem();
  map.show(scene);
  return map;
};

const meshNamed = (map: HexMapSystem, name: string): THREE.InstancedMesh => {
  const mesh = map.root.getObjectByName(name);
  if (!(mesh instanceof THREE.InstancedMesh)) throw new Error(`no instanced mesh named ${name}`);
  return mesh;
};

const TERRAIN = ["map:water", "map:land", "map:hills"] as const;
/** The mesh a tile of this ground is drawn in: unexplored tiles are land. */
const terrainOf = (ground: number): (typeof TERRAIN)[number] => TERRAIN[ground === 3 ? 1 : ground];

/** Instance buffers hold float32: far out on a 128 × 80 map that is good to about 4e-6, so positions read back from them are compared to this many decimals. */
const F32 = 4;

const positionOf = (mesh: THREE.InstancedMesh, index: number): THREE.Vector3 =>
  new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(index, new THREE.Matrix4()));
const colourAt = (mesh: THREE.InstancedMesh, index: number): number => mesh.getColorAt(index, new THREE.Color()).getHex();

/** The instance a tile is drawn as: in its ground's mesh, after every earlier tile of that mesh. */
const tileInstance = (map: HexMapSystem, scene: MapScene, tile: number): { mesh: THREE.InstancedMesh; index: number } => {
  const name = terrainOf(scene.ground[tile]);
  let index = 0;
  for (let t = 0; t < tile; t++) if (terrainOf(scene.ground[t]) === name) index += 1;
  return { mesh: meshNamed(map, name), index };
};

const companyColour = (scene: MapScene, seat: number): number => colourOf(scene.companies[seat], PLAYER_COLOUR);

/** The visible meshes under the map's root that cast shadows: each drawn again in the shadow pass on "high". */
const casters = (map: HexMapSystem): number => {
  let count = 0;
  map.root.traverseVisible((node) => {
    if ((node as THREE.Mesh).isMesh && node.castShadow) count += 1;
  });
  return count;
};

describe("the hex map system", () => {
  it("a map of any size is drawn in at most ten meshes", () => {
    for (const [width, height] of [
      [36, 25],
      [128, 80],
    ] as const) {
      const map = shown(full(width, height));
      expect(map.meshCount()).toBeLessThanOrEqual(10);
      expect(TERRAIN.reduce((sum, name) => sum + meshNamed(map, name).count, 0)).toBe(width * height);
      expect(map.tileCount()).toBe(width * height);
      map.dispose();
    }
  });

  it("under 100 draw calls even where shadows draw every caster again", () => {
    for (const [width, height] of [
      [36, 25],
      [128, 80],
    ] as const) {
      const map = shown(full(width, height));
      // Every mesh once, each caster again in the shadow pass, and the two rings' two passes each.
      expect(map.meshCount() + casters(map) + 4).toBeLessThan(MAP_DRAW_CEILING);
      expect(map.meshCount() + casters(map) + 4).toBeLessThanOrEqual(21);
      map.dispose();
    }
  });

  it("a tile is an instance of its ground's mesh, in tile order, at its centre, in tileColour's colour", () => {
    const scene = full(36, 25);
    const map = shown(scene);
    const layout = mapLayout(36, 25);
    const sample = [0, 1, 2, 3, 10, 13, 20, 35, 36, 469, 470, 471, 473, 36 * 24, 36 * 25 - 1];
    for (const tile of sample) {
      const { mesh, index } = tileInstance(map, scene, tile);
      const c = tileCentre(layout, tile);
      const at = positionOf(mesh, index);
      expect(at.x, `tile ${tile}`).toBeCloseTo(c.x, F32);
      expect(at.y, `tile ${tile}`).toBe(0);
      expect(at.z, `tile ${tile}`).toBeCloseTo(c.z, F32);
      const owner = scene.owner[tile];
      const tint = owner >= 0 ? companyColour(scene, owner) : null;
      expect(colourAt(mesh, index), `tile ${tile}`).toBe(tileColour(scene.ground[tile] as MapGround, scene.fog[tile], tint));
    }
    map.dispose();
  });

  it("a tile in view is drawn in its owner's tint, on land and on hills", () => {
    const scene = full(36, 25);
    const map = shown(scene);
    const banners = meshNamed(map, "map:banners");
    for (const [tile, ground, seat] of [
      [10, 1, 2],
      [20, 2, 0],
    ] as const) {
      expect(scene.ground[tile]).toBe(ground);
      expect(scene.fog[tile]).toBe(2);
      expect(scene.owner[tile]).toBe(seat);
      const { mesh, index } = tileInstance(map, scene, tile);
      expect(mesh.name).toBe(ground === 1 ? "map:land" : "map:hills");
      expect(colourAt(mesh, index)).toBe(tileColour(ground, 2, companyColour(scene, seat)));
      // The tint is the colour the seat's banner flies.
      const office = scene.offices.findIndex((candidate) => candidate.seat === seat);
      expect(colourAt(banners, office)).toBe(companyColour(scene, seat));
    }
    // Land in view that nobody holds is untinted.
    const { mesh, index } = tileInstance(map, scene, 13);
    expect(scene.owner[13]).toBe(-1);
    expect(colourAt(mesh, index)).toBe(C.bone);
    map.dispose();
  });

  it("an unexplored tile is land in the fog's colour, labelled as unexplored", () => {
    const scene = full(36, 25);
    const map = shown(scene);
    const layout = mapLayout(36, 25);
    // Row 13, columns 1, 3 and 5: under the fog, land, water and hills.
    for (const tile of [469, 471, 473]) {
      expect(scene.fog[tile]).toBe(0);
      expect(scene.ground[tile]).toBe(3);
      const { mesh, index } = tileInstance(map, scene, tile);
      expect(mesh.name).toBe("map:land");
      expect(colourAt(mesh, index)).toBe(STEEL);
      const c = tileCentre(layout, tile);
      const hit = map.hitAt(down(c.x, TILE_TOP, c.z));
      expect(hit?.target).toEqual({ kind: "tile", tile });
      expect(hit?.label).toBe(MAP_WORDS.ground[3]);
      expect(hit?.label).toBe("Not explored yet");
      expect(hit?.at.y).toBe(TILE_TOP);
    }
    map.dispose();
  });

  it("a city the player has an office in, on a tile it has not explored, shows only what the player knows", () => {
    // A hand-made board only: in play an office puts its city's tile in view. The ground under it stays withheld.
    const scene = handScene({
      width: 9,
      height: 9,
      ground: () => 0,
      fog: (t) => (t === 40 ? 0 : 2),
      cities: [{ type: "financeHub", col: 4, row: 4 }],
      offices: [{ seat: 0, cityId: 0, hq: true }],
    });
    const map = shown(scene);
    const { mesh, index } = tileInstance(map, scene, 40);
    expect(mesh.name).toBe("map:land");
    expect(colourAt(mesh, index)).toBe(tileColour(3, 0, null));
    // Its piece dimmed, as a city not in view is; the player's own banner on it.
    expect(colourAt(meshNamed(map, "map:city:financeHub"), 0)).toBe(CITY_SEEN);
    expect(colourAt(meshNamed(map, "map:banners"), 0)).toBe(PLAYER_COLOUR);
    const hit = map.locate({ kind: "tile", tile: 40 });
    expect(hit?.label).toBe("City 0");
    expect(hit?.at.y).toBe(TILE_TOP);
    map.dispose();
  });

  it("a city shown is an instance of its type's mesh on its tile, dimmed where only seen", () => {
    for (const scene of [full(36, 25), full(128, 80)]) {
      const map = shown(scene);
      const layout = mapLayout(scene.width, scene.height);
      const seen = new Map<MapCityType, number>();
      for (const city of scene.cities) {
        const index = seen.get(city.type) ?? 0;
        seen.set(city.type, index + 1);
        const mesh = meshNamed(map, `map:city:${city.type}`);
        expect(mesh.visible).toBe(true);
        expect(mesh.castShadow).toBe(true);
        expect(mesh.receiveShadow).toBe(true);
        const c = tileCentre(layout, city.tile);
        const at = positionOf(mesh, index);
        expect(at.x).toBeCloseTo(c.x, F32);
        expect(at.y).toBeCloseTo(TILE_TOP, F32);
        expect(at.z).toBeCloseTo(c.z, F32);
        expect(colourAt(mesh, index), city.type).toBe(scene.fog[city.tile] === 2 ? 0xffffff : CITY_SEEN);
      }
      // Three cities in view, three only seen.
      expect(scene.cities.filter((city) => scene.fog[city.tile] === 2)).toHaveLength(3);
      expect(scene.cities.filter((city) => scene.fog[city.tile] === 1)).toHaveLength(3);
      map.dispose();
    }
  });

  it("a banner per office, at its slot, in its company's colour; an HQ's is larger", () => {
    for (const scene of [full(36, 25), four()]) {
      const map = shown(scene);
      const layout = mapLayout(scene.width, scene.height);
      const banners = meshNamed(map, "map:banners");
      expect(banners.count).toBe(scene.offices.length);
      expect(banners.castShadow).toBe(true);
      scene.offices.forEach((office, index) => {
        const matrix = banners.getMatrixAt(index, new THREE.Matrix4());
        const position = new THREE.Vector3();
        const scale = new THREE.Vector3();
        matrix.decompose(position, new THREE.Quaternion(), scale);
        const c = tileCentre(layout, office.tile);
        const slot = OFFICE_SLOTS[office.slot];
        expect(position.x).toBeCloseTo(c.x + slot.x, F32);
        expect(position.y).toBeCloseTo(TILE_TOP, F32);
        expect(position.z).toBeCloseTo(c.z + slot.z, F32);
        const size = office.hq ? HQ_SCALE : 1;
        expect(scale.x).toBeCloseTo(size, F32);
        expect(scale.y).toBeCloseTo(size, F32);
        expect(scale.z).toBeCloseTo(size, F32);
        // Turned half round on the left slots, so every flag flies away from its city.
        const along = new THREE.Vector3(1, 0, 0).transformDirection(matrix);
        expect(along.x).toBeCloseTo(office.slot === 1 || office.slot === 3 ? -1 : 1, F32);
        expect(along.z).toBeCloseTo(0, F32);
        expect(colourAt(banners, index)).toBe(companyColour(scene, office.seat));
      });
      map.dispose();
    }
  });

  it("four offices in one city stand apart", () => {
    const scene = four();
    const map = shown(scene);
    const banners = meshNamed(map, "map:banners");
    const c = tileCentre(mapLayout(9, 9), scene.cities[0].tile);
    expect(scene.offices.map((office) => office.slot)).toEqual([0, 1, 2, 3]);
    const feet = scene.offices.map((_, index) => positionOf(banners, index));
    for (let i = 0; i < feet.length; i++) {
      expect(Math.hypot(feet[i].x - c.x, feet[i].z - c.z)).toBeGreaterThanOrEqual(CITY_RADIUS + 0.05);
      for (let j = i + 1; j < feet.length; j++) {
        expect(Math.hypot(feet[i].x - feet[j].x, feet[i].z - feet[j].z), `${i} and ${j}`).toBeGreaterThanOrEqual(0.2);
      }
    }
    map.dispose();
  });

  it("hitAt names the tile under a ground point, and locate finds it again", () => {
    const scene = full(36, 25);
    const map = shown(scene);
    const layout = mapLayout(36, 25);
    const city = scene.cities[0];
    // Row 0, column 30: water in view.
    const water = 30;
    expect(scene.ground[water]).toBe(0);
    for (const [tile, label] of [
      [city.tile, city.name],
      [water, "Water"],
    ] as const) {
      const ground = scene.ground[tile] as MapGround;
      const c = tileCentre(layout, tile);
      const hit = map.hitAt(down(c.x, footingOf(ground), c.z));
      expect(hit).toEqual({
        target: { kind: "tile", tile },
        label,
        at: { x: c.x, y: footingOf(ground), z: c.z },
        radius: RING_RADIUS,
      });
      expect(map.locate({ kind: "tile", tile })).toEqual(hit);
    }
    expect(footingOf(0)).toBe(WATER_TOP);
    map.dispose();
  });

  it("hitAt and locate know nothing beyond the map", () => {
    const map = new HexMapSystem();
    expect(map.hitAt({ x: 0, z: 0 })).toBeNull();
    expect(map.locate({ kind: "tile", tile: 0 })).toBeNull();
    expect(map.marks()).toBeNull();
    expect(map.layout()).toBeNull();
    expect(map.tileCount()).toBe(0);
    const scene = full(36, 25);
    map.show(scene);
    expect(map.hitAt({ x: 50, z: 0 })).toBeNull();
    expect(map.hitAt({ x: 0, z: -50 })).toBeNull();
    expect(map.locate({ kind: "tile", tile: 36 * 25 })).toBeNull();
    expect(map.locate({ kind: "tile", tile: -1 })).toBeNull();
    expect(map.locate({ kind: "company", seat: 0 })).toBeNull();
    expect(map.locate({ kind: "tile", tile: 36 * 25 - 1 })?.target).toEqual({ kind: "tile", tile: 36 * 25 - 1 });
    expect(map.marks()).toEqual(cityMarks(mapLayout(36, 25), scene));
    map.dispose();
  });

  it("the same scene again changes nothing; one of the same map keeps the layout", () => {
    const scene = full(36, 25);
    const map = shown(scene);
    const layout = map.layout();
    const children = [...map.root.children];
    const versions = children.map((child) => (child as THREE.InstancedMesh).instanceMatrix.version);
    map.show(scene);
    expect(map.layout()).toBe(layout);
    expect(map.root.children).toEqual(children);
    expect(children.map((child) => (child as THREE.InstancedMesh).instanceMatrix.version)).toEqual(versions);
    // Another scene of the same map (the fog moved on, say): the same layout, the same terrain meshes, redrawn.
    const next = full(36, 25);
    map.show(next);
    expect(map.layout()).toBe(layout);
    for (const name of TERRAIN) expect(children).toContain(meshNamed(map, name));
    map.dispose();
  });

  it("another size is laid out anew and frees the old meshes", () => {
    const map = shown(full(36, 25));
    const layout = map.layout();
    const old = TERRAIN.map((name) => meshNamed(map, name));
    const disposed = old.map((mesh) => vi.spyOn(mesh, "dispose"));
    map.show(full(128, 80));
    for (const spy of disposed) expect(spy).toHaveBeenCalledTimes(1);
    for (const mesh of old) expect(mesh.parent).toBeNull();
    expect(map.layout()).not.toBe(layout);
    expect(map.layout()).toEqual(mapLayout(128, 80));
    for (const name of TERRAIN) expect(meshNamed(map, name).instanceMatrix.count).toBe(128 * 80);
    // Another run on a map of the same size is another map too.
    const larger = map.layout();
    map.show(full(128, 80, "another run"));
    expect(map.layout()).not.toBe(larger);
    map.dispose();
  });

  it("a city or banner mesh is made when first needed, and anew only when it must hold more", () => {
    const one = handScene({ width: 9, height: 9, cities: [{ type: "techValley", col: 1, row: 1 }] });
    const three = handScene({
      width: 9,
      height: 9,
      cities: [1, 4, 7].map((col) => ({ type: "techValley" as const, col, row: 4 })),
      offices: [{ seat: 0, cityId: 0, hq: true }],
    });
    const map = new HexMapSystem();
    map.show(one);
    expect(map.root.getObjectByName("map:city:offshoreHub")).toBeUndefined();
    expect(map.root.getObjectByName("map:banners")).toBeUndefined();
    const small = meshNamed(map, "map:city:techValley");
    const freed = vi.spyOn(small, "dispose");
    map.show(three);
    const large = meshNamed(map, "map:city:techValley");
    expect(large).not.toBe(small);
    expect(freed).toHaveBeenCalledTimes(1);
    expect(large.count).toBe(3);
    const banners = meshNamed(map, "map:banners");
    map.show(one);
    expect(meshNamed(map, "map:city:techValley")).toBe(large);
    expect(large.count).toBe(1);
    // Nothing to hold: kept, and not drawn.
    expect(meshNamed(map, "map:banners")).toBe(banners);
    expect(banners.count).toBe(0);
    expect(banners.visible).toBe(false);
    map.dispose();
  });

  it("nothing moves, and dispose takes everything down", () => {
    const map = new HexMapSystem();
    const stage = new THREE.Scene();
    stage.add(map.root);
    expect(map.root.name).toBe("map");
    expect(map.busy()).toBe(false);
    for (const scene of [full(36, 25), full(128, 80), four()]) {
      map.show(scene);
      map.update(0.016, 0.016);
      expect(map.busy()).toBe(false);
    }
    const meshes = map.root.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
    for (const mesh of meshes) expect(mesh.frustumCulled).toBe(false);
    const freed = meshes.map((mesh) => vi.spyOn(mesh, "dispose"));
    map.dispose();
    for (const spy of freed) expect(spy).toHaveBeenCalledTimes(1);
    expect(map.root.children).toEqual([]);
    expect(map.root.parent).toBeNull();
    expect(map.tileCount()).toBe(0);
    expect(map.hitAt({ x: 0, z: 0 })).toBeNull();
  });
});
