import { describe, expect, it } from "vitest";
import { ChunkLoadError, tagChunkLoad } from "./chunkLoad";

describe("a lazily loaded chunk", () => {
  it("a chunk that fails to load is told apart from an error its code throws", async () => {
    const offline = new TypeError("Failed to fetch dynamically imported module");
    const failed = await tagChunkLoad(() => Promise.reject(offline))().catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(ChunkLoadError);
    expect((failed as ChunkLoadError).cause).toBe(offline);
    // An error the loaded screen throws later is not a chunk that failed to load.
    expect(new Error("A rule failed.")).not.toBeInstanceOf(ChunkLoadError);
  });

  it("a chunk that loads is handed over as it is", async () => {
    const module = { default: () => null };
    await expect(tagChunkLoad(() => Promise.resolve(module))()).resolves.toBe(module);
  });
});
