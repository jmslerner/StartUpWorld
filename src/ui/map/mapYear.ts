/**
 * The map's lines of the year's report: the player's own offices opened and closed, its users won and lost city by
 * city, and what the map cost it. A city is named only if the player has seen it in the board the year left; the
 * users of every other city are counted together under "Elsewhere", so the report names no city the fog hides.
 */
import { mapViewFor } from "../../map";
import type { MapCareerState, MapYearLog } from "../../map";
import { PLAYER_ID } from "../../state/player";

export interface MapYearView {
  /** "You opened an office in Larkfield." */
  readonly offices: readonly string[];
  /** The cities seen with users won or lost, by id, then "Elsewhere" for the rest when it has any. */
  readonly byCity: readonly { readonly name: string; readonly won: number; readonly lost: number }[];
  readonly unserved: number;
  readonly privateHires: number;
  readonly rent: number;
  readonly compute: number;
  /** The year's one-off costs: offices opened and campaigns run. */
  readonly orders: number;
}

export const mapYearView = (after: MapCareerState, log: MapYearLog): MapYearView => {
  const { map } = log;
  const view = mapViewFor(after, PLAYER_ID);
  const seen = new Set(view.cities.map((city) => city.id));
  for (const office of view.offices) if (office.companyId === PLAYER_ID) seen.add(office.cityId);
  const name = (id: number): string => after.map.cities[id]?.name ?? "a city";

  const offices = (map.events[PLAYER_ID] ?? []).flatMap((event): string[] => {
    if (event.kind === "officeOpened") return [`You opened an office in ${name(event.cityId as number)}.`];
    if (event.kind === "officeClosed") return [`You closed your office in ${name(event.cityId as number)}.`];
    return [];
  });

  const won = map.wonByCity[PLAYER_ID] ?? [];
  const lost = map.lostByCity[PLAYER_ID] ?? [];
  const byCity: { name: string; won: number; lost: number }[] = [];
  const elsewhere = { name: "Elsewhere", won: 0, lost: 0 };
  for (let id = 0; id < Math.max(won.length, lost.length); id++) {
    const row = { won: won[id] ?? 0, lost: lost[id] ?? 0 };
    if (row.won === 0 && row.lost === 0) continue;
    if (seen.has(id)) {
      byCity.push({ name: name(id), ...row });
    } else {
      elsewhere.won += row.won;
      elsewhere.lost += row.lost;
    }
  }
  if (elsewhere.won > 0 || elsewhere.lost > 0) byCity.push(elsewhere);

  return {
    offices,
    byCity,
    unserved: map.unserved,
    privateHires: map.privateHires[PLAYER_ID] ?? 0,
    rent: map.rent[PLAYER_ID] ?? 0,
    compute: map.compute[PLAYER_ID] ?? 0,
    orders: map.orders[PLAYER_ID] ?? 0,
  };
};
