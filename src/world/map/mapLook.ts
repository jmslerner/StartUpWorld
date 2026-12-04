/**
 * The map's colours: each ground's, the fog's, the owner tint, and the brightening of a dev team's reach. Pure: it
 * reads the palette and nothing else.
 *
 * Each company keeps one colour for the whole career, so a colour on the map always means the same company: the
 * player the classic look's first accent, each rival the market's colourOf against it (the market's own colours
 * follow the era, which would pass colours between companies from one year to the next).
 */
import { C, darken, desaturate, lighten, mixColor, PHASE_THEMES, STEEL } from "../core/colors";
import type { MapGround } from "../types";

/** Water, pale land (so the companies' tints read), sage hills, and the app's steel for a tile not explored yet. */
export const GROUND_COLOURS: Readonly<Record<MapGround, number>> = { 0: C.water, 1: C.bone, 2: 0xbbc79c, 3: STEEL };
/** How far a tile in view is mixed toward its owner's colour. */
export const OWNER_TINT = 0.5;
/** A city whose tile is not in view: its piece drawn this grey times its own colours. */
export const CITY_SEEN = 0x9a9a9a;

/** A ground's colour on a tile only seen: greyed and darkened. */
export const seenColour = (colour: number): number => darken(desaturate(colour, 0.35), 0.3);

/** How far a tile the focused dev team can reach this year is mixed toward white. */
export const REACH_LIFT = 0.55;

/**
 * A tile's colour: steel where it is not explored yet, whatever else; its ground's, dimmed and never tinted, where it
 * is only seen; in view, its ground's mixed toward its owner's colour, when it has one. With `reach`, that colour
 * mixed toward white: brighter, and still the tile's own.
 */
export const tileColour = (ground: MapGround, fog: number, owner: number | null, reach = false): number => {
  if (ground === 3) return STEEL;
  const base = GROUND_COLOURS[ground];
  const colour = fog < 2 ? seenColour(base) : owner === null ? base : mixColor(base, owner, OWNER_TINT);
  return reach ? lighten(colour, REACH_LIFT) : colour;
};

/** The player's colour for the whole career: the classic look's first accent, C.red. A rival's is colourOf(it, this). */
export const PLAYER_COLOUR: number = PHASE_THEMES.classic[0].accents[0];
