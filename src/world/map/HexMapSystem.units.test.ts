import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { STEEL } from "../core/colors";
import { colourOf } from "../market/MarketSystem";
import type { MapGround, MapScene, MapUnitMark, Vec2 } from "../types";
import { ISO_LEAN } from "./hexPicking";
import { HexMapSystem, MAP_DRAW_CEILING } from "./HexMapSystem";
import { PLAYER_COLOUR, tileColour } from "./mapLook";
import { TILE_TOP, UNIT_RADIUS, UNIT_SLOTS, UNIT_TOP, mapLayout, tileCentre } from "./mapLayout";
import { unitGeometry } from "./mapPieces";
import { handScene } from "./testKit";

// down(), full(), shown(), casters() and the readers below are HexMapSystem.test.ts's, copied: that file exports nothing.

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

/** Instance buffers hold float32: positions read back from them are compared to this many decimals. */
const F32 = 4;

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

// ── The teams ──

const UNITS = "map:units";

/** Nine vans on six tiles in view (rows 0 to 4 of the 36-wide map, 0 and 1 of the 128-wide), none on water. */
const MARKS: readonly MapUnitMark[] = [
  { seat: 0, tile: 1, slot: 0 },
  { seat: 0, tile: 1, slot: 1 },
  { seat: 2, tile: 1, slot: 2 },
  { seat: 3, tile: 1, slot: 3 },
  { seat: 1, tile: 5, slot: 0 },
  { seat: 3, tile: 40, slot: 0 },
  { seat: 0, tile: 77, slot: 0 },
  { seat: 2, tile: 110, slot: 0 },
  { seat: 1, tile: 151, slot: 0 },
];

/** The scene with vans on six tiles in view. */
const withMarks = (scene: MapScene, marks: readonly MapUnitMark[] = MARKS): MapScene => ({ ...scene, units: marks });

/** The scene with these tiles drawn as reached. */
const withReach = (scene: MapScene, tiles: readonly number[]): MapScene => {
  const reach = new Uint8Array(scene.width * scene.height);
  for (const tile of tiles) reach[tile] = 1;
  return { ...scene, reach };
};

describe("dev teams on the hex map", () => {
  it("at most eleven meshes and 23 draw calls with teams on the map", () => {
    for (const [width, height] of [[36, 25], [128, 80]] as const) {
      const map = shown(withMarks(full(width, height)));
      // The vans' mesh is among those counted.
      expect(meshNamed(map, UNITS).visible).toBe(true);
      expect(map.meshCount()).toBeLessThanOrEqual(11);
      expect(map.meshCount() + casters(map) + 4).toBeLessThanOrEqual(23);
      expect(map.meshCount() + casters(map) + 4).toBeLessThan(MAP_DRAW_CEILING);
      map.dispose();
    }
  });

  it("no team, no mesh for them", () => {
    const scene = full(36, 25);
    expect(scene.units).toEqual([]);
    const map = shown(scene);
    expect(map.root.getObjectByName(UNITS)).toBeUndefined();
    expect(map.meshCount()).toBeLessThanOrEqual(10);
    // Nor for the same map again, a year on.
    map.show(full(36, 25));
    expect(map.root.getObjectByName(UNITS)).toBeUndefined();
    map.dispose();
  });

  it("a van for each mark, in its company's colour, at its slot", () => {
    // The kit gives each tile's teams its places in the order they are listed.
    const hand = handScene({
      width: 9,
      height: 9,
      cities: [{ type: "techValley", col: 4, row: 4 }],
      offices: [{ seat: 0, cityId: 0, hq: true }],
      units: [
        { seat: 3, tile: 40 },
        { seat: 0, tile: 12 },
        { seat: 1, tile: 40 },
        { seat: 0, tile: 40 },
        { seat: 2, tile: 40 },
        { seat: 2, tile: 40 },
      ],
    });
    expect(hand.units).toEqual([
      { seat: 0, tile: 12, slot: 0 },
      { seat: 3, tile: 40, slot: 0 },
      { seat: 1, tile: 40, slot: 1 },
      { seat: 0, tile: 40, slot: 2 },
      { seat: 2, tile: 40, slot: 3 },
    ]);
    for (const scene of [withMarks(full(36, 25)), withMarks(full(128, 80)), hand]) {
      const map = shown(scene);
      const layout = mapLayout(scene.width, scene.height);
      const vans = meshNamed(map, UNITS);
      expect(vans.geometry).toBe(unitGeometry());
      expect(vans.visible).toBe(true);
      expect(vans.frustumCulled).toBe(false);
      expect(vans.count).toBe(scene.units.length);
      scene.units.forEach((mark, index) => {
        const where = `van ${index} of ${scene.runId}`;
        const position = new THREE.Vector3();
        const turn = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        vans.getMatrixAt(index, new THREE.Matrix4()).decompose(position, turn, scale);
        const c = tileCentre(layout, mark.tile);
        const slot = UNIT_SLOTS[mark.slot];
        expect(position.x, where).toBeCloseTo(c.x + slot.x, F32);
        expect(position.y, where).toBeCloseTo(TILE_TOP, F32);
        expect(position.z, where).toBeCloseTo(c.z + slot.z, F32);
        // Every van the same size and the same way round.
        expect(scale.toArray(), where).toEqual([1, 1, 1]);
        expect(turn.toArray(), where).toEqual([0, 0, 0, 1]);
        expect(colourAt(vans, index), where).toBe(companyColour(scene, mark.seat));
      });
      map.dispose();
    }
    // A mark with no place on its tile (the scene builder makes none) is not drawn.
    const odd = shown(withMarks(full(36, 25), [...MARKS, { seat: 1, tile: 1, slot: 4 }]));
    expect(meshNamed(odd, UNITS).count).toBe(MARKS.length);
    odd.dispose();
  });

  it("a van is never picked: under any pixel of one, the tile found is its own", () => {
    // The picker knows nothing of the vans. On open land only the ground is under them; on the fullest tile there
    // can be, a city's piece and four banners stand round them too.
    const units = [0, 1, 2, 3].map((seat) => ({ seat, tile: 40 }));
    const scenes = [handScene({ width: 9, height: 9, units })];
    for (const type of ["consumerMetro", "offshoreHub"] as const) {
      for (const hq of [true, false]) {
        const offices = [0, 1, 2, 3].map((seat) => ({ seat, cityId: 0, hq }));
        scenes.push(handScene({ width: 9, height: 9, cities: [{ type, col: 4, row: 4 }], offices, units }));
      }
    }
    for (const [which, scene] of scenes.entries()) {
      const map = shown(scene);
      expect(meshNamed(map, UNITS).count).toBe(4);
      const c = tileCentre(mapLayout(9, 9), 40);
      const astray: string[] = [];
      for (const [index, slot] of UNIT_SLOTS.entries()) {
        // Round the van's place, at its edge and half-way in, from the ground to UNIT_TOP.
        for (let turn = 0; turn < 8; turn++) {
          for (const out of [0, UNIT_RADIUS / 2, UNIT_RADIUS]) {
            for (const h of [0, UNIT_TOP / 2, UNIT_TOP]) {
              const x = c.x + slot.x + out * Math.cos((turn * Math.PI) / 4);
              const z = c.z + slot.z + out * Math.sin((turn * Math.PI) / 4);
              const hit = map.hitAt(down(x, TILE_TOP + h, z));
              if (hit?.target.kind !== "tile" || hit.target.tile !== 40) astray.push(`scene ${which}, place ${index}, turn ${turn}, ${out} out, ${h} up`);
            }
          }
        }
      }
      // And under every point of the piece itself, as it is built, at each of its places.
      const piece = unitGeometry().getAttribute("position");
      for (const [index, slot] of UNIT_SLOTS.entries()) {
        for (let i = 0; i < piece.count; i++) {
          const hit = map.hitAt(down(c.x + slot.x + piece.getX(i), TILE_TOP + piece.getY(i), c.z + slot.z + piece.getZ(i)));
          if (hit?.target.kind !== "tile" || hit.target.tile !== 40) astray.push(`scene ${which}, place ${index}, point ${i} of the piece`);
        }
      }
      expect(piece.count).toBeGreaterThan(8);
      expect(astray).toEqual([]);
      map.dispose();
    }
  });

  it("the vans cast shadows", () => {
    const plain = shown(full(36, 25));
    const map = shown(withMarks(full(36, 25)));
    expect(meshNamed(map, UNITS).castShadow).toBe(true);
    // One more caster than the same map with no team: the shadow pass draws the vans once.
    expect(casters(map)).toBe(casters(plain) + 1);
    plain.dispose();
    map.dispose();
  });

  it("the reach is drawn brighter through the tiles' own colours, at no extra draw call", () => {
    const plain = full(36, 25);
    // Land in view with no owner, hills and water in view with one; land only seen; an unexplored tile.
    const reached = [13, 20, 30, 472, 469];
    expect(reached.map((tile) => [plain.ground[tile], plain.fog[tile], plain.owner[tile]])).toEqual([
      [1, 2, -1],
      [2, 2, 0],
      [0, 2, 2],
      [1, 1, -1],
      [3, 0, -1],
    ]);
    const lit = withReach(plain, reached);
    const before = shown(plain);
    const map = shown(lit);
    const colourOn = (which: HexMapSystem, tile: number): number => {
      const { mesh, index } = tileInstance(which, plain, tile);
      return colourAt(mesh, index);
    };
    const others = [0, 1, 2, 3, 10, 12, 14, 19, 21, 35, 36, 467, 470, 471, 473, 36 * 24, 36 * 25 - 1];
    for (const tile of [...reached, ...others]) {
      const owner = plain.owner[tile];
      const tint = owner >= 0 ? companyColour(plain, owner) : null;
      const ground = plain.ground[tile] as MapGround;
      const isReached = reached.includes(tile);
      expect(colourOn(map, tile), `tile ${tile}`).toBe(tileColour(ground, plain.fog[tile], tint, isReached));
      // The others are as on the map with no reach; a reached tile differs from it, but one not explored yet.
      expect(colourOn(before, tile), `tile ${tile}`).toBe(tileColour(ground, plain.fog[tile], tint));
      if (!isReached || ground === 3) expect(colourOn(map, tile), `tile ${tile}`).toBe(colourOn(before, tile));
      else expect(colourOn(map, tile), `tile ${tile}`).not.toBe(colourOn(before, tile));
    }
    expect(colourOn(map, 469)).toBe(STEEL);
    // No mesh for it: the same meshes, the same count, the same casters.
    expect(map.meshCount()).toBe(before.meshCount());
    expect(casters(map)).toBe(casters(before));
    expect(map.root.children.map((child) => child.name)).toEqual(before.root.children.map((child) => child.name));
    // The reach gone again, the tiles go back to their own colours.
    map.show(full(36, 25));
    for (const tile of reached) expect(colourOn(map, tile), `tile ${tile}`).toBe(colourOn(before, tile));
    before.dispose();
    map.dispose();

    // The kit's reach is a list of tiles: 1 on each in the scene, null with none.
    const hand = handScene({ width: 9, height: 9, reach: [41, 40] });
    expect(Array.from(hand.reach ?? []).flatMap((value, tile) => (value === 1 ? [tile] : []))).toEqual([40, 41]);
    expect(handScene({ width: 9, height: 9 }).reach).toBeNull();
    expect(handScene({ width: 9, height: 9, reach: [] }).reach).toBeNull();
  });

  it("the mesh grows to hold more", () => {
    const two = withMarks(full(36, 25), MARKS.slice(0, 2));
    const five = withMarks(full(36, 25), MARKS.slice(0, 5));
    const map = shown(two);
    const small = meshNamed(map, UNITS);
    expect(small.count).toBe(2);
    const freed = vi.spyOn(small, "dispose");
    map.show(five);
    const large = meshNamed(map, UNITS);
    expect(large).not.toBe(small);
    expect(freed).toHaveBeenCalledTimes(1);
    expect(small.parent).toBeNull();
    expect(large.count).toBe(5);
    expect(large.instanceMatrix.count).toBeGreaterThanOrEqual(5);
    expect(large.castShadow).toBe(true);
    // Fewer again: the larger mesh is kept, and only these drawn.
    map.show(withMarks(full(36, 25), MARKS.slice(0, 2)));
    expect(meshNamed(map, UNITS)).toBe(large);
    expect(large.count).toBe(2);
    expect(map.root.children.filter((child) => child.name === UNITS)).toHaveLength(1);
    map.dispose();
  });

  it("when the last van goes none is drawn, and the mesh count is as before the vans", () => {
    const map = shown(full(36, 25));
    const before = map.meshCount();
    const castersBefore = casters(map);
    map.show(withMarks(full(36, 25)));
    const vans = meshNamed(map, UNITS);
    expect(map.meshCount()).toBe(before + 1);
    // The same map with none: the mesh is kept, as the banners' is, and not drawn.
    map.show(full(36, 25));
    expect(meshNamed(map, UNITS)).toBe(vans);
    expect(vans.count).toBe(0);
    expect(vans.visible).toBe(false);
    expect(map.meshCount()).toBe(before);
    expect(casters(map)).toBe(castersBefore);
    // And drawn again when a team comes back.
    map.show(withMarks(full(36, 25), MARKS.slice(0, 1)));
    expect(meshNamed(map, UNITS)).toBe(vans);
    expect(vans.count).toBe(1);
    expect(vans.visible).toBe(true);
    map.dispose();
  });

  it("dispose takes the vans' mesh down too", () => {
    const map = new HexMapSystem();
    const stage = new THREE.Scene();
    stage.add(map.root);
    map.show(withMarks(full(36, 25)));
    const vans = meshNamed(map, UNITS);
    const freed = vi.spyOn(vans, "dispose");
    map.dispose();
    expect(freed).toHaveBeenCalledTimes(1);
    expect(vans.parent).toBeNull();
    expect(map.root.children).toEqual([]);
    expect(map.root.parent).toBeNull();
    // Shown again after that, the vans get a mesh of their own, and the old one is not freed twice.
    map.show(withMarks(full(36, 25)));
    expect(meshNamed(map, UNITS)).not.toBe(vans);
    expect(freed).toHaveBeenCalledTimes(1);
    map.dispose();
  });
});
