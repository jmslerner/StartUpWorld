/** What a HexMapSystem has drawn, read as plain data, for tests only: so a test outside the world need not import three. */
import * as THREE from "three";
import type { HexMapSystem } from "./HexMapSystem";

/** Every mesh of the map with what it draws: its count, its visibility, and the bytes of its matrices and colours. */
export const drawingOf = (map: HexMapSystem): Record<string, unknown> => {
  const meshes: Record<string, unknown> = {};
  for (const node of map.root.children) {
    if (!(node instanceof THREE.InstancedMesh)) continue;
    meshes[node.name] = {
      count: node.count,
      visible: node.visible,
      matrices: Array.from(node.instanceMatrix.array.slice(0, node.count * 16)),
      colours: node.instanceColor === null ? null : Array.from(node.instanceColor.array.slice(0, node.count * 3)),
    };
  }
  return meshes;
};

/** Where each van is drawn now, on the ground, in the order of the mesh. */
export const vanPoints = (map: HexMapSystem): { readonly x: number; readonly z: number }[] => {
  const vans = map.root.getObjectByName("map:units");
  if (!(vans instanceof THREE.InstancedMesh)) return [];
  const matrix = new THREE.Matrix4();
  return Array.from({ length: vans.count }, (_, index) => {
    vans.getMatrixAt(index, matrix);
    return { x: matrix.elements[12], z: matrix.elements[14] };
  });
};
