import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { colourOf } from "../market/MarketSystem";
import type { MapGround, MapScene } from "../types";
import { HexMapSystem } from "./HexMapSystem";
import { PLAYER_COLOUR, tileColour } from "./mapLook";
import { handScene } from "./testKit";

/** The tiles the path covers in the map below: a lit one, a hills one, a tinted one, a seen one, a plain one. */
const WIDTH = 14;
const HEIGHT = 12;

/**
 * A map with every kind of tile a path may cross: water, land and hills; in view with an owner's tint and without;
 * only seen; not explored yet; the focused team's reach lit on some. Ground: hills on every seventh tile, water on
 * every thirteenth, land else. In view on the first eight rows, seen on the next two (odd columns not explored from
 * row 10).
 */
const ground = (tile: number): 0 | 1 | 2 => (tile % 13 === 0 ? 0 : tile % 7 === 0 ? 2 : 1);
const fogOf = (tile: number): 0 | 1 | 2 => {
  const row = Math.floor(tile / WIDTH);
  return row < 8 ? 2 : row < 10 ? 1 : tile % 2 === 0 ? 1 : 0;
};
const REACH = [15, 16, 17, 29, 30, 31, 43, 44];
const scene = (extra: Partial<Parameters<typeof handScene>[0]> = {}): MapScene =>
  handScene({
    width: WIDTH,
    height: HEIGHT,
    ground,
    fog: fogOf,
    owner: (tile) => (tile % 5 === 0 ? tile % 4 : -1),
    cities: [{ type: "consumerMetro", col: 3, row: 3 }],
    offices: [{ seat: 0, cityId: 0, hq: true }],
    units: [
      { seat: 0, tile: 16 },
      { seat: 1, tile: 30 },
    ],
    reach: REACH,
    ...extra,
  });

const shown = (value: MapScene): HexMapSystem => {
  const map = new HexMapSystem();
  map.show(value);
  return map;
};

const TERRAIN = ["map:water", "map:land", "map:hills"] as const;
const meshNamed = (map: HexMapSystem, name: string): THREE.InstancedMesh => {
  const mesh = map.root.getObjectByName(name);
  if (!(mesh instanceof THREE.InstancedMesh)) throw new Error(`no instanced mesh named ${name}`);
  return mesh;
};
const terrainOf = (value: number): (typeof TERRAIN)[number] => TERRAIN[value === 3 ? 1 : value];

/** Where a tile is drawn: its ground's mesh, and its place among that mesh's instances (the tiles of its ground before it). */
const instanceOf = (map: HexMapSystem, value: MapScene, tile: number): { readonly mesh: THREE.InstancedMesh; readonly index: number } => {
  const name = terrainOf(value.ground[tile] as number);
  let index = 0;
  for (let each = 0; each < tile; each++) if (terrainOf(value.ground[each] as number) === name) index += 1;
  return { mesh: meshNamed(map, name), index };
};

/** The colour of every instance of each terrain mesh, as the buffers hold it. */
const coloursOf = (map: HexMapSystem): Float32Array[] => TERRAIN.map((name) => (meshNamed(map, name).instanceColor as THREE.InstancedBufferAttribute).array.slice() as Float32Array);
const versionsOf = (map: HexMapSystem): number[] => TERRAIN.map((name) => (meshNamed(map, name).instanceColor as THREE.InstancedBufferAttribute).version);
/** An array's bytes, so that a colour restored is compared bit for bit (a -0 is not a 0). */
const bytesOf = (array: ArrayLike<number> & { readonly buffer: ArrayBufferLike; readonly byteOffset: number; readonly byteLength: number }): string =>
  Array.from(new Uint8Array(array.buffer, array.byteOffset, array.byteLength)).join(",");
const bytes = (arrays: Float32Array[]): string[] => arrays.map(bytesOf);

/** What the instance of a tile on the path is written as, by the map's own colour function. */
const onPath = (value: MapScene, tile: number): number => {
  const owner = value.owner[tile] as number;
  const tint = owner >= 0 ? colourOf(value.companies[owner], PLAYER_COLOUR) : null;
  return tileColour(value.ground[tile] as MapGround, value.fog[tile] as number, tint, value.reach?.[tile] === 1, true);
};

/** The buffers as `before` holds them with the instances of these tiles written as the path's colours. */
const expectedWith = (map: HexMapSystem, value: MapScene, before: Float32Array[], tiles: readonly number[]): Float32Array[] => {
  const expected = before.map((array) => array.slice());
  for (const tile of tiles) {
    const { index } = instanceOf(map, value, tile);
    const kind = TERRAIN.indexOf(terrainOf(value.ground[tile] as number));
    new THREE.Color().setHex(onPath(value, tile)).toArray(expected[kind] as Float32Array, index * 3);
  }
  return expected;
};

/** A land tile in reach and in view, a hills tile, one with an owner's tint, one only seen, and a plain one in view. */
const PATH = [16, 28, 20, 8 * WIDTH + 2, 31];

const meshes = (map: HexMapSystem): number => {
  let count = 0;
  map.root.traverseVisible((node) => {
    if ((node as THREE.Mesh).isMesh) count += 1;
  });
  return count;
};
const casters = (map: HexMapSystem): number => {
  let count = 0;
  map.root.traverseVisible((node) => {
    if ((node as THREE.Mesh).isMesh && node.castShadow) count += 1;
  });
  return count;
};

describe("the hex map system's path", () => {
  it("the path's tiles are the kinds of tile the checks below mean to cover", () => {
    const value = scene();
    // A path across ground in each state, so a test of colours is a test of all of them.
    expect(PATH.map((tile) => ground(tile))).toContain(2);
    expect(PATH.map((tile) => fogOf(tile))).toEqual(expect.arrayContaining([1, 2]));
    expect(PATH.some((tile) => value.owner[tile] !== -1)).toBe(true);
    expect(PATH.some((tile) => value.reach?.[tile] === 1)).toBe(true);
    expect(PATH.some((tile) => value.reach?.[tile] !== 1)).toBe(true);
  });

  it("setPath colours exactly the path's instances, and setPath(null) restores them byte for byte", () => {
    const value = scene();
    const map = shown(value);
    const before = coloursOf(map);
    const versions = versionsOf(map);

    expect(map.setPath(PATH)).toBe(true);
    const during = coloursOf(map);
    // The path's instances are the path colours, as the map's own colour function says; every other one is as it was.
    expect(during).toEqual(expectedWith(map, value, before, PATH));
    for (const tile of PATH) {
      const { mesh, index } = instanceOf(map, value, tile);
      expect(mesh.getColorAt(index, new THREE.Color()).getHex(), `tile ${tile}`).toBe(new THREE.Color().setHex(onPath(value, tile)).getHex());
    }
    // Only the meshes that hold a path tile are uploaded again.
    const touched = new Set(PATH.map((tile) => TERRAIN.indexOf(terrainOf(value.ground[tile] as number))));
    expect(touched.size).toBeGreaterThanOrEqual(2);
    versionsOf(map).forEach((version, kind) => {
      if (touched.has(kind)) expect(version, TERRAIN[kind]).toBeGreaterThan(versions[kind] as number);
      else expect(version, TERRAIN[kind]).toBe(versions[kind]);
    });

    expect(map.setPath(null)).toBe(true);
    expect(bytes(coloursOf(map))).toEqual(bytes(before));
    // Nothing to take off a map with no path.
    expect(map.setPath(null)).toBe(false);
    expect(map.setPath([])).toBe(false);
    map.dispose();
  });

  it("the path is replaced, not added to: the tiles of the last path go back to their own colours", () => {
    const value = scene();
    const map = shown(value);
    const before = coloursOf(map);
    map.setPath([16, 17, 18]);
    expect(map.setPath([18, 19, 20])).toBe(true);
    expect(bytes(coloursOf(map))).toEqual(bytes(expectedWith(map, value, before, [18, 19, 20])));
    // A path of the same tiles again changes nothing and uploads nothing.
    const versions = versionsOf(map);
    expect(map.setPath([18, 19, 20])).toBe(false);
    expect(versionsOf(map)).toEqual(versions);
    // The empty path is no path.
    expect(map.setPath([])).toBe(true);
    expect(bytes(coloursOf(map))).toEqual(bytes(before));
    map.dispose();
  });

  it("a show() after setPath keeps the path", () => {
    const first = scene();
    const map = shown(first);
    map.setPath(PATH);

    // Another year of the same map: the reach moves, the teams move, an owner changes. Every colour is written again.
    const next = scene({ reach: [28, 29, 30, 31], units: [{ seat: 0, tile: 29 }], owner: (tile) => (tile % 3 === 0 ? tile % 4 : -1) });
    map.show(next);
    const fresh = shown(next);
    const plain = coloursOf(fresh);
    expect(bytes(coloursOf(map))).toEqual(bytes(expectedWith(map, next, plain, PATH)));

    // The path is the new scene's colours, not the old one's: the owners and the reach it was drawn over are the new ones.
    for (const tile of PATH) {
      const { mesh, index } = instanceOf(map, next, tile);
      expect(mesh.getColorAt(index, new THREE.Color()).getHex(), `tile ${tile}`).toBe(new THREE.Color().setHex(onPath(next, tile)).getHex());
    }
    // And taking it off then gives the new scene's plain colours, byte for byte.
    expect(map.setPath(null)).toBe(true);
    expect(bytes(coloursOf(map))).toEqual(bytes(plain));
    map.dispose();
    fresh.dispose();
  });

  it("a show() of the same object again changes nothing, the path included", () => {
    const value = scene();
    const map = shown(value);
    map.setPath(PATH);
    const during = bytes(coloursOf(map));
    map.show(value);
    expect(bytes(coloursOf(map))).toEqual(during);
    map.dispose();
  });

  it("another map has no path: its tiles are not the old map's", () => {
    const map = shown(scene());
    map.setPath(PATH);
    const other = handScene({ width: 9, height: 9, ground: (tile) => (tile % 3) as 0 | 1 | 2 });
    map.show(other);
    const fresh = shown(other);
    expect(bytes(coloursOf(map))).toEqual(bytes(coloursOf(fresh)));
    expect(map.setPath(null)).toBe(false);
    // The same size with another run is another map as well.
    map.setPath([1, 2]);
    const rerun = handScene({ width: 9, height: 9, runId: "another run" });
    map.show(rerun);
    expect(bytes(coloursOf(map))).toEqual(bytes(coloursOf(shown(rerun))));
    map.dispose();
    fresh.dispose();
  });

  it("draw calls and busy() are unchanged", () => {
    const value = scene();
    const map = shown(value);
    const plain = { meshes: meshes(map), casters: casters(map), children: map.root.children.length };
    const counts = (): number[] => map.root.children.map((child) => (child as THREE.InstancedMesh).count);
    const matrices = (): string[] => map.root.children.map((child) => bytesOf((child as THREE.InstancedMesh).instanceMatrix.array as Float32Array));
    const drawn = counts();
    const placed = matrices();

    map.setPath(PATH);
    expect(meshes(map)).toBe(plain.meshes);
    expect(casters(map)).toBe(plain.casters);
    expect(map.root.children).toHaveLength(plain.children);
    expect(map.busy()).toBe(false);
    map.update(0.016, 1);
    expect(map.busy()).toBe(false);
    // Nothing is added, hidden or moved: the path is colours in the buffers the tiles already have.
    expect(counts()).toEqual(drawn);
    expect(matrices()).toEqual(placed);
    // Six meshes on this map: the three terrains, one city type, the banners and the vans; the last three cast.
    expect(plain.meshes).toBe(6);
    expect(plain.casters).toBe(3);

    map.setPath(null);
    expect(meshes(map)).toBe(plain.meshes);
    expect(map.busy()).toBe(false);
    map.dispose();
  });

  it("a tile not explored yet is never recoloured: the path keeps the fog's colour", () => {
    const value = scene();
    const map = shown(value);
    const before = coloursOf(map);
    const unexplored = Array.from({ length: WIDTH * HEIGHT }, (_, tile) => tile).filter((tile) => value.fog[tile] === 0);
    expect(unexplored.length).toBeGreaterThan(3);
    map.setPath(unexplored);
    expect(bytes(coloursOf(map))).toEqual(bytes(before));
    map.dispose();
  });

  it("tiles the map lacks, and numbers that are no tile, are left out; a tile named twice is coloured once", () => {
    const value = scene();
    const map = shown(value);
    const before = coloursOf(map);
    expect(map.setPath([-1, 1.5, Number.NaN, WIDTH * HEIGHT, 1e9, 16, 16, 17])).toBe(true);
    expect(bytes(coloursOf(map))).toEqual(bytes(expectedWith(map, value, before, [16, 17])));
    expect(map.setPath([-1, Number.NaN])).toBe(true);
    expect(bytes(coloursOf(map))).toEqual(bytes(before));
    map.dispose();
  });

  it("with no map shown, and once taken down, there is nothing to colour", () => {
    const map = new HexMapSystem();
    expect(map.setPath(PATH)).toBe(false);
    map.show(scene());
    expect(map.setPath(PATH)).toBe(true);
    map.dispose();
    expect(map.setPath(PATH)).toBe(false);
    expect(map.setPath(null)).toBe(false);
  });
});
