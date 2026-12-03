/**
 * The map's colours: each ground's, the fog's, and the owner tint. Pure: it reads the palette and nothing else.
 *
 * Each company keeps one colour for the whole career, so a colour on the map always means the same company: the
 * player the classic look's first accent, each rival the market's colourOf against it (the market's own colours
 * follow the era, which would pass colours between companies from one year to the next).
 */
import { C, darken, desaturate, mixColor, PHASE_THEMES, STEEL } from "../core/colors";
import type { MapGround } from "../types";

/** Water, pale land (so the companies' tints read), sage hills, and the app's steel for a tile not explored yet. */
export const GROUND_COLOURS: Readonly<Record<MapGround, number>> = { 0: C.water, 1: C.bone, 2: 0xbbc79c, 3: STEEL };
/** How far a tile in view is mixed toward its owner's colour. */
export const OWNER_TINT = 0.5;
/** A city whose tile is not in view: its piece drawn this grey times its own colours. */
export const CITY_SEEN = 0x9a9a9a;

/** A ground's colour on a tile only seen: greyed and darkened. */
export const seenColour = (colour: number): number => darken(desaturate(colour, 0.35), 0.3);

/**
 * A tile's colour: steel where it is not explored yet, whatever else; its ground's, dimmed and never tinted, where it
 * is only seen; in view, its ground's mixed toward its owner's colour, when it has one.
 */
export const tileColour = (ground: MapGround, fog: number, owner: number | null): number => {
  if (ground === 3) return STEEL;
  const colour = GROUND_COLOURS[ground];
  if (fog < 2) return seenColour(colour);
  return owner === null ? colour : mixColor(colour, owner, OWNER_TINT);
};

/** The player's colour for the whole career: the classic look's first accent, C.red. A rival's is colourOf(it, this). */
export const PLAYER_COLOUR: number = PHASE_THEMES.classic[0].accents[0];
