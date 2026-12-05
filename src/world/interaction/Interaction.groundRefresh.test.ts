/**
 * Interaction's ground hover when a new scene changes what lies under a pointer at rest: the tile keeps its key, but
 * its label (and where its ring stands) may not. Found in the final review of Phase 3: the label was told once and
 * never again while the key stayed the same, and a new map waited up to a quarter of a second to be asked about.
 * Registered objects, and a world with no ground picker (today's career's office and market), are as before.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CameraRig } from "../core/CameraRig";
import type { GroundHit, GroundPicker, InteractableHit } from "../types";
import { Interaction } from "./Interaction";

/** Tile 7 under the left half of the canvas, nothing under the right; its label and footing can be changed. */
const changingPicker = () => {
  let hit: GroundHit = { target: { kind: "tile", tile: 7 }, label: "Not explored yet", at: { x: -2, y: 0.08, z: 1 }, radius: 0.36 };
  const picker: GroundPicker = {
    pick: (screen) => (screen.x < 400 ? hit : null),
    locate: (target) => (target.kind === "tile" && target.tile === 7 ? hit : null),
  };
  const change = (next: Partial<GroundHit>): void => {
    hit = { ...hit, ...next };
  };
  return { picker, change };
};

/** An Interaction on the event-capturing canvas stub of Interaction.ground.test.ts, hearing every hover. */
const setup = (ground: GroundPicker | null) => {
  const listeners = new Map<string, (event: unknown) => void>();
  const canvas = {
    style: { touchAction: "", cursor: "" },
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    setPointerCapture: () => undefined,
  } as unknown as HTMLCanvasElement;
  const scene = new THREE.Scene();
  const rig = new CameraRig();
  rig.setViewport(800, 600);
  rig.setFraming({ x: 0, z: 0 }, 12, { instant: true });
  const hovers: (InteractableHit | null)[] = [];
  const interaction = new Interaction({
    canvas,
    scene,
    rig,
    callbacks: { onHover: (hit) => hovers.push(hit), onSelect: () => undefined },
    reducedMotion: true,
  });
  if (ground) interaction.setGroundPicker(ground);
  const move = (x: number, y: number): void =>
    listeners.get("pointermove")?.({ pointerId: 1, pointerType: "mouse", button: 0, clientX: x, clientY: y });
  return { scene, rig, interaction, hovers, move };
};

describe("Interaction: a resting pointer's ground after a new scene", () => {
  it("a tile that keeps its key but changes its label is told again, once", () => {
    const { picker, change } = changingPicker();
    const { interaction, rig, hovers, move } = setup(picker);
    move(100, 300);
    interaction.update(0.016, 0.016);
    expect(hovers).toHaveLength(1);
    expect(hovers[0]?.label).toBe("Not explored yet");

    // The same tile, explored now: the periodic re-pick finds the new word and tells it.
    change({ label: "Open land" });
    interaction.update(0.3, 0.316);
    expect(hovers).toHaveLength(2);
    expect(hovers[1]?.target).toEqual({ kind: "tile", tile: 7 });
    expect(hovers[1]?.label).toBe("Open land");
    expect(hovers[1]?.screen.x).toBeCloseTo(rig.project({ x: -2, y: 0.08, z: 1 }).x, 6);

    // Nothing new under the pointer: nothing told.
    interaction.update(0.3, 0.616);
    interaction.update(0.3, 0.916);
    expect(hovers).toHaveLength(2);
    interaction.dispose();
  });

  it("refreshHover has the next frame ask the picker again, without waiting for the periodic re-pick", () => {
    const { picker, change } = changingPicker();
    const { interaction, hovers, move } = setup(picker);
    move(100, 300);
    interaction.update(0.016, 0.016);
    expect(hovers).toHaveLength(1);
    const ring = interaction.root.children[0] as THREE.Object3D; // the hover ring (made first)
    expect(ring.position.x).toBeCloseTo(-2, 9);

    // A new map: the same tile is hills now, and stands elsewhere in the world.
    change({ label: "Hills", at: { x: 3, y: 0.08, z: -1 } });
    // Without word of it, a frame soon after does not ask again.
    interaction.update(0.016, 0.032);
    expect(hovers).toHaveLength(1);
    expect(ring.position.x).toBeCloseTo(-2, 9);

    interaction.refreshHover();
    interaction.update(0.016, 0.048);
    expect(hovers).toHaveLength(2);
    expect(hovers[1]?.label).toBe("Hills");
    expect(ring.position.x).toBeCloseTo(3, 9);
    expect(ring.position.z).toBeCloseTo(-1, 9);
    interaction.dispose();
  });

  it("refreshHover with the same label tells nothing", () => {
    const { picker } = changingPicker();
    const { interaction, hovers, move } = setup(picker);
    move(100, 300);
    interaction.update(0.016, 0.016);
    interaction.refreshHover();
    interaction.update(0.016, 0.032);
    expect(hovers).toHaveLength(1);
    interaction.dispose();
  });

  it("without a ground picker, a hovered registered object is told once, refreshHover or not (the office)", () => {
    const { scene, rig, interaction, hovers, move } = setup(null);
    const ground = rig.screenToGround({ x: 100, y: 300 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    box.position.set(ground.x, 0.5, ground.z);
    scene.add(box);
    scene.updateMatrixWorld(true);
    interaction.register(box, { kind: "door" }, { label: "Door" });
    move(100, 300);
    interaction.update(0.016, 0.016);
    expect(hovers).toHaveLength(1);
    expect(hovers[0]?.label).toBe("Door");
    interaction.refreshHover();
    interaction.update(0.016, 0.032);
    interaction.update(0.3, 0.332);
    expect(hovers).toHaveLength(1);
    // Off the box, onto empty ground: nothing, as always.
    move(700, 300);
    interaction.refreshHover();
    interaction.update(0.016, 0.348);
    expect(hovers).toHaveLength(2);
    expect(hovers[1]).toBeNull();
    interaction.dispose();
  });
});
