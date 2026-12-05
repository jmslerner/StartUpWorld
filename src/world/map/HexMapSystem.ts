/**
 * The map career's hex map, drawn in eleven instanced meshes at any size: the tiles in three (water, land and hills;
 * a tile not explored yet is land, in the fog's colour), the cities in one per type, every company's banners in one,
 * and every dev team's van in one. So a frame costs the same few draw calls on a 36 × 25 map as on a 128 × 80 one.
 * The reach of the focused team and the path of the walk it would take cost none: both are drawn through the tiles' own
 * colours.
 *
 * It is not an office frame: applyFrame does nothing, and nothing on it moves. The world hands it a map scene (show),
 * and asks it what lies under a ground point (hitAt) and where a tile stands (locate): the interaction layer's ground
 * picker, since a tile is found by arithmetic and never registered.
 */
import * as THREE from "three";
import { vertexMat } from "../core/palette";
import { colourOf } from "../market/MarketSystem";
import type { GroundHit, InteractableTarget, MapCity, MapCityType, MapGround, MapScene, Vec2, WorldFrame, WorldSystem } from "../types";
import { pickColumns, pickTile, type PickColumn } from "./hexPicking";
import {
  HQ_SCALE,
  OFFICE_SLOTS,
  RING_RADIUS,
  TILE_TOP,
  UNIT_SLOTS,
  cityMarks,
  footingOf,
  mapLayout,
  tileCentre,
  type MapLayout,
  type MapMarks,
} from "./mapLayout";
import { CITY_SEEN, PLAYER_COLOUR, tileColour } from "./mapLook";
import { PathPaint } from "./mapPath";
import { bannerGeometry, cityGeometry, tileGeometry, unitGeometry } from "./mapPieces";
import { MAP_WORDS } from "./mapWords";

/**
 * The most draw calls a map may take: eleven meshes, the hover and selection rings two each, and on "high" each
 * caster (six city meshes, the banners and the vans) once more in the shadow pass: 23 at most, at any map size.
 */
export const MAP_DRAW_CEILING = 100;

/** The terrain meshes, by the ground they draw: water, land (and every tile not explored yet), hills. */
const TERRAIN_NAMES = ["map:water", "map:land", "map:hills"] as const;
const WHITE = 0xffffff;

/** The company in `seat`'s one colour, for its tint, its banner and its vans alike: the same in every year of the career. */
const companyColour = (scene: MapScene, seat: number): number => colourOf(scene.companies[seat], PLAYER_COLOUR);

export class HexMapSystem implements WorldSystem {
  readonly root = new THREE.Group();

  private scene: MapScene | null = null;
  private plan: MapLayout | null = null;
  /** What stands up on the map shown, as the picker sees it. Kept with the scene. */
  private columns: PickColumn[] = [];
  /** The city on each tile that has one, for its name on hover. */
  private cityOnTile = new Map<number, MapCity>();
  /** Water, land and hills, each with room for every tile of the map; made anew for another map. */
  private terrain: THREE.InstancedMesh[] = [];
  /** One mesh per city type, made when first needed and anew only to hold more. */
  private readonly cities = new Map<MapCityType, THREE.InstancedMesh>();
  private banners: THREE.InstancedMesh | null = null;
  /** The dev teams' vans: made when first needed and anew only to hold more, as the banners' is. */
  private units: THREE.InstancedMesh | null = null;
  /** The path of a walk, if one is shown, drawn through the tiles' colours. */
  private readonly route = new PathPaint();
  private readonly matrix = new THREE.Matrix4();
  private readonly colour = new THREE.Color();
  private readonly position = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    this.root.name = "map";
  }

  /**
   * Draw this map. The same object again changes nothing. Another of the same map (its width, height and run) keeps
   * the layout and the terrain meshes; another map is laid out anew, and the old terrain meshes are freed.
   */
  show(scene: MapScene): void {
    if (scene === this.scene) return;
    const last = this.scene;
    const sameMap = last !== null && last.width === scene.width && last.height === scene.height && last.runId === scene.runId;
    let plan = this.plan;
    if (plan === null || !sameMap) {
      plan = mapLayout(scene.width, scene.height);
      this.plan = plan;
      this.makeTerrain(scene.width * scene.height);
      // The tiles of a path are tiles of the map it was shown on.
      this.route.forget();
    }
    this.scene = scene;
    this.columns = pickColumns(plan, scene);
    this.cityOnTile = new Map();
    for (const city of scene.cities) if (!this.cityOnTile.has(city.tile)) this.cityOnTile.set(city.tile, city);
    this.drawTiles(scene, plan);
    // Every tile was written in its own colour: a path shown goes over them again.
    this.route.repaint(this.terrain, (tile, onPath) => this.tileHex(scene, tile, onPath));
    this.drawCities(scene, plan);
    this.drawBanners(scene, plan);
    this.drawUnits(scene, plan);
  }

  layout(): MapLayout | null {
    return this.plan;
  }

  /**
   * Draw these tiles as a walk's path, the last path's back in their own colours; null or none clears it. The path
   * is kept through every map of the same run, and ends with another. True when the map drawn changed (a frame is then
   * to be drawn), false when the path was the path already, with no map shown, and once taken down.
   */
  setPath(tiles: readonly number[] | null): boolean {
    const { scene } = this;
    return scene !== null && this.route.set(tiles, this.terrain, (tile, onPath) => this.tileHex(scene, tile, onPath));
  }

  /** The tile drawn at the pixel whose ground point (y = 0) is `point`: the city's name on it, else its ground's. */
  hitAt(point: Vec2): GroundHit | null {
    const { scene, plan } = this;
    if (scene === null || plan === null) return null;
    const tile = pickTile(plan, point, scene.ground, this.columns);
    return tile < 0 ? null : this.hitOn(scene, plan, tile);
  }

  /** Where a tile of the map shown stands now; null for anything else, a tile the map lacks included. */
  locate(target: InteractableTarget): GroundHit | null {
    const { scene, plan } = this;
    if (scene === null || plan === null || target.kind !== "tile") return null;
    const { tile } = target;
    if (!Number.isInteger(tile) || tile < 0 || tile >= scene.width * scene.height) return null;
    return this.hitOn(scene, plan, tile);
  }

  /** The points the city labels stand on, in world units; null before any map was shown. */
  marks(): MapMarks | null {
    return this.scene === null || this.plan === null ? null : cityMarks(this.plan, this.scene);
  }

  /** Meshes the map draws, the visible ones under its root (its own count for the check). */
  meshCount(): number {
    let count = 0;
    this.root.traverseVisible((node) => {
      if ((node as THREE.Mesh).isMesh) count += 1;
    });
    return count;
  }

  /** Width × height of the map shown; 0 before one. */
  tileCount(): number {
    return this.scene === null ? 0 : this.scene.width * this.scene.height;
  }

  applyFrame(next: WorldFrame, prev: WorldFrame | null): void {
    // The map is not an office frame.
    void next;
    void prev;
  }

  update(dt: number, elapsed: number): void {
    // Nothing on the map moves.
    void dt;
    void elapsed;
  }

  busy(): boolean {
    return false;
  }

  /** Take every mesh down and free its instance buffers; the pieces and the material are the art kit's to free. */
  dispose(): void {
    const kept = [this.banners, this.units].filter((mesh) => mesh !== null);
    for (const mesh of [...this.terrain, ...this.cities.values(), ...kept]) this.free(mesh);
    this.terrain = [];
    this.cities.clear();
    this.banners = null;
    this.units = null;
    this.scene = null;
    this.plan = null;
    this.columns = [];
    this.cityOnTile = new Map();
    this.route.forget();
    this.root.removeFromParent();
  }

  // ── Hits ──────────────────────────────────────────────────────────────────

  private hitOn(scene: MapScene, plan: MapLayout, tile: number): GroundHit {
    const c = tileCentre(plan, tile);
    const ground = scene.ground[tile] as MapGround;
    return {
      target: { kind: "tile", tile },
      label: this.cityOnTile.get(tile)?.name ?? MAP_WORDS.ground[ground],
      at: { x: c.x, y: footingOf(ground), z: c.z },
      radius: RING_RADIUS,
    };
  }

  // ── Drawing ───────────────────────────────────────────────────────────────

  /** A tile's colour on this map: its ground's, the fog's and its owner's, the reach's lightening, and the path's colour on a path. */
  private tileHex(scene: MapScene, tile: number, onPath: boolean): number {
    const owner = scene.owner[tile];
    const tint = owner >= 0 ? companyColour(scene, owner) : null;
    return tileColour(scene.ground[tile] as MapGround, scene.fog[tile], tint, scene.reach?.[tile] === 1, onPath);
  }

  /**
   * Every tile an instance, in tile order, of its ground's mesh, at its centre, in its ground's, fog's and owner's
   * colour: brighter where the scene's reach is 1.
   */
  private drawTiles(scene: MapScene, plan: MapLayout): void {
    const counts = [0, 0, 0];
    this.route.reset(scene.width * scene.height);
    for (let tile = 0; tile < scene.width * scene.height; tile++) {
      const ground = scene.ground[tile] as MapGround;
      const kind = ground === 3 ? 1 : ground;
      const mesh = this.terrain[kind];
      const index = counts[kind];
      counts[kind] = index + 1;
      this.route.put(tile, kind, index);
      const c = tileCentre(plan, tile);
      mesh.setMatrixAt(index, this.matrix.makeTranslation(c.x, 0, c.z));
      mesh.setColorAt(index, this.colour.setHex(this.tileHex(scene, tile, false)));
    }
    this.terrain.forEach((mesh, kind) => this.drawn(mesh, counts[kind]));
  }

  /** Each city an instance of its type's mesh, on its tile, white in view and grey where only seen. */
  private drawCities(scene: MapScene, plan: MapLayout): void {
    const needed = new Map<MapCityType, number>();
    for (const city of scene.cities) needed.set(city.type, (needed.get(city.type) ?? 0) + 1);
    for (const [type, count] of needed) {
      const held = this.cities.get(type);
      if (held && held.instanceMatrix.count >= count) continue;
      if (held) this.free(held);
      const mesh = this.instanced(cityGeometry(type), count, `map:city:${type}`);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.cities.set(type, mesh);
    }
    const counts = new Map<MapCityType, number>();
    for (const city of scene.cities) {
      const mesh = this.cities.get(city.type);
      if (!mesh) continue;
      const index = counts.get(city.type) ?? 0;
      counts.set(city.type, index + 1);
      const c = tileCentre(plan, city.tile);
      mesh.setMatrixAt(index, this.matrix.makeTranslation(c.x, TILE_TOP, c.z));
      mesh.setColorAt(index, this.colour.setHex(scene.fog[city.tile] === 2 ? WHITE : CITY_SEEN));
    }
    for (const [type, mesh] of this.cities) this.drawn(mesh, counts.get(type) ?? 0);
  }

  /**
   * A banner per office at its slot round its city, in its company's colour: an HQ's larger, and those on the left
   * slots (1 and 3) turned half round, so every flag flies away from its city.
   */
  private drawBanners(scene: MapScene, plan: MapLayout): void {
    const offices = scene.offices.filter((office) => OFFICE_SLOTS[office.slot] !== undefined);
    if (offices.length === 0 && this.banners === null) return;
    if (this.banners === null || this.banners.instanceMatrix.count < offices.length) {
      if (this.banners) this.free(this.banners);
      this.banners = this.instanced(bannerGeometry(), offices.length, "map:banners");
      this.banners.castShadow = true;
    }
    const banners = this.banners;
    offices.forEach((office, index) => {
      const c = tileCentre(plan, office.tile);
      const slot = OFFICE_SLOTS[office.slot];
      this.position.set(c.x + slot.x, TILE_TOP, c.z + slot.z);
      this.turn.setFromAxisAngle(this.up, office.slot === 1 || office.slot === 3 ? Math.PI : 0);
      this.size.setScalar(office.hq ? HQ_SCALE : 1);
      banners.setMatrixAt(index, this.matrix.compose(this.position, this.turn, this.size));
      banners.setColorAt(index, this.colour.setHex(companyColour(scene, office.seat)));
    });
    this.drawn(banners, offices.length);
  }

  /**
   * A van per dev team at its slot at the front of its tile, in its company's colour. With no team left the mesh is
   * kept, as the banners' is, and not drawn.
   */
  private drawUnits(scene: MapScene, plan: MapLayout): void {
    const marks = scene.units.filter((mark) => UNIT_SLOTS[mark.slot] !== undefined);
    if (marks.length === 0 && this.units === null) return;
    if (this.units === null || this.units.instanceMatrix.count < marks.length) {
      if (this.units) this.free(this.units);
      this.units = this.instanced(unitGeometry(), marks.length, "map:units");
      this.units.castShadow = true;
    }
    const units = this.units;
    marks.forEach((mark, index) => {
      const c = tileCentre(plan, mark.tile);
      const slot = UNIT_SLOTS[mark.slot];
      units.setMatrixAt(index, this.matrix.makeTranslation(c.x + slot.x, TILE_TOP, c.z + slot.z));
      units.setColorAt(index, this.colour.setHex(companyColour(scene, mark.seat)));
    });
    this.drawn(units, marks.length);
  }

  // ── Meshes ────────────────────────────────────────────────────────────────

  /** Water, land and hills anew, each with room for `tiles` instances; the old ones taken down and freed. */
  private makeTerrain(tiles: number): void {
    for (const mesh of this.terrain) this.free(mesh);
    this.terrain = ([0, 1, 2] as const).map((ground) => {
      const mesh = this.instanced(tileGeometry(ground), tiles, TERRAIN_NAMES[ground]);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      return mesh;
    });
  }

  /**
   * An instanced mesh of a cached piece in the shared vertex-colour material, with room for `capacity` and none drawn
   * yet. Its colours exist from the start, so it is never drawn without them; it is never culled, its instances
   * spread over the whole map.
   */
  private instanced(geometry: THREE.BufferGeometry, capacity: number, name: string): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, vertexMat(), capacity);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    this.root.add(mesh);
    return mesh;
  }

  /** `count` instances written: drawn while there is any, and uploaded. */
  private drawn(mesh: THREE.InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** Off the map, and its instance buffers freed. The piece and the material are shared: they stay. */
  private free(mesh: THREE.InstancedMesh): void {
    this.root.remove(mesh);
    mesh.dispose();
  }
}
