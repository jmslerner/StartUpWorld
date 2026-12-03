import { describe, expect, it } from "vitest";
import { newMapCareer } from "../map/testKit";
import { mapSceneFor } from "./mapScene";

describe("the career's identity in the map scene", () => {
  it("a new career on the same seed and size is another run", () => {
    const state = newMapCareer(7);
    expect(mapSceneFor({ state, seed: 7 }).runId).toBe("7:36x25");
    expect(mapSceneFor({ state, seed: 7, career: 3 }).runId).toBe("7:36x25:3");
    expect(mapSceneFor({ state, seed: 7, career: 4 }).runId).not.toBe(mapSceneFor({ state, seed: 7, career: 3 }).runId);
  });
});
