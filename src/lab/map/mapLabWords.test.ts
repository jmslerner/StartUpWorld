import { describe, expect, it } from "vitest";
import type { MapLabStats } from "./mapLab";
import { MAP_LAB_WORDS, MAP_SIZE_NAMES, mapFigureLines, pointerLine } from "./mapLabWords";

const stats = (over: Partial<MapLabStats> = {}): MapLabStats => ({
  quality: "high",
  shadows: true,
  drawCalls: 17,
  triangles: 123456,
  geometries: 9,
  textures: 1,
  framesDrawn: 77,
  tiles: 10240,
  status: "running",
  framesLastSecond: 0,
  ...over,
});

describe("the map lab's words", () => {
  it("has a plain word for everything, and no word twice", () => {
    const words = [
      ...Object.values(MAP_LAB_WORDS).filter((word): word is Exclude<typeof word, (seed: number) => string> => typeof word === "string"),
      ...Object.values(MAP_SIZE_NAMES),
      MAP_LAB_WORDS.cannotDraw(4),
    ];
    for (const word of words) expect(word.trim().length).toBeGreaterThan(2);
    expect(new Set(words).size).toBe(words.length);
    expect(MAP_LAB_WORDS.title).toBe("Map lab");
    expect(MAP_LAB_WORDS.intro).toBe("A map career's map, drawn from a seed. Nothing here is saved and nothing reaches the game.");
    expect(MAP_LAB_WORDS.cannotDraw(4)).toBe("No map could be drawn for seed 4.");
  });

  it("writes the world's figures, one to a line", () => {
    expect(mapFigureLines(stats())).toEqual([
      "View: running",
      "Quality: high, shadows on",
      "Draw calls: 17",
      "Triangles: 123,456",
      "Tiles: 10,240",
      "Frames in the last second: 0",
    ]);
    expect(mapFigureLines(stats({ shadows: false }))[1]).toBe("Quality: high, shadows off");
    expect(mapFigureLines(stats({ quality: "low", shadows: false }))[1]).toBe("Quality: low, shadows off");
  });

  it("says in words how the view stands", () => {
    const said = (["starting", "running", "unsupported", "context-lost", "off", "failed"] as const).map((status) => mapFigureLines(stats({ status }))[0]);
    expect(said).toEqual([
      "View: opening",
      "View: running",
      "View: cannot be shown on this device",
      "View: stopped drawing",
      "View: switched off",
      "View: failed",
    ]);
  });

  it("names what the pointer is over", () => {
    expect(pointerLine({ target: { kind: "tile", tile: 412 }, label: "Open land", screen: { x: 0, y: 0 } })).toBe("Pointer: Open land, tile 412");
    // A city is its tile, named.
    expect(pointerLine({ target: { kind: "tile", tile: 10240 }, label: "Ashford", screen: { x: 0, y: 0 } })).toBe("Pointer: Ashford, tile 10240");
    expect(pointerLine(null)).toBe("Pointer: none");
  });
});
