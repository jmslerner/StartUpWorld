/**
 * What may be shown moving between two map scenes: a rival's dev team's walk, and an office opened or a campaign run in
 * a city. Pure, and built only from what the player's view shows.
 *
 * The beat's events hold every move the rival made, the ones out of the player's sight among them, and say nothing of
 * what the player could see. So no event is believed on its own. A walk is a glide only when the scene before holds a
 * van of that company on the tile it began on and the scene after holds one on the tile it ended on: a rival's van is in
 * a scene only on a tile in the player's view, so both ends of every glide are tiles the player can see. A walk that
 * began or ended out of view gives none (the van comes up where it ends, or goes where it stood: the world sees to
 * that from the two scenes), and a glide is a straight line between its ends, never a path. An office or a campaign
 * counts only in a city the player has seen, as the rivals' strip has it (src/ui/map/rivalBeats.ts).
 *
 * Like the scene builder it reads the rules' types and takes only types from the world.
 */
import type { MapEvent } from "../map/index";
import type { MapChange, MapGlide, MapPulse, MapScene } from "../world/types/map";

/** What the change reads of a rival's move: whose it was and what it did. */
export interface ChangeBeat {
  readonly companyId: number;
  readonly events: readonly MapEvent[];
}

/** How many vans each company has on each tile, keyed by both. */
const vansOn = (scene: MapScene): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const { seat, tile } of scene.units) {
    const key = `${seat}:${tile}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
};

/** The first and last tile of each team's walk in a beat, in the order the teams first walked. */
const walksOf = (beat: ChangeBeat): { readonly seat: number; readonly from: number; readonly to: number }[] => {
  const walks = new Map<number, { seat: number; from: number; to: number }>();
  for (const event of beat.events) {
    if (event.kind !== "unitMoved" || event.companyId !== beat.companyId) continue;
    const unit = event.unit as number;
    const walk = walks.get(unit);
    if (walk === undefined) walks.set(unit, { seat: event.companyId, from: event.from as number, to: event.to as number });
    else walk.to = event.to as number;
  }
  return [...walks.values()].filter((walk) => walk.from !== walk.to);
};

/**
 * The change from `before` to `after`, the scenes on either side of one rival's move, or null when nothing in it is
 * to be shown moving: another map, or the same scene, gives null too.
 */
export const mapChangeBetween = (before: MapScene, after: MapScene, beat: ChangeBeat): MapChange | null => {
  if (before === after || before.runId !== after.runId || before.width !== after.width || before.height !== after.height) return null;

  // A van is claimed by one glide at most, at each end.
  const standing = vansOn(before);
  const arriving = vansOn(after);
  const glides: MapGlide[] = [];
  for (const { seat, from, to } of walksOf(beat)) {
    const start = `${seat}:${from}`;
    const end = `${seat}:${to}`;
    if ((standing.get(start) ?? 0) < 1 || (arriving.get(end) ?? 0) < 1) continue;
    standing.set(start, (standing.get(start) as number) - 1);
    arriving.set(end, (arriving.get(end) as number) - 1);
    glides.push({ seat, from, to });
  }

  const pulses: MapPulse[] = [];
  for (const event of beat.events) {
    if (event.companyId !== beat.companyId || (event.kind !== "officeOpened" && event.kind !== "campaign")) continue;
    const city = after.cities.find((each) => each.id === event.cityId);
    if (city === undefined) continue;
    const kind = event.kind === "officeOpened" ? "office" : "campaign";
    if (!pulses.some((pulse) => pulse.tile === city.tile && pulse.kind === kind)) pulses.push({ tile: city.tile, kind });
  }

  return glides.length === 0 && pulses.length === 0 ? null : { glides, pulses };
};
