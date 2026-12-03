// One world at a time, office or map: the art kit's caches belong to the module, and a world that is disposed empties
// them under any other. Each mount takes over before it makes its world, holds the slot once it has one, and releases
// it in its teardown. Module scope keeps the slot and does no work.

export const SECOND_WORLD =
  "[world] A 3D view was mounted while another was still up. Only one can exist at a time, so the earlier one was taken down.";

/** The teardown of the mount whose world is alive, if one is. */
let live: (() => void) | null = null;

/** Take down the world that is alive, if one is, with SECOND_WORLD as a warning. */
export const takeOverWorld = (): void => {
  const teardown = live;
  if (teardown === null) return;
  live = null;
  console.warn(SECOND_WORLD);
  teardown();
};

/** This teardown's world is the one alive now. */
export const holdWorld = (teardown: () => void): void => {
  live = teardown;
};

/** This teardown's world is gone: forget it if it is the one alive. */
export const releaseWorld = (teardown: () => void): void => {
  if (live === teardown) live = null;
};
