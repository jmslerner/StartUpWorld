/**
 * Interaction's ground seam: where no registered object is under the pointer, a ground picker (the map's tiles, found
 * by arithmetic) is asked, and its hit is hovered, tapped, ringed and projected like a registered object's. Without a
 * picker, empty ground is nothing, as it always was.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CameraRig } from "../core/CameraRig";
import type { GroundHit, GroundPicker, InteractableHit, ScreenPoint } from "../types";
import { Interaction } from "./Interaction";

const HIT: GroundHit = { target: { kind: "tile", tile: 7 }, label: "Open land", at: { x: -2, y: 0.08, z: 1 }, radius: 0.36 };
/** Tile 7 under the left half of the canvas, nothing under the right. */
const picker: GroundPicker = {
  pick: (screen) => (screen.x < 400 ? HIT : null),
  locate: (target) => (target.kind === "tile" && target.tile === 7 ? HIT : null),
};

/** An Interaction on the event-capturing canvas stub of Interaction.test.ts, with pointer capture, hearing everything it says. */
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
  const selects: (InteractableHit | null)[] = [];
  const anchors: (ScreenPoint | null)[] = [];
  const interaction = new Interaction({
    canvas,
    scene,
    rig,
    callbacks: {
      onHover: (hit) => hovers.push(hit),
      onSelect: (hit) => selects.push(hit),
      onSelectedAnchorMove: (screen) => anchors.push(screen),
    },
    reducedMotion: true,
  });
  if (ground) interaction.setGroundPicker(ground);
  const fire = (type: string, x: number, y: number): void =>
    listeners.get(type)?.({ pointerId: 1, pointerType: "mouse", button: 0, clientX: x, clientY: y });
  const move = (x: number, y: number): void => fire("pointermove", x, y);
  const tap = (x: number, y: number): void => {
    fire("pointerdown", x, y);
    fire("pointerup", x, y);
  };
  return { scene, rig, interaction, hovers, selects, anchors, move, tap };
};

describe("Interaction: the ground picker", () => {
  it("hover asks the ground picker where no registered object is, and reports its hit", () => {
    const { interaction, rig, hovers, move } = setup(picker);
    move(100, 300);
    interaction.update(0.016, 0.016);
    expect(hovers.at(-1)?.target).toEqual({ kind: "tile", tile: 7 });
    expect(hovers.at(-1)?.label).toBe("Open land");
    expect(hovers.at(-1)?.screen.x).toBeCloseTo(rig.project(HIT.at).x, 6);
    const ring = interaction.root.children[0] as THREE.Object3D; // the hover ring (made first)
    expect(ring.visible).toBe(true);
    expect(ring.position.x).toBeCloseTo(-2, 9);
    expect(ring.position.y).toBeCloseTo(0.1, 9); // at.y + the 0.02 lift
    expect(ring.position.z).toBeCloseTo(1, 9);
    move(600, 300);
    interaction.update(0.016, 0.032);
    expect(hovers.at(-1)).toBeNull();
    expect(ring.visible).toBe(false);
    interaction.dispose();
  });

  it("a registered object under the pointer is hovered before the ground", () => {
    const { scene, rig, interaction, hovers, move } = setup(picker);
    const ground = rig.screenToGround({ x: 100, y: 300 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    box.position.set(ground.x, 0.5, ground.z);
    scene.add(box);
    scene.updateMatrixWorld(true);
    interaction.register(box, { kind: "door" }, { label: "Door" });
    move(100, 300);
    interaction.update(0.016, 0.016);
    expect(hovers).toHaveLength(1);
    expect(hovers[0]?.target).toEqual({ kind: "door" });
    expect(hovers[0]?.label).toBe("Door");
    interaction.dispose();
  });

  it("a tap on the ground selects its target, and the selected ring stands where locate says", () => {
    const { rig, interaction, selects, anchors, tap } = setup(picker);
    tap(100, 300);
    expect(selects).toHaveLength(1);
    expect(selects[0]?.target).toEqual({ kind: "tile", tile: 7 });
    expect(selects[0]?.label).toBe("Open land");
    expect(selects[0]?.screen.x).toBeCloseTo(rig.project(HIT.at).x, 6);
    interaction.update(0.016, 0.016);
    const [hoverRing, selectedRing] = interaction.root.children as THREE.Object3D[];
    // The tile hovered is the tile selected: one ring, the selection's.
    expect(hoverRing?.visible).toBe(false);
    expect(selectedRing?.visible).toBe(true);
    expect(selectedRing?.position.x).toBeCloseTo(-2, 9);
    expect(selectedRing?.position.y).toBeCloseTo(0.1, 9);
    expect(selectedRing?.position.z).toBeCloseTo(1, 9);
    const projected = interaction.project({ kind: "tile", tile: 7 });
    const expected = rig.project(HIT.at);
    expect(projected?.x).toBeCloseTo(expected.x, 9);
    expect(projected?.y).toBeCloseTo(expected.y, 9);
    // The card's anchor follows the tile's footing, as locate gives it.
    expect(anchors.at(-1)?.x).toBeCloseTo(expected.x, 9);
    expect(anchors.at(-1)?.y).toBeCloseTo(expected.y, 9);
    // A tap where the picker finds nothing clears the selection.
    tap(600, 300);
    expect(selects.at(-1)).toBeNull();
    interaction.update(0.016, 0.032);
    expect(selectedRing?.visible).toBe(false);
    expect(anchors.at(-1)).toBeNull();
    interaction.dispose();
  });

  it("a target the picker no longer knows hides the ring", () => {
    const { interaction, anchors } = setup(picker);
    interaction.setSelected({ kind: "tile", tile: 7 });
    interaction.update(0.016, 0.016);
    const selectedRing = interaction.root.children[1] as THREE.Object3D;
    expect(selectedRing.visible).toBe(true);
    interaction.setSelected({ kind: "tile", tile: 8 });
    expect(() => interaction.update(0.016, 0.032)).not.toThrow();
    expect(selectedRing.visible).toBe(false);
    expect(interaction.project({ kind: "tile", tile: 8 })).toBeNull();
    expect(anchors.at(-1)).toBeNull();
    interaction.dispose();
  });

  it("without a ground picker, empty ground is nothing", () => {
    const bare = setup(null);
    bare.move(100, 300);
    bare.interaction.update(0.016, 0.016);
    expect(bare.hovers).toEqual([]);
    bare.tap(100, 300);
    expect(bare.selects).toEqual([null]);
    expect(bare.interaction.project({ kind: "tile", tile: 7 })).toBeNull();
    bare.interaction.dispose();

    const { interaction, hovers, move } = setup(picker);
    move(100, 300);
    interaction.update(0.016, 0.016);
    expect(hovers.at(-1)?.target).toEqual({ kind: "tile", tile: 7 });
    interaction.setGroundPicker(null);
    interaction.update(0.016, 0.032);
    expect(hovers.at(-1)).toBeNull();
    expect(interaction.root.children[0]?.visible).toBe(false);
    interaction.dispose();
  });

  it("dispose forgets the picker", () => {
    const { interaction } = setup(picker);
    expect(interaction.project({ kind: "tile", tile: 7 })).not.toBeNull();
    interaction.dispose();
    expect(interaction.project({ kind: "tile", tile: 7 })).toBeNull();
  });
});
