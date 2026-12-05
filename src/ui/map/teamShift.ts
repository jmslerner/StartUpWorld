/**
 * Where the chips hang while a rival's van walks: a chip is placed from its van's mark in the scene, which stands at the
 * walk's end from the first frame, so the chip of a van still on its way would wait at the end while the van travels.
 * The world says how far each van is drawn from its mark (MapWorldHandle.motion), and the chip follows it.
 */
import type { Vec2, Vec3Like } from "../../world/types/geometry";

/**
 * The anchors, in the vans' order, each moved by its van's shift on the ground; the anchors as they are when no van is
 * away, or when the shifts are not of these vans (another count: a scene came in between).
 */
export const shiftAnchors = (anchors: readonly Vec3Like[], shifts: readonly Vec2[] | null): readonly Vec3Like[] =>
  shifts === null || shifts.length !== anchors.length
    ? anchors
    : anchors.map((anchor, index) => ({ x: anchor.x + shifts[index].x, y: anchor.y, z: anchor.z + shifts[index].z }));
