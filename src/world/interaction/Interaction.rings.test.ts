/**
 * The two rings on the map, as Phase 3 left them (its ledger asked for these): the hover ring and the selected ring
 * stand on two tiles at once, and a registered object that holds the selected target is ringed where it stands, not
 * where the ground picker would put it. Characterization tests of Interaction.ts, on the canvas stub of
 * Interaction.ground.test.ts.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CameraRig } from "../core/CameraRig";
import type { GroundHit, GroundPicker, InteractableHit } from "../types";
import { Interaction } from "./Interaction";

const LEFT: GroundHit = { target: { kind: "tile", tile: 7 }, label: "Open land", at: { x: -2, y: 0.08, z: 1 }, radius: 0.36 };
const RIGHT: GroundHit = { target: { kind: "tile", tile: 9 }, label: "Forest", at: { x: 2, y: 0.08, z: -1 }, radius: 0.36 };
/** Tile 7 under the left half of the canvas, tile 9 under the right. */
const picker: GroundPicker = {
  pick: (screen) => (screen.x < 400 ? LEFT : RIGHT),
  locate: (target) => (target.kind !== "tile" ? null : target.tile === 7 ? LEFT : target.tile === 9 ? RIGHT : null),
};

const setup = () => {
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
  const interaction = new Interaction({
    canvas,
    scene,
    rig,
    callbacks: { onHover: (hit) => hovers.push(hit), onSelect: (hit) => selects.push(hit) },
    reducedMotion: true,
  });
  interaction.setGroundPicker(picker);
  const fire = (type: string, x: number, y: number): void =>
    listeners.get(type)?.({ pointerId: 1, pointerType: "mouse", button: 0, clientX: x, clientY: y });
  const move = (x: number, y: number): void => fire("pointermove", x, y);
  const tap = (x: number, y: number): void => {
    fire("pointerdown", x, y);
    fire("pointerup", x, y);
  };
  return { scene, interaction, hovers, selects, move, tap };
};

describe("Interaction: the hover ring and the selected ring", () => {
  it("a hover on one tile and a selection on another show two rings", () => {
    const { interaction, hovers, selects, move, tap } = setup();
    tap(100, 300);
    move(600, 300);
    interaction.update(0.016, 0.016);
    expect(selects.at(-1)?.target).toEqual({ kind: "tile", tile: 7 });
    expect(hovers.at(-1)?.target).toEqual({ kind: "tile", tile: 9 });
    const [hoverRing, selectedRing] = interaction.root.children as THREE.Object3D[];
    expect(hoverRing?.visible).toBe(true);
    expect(hoverRing?.position.x).toBeCloseTo(2, 9);
    expect(hoverRing?.position.y).toBeCloseTo(0.1, 9);
    expect(hoverRing?.position.z).toBeCloseTo(-1, 9);
    expect(selectedRing?.visible).toBe(true);
    expect(selectedRing?.position.x).toBeCloseTo(-2, 9);
    expect(selectedRing?.position.y).toBeCloseTo(0.1, 9);
    expect(selectedRing?.position.z).toBeCloseTo(1, 9);
    interaction.dispose();
  });

  it("a registered object holding the selected key is ringed where it stands, not where the picker says", () => {
    const { scene, interaction } = setup();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    box.position.set(5, 0.5, 5);
    scene.add(box);
    scene.updateMatrixWorld(true);
    interaction.register(box, { kind: "tile", tile: 7 }, { label: "Larkfield" });
    interaction.setSelected({ kind: "tile", tile: 7 });
    interaction.update(0.016, 0.016);
    const selectedRing = interaction.root.children[1] as THREE.Object3D;
    expect(selectedRing.visible).toBe(true);
    expect(selectedRing.position.x).toBeCloseTo(5, 1);
    expect(selectedRing.position.z).toBeCloseTo(5, 1);
    interaction.dispose();
  });
});
