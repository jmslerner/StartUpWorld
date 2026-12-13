/**
 * The path of a walk on the map, drawn through the tiles' own colours: which instance of which terrain mesh each tile
 * is, the tiles on the path now, and the writing and restoring of their colours. Like the dev team's reach, the path
 * adds no mesh and no draw call, and nothing here moves: a frame is asked for by whoever sets a path (the world), and
 * the loop rests again by itself. It holds only tile numbers, never the rules' state.
 */
import * as THREE from "three";

/** A tile's colour as the map draws it, told whether the tile is on the path. */
export type TileHex = (tile: number, onPath: boolean) => number;

const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((tile, at) => tile === b[at]);

export class PathPaint {
  /** Per tile: the terrain mesh it is drawn in (0 water, 1 land, 2 hills), and its place among that mesh's instances. */
  private kind = new Uint8Array(0);
  private slot = new Int32Array(0);
  /** The tiles on the path now, in the order given, each once. */
  private tiles: readonly number[] = [];
  private readonly colour = new THREE.Color();

  /** A map of `count` tiles is about to be drawn: its tiles are told one by one with `put`. */
  reset(count: number): void {
    if (this.kind.length === count) return;
    this.kind = new Uint8Array(count);
    this.slot = new Int32Array(count);
  }

  /** Where a tile of the map is drawn. */
  put(tile: number, kind: number, slot: number): void {
    this.kind[tile] = kind;
    this.slot[tile] = slot;
  }

  /** The path's tiles belong to a map that is gone: there is no path. */
  forget(): void {
    this.tiles = [];
  }

  /**
   * These tiles are the path from now on: the last path's tiles go back to their own colours and these are drawn in the
   * path's. A number that is no tile of the map is left out, and a tile named twice is the path's once. False when
   * that is the path already, and nothing was written.
   */
  set(tiles: readonly number[] | null, terrain: readonly THREE.InstancedMesh[], hex: TileHex): boolean {
    const next = this.clean(tiles);
    if (same(next, this.tiles)) return false;
    const touched = new Set<number>();
    for (const tile of this.tiles) this.write(terrain, tile, hex(tile, false), touched);
    this.tiles = next;
    for (const tile of next) this.write(terrain, tile, hex(tile, true), touched);
    // Only the meshes that hold one of these tiles are uploaded again.
    for (const kind of touched) {
      const colours = terrain[kind]?.instanceColor;
      if (colours) colours.needsUpdate = true;
    }
    return true;
  }

  /**
   * The map was drawn again, every tile in its own colour: the path goes over them once more. The meshes are marked for
   * upload by the drawing that wrote them.
   */
  repaint(terrain: readonly THREE.InstancedMesh[], hex: TileHex): void {
    for (const tile of this.tiles) this.write(terrain, tile, hex(tile, true));
  }

  private clean(tiles: readonly number[] | null): number[] {
    if (tiles === null) return [];
    const kept = new Set<number>();
    for (const tile of tiles) if (Number.isInteger(tile) && tile >= 0 && tile < this.kind.length) kept.add(tile);
    return [...kept];
  }

  private write(terrain: readonly THREE.InstancedMesh[], tile: number, hex: number, touched?: Set<number>): void {
    const kind = this.kind[tile] as number;
    terrain[kind]?.setColorAt(this.slot[tile] as number, this.colour.setHex(hex));
    touched?.add(kind);
  }
}
