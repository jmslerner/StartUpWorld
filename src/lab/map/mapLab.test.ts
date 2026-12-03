import { describe, expect, it, vi } from "vitest";
import { mapLayout, tileCentre, TILE_TOP } from "../../world/map/mapLayout";
import { handScene } from "../../world/map/testKit";
import type { InteractableHit, InteractableTarget, MapScene, MapWorldHandle, MapWorldStats, Vec3Like } from "../../world/types";
import { MAP_LAB_DEFAULTS, type MapLabOptions } from "./labMaps";
import { createMapLab, type MapLab } from "./mapLab";
import { MAP_LAB_WORDS } from "./mapLabWords";

interface FakeHandle {
  readonly handle: MapWorldHandle;
  readonly calls: string[];
  readonly projected: InteractableTarget[];
  readonly points: Vec3Like[];
  frames: number;
}

/** Only what the lab touches of a world. */
const fakeHandle = (tiles = 900): FakeHandle => {
  const fake: FakeHandle = {
    calls: [],
    projected: [],
    points: [],
    frames: 0,
    handle: {
      loseContext: () => void fake.calls.push("lose"),
      restoreContext: () => void fake.calls.push("restore"),
      resetCamera: () => void fake.calls.push("reset"),
      project: (target: InteractableTarget) => {
        fake.projected.push(target);
        return { x: 11, y: 22 };
      },
      projectPoint: (point: Vec3Like) => {
        fake.points.push(point);
        return { x: 33, y: 44 };
      },
      stats: (): MapWorldStats => ({ quality: "high", shadows: true, drawCalls: 17, triangles: 9000, geometries: 12, textures: 1, framesDrawn: fake.frames, tiles }),
    } as unknown as MapWorldHandle,
  };
  return fake;
};

/** A map for each options: a hand-made one, its run named by the seed and the size, so no career is played. */
const handBuild = (options: MapLabOptions): MapScene => {
  if (options.seed === 13) throw new Error("no map for 13");
  return handScene({ width: 9, height: 9, runId: `${options.seed}:${options.size}`, cities: [{ type: "powerTown", col: 4, row: 4 }] });
};

const labAt = (query = "", build = handBuild): { lab: MapLab; clock: { now: number } } => {
  const clock = { now: 0 };
  return { lab: createMapLab(query, () => clock.now, build), clock };
};

/** Let promise callbacks run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("the map lab", () => {
  it("ready resolves once the view runs, or says it cannot", async () => {
    const { lab } = labAt("?seed=4&panel=0");
    expect(lab.getState()).toMatchObject({ options: { ...MAP_LAB_DEFAULTS, seed: 4 }, error: null, panelOpen: false, shown: true, status: "starting", hovered: null });
    expect(lab.source.get().runId).toBe("4:36x25");
    const ready = vi.fn();
    void lab.api.ready.then(ready);
    await settle();
    expect(ready).not.toHaveBeenCalled();
    lab.viewState({ status: "running", handle: fakeHandle().handle });
    await settle();
    expect(ready).toHaveBeenCalledTimes(1);

    const unsupported = labAt().lab;
    unsupported.viewState({ status: "unsupported", handle: null });
    await expect(unsupported.api.ready).resolves.toBeUndefined();
    const failed = labAt().lab;
    failed.viewFailed();
    await expect(failed.api.ready).resolves.toBeUndefined();
    expect(failed.getState().status).toBe("failed");
  });

  it("load shows the new map and tells the source's listeners before it returns; the same options again do nothing", () => {
    const { lab } = labAt();
    const source = lab.source;
    const seen: MapScene[] = [];
    source.subscribe(() => seen.push(source.get()));
    lab.load({ seed: 7, size: "128x80" });
    expect(seen.map((scene) => scene.runId)).toEqual(["7:128x80"]);
    expect(lab.api.options()).toEqual({ ...MAP_LAB_DEFAULTS, seed: 7, size: "128x80" });
    expect(lab.api.scene()).toBe(seen[0]);
    expect(lab.source).toBe(source);
    // The same options again, given in part or whole, are no change: nothing is built and nobody is told.
    const build = vi.fn(handBuild);
    const { lab: other } = labAt("", build);
    const told = vi.fn();
    other.subscribe(told);
    other.load({});
    other.load({ seed: 1 });
    other.load(MAP_LAB_DEFAULTS);
    expect(build).toHaveBeenCalledTimes(1);
    expect(told).not.toHaveBeenCalled();
    other.load({ years: 2, reveal: true });
    expect(build).toHaveBeenCalledTimes(2);
    expect(other.api.options()).toEqual({ ...MAP_LAB_DEFAULTS, years: 2, reveal: true });
  });

  it("a map that cannot be drawn keeps the one shown and says why", () => {
    const { lab } = labAt("?seed=5");
    const shown = lab.api.scene();
    const told = vi.fn();
    lab.subscribe(told);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => lab.load({ seed: 13 })).not.toThrow();
    expect(lab.api.scene()).toBe(shown);
    expect(lab.api.options().seed).toBe(5);
    expect(lab.getState().error).toBe(MAP_LAB_WORDS.cannotDraw(13));
    expect(lab.getState().error).toBe("No map could be drawn for seed 13.");
    expect(told).toHaveBeenCalledTimes(1);
    // The cause goes to the console, stack and all: the lab is where a broken map is looked into.
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining("13"), expect.objectContaining({ message: "no map for 13" }));
    consoleError.mockRestore();
    // The next map that can be drawn clears it.
    lab.load({ seed: 6 });
    expect(lab.getState().error).toBeNull();
    expect(lab.api.scene().runId).toBe("6:36x25");
  });

  it("hovered is the tile the view last said, and project asks the live world for that tile", () => {
    const { lab } = labAt();
    expect(lab.api.hovered()).toBeNull();
    expect(lab.api.project(5)).toBeNull();
    const fake = fakeHandle();
    lab.viewState({ status: "running", handle: fake.handle });
    const hit: InteractableHit = { target: { kind: "tile", tile: 41 }, label: "Open land", screen: { x: 1, y: 2 } };
    lab.hover(hit);
    expect(lab.getState().hovered).toBe(hit);
    expect(lab.api.hovered()).toBe(41);
    // What is not a tile is no tile.
    lab.hover({ target: { kind: "door" }, label: "Door", screen: { x: 0, y: 0 } });
    expect(lab.api.hovered()).toBeNull();
    lab.hover(null);
    expect(lab.api.hovered()).toBeNull();
    expect(lab.api.project(40)).toEqual({ x: 11, y: 22 });
    expect(fake.projected).toEqual([{ kind: "tile", tile: 40 }]);
    expect(lab.handle()).toBe(fake.handle);
    // The hover tiles are those of the map shown.
    expect(lab.api.hoverTiles(1)).toContain(1 * 9 + 2);
    expect(lab.api.hoverTiles(1)).not.toContain(4 * 9 + 4);
  });

  it("cityPoint asks the live world for the middle of the city's piece", () => {
    const { lab } = labAt();
    expect(lab.api.cityPoint(0)).toBeNull();
    const fake = fakeHandle();
    lab.viewState({ status: "running", handle: fake.handle });
    expect(lab.api.cityPoint(0)).toEqual({ x: 33, y: 44 });
    const c = tileCentre(mapLayout(9, 9), 4 * 9 + 4);
    expect(fake.points).toEqual([{ x: c.x, y: TILE_TOP + 0.65 / 2, z: c.z }]);
    expect(lab.api.cityPoint(1)).toBeNull();
    expect(fake.points).toHaveLength(1);
    lab.setShown(false);
    lab.viewState({ status: "starting", handle: null });
    expect(lab.api.cityPoint(0)).toBeNull();
    expect(lab.handle()).toBeNull();
  });

  it("the figures are 0 before any world, and a world's once it runs", () => {
    const { lab, clock } = labAt();
    expect(lab.api.stats()).toEqual({
      quality: "low",
      shadows: false,
      drawCalls: 0,
      triangles: 0,
      geometries: 0,
      textures: 0,
      framesDrawn: 0,
      tiles: 0,
      status: "starting",
      framesLastSecond: 0,
    });
    const fake = fakeHandle(81);
    lab.viewState({ status: "running", handle: fake.handle });
    for (let tick = 0; tick <= 8; tick++) {
      clock.now = tick * 250;
      fake.frames = tick * 15;
      lab.sample();
    }
    expect(lab.stats()).toEqual({
      quality: "high",
      shadows: true,
      drawCalls: 17,
      triangles: 9000,
      geometries: 12,
      textures: 1,
      framesDrawn: 120,
      tiles: 81,
      status: "running",
      framesLastSecond: 60,
    });
    // The last world's figures outlive it.
    lab.setShown(false);
    lab.viewState({ status: "starting", handle: null });
    expect(lab.api.stats()).toMatchObject({ status: "off", drawCalls: 17, quality: "high" });
    // The camera and the context are the live world's only.
    lab.api.resetCamera();
    lab.api.loseContext();
    expect(fake.calls).toEqual([]);
  });

  it("mount and unmount resolve once the view is up, and down", async () => {
    const { lab } = labAt();
    const first = fakeHandle();
    lab.viewState({ status: "running", handle: first.handle });
    lab.api.resetCamera();
    lab.api.loseContext();
    lab.api.restoreContext();
    expect(first.calls).toEqual(["reset", "lose", "restore"]);

    const gone = vi.fn();
    void lab.api.unmount().then(gone);
    await settle();
    expect(lab.getState()).toMatchObject({ shown: false, status: "running" });
    expect(gone).not.toHaveBeenCalled();
    lab.viewState({ status: "starting", handle: null });
    await settle();
    expect(gone).toHaveBeenCalledTimes(1);
    expect(lab.getState().status).toBe("off");

    const back = vi.fn();
    void lab.api.mount().then(back);
    await settle();
    expect(lab.getState()).toMatchObject({ shown: true, status: "starting" });
    expect(back).not.toHaveBeenCalled();
    lab.viewState({ status: "running", handle: fakeHandle().handle });
    await settle();
    expect(back).toHaveBeenCalledTimes(1);

    // With no world to wait for, unmount resolves at once.
    const bare = labAt().lab;
    bare.viewState({ status: "unsupported", handle: null });
    await expect(bare.api.unmount()).resolves.toBeUndefined();
    expect(bare.getState().status).toBe("off");
  });
});
