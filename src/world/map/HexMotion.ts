/**
 * The playing of a motion plan (mapMotion.ts) over a map the system has already drawn in full. It touches only the few
 * instances the plan names, in meshes that already exist: it makes no mesh and no material, so the draw calls stay
 * what they are at rest. A van glides, hopping, in a straight line between its two tiles; a piece that comes up grows
 * from its foot and one that goes shrinks to it; a city's tile is lifted toward white and its piece bounces; and when the
 * time is up every instance is written back exactly as the full draw wrote it, so the end of a motion is the scene at
 * rest, byte for byte.
 *
 * Two steps, around the system's own redraw: the plan is given the meshes as they were, for the matrices of the pieces
 * that move (the redraw writes over them, and may replace a mesh), and, once the scene is drawn, the meshes as they are.
 * A system that draws another scene while a motion is on ends it first (`finish`), so a motion never outlives the meshes
 * it was started on.
 */
import * as THREE from "three";
import type { MapCityType, Vec2 } from "../types";
import { GLIDE_HOP, MIN_SCALE, PULSE_BOUNCE, PULSE_LIFT, easeInOut, progressOf, type MotionPlan, type MovedMesh } from "./mapMotion";

/** The meshes the plan moves pieces of, before the scene is drawn anew. */
export type MovedMeshes = Readonly<Record<MovedMesh, THREE.InstancedMesh | null>>;

/** The meshes of the map as drawn, and where each tile stands in its own. */
export interface MotionMeshes extends MovedMeshes {
  readonly cities: ReadonlyMap<MapCityType, THREE.InstancedMesh>;
  /** Water, land and hills. */
  readonly terrain: readonly THREE.InstancedMesh[];
  /** Per tile: its instance in its terrain mesh. */
  readonly tileInstance: Int32Array;
}

interface Held {
  readonly matrix: THREE.Matrix4;
  readonly colour: THREE.Color;
}

interface LivePiece {
  readonly mesh: THREE.InstancedMesh;
  /** A van: one of the scene's marks, whose chip follows it. */
  readonly van: boolean;
  readonly kind: "glide" | "slide" | "grow" | "shrink";
  readonly index: number;
  readonly delay: number;
  readonly seconds: number;
  /** Where it began (glide, slide), and where it ends: the matrix the full draw wrote. A piece that goes ends as it began. */
  readonly from: THREE.Matrix4;
  readonly to: THREE.Matrix4;
}

interface LivePulse {
  readonly terrain: THREE.InstancedMesh;
  readonly index: number;
  readonly colour: THREE.Color;
  readonly city: { readonly mesh: THREE.InstancedMesh; readonly index: number; readonly matrix: THREE.Matrix4 } | null;
  readonly delay: number;
  readonly seconds: number;
}

const WHITE = new THREE.Color(0xffffff);

/** A matrix with its three axes drawn `scale` times as long: the piece larger or smaller about its own origin. */
const scaled = (matrix: THREE.Matrix4, scale: number): THREE.Matrix4 => {
  for (let at = 0; at < 12; at++) matrix.elements[at] *= scale;
  return matrix;
};

export class HexMotion {
  private readonly plan: MotionPlan;
  private readonly held: readonly (Held | null)[];
  private pieces: LivePiece[] = [];
  private pulses: LivePulse[] = [];
  /** Each mesh moved, with the count it is drawn at once the motion is over. */
  private readonly counts = new Map<THREE.InstancedMesh, number>();
  /** Every mesh written to, for the upload after each frame. */
  private touched: THREE.InstancedMesh[] = [];
  /** Per van of the scene: how far its drawn place is from its mark's; null with no van to walk. */
  private away: Vec2[] | null = null;
  private clock = 0;
  private over = false;
  private readonly matrix = new THREE.Matrix4();
  private readonly colour = new THREE.Color();

  /** Takes, from the meshes as they are, the matrix and colour of every piece that was there and moves. */
  constructor(plan: MotionPlan, before: MovedMeshes) {
    this.plan = plan;
    this.held = plan.pieces.map((piece) => {
      const mesh = before[piece.mesh];
      if (piece.was === null || mesh === null || piece.was >= mesh.count) return null;
      const matrix = new THREE.Matrix4();
      const colour = new THREE.Color();
      mesh.getMatrixAt(piece.was, matrix);
      mesh.getColorAt(piece.was, colour);
      return { matrix, colour };
    });
  }

  /**
   * The scene is drawn: take the final matrices of the pieces that move, draw those that go after the scene's own, and
   * write the first frame, so that a frame drawn before the first step shows the start. False when nothing was left to
   * move (the meshes lacked every piece the plan named): the map is as it was drawn, and there is nothing to play.
   */
  start(meshes: MotionMeshes): boolean {
    const shrinking = new Map<THREE.InstancedMesh, number>();
    this.plan.pieces.forEach((piece, at) => {
      const mesh = meshes[piece.mesh];
      const held = this.held[at];
      if (mesh === null) return;
      if (!this.counts.has(mesh)) this.counts.set(mesh, mesh.count);
      const to = new THREE.Matrix4();
      let from = to;
      if (piece.kind === "shrink") {
        // Drawn after the scene's own, as it stood, in its own colour: the mesh has room for it (the system saw to that).
        if (held === null || piece.index >= mesh.instanceMatrix.count) return;
        to.copy(held.matrix);
        mesh.setColorAt(piece.index, held.colour);
        shrinking.set(mesh, (shrinking.get(mesh) ?? 0) + 1);
      } else {
        if (piece.index >= mesh.count) return;
        mesh.getMatrixAt(piece.index, to);
        if (held !== null) from = held.matrix;
      }
      this.pieces.push({ mesh, van: piece.mesh === "units", kind: piece.kind, index: piece.index, delay: piece.delay, seconds: piece.seconds, from, to });
    });
    for (const [mesh, count] of shrinking) {
      mesh.count = (this.counts.get(mesh) ?? 0) + count;
      mesh.visible = true;
    }
    if (this.pieces.some((piece) => piece.van && (piece.kind === "glide" || piece.kind === "slide")) && meshes.units !== null) {
      this.away = Array.from({ length: this.counts.get(meshes.units) ?? 0 }, () => ({ x: 0, z: 0 }));
    }

    for (const pulse of this.plan.pulses) {
      const terrain = meshes.terrain[pulse.terrain];
      const index = meshes.tileInstance[pulse.tile];
      if (terrain === undefined || index >= terrain.count) continue;
      const colour = new THREE.Color();
      terrain.getColorAt(index, colour);
      let city: LivePulse["city"] = null;
      const cityMesh = pulse.city === null ? undefined : meshes.cities.get(pulse.city.type);
      if (pulse.city !== null && cityMesh !== undefined && pulse.city.index < cityMesh.count) {
        const matrix = new THREE.Matrix4();
        cityMesh.getMatrixAt(pulse.city.index, matrix);
        city = { mesh: cityMesh, index: pulse.city.index, matrix };
      }
      this.pulses.push({ terrain, index, colour, city, delay: pulse.delay, seconds: pulse.seconds });
    }
    const touched = new Set<THREE.InstancedMesh>(this.counts.keys());
    for (const pulse of this.pulses) {
      touched.add(pulse.terrain);
      if (pulse.city !== null) touched.add(pulse.city.mesh);
    }
    this.touched = [...touched];
    if (this.pieces.length === 0 && this.pulses.length === 0) {
      this.over = true;
      return false;
    }
    this.write();
    return true;
  }

  /** How far each van of the scene is drawn from its mark, on the ground, while any walks; else null. */
  shifts(): readonly Vec2[] | null {
    return this.over ? null : this.away;
  }

  /** Move the clock on by `dt` seconds and draw it; false once it is over, and everything is as the scene has it. */
  step(dt: number): boolean {
    if (this.over) return false;
    this.clock += dt;
    if (this.clock >= this.plan.seconds) {
      this.finish();
      return false;
    }
    this.write();
    return true;
  }

  /** End it at once: every instance as the scene drawn in full has it, every count as it was, and the buffers uploaded. */
  finish(): void {
    if (this.over) return;
    this.over = true;
    for (const piece of this.pieces) if (piece.kind !== "shrink") piece.mesh.setMatrixAt(piece.index, piece.to);
    for (const pulse of this.pulses) {
      pulse.terrain.setColorAt(pulse.index, pulse.colour);
      pulse.city?.mesh.setMatrixAt(pulse.city.index, pulse.city.matrix);
    }
    for (const [mesh, count] of this.counts) {
      mesh.count = count;
      mesh.visible = count > 0;
    }
    this.upload();
    this.pieces = [];
    this.pulses = [];
    this.touched = [];
    this.away = null;
  }

  /** The frame at the clock's time: only the instances the plan names are written. */
  private write(): void {
    const { matrix, colour, clock } = this;
    const e = matrix.elements;
    for (const piece of this.pieces) {
      const progress = progressOf(clock, piece.delay, piece.seconds);
      const eased = easeInOut(progress);
      matrix.copy(piece.to);
      if (piece.kind === "glide" || piece.kind === "slide") {
        const a = piece.from.elements;
        const b = piece.to.elements;
        e[12] = a[12] + (b[12] - a[12]) * eased;
        e[13] = a[13] + (b[13] - a[13]) * eased + (piece.kind === "glide" ? GLIDE_HOP * Math.sin(Math.PI * progress) : 0);
        e[14] = a[14] + (b[14] - a[14]) * eased;
        const walker = piece.van ? this.away?.[piece.index] : undefined;
        if (walker !== undefined) {
          walker.x = e[12] - b[12];
          walker.z = e[14] - b[14];
        }
      } else {
        scaled(matrix, piece.kind === "grow" ? MIN_SCALE + (1 - MIN_SCALE) * eased : 1 - (1 - MIN_SCALE) * eased);
      }
      piece.mesh.setMatrixAt(piece.index, matrix);
    }
    for (const pulse of this.pulses) {
      const bump = Math.sin(Math.PI * progressOf(clock, pulse.delay, pulse.seconds));
      pulse.terrain.setColorAt(pulse.index, colour.copy(pulse.colour).lerp(WHITE, PULSE_LIFT * bump));
      if (pulse.city !== null) pulse.city.mesh.setMatrixAt(pulse.city.index, scaled(matrix.copy(pulse.city.matrix), 1 + PULSE_BOUNCE * bump));
    }
    this.upload();
  }

  /** The buffers of every mesh touched, to be uploaded with the next frame. */
  private upload(): void {
    for (const mesh of this.touched) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
    }
  }
}
