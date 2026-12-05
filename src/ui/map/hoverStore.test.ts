import { afterEach, describe, expect, it, vi } from "vitest";
import { chipOf, createHoverStore, NO_HOVER } from "./hoverStore";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the hover store", () => {
  it("starts over nothing", () => {
    const store = createHoverStore();
    expect(store.get()).toEqual({ tile: null, label: null, chip: null });
    expect(store.get()).toBe(NO_HOVER);
  });

  it("the store notifies once per change", () => {
    const store = createHoverStore();
    const told = vi.fn();
    store.subscribe(told);

    // A tile and its label together are one change.
    store.set({ tile: 417, label: "Open land" });
    expect(told).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({ tile: 417, label: "Open land", chip: null });

    // The same again, and a chip equal to none: no change, no word.
    store.set({ tile: 417, label: "Open land" });
    store.set({});
    expect(told).toHaveBeenCalledTimes(1);

    // A chip is compared by what it holds, not by the object.
    store.set({ chip: { seat: 0, unit: 2, tile: 417 } });
    expect(told).toHaveBeenCalledTimes(2);
    store.set({ chip: { seat: 0, unit: 2, tile: 417 } });
    expect(told).toHaveBeenCalledTimes(2);
    store.set({ chip: { seat: 0, unit: 1, tile: 417 } });
    expect(told).toHaveBeenCalledTimes(3);

    // A patch leaves the rest as it was: the chip going does not take the tile with it.
    store.set({ chip: null });
    expect(store.get()).toEqual({ tile: 417, label: "Open land", chip: null });
    expect(told).toHaveBeenCalledTimes(4);

    // Over nothing, once, however it is said.
    store.set({ tile: null, label: null });
    store.set({ tile: null, label: null, chip: null });
    expect(told).toHaveBeenCalledTimes(5);
    expect(store.get()).toBe(NO_HOVER);
  });

  it("the value read is the same object until something changes (what a React subscription needs)", () => {
    const store = createHoverStore();
    store.set({ tile: 3 });
    const first = store.get();
    store.set({ tile: 3 });
    expect(store.get()).toBe(first);
    store.set({ tile: 4 });
    expect(store.get()).not.toBe(first);
  });

  it("a throwing subscriber does not stop the others", () => {
    const store = createHoverStore();
    const failure = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const before = vi.fn();
    const after = vi.fn();
    store.subscribe(before);
    store.subscribe(() => {
      throw new Error("a card that cannot be drawn");
    });
    store.subscribe(after);

    expect(() => store.set({ tile: 5 })).not.toThrow();
    expect(before).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledTimes(1);
    // The failure is told, not swallowed in silence, and the next change is told to all again.
    expect(failure).toHaveBeenCalledTimes(1);
    store.set({ tile: 6 });
    expect(before).toHaveBeenCalledTimes(2);
    expect(after).toHaveBeenCalledTimes(2);
  });

  it("an unsubscribed listener is told no more, even by a change made while it was being told", () => {
    const store = createHoverStore();
    const late = vi.fn();
    let stopLate = (): void => undefined;
    store.subscribe(() => stopLate());
    stopLate = store.subscribe(late);
    store.set({ tile: 1 });
    expect(late).not.toHaveBeenCalled();

    const gone = vi.fn();
    store.subscribe(gone)();
    store.set({ tile: 2 });
    expect(gone).not.toHaveBeenCalled();
  });
});

describe("the chip a mark stands for", () => {
  it("the player's mark names its team by the number on it; a rival's, and one with no number, name none", () => {
    expect(chipOf({ seat: 0, own: true, text: "2", tile: 417 })).toEqual({ seat: 0, unit: 2, tile: 417 });
    expect(chipOf({ seat: 0, own: true, text: "12", tile: 9 })).toEqual({ seat: 0, unit: 12, tile: 9 });
    expect(chipOf({ seat: 0, own: true, text: "", tile: 417 })).toEqual({ seat: 0, unit: null, tile: 417 });
    expect(chipOf({ seat: 3, own: false, text: "", tile: 8 })).toEqual({ seat: 3, unit: null, tile: 8 });
  });
});
