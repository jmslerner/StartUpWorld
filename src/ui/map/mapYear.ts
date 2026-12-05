/**
 * The map's lines of the year's report: the player's own offices opened and closed, its users won and lost city by
 * city, what the map cost it, and its dev teams' year. A city is named only if the player has seen it in the board the
 * year left; the users of every other city are counted together under "Elsewhere", so the report names no city the fog
 * hides. A buyout the year closed is told too, in the player's own words when the player bought, and in one line when a
 * rival did: companies are named as the board the year left names them, and bids are public.
 */
import { mapViewFor } from "../../map";
import type { BuyoutClosed, MapCareerState, MapYearLog } from "../../map";
import { PLAYER_ID } from "../../state/player";
import { count, money } from "../format";

/** The player's dev teams in the year: nothing but zeros and no line in a year without one. */
export interface YearTeams {
  /** "You hired Dev team 1 in Larkfield.", "You disbanded Dev team 1.", in the order given. */
  readonly lines: readonly string[];
  /** The prices of the teams hired this year. */
  readonly hired: number;
  /** The upkeep of the teams held as the year ended. */
  readonly upkeep: number;
  /** "Dev teams did 2.5 of your 4.3 Product work."; null when they did none. */
  readonly work: string | null;
  /** "Dev teams won you 120 users."; absent when they won none, and in a year whose log does not count them. */
  readonly ground?: string;
}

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
  readonly teams: YearTeams;
  /** The year's buyouts in words, in the order accepted; absent in a year with none. */
  readonly buyouts?: readonly string[];
}

/** What a company is called when the board no longer holds it: a newcomer sits in its seat. */
const A_RIVAL = "a rival";

/** A company's name as a sentence opens with it: "a rival" with its capital, a name as it is written. */
const sentence = (company: string): string => (company === A_RIVAL ? "A rival" : company);

export const mapYearView = (after: MapCareerState, log: MapYearLog): MapYearView => {
  const { map } = log;
  const view = mapViewFor(after, PLAYER_ID);
  const seen = new Set(view.cities.map((city) => city.id));
  for (const office of view.offices) if (office.companyId === PLAYER_ID) seen.add(office.cityId);
  const name = (id: number): string => after.map.cities[id]?.name ?? "a city";
  /** A company's name on the board the year left; "a rival" for a seat a newcomer, founded after the year, has taken. */
  const companyName = (id: number): string => {
    const company = after.companies[id];
    return company === undefined || (company.career?.founded ?? 0) > log.career.turn ? A_RIVAL : company.name;
  };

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

  // A team is hired at one of the player's own offices, so the city named is one it has seen.
  const teamLines = (map.events[PLAYER_ID] ?? []).flatMap((event): string[] => {
    if (event.kind === "unitHired") return [`You hired Dev team ${event.unit as number} in ${name(event.cityId as number)}.`];
    if (event.kind === "unitDisbanded") return [`You disbanded Dev team ${event.unit as number}.`];
    return [];
  });
  // The log has the teams' block only in a year in which some company held or hired a team (ruling 40).
  // The work line is told only when the work, written to one decimal, is not "0.0".
  const teamWorkText = (map.units?.work[PLAYER_ID] ?? 0).toFixed(1);
  const product = log.career.companies[PLAYER_ID]?.work.product ?? 0;
  // The log counts the users the teams' presence won only with a team's presence above 0, and only in a year with teams.
  const teamWon = map.units?.won?.[PLAYER_ID] ?? 0;

  // A deal the year closed, in words: what the player's bought took line by line, a rival's in one, a deal not taken in one.
  const buyoutLines = (deal: BuyoutClosed): string[] => {
    const target = companyName(deal.targetId);
    const yours = deal.buyerId === PLAYER_ID;
    const buyer = yours ? "You" : sentence(companyName(deal.buyerId));
    if (!deal.taken) return [`${buyer} agreed to buy ${target}, then went out of the game itself. ${sentence(target)} is gone too.`];
    if (!yours) return [`${buyer} bought ${target}.`];
    return [
      `You bought ${target} for ${money(deal.price)}.`,
      `Its ${count(deal.users)} users are yours, tile by tile.`,
      deal.freed > 0 ? `${deal.people} of its people joined you; ${deal.freed} found no room.` : `${deal.people} of its people joined you.`,
      ...(deal.offices.length > 0
        ? [`You gained ${deal.offices.length} ${deal.offices.length === 1 ? "branch" : "branches"}: ${deal.offices.map(name).join(", ")}.`]
        : []),
      ...(deal.teams > 0 ? [`${deal.teams} of its dev teams joined you.`] : []),
      ...(deal.cash > 0 ? [`Its cash, ${money(deal.cash)}, is yours.`] : []),
    ];
  };
  const deals = map.buyouts ?? [];

  return {
    offices,
    byCity,
    unserved: map.unserved,
    privateHires: map.privateHires[PLAYER_ID] ?? 0,
    rent: map.rent[PLAYER_ID] ?? 0,
    compute: map.compute[PLAYER_ID] ?? 0,
    orders: map.orders[PLAYER_ID] ?? 0,
    teams: {
      lines: teamLines,
      hired: map.units?.hired[PLAYER_ID] ?? 0,
      upkeep: map.units?.upkeep[PLAYER_ID] ?? 0,
      work: teamWorkText !== "0.0" ? `Dev teams did ${teamWorkText} of your ${product.toFixed(1)} Product work.` : null,
      ...(teamWon > 0 ? { ground: `Dev teams won you ${count(teamWon)} ${teamWon === 1 ? "user" : "users"}.` } : {}),
    },
    ...(deals.length > 0 ? { buyouts: deals.flatMap(buyoutLines) } : {}),
  };
};
