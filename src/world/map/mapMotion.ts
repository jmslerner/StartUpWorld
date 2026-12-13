/**
 * How the map's pieces move from one scene to the next: pure, no three. Given the scene the map showed, the scene it
 * shows now and the change between them (src/scene/mapChange.ts), it says which instances of the vans' and the banners'
 * meshes glide, slide, come up or shrink away, and which city tiles pulse, each with its delay and its seconds. The
 * world (HexMotion.ts) plays the plan over the scene it has already drawn in full, so what a plan leaves out stands
 * where the scene puts it.
 *
 * It reads only the two scenes, which hold only what the player's view shows: a van that comes into view comes up where
 * it stands, one that leaves view shrinks where it stood, and neither is ever pointed at a tile the player cannot see.
 * A glide the scenes do not bear out (no van of its seat at its start before, or at its end after) is dropped.
 */
import type { MapChange, MapCityType, MapScene } from "../types";
import { OFFICE_SLOTS, UNIT_SLOTS } from "./mapLayout";

/** A van's glide: about a third of a second. Everything below is timed to be over in MOTION_SECONDS at most. */
export const GLIDE_SECONDS = 0.36;
const SLIDE_SECONDS = 0.24;
const SHRINK_SECONDS = 0.24;
const VAN_GROW = { delay: 0.1, seconds: 0.26 };
const BANNER_GROW = { delay: 0.12, seconds: 0.3 };
const PULSE = { delay: 0.04, seconds: 0.46 };
/** The longest a motion may last, from its start to the end of its last piece. */
export const MOTION_SECONDS = 0.5;

/** The least a piece is drawn at while it comes up or goes: a matrix of no size has no normal to light. */
export const MIN_SCALE = 0.02;
/** How high a van hops at the middle of its glide, in world units: about its own height. */
export const GLIDE_HOP = 0.12;
/** How far a city's tile is lifted toward white at the middle of a pulse, and how much larger its piece is drawn. */
export const PULSE_LIFT = 0.5;
export const PULSE_BOUNCE = 0.06;

export type MovedMesh = "units" | "banners";

export interface PieceMove {
  readonly mesh: MovedMesh;
  /**
   * "glide": a van walks a straight line between two tiles, hopping; "slide": a piece keeps its tile and takes another
   * place on it; "grow": a piece the scene before lacked comes up where it stands; "shrink": a piece the scene lacks
   * goes where it stood.
   */
  readonly kind: "glide" | "slide" | "grow" | "shrink";
  /**
   * The instance it is drawn as once the motion is over: its place in the scene's list. A piece that goes is drawn
   * after the list's last, as long as it shrinks.
   */
  readonly index: number;
  /** The instance it was in the scene before; null for a piece that comes up. */
  readonly was: number | null;
  readonly delay: number;
  readonly seconds: number;
}

export interface PulseMove {
  readonly tile: number;
  readonly kind: "office" | "campaign";
  /** The mesh the tile is drawn in: 0 water, 1 land, 2 hills. */
  readonly terrain: 0 | 1 | 2;
  /** The city on the tile: the mesh of its type, and its instance in it. */
  readonly city: { readonly type: MapCityType; readonly index: number } | null;
  readonly delay: number;
  readonly seconds: number;
}

export interface MotionPlan {
  readonly pieces: readonly PieceMove[];
  /** How many pieces of each mesh go: instances to draw past the scene's list for as long as they shrink. */
  readonly leaving: { readonly units: number; readonly banners: number };
  readonly pulses: readonly PulseMove[];
  /** From the start to the end of the last piece or pulse. */
  readonly seconds: number;
}

/** How far a motion's clock is through a piece's own time, 0 to 1. */
export const progressOf = (clock: number, delay: number, seconds: number): number => Math.min(1, Math.max(0, (clock - delay) / seconds));

/** Slow at both ends. */
export const easeInOut = (progress: number): number => progress * progress * (3 - 2 * progress);

/** What the map draws of a piece, to be matched against the scene before: who it is, and where and how it stands. */
interface Item {
  readonly id: string;
  readonly same: string;
}

/** The vans the map draws, as the system lists them, and the banners. */
const vansOf = (scene: MapScene): Item[] =>
  scene.units
    .filter((mark) => UNIT_SLOTS[mark.slot] !== undefined)
    .map((mark) => ({ id: `${mark.seat}:${mark.tile}`, same: `${mark.seat}:${mark.tile}:${mark.slot}` }));

const bannersOf = (scene: MapScene): Item[] =>
  scene.offices
    .filter((office) => OFFICE_SLOTS[office.slot] !== undefined)
    .map((office) => ({ id: `${office.seat}:${office.cityId}`, same: `${office.seat}:${office.cityId}:${office.slot}:${office.hq}` }));

interface Matched {
  readonly pieces: PieceMove[];
  readonly leaving: number;
}

/**
 * Match the pieces of the scene before to those of the scene after. The glides go first, each taking the piece at its
 * start and the one at its end (of those not taken, the one with no twin in the other list); then every piece that
 * stands as it stood, which moves not at all; then those that kept their tile or city and took another place, which
 * slide; the rest of the new come up, and the rest of the old go.
 */
const match = (mesh: MovedMesh, olds: readonly Item[], news: readonly Item[], links: readonly (readonly [string, string])[]): Matched => {
  const oldTaken = olds.map(() => false);
  const newTaken = news.map(() => false);
  const pieces: PieceMove[] = [];
  const freeOld = (id: string): number[] => olds.flatMap((item, was) => (!oldTaken[was] && item.id === id ? [was] : []));
  const freeNew = (id: string): number[] => news.flatMap((item, index) => (!newTaken[index] && item.id === id ? [index] : []));

  for (const [from, to] of links) {
    const starts = freeOld(from);
    const ends = freeNew(to);
    if (starts.length === 0 || ends.length === 0) continue;
    // The one that goes is not the one that has a twin staying.
    const was = starts.find((each) => !news.some((item, index) => !newTaken[index] && item.same === olds[each].same)) ?? (starts.at(-1) as number);
    const index = ends.find((each) => !olds.some((item, at) => !oldTaken[at] && item.same === news[each].same)) ?? ends[0];
    oldTaken[was] = true;
    newTaken[index] = true;
    pieces.push({ mesh, kind: "glide", index, was, delay: 0, seconds: GLIDE_SECONDS });
  }
  news.forEach((item, index) => {
    if (newTaken[index]) return;
    const was = olds.findIndex((old, at) => !oldTaken[at] && old.same === item.same);
    if (was < 0) return;
    oldTaken[was] = true;
    newTaken[index] = true;
  });
  news.forEach((item, index) => {
    if (newTaken[index]) return;
    const was = olds.findIndex((old, at) => !oldTaken[at] && old.id === item.id);
    if (was < 0) return;
    oldTaken[was] = true;
    newTaken[index] = true;
    pieces.push({ mesh, kind: "slide", index, was, delay: 0, seconds: SLIDE_SECONDS });
  });
  const grow = mesh === "units" ? VAN_GROW : BANNER_GROW;
  news.forEach((_, index) => {
    if (!newTaken[index]) pieces.push({ mesh, kind: "grow", index, was: null, delay: grow.delay, seconds: grow.seconds });
  });
  let leaving = 0;
  olds.forEach((_, was) => {
    if (oldTaken[was]) return;
    pieces.push({ mesh, kind: "shrink", index: news.length + leaving, was, delay: 0, seconds: SHRINK_SECONDS });
    leaving += 1;
  });
  return { pieces, leaving };
};

/**
 * What moves from the scene the map showed to this one, given the change between them; null when nothing does:
 * nothing but the same pieces where they stood, another map, or no scene before.
 */
export const planMotion = (last: MapScene, next: MapScene, change: MapChange): MotionPlan | null => {
  if (last === next || last.runId !== next.runId || last.width !== next.width || last.height !== next.height) return null;

  const links = change.glides.map(({ seat, from, to }) => [`${seat}:${from}`, `${seat}:${to}`] as const);
  const vans = match("units", vansOf(last), vansOf(next), links);
  const banners = match("banners", bannersOf(last), bannersOf(next), []);

  const tiles = next.width * next.height;
  const pulses: PulseMove[] = [];
  for (const { tile, kind } of change.pulses) {
    if (!Number.isInteger(tile) || tile < 0 || tile >= tiles) continue;
    const ground = next.ground[tile];
    const found = next.cities.findIndex((city) => city.tile === tile);
    const type = found < 0 ? null : next.cities[found].type;
    const city = type === null ? null : { type, index: next.cities.slice(0, found).filter((each) => each.type === type).length };
    pulses.push({ tile, kind, terrain: ground === 3 ? 1 : (ground as 0 | 1 | 2), city, ...PULSE });
  }

  const pieces = [...vans.pieces, ...banners.pieces];
  if (pieces.length === 0 && pulses.length === 0) return null;
  const seconds = Math.max(0, ...pieces.map((piece) => piece.delay + piece.seconds), ...pulses.map((pulse) => pulse.delay + pulse.seconds));
  return { pieces, leaving: { units: vans.leaving, banners: banners.leaving }, pulses, seconds };
};
