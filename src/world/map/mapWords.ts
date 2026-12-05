/**
 * Every word the map view shows a player, in one place so that a test can read them: the shell's (while the 3D code
 * loads, when it cannot run, when it stops drawing), the canvas's description, and each ground's name on hover.
 */
export const MAP_WORDS = {
  /** In the view's place while the 3D code loads. */
  opening: "Opening the map…",
  /** Where the view would be, when this device cannot show it or it failed. */
  unavailable: "The 3D map cannot be shown on this device.",
  /** What the canvas is, for someone who cannot see it. */
  view: "A 3D map of the cities, the companies' offices and the land each company reaches.",
  /** Over the view when its graphics context is lost. */
  lost: "The 3D map stopped drawing.",
  /** The button under that line: a new canvas and a new world on it (the office's words). */
  reload: "Reload 3D view",
  /** A tile with no city on it, hovered: its ground's name, by the scene's ground code. */
  ground: { 0: "Water", 1: "Open land", 2: "Hills", 3: "Not explored yet" },
} as const;
