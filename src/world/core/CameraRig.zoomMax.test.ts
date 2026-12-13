/**
 * The rig's nearest zoom as an option: a world that shows small things (the map's vans) may let the camera come
 * nearer than the office's rig does. A rig given none keeps the module's limits, as the office's world relies on.
 */
import { describe, expect, it } from "vitest";
import { CameraRig, ZOOM_MAX, ZOOM_MIN } from "./CameraRig";

const WIDTH = 1200;
const HEIGHT = 600;
const VIEW = 12;

const makeRig = (options: ConstructorParameters<typeof CameraRig>[0] = {}): CameraRig => {
  const rig = new CameraRig(options);
  rig.setViewport(WIDTH, HEIGHT);
  rig.setFraming({ x: 0, z: 0 }, VIEW, { instant: true });
  return rig;
};

/** Step the rig in 60 fps frames for `seconds`. */
const run = (rig: CameraRig, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) rig.update(1 / 60);
};

describe("CameraRig: a rig given no nearest zoom", () => {
  it("keeps the module's limits: 2.6 times near, 0.6 times far", () => {
    expect(ZOOM_MAX).toBe(2.6);
    expect(ZOOM_MIN).toBe(0.6);
    for (const rig of [makeRig(), makeRig({}), makeRig({ reducedMotion: true }), makeRig({ zoomMax: undefined })]) {
      rig.zoomAt(1000);
      expect(rig.zoom).toBe(ZOOM_MAX);
      expect(rig.viewHeight).toBeCloseTo(VIEW / ZOOM_MAX, 9);
      // Nothing more at the limit.
      const revision = rig.revision;
      rig.zoomAt(1.5);
      expect(rig.zoom).toBe(ZOOM_MAX);
      expect(rig.revision).toBe(revision);
      rig.zoomAt(1e-6);
      expect(rig.zoom).toBe(ZOOM_MIN);
    }
  });

  it("focuses no nearer than 2.6 times, and no farther than 0.6 times", () => {
    const rig = makeRig();
    rig.focus({ x: 1, z: 1 }, 0.1, 0);
    expect(rig.zoom).toBe(ZOOM_MAX);
    rig.focus({ x: 1, z: 1 }, VIEW / 2, 0);
    expect(rig.zoom).toBeCloseTo(2, 9);
    rig.focus({ x: 1, z: 1 }, 1000, 0);
    expect(rig.zoom).toBe(ZOOM_MIN);
  });
});

describe("CameraRig: a rig given a nearest zoom of 8", () => {
  it("zooms in to 8 times by zoomAt, and no further", () => {
    const rig = makeRig({ zoomMax: 8 });
    expect(rig.zoom).toBe(1);
    // Past the default rig's limit, short of this one's.
    rig.zoomAt(5);
    expect(rig.zoom).toBeCloseTo(5, 9);
    expect(rig.viewHeight).toBeCloseTo(VIEW / 5, 9);
    rig.zoomAt(1000);
    expect(rig.zoom).toBe(8);
    expect(rig.viewHeight).toBeCloseTo(VIEW / 8, 9);
    expect(rig.unitsPerPixel()).toBeCloseTo(VIEW / 8 / HEIGHT, 12);
    const revision = rig.revision;
    rig.zoomAt(1.2);
    expect(rig.zoom).toBe(8);
    expect(rig.revision).toBe(revision);
  });

  it("zooms out as any rig does", () => {
    const rig = makeRig({ zoomMax: 8 });
    rig.zoomAt(1000);
    rig.zoomAt(1e-6);
    expect(rig.zoom).toBe(ZOOM_MIN);
    expect(rig.viewHeight).toBeCloseTo(VIEW / ZOOM_MIN, 9);
  });

  it("keeps the ground under the pointer where it is, all the way in", () => {
    const rig = makeRig({ zoomMax: 8 });
    const pointer = { x: 950, y: 140 };
    const before = rig.screenToGround(pointer);
    for (let n = 0; n < 12; n++) rig.zoomAt(1.47, pointer);
    expect(rig.zoom).toBe(8);
    const after = rig.screenToGround(pointer);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.z).toBeCloseTo(before.z, 6);
  });

  it("focuses in to 8 times and no further, at once or by a glide", () => {
    const rig = makeRig({ zoomMax: 8 });
    rig.focus({ x: 2, z: -1 }, VIEW / 4, 0);
    expect(rig.zoom).toBeCloseTo(4, 9);
    rig.focus({ x: 2, z: -1 }, 0.1, 0);
    expect(rig.zoom).toBe(8);
    expect(rig.viewHeight).toBeCloseTo(VIEW / 8, 9);
    rig.focus({ x: 2, z: -1 }, 1000, 0);
    expect(rig.zoom).toBe(ZOOM_MIN);

    const gliding = makeRig({ zoomMax: 8 });
    gliding.focus({ x: 2, z: -1 }, 0.1, 0.2);
    run(gliding, 0.3);
    expect(gliding.isAnimating).toBe(false);
    expect(gliding.getTarget()).toEqual({ x: 2, z: -1 });
    expect(gliding.zoom).toBe(8);
  });

  it("is still framed at the default scale, and reset returns to it", () => {
    const rig = makeRig({ zoomMax: 8, reducedMotion: true });
    expect(rig.viewHeight).toBeCloseTo(VIEW, 9);
    rig.zoomAt(1000);
    rig.setFraming({ x: 3, z: 3 }, 20);
    expect(rig.zoom).toBe(1);
    expect(rig.viewHeight).toBeCloseTo(20, 9);
    rig.zoomAt(1000);
    expect(rig.viewHeight).toBeCloseTo(20 / 8, 9);
    rig.reset();
    expect(rig.zoom).toBe(1);
  });

  it("one rig's limit is not another's", () => {
    const near = makeRig({ zoomMax: 8 });
    const plain = makeRig();
    near.zoomAt(1000);
    plain.zoomAt(1000);
    expect(near.zoom).toBe(8);
    expect(plain.zoom).toBe(ZOOM_MAX);
  });
});

describe("CameraRig: a rig given a nearest zoom that is none", () => {
  it("keeps the module's: below 1 the framing's own scale would be out of reach, and no number is no limit", () => {
    for (const zoomMax of [0.5, 0, -8, Number.NaN, Number.POSITIVE_INFINITY]) {
      const rig = makeRig({ zoomMax });
      expect(rig.zoom, String(zoomMax)).toBe(1);
      rig.zoomAt(1000);
      expect(rig.zoom, String(zoomMax)).toBe(ZOOM_MAX);
      expect(rig.viewHeight, String(zoomMax)).toBeCloseTo(VIEW / ZOOM_MAX, 9);
      rig.focus({ x: 0, z: 0 }, 0.1, 0);
      expect(rig.zoom, String(zoomMax)).toBe(ZOOM_MAX);
    }
  });

  it("1 is a zoom: a rig that never comes nearer than its framing, and still draws back", () => {
    const fixed = makeRig({ zoomMax: 1 });
    fixed.zoomAt(1000);
    expect(fixed.zoom).toBe(1);
    fixed.zoomAt(0.5);
    expect(fixed.zoom).toBe(ZOOM_MIN);
  });
});
