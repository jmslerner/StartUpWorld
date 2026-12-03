// A lazily loaded chunk that fails to load (a dropped connection, or a deploy that replaced its hashed file) is not a
// crash of the game: it is told apart here, so a boundary can catch it alone and leave every other error to the
// app's crash screen, which clears the saves.

/** A lazily loaded chunk could not be loaded; `cause` is what the import rejected with. */
export class ChunkLoadError extends Error {
  constructor(cause: unknown) {
    super("A part of the game could not be loaded.", { cause });
    this.name = "ChunkLoadError";
  }
}

/** The import, with its rejection made a ChunkLoadError. */
export const tagChunkLoad =
  <T>(load: () => Promise<T>): (() => Promise<T>) =>
  () =>
    load().catch((error: unknown) => {
      throw new ChunkLoadError(error);
    });
